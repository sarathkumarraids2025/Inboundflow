const db = require('../database/db');
const { AppError } = require('../utils/errors');
const { iso } = require('../utils/helpers');
const { audit, notify, broadcast } = require('./events');
const production = require('./production');

const PO_SQL = `SELECT po.*, s.name AS supplier_name, i.material_id, i.quantity, i.received_qty, m.part_number, m.name AS material_name, m.uom,
  (i.quantity - i.received_qty) AS outstanding_qty,
  (SELECT COALESCE(SUM(d.quantity),0) FROM dispatches d WHERE d.po_id=po.id AND d.status!='Received') AS in_flight_qty,
  u.name AS created_by_name
  FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id JOIN purchase_order_items i ON i.po_id=po.id
  JOIN materials m ON m.id=i.material_id JOIN users u ON u.id=po.created_by`;

const getPO = (id) => db.prepare(`${PO_SQL} WHERE po.id=?`).get(id);
const listPOs = () => db.prepare(`${PO_SQL} ORDER BY po.id DESC`).all();

function nextNumber(prefix, table, col) {
  const year = new Date().getFullYear();
  const row = db.prepare(`SELECT COUNT(*) c FROM ${table}`).get();
  let n = row.c + 1, code;
  do { code = `${prefix}-${year}-${String(n).padStart(4, '0')}`; n++; }
  while (db.prepare(`SELECT 1 FROM ${table} WHERE ${col}=?`).get(code));
  return code;
}

function createPO(user, p, ts = iso()) {
  return db.transaction(() => {
    const supplier = db.prepare('SELECT id FROM suppliers WHERE name=? COLLATE NOCASE').get(p.supplier_name.trim())
      || { id: db.prepare('INSERT INTO suppliers (name) VALUES (?)').run(p.supplier_name.trim()).lastInsertRowid };
    let mat = db.prepare('SELECT * FROM materials WHERE part_number=? COLLATE NOCASE').get(p.part_number.trim());
    if (mat && (mat.name.toLowerCase() !== p.material_name.trim().toLowerCase() || mat.uom !== p.uom))
      throw new AppError(409, `Part number ${mat.part_number} already exists as "${mat.name}" (${mat.uom}). Use the same name and unit.`, 'PART_CONFLICT');
    if (!mat) {
      const id = db.prepare('INSERT INTO materials (part_number,name,uom) VALUES (?,?,?)').run(p.part_number.trim().toUpperCase(), p.material_name.trim(), p.uom).lastInsertRowid;
      mat = db.prepare('SELECT * FROM materials WHERE id=?').get(id);
    }
    const poNumber = nextNumber('PO', 'purchase_orders', 'po_number');
    const id = db.prepare(`INSERT INTO purchase_orders (po_number,supplier_id,destination_store,expected_delivery,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?, 'Created',?,?,?)`).run(poNumber, supplier.id, p.destination_store, p.expected_delivery, user.id, ts, ts).lastInsertRowid;
    db.prepare('INSERT INTO purchase_order_items (po_id,material_id,quantity) VALUES (?,?,?)').run(id, mat.id, p.quantity);
    audit(user, 'PO_CREATED', { po: poNumber, material: mat.part_number, next: { status: 'Created', quantity: p.quantity } }, ts);
    notify({ type: 'PO_CREATED', message: `${poNumber} created: ${p.quantity} ${p.uom} of ${mat.name} from ${p.supplier_name}`, po: poNumber, severity: 'info', ts });
    broadcast('po');
    return getPO(id);
  })();
}

function updatePO(user, id, p, ts = iso()) {
  return db.transaction(() => {
    const po = getPO(id);
    if (!po) throw new AppError(404, 'Purchase order not found', 'NOT_FOUND');
    const prev = { status: po.status, expected_delivery: po.expected_delivery, destination_store: po.destination_store };
    let { status } = p;
    if (status && status !== po.status) {
      const ok = (status === 'Cancelled' && po.status === 'Created')
        || (status === 'Completed' && po.status === 'Fully Received');
      if (!ok) throw new AppError(422, `Cannot change status from ${po.status} to ${status}. Allowed: Created→Cancelled, Fully Received→Completed.`, 'BAD_TRANSITION');
    }
    if ((p.expected_delivery || p.destination_store) && ['Cancelled', 'Completed'].includes(po.status))
      throw new AppError(422, `A ${po.status} PO cannot be edited`, 'LOCKED');
    db.prepare('UPDATE purchase_orders SET status=?, expected_delivery=?, destination_store=?, updated_at=? WHERE id=?')
      .run(status || po.status, p.expected_delivery || po.expected_delivery, p.destination_store || po.destination_store, ts, id);
    const next = getPO(id);
    audit(user, 'PO_UPDATED', { po: po.po_number, material: po.part_number, prev, next: { status: next.status, expected_delivery: next.expected_delivery, destination_store: next.destination_store } }, ts);
    if (status && status !== po.status) notify({ type: 'PO_STATUS', message: `${po.po_number} is now ${status}`, po: po.po_number, ts });
    broadcast('po');
    return next;
  })();
}

