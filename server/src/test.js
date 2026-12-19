// End-to-end workflow test. Uses a temporary database so demo data is untouched.
const path = require('path'); const os = require('os'); const fs = require('fs');
process.env.DB_PATH = path.join(os.tmpdir(), `inboundflow-test-${Date.now()}.db`);
process.env.PORT = '5055';
const http = require('http');
const app = require('./app');
require('./database/seed').run();
const server = http.createServer(app);
const base = 'http://localhost:5055/api';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const call = async (method, url, token, body) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
};
const login = async (e) => (await call('POST', '/auth/login', null, { email: `${e}@inboundflow.demo`, password: 'Demo@123' })).j.token;

server.listen(5055, async () => {
  try {
    ok((await call('POST', '/auth/login', null, { email: 'manager@inboundflow.demo', password: 'wrong' })).s === 401, 'invalid login rejected (401)');
    ok((await call('GET', '/purchase-orders')).s === 401, 'unauthenticated API access rejected (401)');
    const mgr = await login('manager'), gate = await login('gate'), sup = await login('production');
    ok((await call('POST', '/purchase-orders', gate, {})).s === 403, 'gate staff cannot create PO (403)');
    ok((await call('POST', '/purchase-orders', mgr, { supplier_name: 'X' })).s === 400, 'missing PO fields rejected (400)');
    ok((await call('POST', '/purchase-orders', mgr, { supplier_name: 'Apex Steel Works', material_name: 'Test Alloy', part_number: 'MAT-TST-1', quantity: -5, uom: 'kg', destination_store: 'Main Store', expected_delivery: '2027-01-10' })).s === 400, 'negative PO quantity rejected');
    const po = await call('POST', '/purchase-orders', mgr, { supplier_name: 'Apex Steel Works', material_name: 'Test Alloy', part_number: 'MAT-TST-1', quantity: 100, uom: 'kg', destination_store: 'Main Store', expected_delivery: '2027-01-10' });
    ok(po.s === 201 && po.j.status === 'Created', `PO created for 100 units (${po.j.po_number})`);
    const now = new Date(); const later = new Date(now.getTime() + 36e5 * 5);
    const dsp = await call('POST', '/dispatches', mgr, { po_id: po.j.id, carrier: 'TestFreight', vehicle_number: 'TN01TE0001', lot_number: 'LOT-TEST-1', quantity: 100, dispatched_at: now.toISOString(), expected_arrival: later.toISOString() });
    ok(dsp.s === 201, 'dispatch created');
    ok((await call('POST', '/dispatches', mgr, { po_id: po.j.id, carrier: 'T', vehicle_number: 'X', lot_number: 'LOT-2', quantity: 1, dispatched_at: now.toISOString(), expected_arrival: later.toISOString() })).s === 422, 'over-dispatch beyond balance rejected');
    const stock = async () => (await call('GET', '/inventory', gate)).j.find((m) => m.part_number === 'MAT-TST-1').stock;
    const rcpt = { dispatch_id: dsp.j.id, physical_qty: 95, damaged_qty: 0, rejected_qty: 0, receiver_name: 'Karthik Raja', storage_location: 'Rack T-1' };
    ok((await call('POST', '/receipts', gate, rcpt)).s === 422, 'receipt without gate arrival rejected');
    const ga = await call('POST', '/gate-arrivals', gate, { dispatch_id: dsp.j.id, vehicle_number: 'TN01TE0001', arrived_at: now.toISOString(), dock_number: 'Dock 4', carrier: 'TestFreight' });
    ok(ga.s === 201, 'gate arrival recorded');
    ok(await stock() === 0, 'stock unchanged (0) after gate arrival');
    ok((await call('POST', '/receipts', gate, { ...rcpt, physical_qty: -1 })).s === 422, 'negative receipt quantity rejected');
    ok((await call('POST', '/receipts', gate, { ...rcpt, physical_qty: 150 })).s === 422, 'physical > dispatched rejected');
    const rc = await call('POST', '/receipts', gate, rcpt);
    ok(rc.s === 201 && rc.j.receipt.accepted_qty === 95 && rc.j.outstanding_after === 5, `receipt accepted 95, PO outstanding 5 (${rc.j.receipt?.txn_id})`);
    ok(await stock() === 95, 'stock increased by exactly 95');
    const dup = await call('POST', '/receipts', gate, rcpt);
    ok(dup.s === 409, 'duplicate receipt rejected (409)');
    ok(await stock() === 95, 'stock still 95 after duplicate attempt');
    const led = (await call('GET', '/inventory/ledger?po=' + po.j.po_number, gate)).j;
    ok(led.length === 1 && led[0].previous_stock === 0 && led[0].updated_stock === 95, 'exactly one ledger entry (0 → 95)');
    const m = (await call('GET', '/materials', sup)).j.find((x) => x.part_number === 'MAT-TST-1');
    const p1 = await call('POST', '/production', sup, { order_number: 'PRD-T1', product_name: 'Test A', planned_qty: 10, scheduled_for: '2027-01-15', materials: [{ material_id: m.id, required_qty: 90 }] });
    ok(p1.s === 201 && p1.j.status === 'READY', 'production needing 90 is READY');
    const p2 = await call('POST', '/production', sup, { order_number: 'PRD-T2', product_name: 'Test B', planned_qty: 10, scheduled_for: '2027-01-16', materials: [{ material_id: m.id, required_qty: 120 }] });
    ok(p2.s === 201 && p2.j.status === 'NOT READY' && p2.j.materials[0].shortage_qty === 25, 'production needing 120 is NOT READY (shortage 25)');
    ok((await call('POST', '/production', gate, {})).s === 403, 'gate staff cannot create production orders');
    const alerts = (await call('GET', '/alerts', mgr)).j;
    ok(alerts.some((a) => a.type === 'DUPLICATE_RECEIPT_ATTEMPT'), 'duplicate attempt raised an alert');
    ok((await call('GET', '/audit-logs', gate)).s === 403 && (await call('GET', '/audit-logs', mgr)).s === 200, 'audit log restricted by role');
    const csvRes = await fetch(base + '/analytics/reports?type=receipts&format=csv', { headers: { Authorization: `Bearer ${mgr}` } });
    ok(csvRes.status === 200 && (await csvRes.text()).includes('RCT-'), 'CSV export works');
    const db = require('./database/db');
    let blocked = false; try { db.prepare('DELETE FROM audit_logs').run(); } catch { blocked = true; }
    ok(blocked, 'audit log cannot be deleted (DB trigger)');
    ok((await call('GET', '/analytics/dashboard', mgr)).j.stats.total_pos === 11, 'dashboard reads real DB data');
  } catch (e) { console.error(e); fail++; }
  console.log(`\n${pass} passed, ${fail} failed`);
  server.close();
  try { require('./database/db').close(); } catch {}
  for (const s of ['', '-wal', '-shm']) {
    try { fs.rmSync(process.env.DB_PATH + s, { force: true }); } catch {}
  }
  process.exit(fail ? 1 : 0);
});
