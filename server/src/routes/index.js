const router = require('express').Router();
const H = require('../controllers');
const { authenticate, authorize } = require('../middleware/auth');
const { wrap } = require('../utils/errors');

const SCM = 'supply_chain_manager', GATE = 'gate_stores_staff', PROD = 'production_supervisor', LEAD = 'plant_leader';
const w = (fn) => wrap(fn);

router.post('/auth/login', w(H.login));
router.use(authenticate);
router.get('/auth/me', w(H.me));

router.get('/purchase-orders', w(H.listPO));
router.post('/purchase-orders', authorize(SCM), w(H.createPO));
router.get('/purchase-orders/:id', w(H.getPO));
router.put('/purchase-orders/:id', authorize(SCM), w(H.updatePO));

router.get('/dispatches', w(H.listDispatch));
router.post('/dispatches', authorize(SCM), w(H.createDispatch));
router.get('/gate-arrivals', w(H.listGate));
router.post('/gate-arrivals', authorize(GATE), w(H.createGate));
router.get('/receipts', w(H.listReceipts));
router.post('/receipts', authorize(GATE), w(H.createReceipt));

router.get('/inventory', w(H.inventory));
router.get('/inventory/ledger', w(H.ledger));
router.get('/materials', w(H.materials));
router.get('/suppliers', w(H.suppliers));

router.get('/production', w(H.listProduction));
router.post('/production', authorize(PROD), w(H.createProduction));
router.get('/production/readiness', w(H.readiness));

router.get('/notifications', w(H.notifications));
router.put('/notifications/:id/read', w(H.markRead));
router.get('/alerts', w(H.alerts));
router.put('/alerts/:id/resolve', w(H.resolveAlert));

router.get('/analytics/dashboard', w(H.dashboard));
router.get('/analytics/reports', authorize(SCM, LEAD, PROD), w(H.reports));
router.get('/audit-logs', authorize(SCM, LEAD), w(H.audit));
router.get('/users', authorize(LEAD), w(H.users));

module.exports = router;
