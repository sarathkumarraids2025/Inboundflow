const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../database/db');
const { AppError } = require('../utils/errors');
const { csv } = require('../utils/helpers');
const { sign } = require('../middleware/auth');
const inbound = require('../services/inbound');
const production = require('../services/production');
const analytics = require('../services/analytics');
const { broadcast } = require('../services/events');

const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (!r.success) throw new AppError(400, r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '), 'VALIDATION');
  return r.data;
};
const pos = (label) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).positive(`${label} must be greater than 0`).finite();
const text = (label, max = 120) => z.string({ required_error: `${label} is required` }).trim().min(1, `${label} is required`).max(max);
const dt = (label) => z.string({ required_error: `${label} is required` }).refine((v) => !Number.isNaN(Date.parse(v)), `${label} must be a valid date/time`);

const schemas = {
  login: z.object({ email: z.string().email('Valid email required'), password: z.string().min(1, 'Password required') }),
  po: z.object({ supplier_name: text('Supplier name'), material_name: text('Material name'), part_number: text('Part number', 40), quantity: pos('Quantity'),
    uom: z.enum(['pcs', 'kg', 'm', 'L', 'box', 'ton'], { errorMap: () => ({ message: 'Unit of measurement is invalid' }) }),
    destination_store: text('Destination store'), expected_delivery: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected delivery must be YYYY-MM-DD') }),
  poUpdate: z.object({ status: z.enum(['Cancelled', 'Completed']).optional(), expected_delivery: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), destination_store: text('Destination store').optional() }),
  dispatch: z.object({ po_id: z.coerce.number().int().positive('Purchase order is required'), carrier: text('Carrier'), vehicle_number: text('Vehicle number', 20), lot_number: text('Lot number', 40),
    quantity: pos('Dispatch quantity'), dispatched_at: dt('Dispatch date/time'), expected_arrival: dt('Expected arrival') }),
  gate: z.object({ dispatch_id: z.coerce.number().int().positive('Dispatch is required'), vehicle_number: text('Vehicle number', 20), arrived_at: dt('Arrival time'), dock_number: text('Dock number', 20), carrier: text('Carrier'), remarks: z.string().max(300).optional() }),
  receipt: z.object({ dispatch_id: z.coerce.number().int().positive('Dispatch is required'), physical_qty: z.coerce.number({ invalid_type_error: 'Physical quantity must be a number' }), damaged_qty: z.coerce.number().default(0), rejected_qty: z.coerce.number().default(0),
    receiver_name: text('Receiver name'), storage_location: text('Storage location'), remarks: z.string().max(300).optional() }),
  production: z.object({ order_number: text('Production order ID', 40), product_name: text('Product name'), planned_qty: pos('Planned quantity'), scheduled_for: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Schedule must be YYYY-MM-DD'),
    materials: z.array(z.object({ material_id: z.coerce.number().int().positive(), required_qty: pos('Required quantity') })).min(1, 'Add at least one required material') }),
};

const H = {
  login: (req, res) => {
    const { email, password } = parse(schemas.login, req.body);
    const u = db.prepare('SELECT * FROM users WHERE email=? COLLATE NOCASE').get(email);
    if (!u || !bcrypt.compareSync(password, u.password_hash)) throw new AppError(401, 'Invalid email or password', 'BAD_LOGIN');
    res.json({ token: sign(u), user: { id: u.id, name: u.name, email: u.email, role: u.role } });
  },
  me: (req, res) => res.json({ user: req.user }),
  listPO: (_q, res) => res.json(inbound.listPOs()),
  getPO: (req, res) => {
    const po = inbound.getPO(req.params.id);
    if (!po) throw new AppError(404, 'Purchase order not found', 'NOT_FOUND');
    res.json({ ...po, dispatches: db.prepare('SELECT * FROM dispatches WHERE po_id=? ORDER BY id').all(po.id), receipts: db.prepare('SELECT * FROM receipts WHERE po_id=? ORDER BY id').all(po.id) });
  },
  createPO: (req, res) => res.status(201).json(inbound.createPO(req.user, parse(schemas.po, req.body))),
  updatePO: (req, res) => res.json(inbound.updatePO(req.user, Number(req.params.id), parse(schemas.poUpdate, req.body))),
  listDispatch: (_q, res) => res.json(inbound.listDispatches()),
  createDispatch: (req, res) => res.status(201).json(inbound.createDispatch(req.user, parse(schemas.dispatch, req.body))),
  listGate: (_q, res) => res.json(inbound.listGate()),
  createGate: (req, res) => res.status(201).json(inbound.recordGate(req.user, parse(schemas.gate, req.body))),
  listReceipts: (_q, res) => res.json(inbound.listReceipts()),
  createReceipt: (req, res) => res.status(201).json(inbound.confirmReceipt(req.user, parse(schemas.receipt, req.body))),
  inventory: (_q, res) => res.json(db.prepare(`SELECT m.*, (SELECT COUNT(*) FROM stock_ledger l WHERE l.material_id=m.id) transactions,
    (SELECT COALESCE(SUM(i.quantity-i.received_qty),0) FROM purchase_order_items i JOIN purchase_orders p ON p.id=i.po_id WHERE i.material_id=m.id AND p.status IN ('Created','Dispatched','Partially Received')) on_order
    FROM materials m ORDER BY m.name`).all()),
  ledger: (req, res) => {
    const { material_id, po, from, to } = req.query;
    const w = [], a = [];
    if (material_id) { w.push('l.material_id=?'); a.push(material_id); }
    if (po) { w.push('p.po_number=?'); a.push(po); }
    if (from) { w.push('substr(l.created_at,1,10)>=?'); a.push(from); }
    if (to) { w.push('substr(l.created_at,1,10)<=?'); a.push(to); }
    res.json(db.prepare(`SELECT l.*, m.part_number, m.name AS material_name, m.uom, p.po_number, r.txn_id AS receipt_txn, u.name AS performed_by_name FROM stock_ledger l
      JOIN materials m ON m.id=l.material_id JOIN purchase_orders p ON p.id=l.po_id JOIN receipts r ON r.id=l.receipt_id JOIN users u ON u.id=l.performed_by
      ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY l.id DESC`).all(...a));
  },
  materials: (_q, res) => res.json(db.prepare('SELECT * FROM materials ORDER BY name').all()),
  suppliers: (_q, res) => res.json(db.prepare('SELECT * FROM suppliers ORDER BY name').all()),
  listProduction: (_q, res) => res.json(production.listReadiness()),
  createProduction: (req, res) => res.status(201).json(production.createProduction(req.user, parse(schemas.production, req.body))),
  readiness: (_q, res) => { production.refreshReadiness(); res.json(production.listReadiness()); },
  notifications: (req, res) => {
    const rows = db.prepare("SELECT * FROM notifications WHERE category='event' ORDER BY id DESC LIMIT 100").all().filter((n) => n.roles.split(',').includes(req.user.role));
    res.json(rows);
  },
  markRead: (req, res) => {
    const n = db.prepare('SELECT * FROM notifications WHERE id=?').get(req.params.id);
    if (!n || !n.roles.split(',').includes(req.user.role)) throw new AppError(404, 'Notification not found', 'NOT_FOUND');
    db.prepare('UPDATE notifications SET is_read=1 WHERE id=?').run(n.id);
    res.json({ ok: true });
  },
  alerts: (req, res) => {
    production.scanAlerts();
    res.json(db.prepare("SELECT * FROM notifications WHERE category='alert' ORDER BY status ASC, id DESC").all().filter((n) => n.roles.split(',').includes(req.user.role)));
  },
  resolveAlert: (req, res) => {
    const n = db.prepare("SELECT * FROM notifications WHERE id=? AND category='alert'").get(req.params.id);
    if (!n || !n.roles.split(',').includes(req.user.role)) throw new AppError(404, 'Alert not found', 'NOT_FOUND');
    db.prepare("UPDATE notifications SET status='resolved', resolved_at=?, resolved_by=? WHERE id=?").run(new Date().toISOString(), req.user.id, n.id);
    broadcast('alerts');
    res.json({ ok: true });
  },
  dashboard: (_q, res) => { production.scanAlerts(); res.json(analytics.dashboard()); },
  reports: (req, res) => {
    const type = req.query.type || 'purchase_orders';
    const rows = analytics.report(type);
    if (!rows) throw new AppError(400, `Unknown report type. Use one of: ${analytics.REPORT_TYPES.join(', ')}`, 'VALIDATION');
    if (req.query.format === 'csv') { res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', `attachment; filename="${type}.csv"`); return res.send(csv(rows)); }
    res.json({ type, rows });
  },
  audit: (_q, res) => res.json(db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 500').all()),
  users: (_q, res) => res.json(db.prepare('SELECT id,name,email,role,created_at FROM users ORDER BY id').all()),
};
module.exports = H;