const getDispatch = (id) => db.prepare(`SELECT d.*, po.po_number, m.part_number, m.name AS material_name, m.uom, s.name AS supplier_name, g.arrived_at, g.dock_number
  FROM dispatches d JOIN purchase_orders po ON po.id=d.po_id JOIN purchase_order_items i ON i.po_id=po.id JOIN materials m ON m.id=i.material_id
  JOIN suppliers s ON s.id=po.supplier_id LEFT JOIN gate_arrivals g ON g.dispatch_id=d.id WHERE d.id=?`).get(id);
const listDispatches = () => db.prepare(`SELECT d.*, po.po_number, m.part_number, m.name AS material_name, m.uom, s.name AS supplier_name, g.arrived_at, g.dock_number
  FROM dispatches d JOIN purchase_orders po ON po.id=d.po_id JOIN purchase_order_items i ON i.po_id=po.id JOIN materials m ON m.id=i.material_id
  JOIN suppliers s ON s.id=po.supplier_id LEFT JOIN gate_arrivals g ON g.dispatch_id=d.id ORDER BY d.id DESC`).all();

function createDispatch(user, p, ts = iso()) {
  return db.transaction(() => {
    const po = getPO(p.po_id);
    if (!po) throw new AppError(404, 'Purchase order not found', 'NOT_FOUND');
    if (['Cancelled', 'Completed', 'Fully Received'].includes(po.status)) throw new AppError(422, `Cannot dispatch against a ${po.status} PO`, 'PO_CLOSED');
    const dispatchable = po.outstanding_qty - po.in_flight_qty;
    if (p.quantity > dispatchable) throw new AppError(422, `Dispatch quantity ${p.quantity} exceeds the dispatchable balance of ${dispatchable} ${po.uom} (outstanding ${po.outstanding_qty} minus ${po.in_flight_qty} already in flight)`, 'OVER_DISPATCH');
    if (new Date(p.expected_arrival) < new Date(p.dispatched_at)) throw new AppError(422, 'Expected arrival cannot be earlier than the dispatch time', 'BAD_DATES');
    if (db.prepare('SELECT 1 FROM dispatches WHERE po_id=? AND lot_number=? COLLATE NOCASE').get(po.id, p.lot_number))
      throw new AppError(409, `Lot ${p.lot_number} is already dispatched for ${po.po_number}`, 'DUPLICATE_LOT');
    const num = nextNumber('DSP', 'dispatches', 'dispatch_number');
    const id = db.prepare(`INSERT INTO dispatches (dispatch_number,po_id,carrier,vehicle_number,lot_number,quantity,dispatched_at,expected_arrival,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?, 'In Transit',?,?,?)`).run(num, po.id, p.carrier, p.vehicle_number.toUpperCase(), p.lot_number, p.quantity, p.dispatched_at, p.expected_arrival, user.id, ts, ts).lastInsertRowid;
    if (po.status === 'Created') db.prepare("UPDATE purchase_orders SET status='Dispatched', updated_at=? WHERE id=?").run(ts, po.id);
    audit(user, 'DISPATCH_REGISTERED', { po: po.po_number, material: po.part_number, prev: { status: po.status }, next: { status: po.status === 'Created' ? 'Dispatched' : po.status, dispatch: num, quantity: p.quantity } }, ts);
    notify({ type: 'DISPATCH_REGISTERED', message: `${num}: ${p.quantity} ${po.uom} of ${po.material_name} dispatched for ${po.po_number} on ${p.carrier} (${p.vehicle_number.toUpperCase()})`, po: po.po_number, roles: ['supply_chain_manager', 'gate_stores_staff'], ts });
    broadcast('dispatch'); broadcast('po');
    return getDispatch(id);
  })();
}

const listGate = () => db.prepare(`SELECT g.*, d.dispatch_number, d.lot_number, d.quantity, d.status AS dispatch_status, po.po_number, m.name AS material_name, m.uom, u.name AS recorded_by
  FROM gate_arrivals g JOIN dispatches d ON d.id=g.dispatch_id JOIN purchase_orders po ON po.id=d.po_id JOIN purchase_order_items i ON i.po_id=po.id
  JOIN materials m ON m.id=i.material_id JOIN users u ON u.id=g.created_by ORDER BY g.id DESC`).all();

