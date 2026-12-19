// Synthetic demo data. All stock comes from real receipts so ledger, receipts and stock always agree.
const fs = require('fs');
const path = require('path');
if (require.main === module) {
  require('dotenv').config();
  const f = process.env.DB_PATH || path.join(__dirname, '../../data/inboundflow.db');
  for (const s of ['', '-wal', '-shm']) if (fs.existsSync(f + s)) fs.unlinkSync(f + s);
}

function run() {
  const bcrypt = require('bcryptjs');
  const db = require('./db');
  const inbound = require('../services/inbound');
  const production = require('../services/production');
  const hash = bcrypt.hashSync('Demo@123', 10);
  const U = {};
  [['Meera Iyer', 'manager@inboundflow.demo', 'supply_chain_manager'], ['Karthik Raja', 'gate@inboundflow.demo', 'gate_stores_staff'],
    ['Divya Nair', 'production@inboundflow.demo', 'production_supervisor'], ['Arun Prakash', 'leader@inboundflow.demo', 'plant_leader'],
    ['Suresh Babu', 'gate2@inboundflow.demo', 'gate_stores_staff']].forEach(([name, email, role]) => {
    const id = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)').run(name, email, hash, role).lastInsertRowid;
    U[email.split('@')[0]] = { id, name, role };
  });
  ['Apex Steel Works', 'Bharat Fasteners Pvt Ltd', 'Coromandel Polymers', 'Delta Electricals', 'Everest Packaging'].forEach((n) =>
    db.prepare('INSERT INTO suppliers (name,contact) VALUES (?,?)').run(n, `sales@${n.split(' ')[0].toLowerCase()}.example`));

  const now = Date.now();
  const at = (days, hours = 0) => new Date(now - days * 864e5 - hours * 36e5).toISOString();
  const date = (days) => at(days).slice(0, 10);
  const { manager, gate, gate2, production: sup } = U;

  const PO = (supplier, name, part, qty, uom, store, deliveryDays, createdDays) =>
    inbound.createPO(manager, { supplier_name: supplier, material_name: name, part_number: part, quantity: qty, uom, destination_store: store, expected_delivery: date(deliveryDays), }, at(createdDays));
  const disp = (po, carrier, veh, lot, qty, dispDays, etaDays, etaHours = 0, ) =>
    inbound.createDispatch(manager, { po_id: po.id, carrier, vehicle_number: veh, lot_number: lot, quantity: qty, dispatched_at: at(dispDays), expected_arrival: at(etaDays, etaHours) }, at(dispDays));
  const arrive = (d, user, dock, arrDays, arrHours = 0, remarks) =>
    inbound.recordGate(user, { dispatch_id: d.id, vehicle_number: d.vehicle_number, arrived_at: at(arrDays, arrHours), dock_number: dock, carrier: d.carrier, remarks }, at(arrDays, arrHours));
  const receive = (d, user, phys, dmg, rej, loc, days, remarks) =>
    inbound.confirmReceipt(user, { dispatch_id: d.id, physical_qty: phys, damaged_qty: dmg, rejected_qty: rej, receiver_name: user.name, storage_location: loc, remarks }, at(days, -1));

  // PO1 steel: fully received
  let po = PO('Apex Steel Works', 'Steel Sheet 2mm', 'MAT-STL-002', 5000, 'kg', 'Main Store', 8, 14);
  let d = disp(po, 'BlueLine Logistics', 'TN09AB1234', 'LOT-STL-2201', 5000, 12, 9);
  arrive(d, gate, 'Dock 1', 9, 1, 'Seals intact'); receive(d, gate, 5000, 0, 0, 'Rack A-01', 9);
  // PO2 bolts: partial (damaged units)
  po = PO('Bharat Fasteners Pvt Ltd', 'Hex Bolt M8', 'MAT-BLT-008', 20000, 'pcs', 'Main Store', 6, 13);
  d = disp(po, 'Chola Freight', 'TN22CD5678', 'LOT-BLT-3310', 20000, 11, 8);
  arrive(d, gate2, 'Dock 2', 8, 0, 'Two cartons wet'); receive(d, gate2, 19800, 100, 0, 'Bin B-07', 7, '100 damaged in transit; 200 short-shipped');
  // PO3 copper: partial
  po = PO('Delta Electricals', 'Copper Wire 1.5mm', 'MAT-CPR-015', 3000, 'm', 'Electrical Store', 5, 12);
  d = disp(po, 'SpeedHaul', 'KA05EF9012', 'LOT-CPR-4410', 3000, 10, 6);
  arrive(d, gate, 'Dock 1', 6, 2); receive(d, gate, 2950, 0, 0, 'Spool Rack E-02', 5, '50 m short on one spool');
  // PO4 ABS: at gate awaiting receipt
  po = PO('Coromandel Polymers', 'ABS Granules', 'MAT-ABS-100', 2000, 'kg', 'Main Store', -2, 6);
  d = disp(po, 'BlueLine Logistics', 'TN11GH3456', 'LOT-ABS-5120', 2000, 3, 0, 3);
  arrive(d, gate2, 'Dock 3', 0, 6, 'Awaiting stores team');
  // PO5 gaskets: in transit, on time
  po = PO('Coromandel Polymers', 'Rubber Gasket', 'MAT-GSK-021', 8000, 'pcs', 'Main Store', -3, 4);
  disp(po, 'Chola Freight', 'TN33IJ7890', 'LOT-GSK-6001', 8000, 1, -1);
  // PO6 PCB: in transit, delayed
  po = PO('Delta Electricals', 'PCB Control Board', 'MAT-PCB-310', 1500, 'pcs', 'Electrical Store', 1, 7);
  disp(po, 'SpeedHaul', 'KA01KL2468', 'LOT-PCB-7002', 1500, 5, 2);
  // PO7 bracket: created only
  PO('Apex Steel Works', 'Aluminium Bracket', 'MAT-ALB-044', 6000, 'pcs', 'Main Store', -7, 2);
  // PO8 boxes: created, overdue
  PO('Everest Packaging', 'Corrugated Box', 'MAT-BOX-500', 10000, 'pcs', 'Packing Store', 3, 10);
  // PO9 harness: fully received then completed
  po = PO('Delta Electricals', 'Wiring Harness', 'MAT-WRH-077', 1200, 'pcs', 'Electrical Store', 4, 11);
  d = disp(po, 'SpeedHaul', 'KA05MN1357', 'LOT-WRH-8101', 1200, 9, 5);
  arrive(d, gate, 'Dock 2', 5, 3); receive(d, gate, 1200, 0, 0, 'Rack E-09', 5);
  inbound.updatePO(manager, po.id, { status: 'Completed' }, at(4));
  // PO10 oil: cancelled
  po = PO('Everest Packaging', 'Lubricant Oil', 'MAT-OIL-010', 500, 'L', 'Maintenance Store', -5, 3);
  inbound.updatePO(manager, po.id, { status: 'Cancelled' }, at(2));

  const mid = (part) => db.prepare('SELECT id FROM materials WHERE part_number=?').get(part).id;
  const prod = (num, name, qty, days, mats) => production.createProduction(sup, { order_number: num, product_name: name, planned_qty: qty, scheduled_for: date(-days),
    materials: mats.map(([p, q]) => ({ material_id: mid(p), required_qty: q })) }, at(1));
  prod('PRD-1001', 'Control Panel Assembly', 100, 2, [['MAT-STL-002', 2000], ['MAT-BLT-008', 4000], ['MAT-WRH-077', 800]]);
  prod('PRD-1002', 'Motor Housing Unit', 500, 4, [['MAT-STL-002', 4000], ['MAT-ALB-044', 1000], ['MAT-GSK-021', 1000]]);
  prod('PRD-1003', 'Cable Assembly Line', 250, 6, [['MAT-CPR-015', 3500], ['MAT-ABS-100', 500]]);
  production.scanAlerts();
  console.log('Seed complete.');
}
module.exports = { run };
if (require.main === module) run();
