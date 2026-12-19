const db = require('../database/db');
const { AppError } = require('../utils/errors');
const { iso } = require('../utils/helpers');
const { audit, notify, broadcast } = require('./events');

const r2 = (n) => Math.round(n * 100) / 100;

// READY: every material sufficient. PARTIALLY READY: at least one material fully sufficient, others short.
// NOT READY: no required material is fully covered. Uses live accepted stock (materials.stock) only.
function readinessFor(order) {
  const mats = db.prepare(`SELECT pm.material_id, pm.required_qty, m.part_number, m.name, m.uom, m.stock FROM production_materials pm
    JOIN materials m ON m.id=pm.material_id WHERE pm.production_order_id=?`).all(order.id);
  const materials = mats.map((m) => {
    const shortage = Math.max(0, m.required_qty - m.stock);
    return { material_id: m.material_id, part_number: m.part_number, name: m.name, uom: m.uom, required_qty: m.required_qty, available_stock: m.stock,
      shortage_qty: r2(shortage), availability_pct: r2(Math.min(100, (m.stock / m.required_qty) * 100)), sufficient: shortage === 0, suggested_procurement_qty: r2(shortage) };
  });
  const ok = materials.filter((m) => m.sufficient).length;
  const status = ok === materials.length ? 'READY' : ok > 0 ? 'PARTIALLY READY' : 'NOT READY';
  const overall = materials.length ? r2(materials.reduce((s, m) => s + m.availability_pct, 0) / materials.length) : 0;
  return { ...order, status, overall_availability_pct: overall, materials, shortage_count: materials.length - ok };
}
const listReadiness = () => db.prepare('SELECT po.*, u.name AS created_by_name FROM production_orders po JOIN users u ON u.id=po.created_by ORDER BY po.scheduled_for, po.id').all().map(readinessFor);

