const jwt = require('jsonwebtoken');
const db = require('../database/db');
const { AppError } = require('../utils/errors');
const SECRET = () => process.env.JWT_SECRET || 'inboundflow-demo-secret';

const sign = (u) => jwt.sign({ id: u.id, role: u.role }, SECRET(), { expiresIn: '8h' });
const verify = (t) => jwt.verify(t, SECRET());

function authenticate(req, _res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return next(new AppError(401, 'Authentication required', 'NO_TOKEN'));
  try {
    const p = verify(token);
    const user = db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(p.id);
    if (!user) throw new Error('missing user');
    req.user = user;
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired token', 'BAD_TOKEN'));
  }
}
const authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(new AppError(403, `Role '${req.user.role}' is not permitted to perform this action`, 'FORBIDDEN'));

module.exports = { sign, verify, authenticate, authorize };
