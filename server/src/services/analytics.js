const db = require('../database/db');
const production = require('./production');
const q = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

function dashboard() {
  const readiness = production.listReadiness();
  const dist = (k) => readiness.filter((r) => r.status === k).length;
  const stats = {
    total_pos: one('SELECT COUNT(*) c FROM purchase_orders').c,
    total_dispatched_qty: one('SELECT COALESCE(SUM(quantity),0) v FROM dispatches').v,
    gate_arrivals: one('SELECT COUNT(*) c FROM gate_arrivals').c,
    accepted_receipts: one('SELECT COUNT(*) c FROM receipts').c,
    current_inventory: one('SELECT COALESCE(SUM(stock),0) v FROM materials').v,
    pending_receipts: one("SELECT COUNT(*) c FROM dispatches WHERE status='Awaiting Stores Receipt'").c,
    in_transit: one("SELECT COUNT(*) c FROM dispatches WHERE status='In Transit'").c,
    delayed_shipments: one("SELECT COUNT(*) c FROM notifications WHERE alert_key LIKE 'delay-%' AND status='open'").c,
    open_alerts: one("SELECT COUNT(*) c FROM notifications WHERE category='alert' AND status='open'").c,
    production_ready: dist('READY'),
    production_orders: readiness.length,
  };
  const po_status = q('SELECT status name, COUNT(*) value FROM purchase_orders GROUP BY status');
  const days = Array.from({ length: 14 }, (_, i) => day(13 - i));
  const rec = q('SELECT substr(received_at,1,10) d, SUM(accepted_qty) a, SUM(damaged_qty+rejected_qty) r FROM receipts GROUP BY d');
  const receipt_trend = days.map((d) => ({ date: d.slice(5), accepted: rec.find((x) => x.d === d)?.a || 0, rejected: rec.find((x) => x.d === d)?.r || 0 }));
  const led = q('SELECT substr(created_at,1,10) d, SUM(quantity) v FROM stock_ledger GROUP BY d ORDER BY d');
  let run = one('SELECT COALESCE(SUM(quantity),0) v FROM stock_ledger WHERE substr(created_at,1,10) < ?', days[0]).v;
  const stock_movement = days.map((d) => { run += led.find((x) => x.d === d)?.v || 0; return { date: d.slice(5), total_stock: run }; });
  const readiness_distribution = ['READY', 'PARTIALLY READY', 'NOT READY'].map((name) => ({ name, value: dist(name) }));
  const supplier_performance = q(`SELECT s.name supplier, COUNT(DISTINCT po.id) pos,
      COALESCE(SUM(i.quantity),0) ordered, COALESCE(SUM(i.received_qty),0) received,
      (SELECT COUNT(*) FROM gate_arrivals g JOIN dispatches d ON d.id=g.dispatch_id JOIN purchase_orders p2 ON p2.id=d.po_id WHERE p2.supplier_id=s.id AND g.arrived_at<=d.expected_arrival) on_time,
      (SELECT COUNT(*) FROM gate_arrivals g JOIN dispatches d ON d.id=g.dispatch_id JOIN purchase_orders p2 ON p2.id=d.po_id WHERE p2.supplier_id=s.id) arrivals
    FROM suppliers s LEFT JOIN purchase_orders po ON po.supplier_id=s.id AND po.status!='Cancelled' LEFT JOIN purchase_order_items i ON i.po_id=po.id GROUP BY s.id`)
    .map((s) => ({ supplier: s.supplier, pos: s.pos, fill_rate_pct: s.ordered ? Math.round((s.received / s.ordered) * 100) : 0, on_time_pct: s.arrivals ? Math.round((s.on_time / s.arrivals) * 100) : null }));
  const stock_by_material = q('SELECT part_number, name, uom, stock FROM materials ORDER BY name');
  const team = q("SELECT user_name name, user_role role, COUNT(*) actions FROM audit_logs WHERE user_id IS NOT NULL GROUP BY user_id ORDER BY actions DESC");
  return { stats, po_status, receipt_trend, stock_movement, readiness_distribution, supplier_performance, stock_by_material, team_performance: team };
}

function report(type) {
  const sets = {
    purchase_orders: () => q(`SELECT po.po_number, s.name supplier, m.part_number, m.name material, i.quantity, i.received_qty, m.uom, po.destination_store, po.expected_delivery, po.status, po.created_at
      FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id JOIN purchase_order_items i ON i.po_id=po.id JOIN materials m ON m.id=i.material_id ORDER BY po.id`),
    receipts: () => q(`SELECT r.txn_id, po.po_number, m.part_number, r.lot_number, r.expected_qty, r.physical_qty, r.damaged_qty, r.rejected_qty, r.accepted_qty, r.receiver_name, r.storage_location, r.received_at
      FROM receipts r JOIN purchase_orders po ON po.id=r.po_id JOIN materials m ON m.id=r.material_id ORDER BY r.id`),
    stock_ledger: () => q(`SELECT l.txn_id, m.part_number, po.po_number, r.txn_id receipt, l.previous_stock, l.quantity, l.updated_stock, l.type, l.created_at, u.name performed_by
      FROM stock_ledger l JOIN materials m ON m.id=l.material_id JOIN purchase_orders po ON po.id=l.po_id JOIN receipts r ON r.id=l.receipt_id JOIN users u ON u.id=l.performed_by ORDER BY l.id`),
    inventory: () => q('SELECT part_number, name, uom, stock FROM materials ORDER BY name'),
    production: () => production.listReadiness().flatMap((o) => o.materials.map((m) => ({ order: o.order_number, product: o.product_name, status: o.status, material: m.name, required: m.required_qty, available: m.available_stock, shortage: m.shortage_qty, availability_pct: m.availability_pct, suggested_procurement: m.suggested_procurement_qty }))),
    suppliers: () => dashboard().supplier_performance,
    audit: () => q('SELECT created_at, user_name, user_role, action, related_po, related_material, previous_state, new_state FROM audit_logs ORDER BY id'),
  };
  return sets[type] ? sets[type]() : null;
}
module.exports = { dashboard, report, REPORT_TYPES: ['purchase_orders', 'receipts', 'stock_ledger', 'inventory', 'production', 'suppliers', 'audit'] };