function recordGate(user, p, ts = iso()) {
  return db.transaction(() => {
    const d = getDispatch(p.dispatch_id);
    if (!d) throw new AppError(404, 'Dispatch not found', 'NOT_FOUND');
    if (db.prepare('SELECT 1 FROM gate_arrivals WHERE dispatch_id=?').get(d.id)) throw new AppError(409, `Gate arrival for ${d.dispatch_number} is already recorded`, 'DUPLICATE_ARRIVAL');
    if (new Date(p.arrived_at).getTime() > Date.now() + 5 * 60000) throw new AppError(422, 'Arrival time cannot be in the future', 'BAD_DATES');
    const id = db.prepare('INSERT INTO gate_arrivals (dispatch_id,vehicle_number,arrived_at,dock_number,carrier,remarks,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(d.id, p.vehicle_number.toUpperCase(), p.arrived_at, p.dock_number, p.carrier, p.remarks || null, user.id, ts).lastInsertRowid;
    db.prepare("UPDATE dispatches SET status='Awaiting Stores Receipt', updated_at=? WHERE id=?").run(ts, d.id);
    audit(user, 'GATE_ARRIVAL', { po: d.po_number, material: d.part_number, prev: { dispatch_status: 'In Transit' }, next: { dispatch_status: 'Awaiting Stores Receipt', dock: p.dock_number, stock_change: 0 } }, ts);
    notify({ type: 'GATE_ARRIVAL', message: `Vehicle ${p.vehicle_number.toUpperCase()} for ${d.po_number} arrived at ${p.dock_number}. Awaiting stores receipt (stock unchanged).`, po: d.po_number, roles: ['supply_chain_manager', 'gate_stores_staff', 'production_supervisor'], ts });
    broadcast('gate'); broadcast('dispatch');
    return db.prepare('SELECT * FROM gate_arrivals WHERE id=?').get(id);
  })();
}

const listReceipts = () => db.prepare(`SELECT r.*, po.po_number, m.part_number, m.name AS material_name, m.uom, u.name AS confirmed_by
  FROM receipts r JOIN purchase_orders po ON po.id=r.po_id JOIN materials m ON m.id=r.material_id JOIN users u ON u.id=r.created_by ORDER BY r.id DESC`).all();

function confirmReceiptTx(user, p, ts) {
  return db.transaction(() => {
    const d = getDispatch(p.dispatch_id);
    if (!d) throw new AppError(404, 'Dispatch not found', 'NOT_FOUND');
    const dup = db.prepare('SELECT txn_id FROM receipts WHERE dispatch_id=? OR (po_id=? AND lot_number=? COLLATE NOCASE)').get(d.id, d.po_id, d.lot_number);
    if (dup) throw new AppError(409, `Duplicate receipt rejected: lot ${d.lot_number} of ${d.po_number} was already confirmed (${dup.txn_id}).`, 'DUPLICATE_RECEIPT', { po: d.po_number });
    const gate = db.prepare('SELECT id FROM gate_arrivals WHERE dispatch_id=?').get(d.id);
    if (!gate) throw new AppError(422, `No gate arrival recorded for ${d.dispatch_number}. A vehicle must be logged at the gate before stores receipt.`, 'NO_GATE_ARRIVAL', { po: d.po_number });
    const { physical_qty: phys, damaged_qty: dmg, rejected_qty: rej } = p;
    const bad = (m) => new AppError(422, m, 'INVALID_QTY', { po: d.po_number });
    if ([phys, dmg, rej].some((n) => !Number.isFinite(n) || n < 0)) throw bad('Quantities cannot be negative');
    if (dmg + rej > phys) throw bad(`Damaged (${dmg}) + rejected (${rej}) cannot exceed the physical quantity (${phys})`);
    if (phys > d.quantity) throw bad(`Physical quantity ${phys} exceeds the dispatched quantity ${d.quantity}. Raise the overage as a discrepancy instead.`);
    const accepted = Math.round((phys - dmg - rej) * 10000) / 10000;
    const prevPoStatus = db.prepare('SELECT status FROM purchase_orders WHERE id=?').get(d.po_id).status;
    const item = db.prepare('SELECT * FROM purchase_order_items WHERE po_id=?').get(d.po_id);
    const outstanding = Math.round((item.quantity - item.received_qty) * 10000) / 10000;
    if (accepted > outstanding) throw bad(`Accepted quantity ${accepted} exceeds the outstanding PO balance ${outstanding}`);
    const n = db.prepare('SELECT COUNT(*) c FROM receipts').get().c + 1;
    const txn = `RCT-${String(n).padStart(5, '0')}`;
    const rid = db.prepare(`INSERT INTO receipts (txn_id,po_id,dispatch_id,lot_number,material_id,expected_qty,physical_qty,damaged_qty,rejected_qty,accepted_qty,receiver_name,storage_location,remarks,received_at,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(txn, d.po_id, d.id, d.lot_number, item.material_id, d.quantity, phys, dmg, rej, accepted, p.receiver_name, p.storage_location, p.remarks || null, ts, user.id).lastInsertRowid;
    const mat = db.prepare('SELECT stock FROM materials WHERE id=?').get(item.material_id);
    if (accepted > 0) {
      const updated = Math.round((mat.stock + accepted) * 10000) / 10000;
      db.prepare('UPDATE materials SET stock=?, updated_at=? WHERE id=?').run(updated, ts, item.material_id);
      const ln = db.prepare('SELECT COUNT(*) c FROM stock_ledger').get().c + 1;
      db.prepare(`INSERT INTO stock_ledger (txn_id,material_id,po_id,receipt_id,previous_stock,quantity,updated_stock,type,created_at,performed_by)
        VALUES (?,?,?,?,?,?,?, 'GOODS_RECEIPT',?,?)`).run(`STK-${String(ln).padStart(5, '0')}`, item.material_id, d.po_id, rid, mat.stock, accepted, updated, ts, user.id);
    }
    db.prepare('UPDATE purchase_order_items SET received_qty=received_qty+? WHERE id=?').run(accepted, item.id);
    db.prepare("UPDATE dispatches SET status='Received', updated_at=? WHERE id=?").run(ts, d.id);
    const newTotal = item.received_qty + accepted;
    const newStatus = newTotal >= item.quantity ? 'Fully Received' : newTotal > 0 ? 'Partially Received' : prevPoStatus;
    db.prepare('UPDATE purchase_orders SET status=?, updated_at=? WHERE id=?').run(newStatus, ts, d.po_id);
    audit(user, 'RECEIPT_CONFIRMED', { po: d.po_number, material: d.part_number, prev: { stock: mat.stock, po_status: prevPoStatus }, next: { stock: mat.stock + accepted, accepted, damaged: dmg, rejected: rej, po_status: newStatus, receipt: txn } }, ts);
    notify({ type: 'RECEIPT_ACCEPTED', message: `${txn}: ${accepted} ${d.uom} of ${d.material_name} accepted for ${d.po_number} (physical ${phys}, damaged ${dmg}, rejected ${rej}). PO is ${newStatus}.`, po: d.po_number, severity: 'success', ts });
    if (accepted > 0) notify({ type: 'STOCK_UPDATED', message: `Stock of ${d.material_name} increased by ${accepted} to ${mat.stock + accepted} ${d.uom}`, po: d.po_number, severity: 'success', ts });
    return { receipt: db.prepare('SELECT * FROM receipts WHERE id=?').get(rid), stock_after: mat.stock + accepted, po_status: newStatus, outstanding_after: outstanding - accepted };
  })();
}

function confirmReceipt(user, p, ts = iso()) {
  let result;
  try { result = confirmReceiptTx(user, p, ts); }
  catch (e) {
    if (e instanceof AppError && ['DUPLICATE_RECEIPT', 'INVALID_QTY', 'NO_GATE_ARRIVAL'].includes(e.code)) {
      const sev = e.code === 'NO_GATE_ARRIVAL' ? 'warning' : 'critical';
      const type = { DUPLICATE_RECEIPT: 'DUPLICATE_RECEIPT_ATTEMPT', INVALID_QTY: 'INVALID_RECEIPT_QTY', NO_GATE_ARRIVAL: 'RECEIPT_WITHOUT_GATE' }[e.code];
      notify({ type, category: 'alert', message: e.message, severity: sev, po: e.details?.po, roles: ['supply_chain_manager', 'gate_stores_staff'], ts });
      audit(user, `${type}_REJECTED`, { po: e.details?.po, next: { reason: e.message } }, ts);
      broadcast('alerts');
    }
    throw e;
  }
  production.refreshReadiness(ts);
  broadcast('receipt'); broadcast('stock'); broadcast('po'); broadcast('dispatch'); broadcast('alerts');
  return result;
}

module.exports = { listPOs, getPO, createPO, updatePO, listDispatches, createDispatch, listGate, recordGate, listReceipts, confirmReceipt };
