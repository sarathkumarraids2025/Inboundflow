require('dotenv').config();
const express = require('express');
const cors = require('cors');
const routes = require('./routes');
const { AppError } = require('./utils/errors');

const app = express();
app.use(cors({ origin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(','), credentials: true }));
app.use(express.json({ limit: '200kb' }));
app.get('/api/health', (_q, r) => r.json({ status: 'ok', time: new Date().toISOString() }));
app.use('/api', routes);
app.use('/api', (_q, _r, next) => next(new AppError(404, 'Endpoint not found', 'NOT_FOUND')));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body', code: 'VALIDATION' });
  if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: `Database constraint violated: ${err.message}`, code: 'CONSTRAINT' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error', code: 'INTERNAL' });
});
module.exports = app;