function createProduction(user, p, ts = iso()) {
  const created = db.transaction(() => {
    if (db.prepare('SELECT 1 FROM production_orders WHERE order_number=? COLLATE NOCASE').get(p.order_number)) throw new AppError(409, `Production order ${p.order_number} already exists`, 'DUPLICATE_PRODUCTION');
    const ids = p.materials.map((m) => m.material_id);
    if (new Set(ids).size !== ids.length) throw new AppError(422, 'The same material is listed more than once', 'DUPLICATE_MATERIAL');
    for (const id of ids) if (!db.prepare('SELECT 1 FROM materials WHERE id=?').get(id)) throw new AppError(404, `Material ${id} not found`, 'NOT_FOUND');
    const id = db.prepare('INSERT INTO production_orders (order_number,product_name,planned_qty,scheduled_for,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(p.order_number.toUpperCase(), p.product_name, p.planned_qty, p.scheduled_for, user.id, ts, ts).lastInsertRowid;
    p.materials.forEach((m) => db.prepare('INSERT INTO production_materials (production_order_id,material_id,required_qty) VALUES (?,?,?)').run(id, m.material_id, m.required_qty));
    audit(user, 'PRODUCTION_CREATED', { material: p.materials.map((m) => m.material_id).join(','), next: { order: p.order_number, planned_qty: p.planned_qty } }, ts);
    return id;
  })();
  refreshReadiness(ts);
  const row = listReadiness().find((r) => r.id === created);
  notify({ type: 'PRODUCTION_CREATED', message: `Production order ${row.order_number} (${row.product_name}) created: ${row.status}`, roles: ['production_supervisor', 'supply_chain_manager'], severity: row.status === 'READY' ? 'success' : 'warning', ts });
  broadcast('production');
  return row;
}

function setAlert(key, type, message, severity, roles, po, ts) {
  const ex = db.prepare('SELECT * FROM notifications WHERE alert_key=?').get(key);
  if (!ex) return notify({ type, category: 'alert', message, severity, roles, po, alertKey: key, ts });
  if (ex.status === 'resolved' && ex.resolved_by === null) {
    db.prepare("UPDATE notifications SET status='open', resolved_at=NULL, message=?, created_at=? WHERE id=?").run(message, ts, ex.id);
  } else if (ex.status === 'open' && ex.message !== message) {
    db.prepare('UPDATE notifications SET message=? WHERE id=?').run(message, ex.id);
  }
}
const clearAlert = (key, ts) => db.prepare("UPDATE notifications SET status='resolved', resolved_at=? WHERE alert_key=? AND status='open'").run(ts, key);

// Recomputes readiness, emits change notifications and maintains shortage / not-ready alerts.
function refreshReadiness(ts = iso()) {
  for (const o of listReadiness()) {
    const prev = db.prepare('SELECT last_status FROM production_orders WHERE id=?').get(o.id).last_status;
    if (prev !== o.status) {
      db.prepare('UPDATE production_orders SET last_status=?, updated_at=? WHERE id=?').run(o.status, ts, o.id);
      if (prev) {
        audit(null, 'READINESS_CHANGED', { prev: { order: o.order_number, status: prev }, next: { order: o.order_number, status: o.status } }, ts);
        notify({ type: 'READINESS_CHANGED', message: `Production ${o.order_number} readiness changed: ${prev} → ${o.status}`, roles: ['production_supervisor', 'supply_chain_manager'], severity: o.status === 'READY' ? 'success' : 'warning', ts });
      }
    }
    const roles = ['production_supervisor', 'supply_chain_manager'];
    if (o.status === 'READY') { clearAlert(`notready-${o.id}`, ts); } else {
      setAlert(`notready-${o.id}`, 'PRODUCTION_NOT_READY', `Production ${o.order_number} (${o.product_name}) is ${o.status}`, o.status === 'NOT READY' ? 'critical' : 'warning', roles, null, ts);
    }
    for (const m of o.materials) {
      const key = `short-${o.id}-${m.material_id}`;
      if (m.sufficient) clearAlert(key, ts);
      else setAlert(key, 'MATERIAL_SHORTAGE', `${m.name} short by ${m.shortage_qty} ${m.uom} for ${o.order_number} (have ${m.available_stock}, need ${m.required_qty})`, 'warning', roles, null, ts);
    }
  }
  broadcast('production');
}

// Time-based alerts (delays, overdue deliveries, material waiting at the dock).
function scanAlerts(now = new Date()) {
  const ts = now.toISOString();
  const today = ts.slice(0, 10);
  const roles = ['supply_chain_manager', 'gate_stores_staff'];
  for (const d of db.prepare("SELECT d.*, po.po_number FROM dispatches d JOIN purchase_orders po ON po.id=d.po_id").all()) {
    const kd = `delay-${d.id}`, kn = `notreceived-${d.id}`;
    if (d.status === 'In Transit' && d.expected_arrival < ts) setAlert(kd, 'DISPATCH_DELAY', `${d.dispatch_number} for ${d.po_number} is delayed. Expected ${d.expected_arrival.slice(0, 16).replace('T', ' ')}, not yet at the gate.`, 'critical', roles, d.po_number, ts); else clearAlert(kd, ts);
    const g = db.prepare('SELECT arrived_at FROM gate_arrivals WHERE dispatch_id=?').get(d.id);
    if (d.status === 'Awaiting Stores Receipt' && g && now - new Date(g.arrived_at) > 4 * 3600e3) setAlert(kn, 'MATERIAL_NOT_RECEIVED', `Material for ${d.po_number} has been at the gate for over 4 hours without a stores receipt.`, 'warning', roles, d.po_number, ts); else clearAlert(kn, ts);
  }
  for (const p of db.prepare('SELECT * FROM purchase_orders').all()) {
    const k = `overdue-${p.id}`;
    if (!['Fully Received', 'Completed', 'Cancelled'].includes(p.status) && p.expected_delivery < today) setAlert(k, 'DELIVERY_OVERDUE', `${p.po_number} expected delivery (${p.expected_delivery}) is overdue (status ${p.status}).`, 'critical', ['supply_chain_manager'], p.po_number, ts); else clearAlert(k, ts);
  }
}

module.exports = { listReadiness, createProduction, refreshReadiness, scanAlerts };
