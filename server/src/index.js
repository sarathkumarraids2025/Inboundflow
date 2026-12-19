require('dotenv').config();
const http = require('http');
const app = require('./app');
const db = require('./database/db');
const initSockets = require('./sockets');
const production = require('./services/production');
const { broadcast } = require('./services/events');

const PORT = process.env.PORT || 5000;
if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
  console.log('Empty database detected, seeding demo data...');
  require('./database/seed').run();
}
const server = http.createServer(app);
initSockets(server, (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(','));
production.scanAlerts();
setInterval(() => { production.scanAlerts(); broadcast('alerts'); }, 60000);
server.listen(PORT, () => console.log(`InboundFlow API running on http://localhost:${PORT}`));
