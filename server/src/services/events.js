const db = require('../database/db');
const { iso } = require('../utils/helpers');
const ALL = ['supply_chain_manager', 'gate_stores_staff', 'production_supervisor', 'plant_leader'];
let io = null;
const setIO = (x) => { io = x; };

function audit(user, action, { po, material, prev, next } = {}, ts) {
  db.prepare(`INSERT INTO audit_logs (user_id,user_role,user_name,action,related_po,related_material,previous_state,new_state,created_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(user?.id ?? null, user?.role ?? 'system', user?.name ?? 'System', action, po || null, material || null,
    prev == null ? null : JSON.stringify(prev), next == null ? null : JSON.stringify(next), ts || iso());
}

// roles: array of roles that can see it. Plant leader always sees everything.
function notify({ type, message, severity = 'info', roles = ALL, po = null, category = 'event', alertKey = null, ts }) {
  const r = Array.from(new Set([...roles, 'plant_leader']));
  const created = ts || iso();
  const info = db.prepare(`INSERT INTO notifications (category,type,message,severity,roles,related_po,alert_key,created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(category, type, message, severity, r.join(','), po, alertKey, created);
  const row = db.prepare('SELECT * FROM notifications WHERE id=?').get(info.lastInsertRowid);
  setImmediate(() => { if (io) r.forEach((role) => io.to(`role:${role}`).emit('notification', row)); });
  return row;
}
const broadcast = (scope) => setImmediate(() => { if (io) io.emit('refresh', { scope }); });

module.exports = { ALL, setIO, audit, notify, broadcast };
