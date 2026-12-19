const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || path.join(__dirname, '../../data/inboundflow.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

// Open SQLite via better-sqlite3 when available for this Node ABI;
// fall back transparently to Node's built-in node:sqlite (Node 22.5+/24+/25+).
function createSqliteAdapter(file) {
  try {
    const BetterSqlite3 = require('better-sqlite3');
    return new BetterSqlite3(file);
  } catch (err) {
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(file);
    let depth = 0;

    const cleanArg = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
    const normalizeArgs = (args) => {
      if (args.length === 1 && Array.isArray(args[0])) return args[0].map(cleanArg);
      return args.map(cleanArg);
    };
    const toPlain = (row) => (row ? { ...row } : undefined);

    const adapter = {
      exec: (sql) => raw.exec(sql),
      pragma: (stmt) => raw.exec(`PRAGMA ${stmt}`),
      close: () => raw.close(),
      prepare: (sql) => {
        const stmt = raw.prepare(sql);
        return {
          get: (...args) => toPlain(stmt.get(...normalizeArgs(args))),
          all: (...args) => stmt.all(...normalizeArgs(args)).map((r) => ({ ...r })),
          run: (...args) => {
            const res = stmt.run(...normalizeArgs(args));
            return { changes: Number(res.changes), lastInsertRowid: Number(res.lastInsertRowid) };
          },
        };
      },
      transaction: (fn) => (...args) => {
        const isRoot = depth === 0;
        const sp = `sp_${depth}`;
        depth++;
        raw.exec(isRoot ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
        try {
          const out = fn(...args);
          raw.exec(isRoot ? 'COMMIT' : `RELEASE SAVEPOINT ${sp}`);
          return out;
        } catch (e) {
          try {
            raw.exec(isRoot ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}`);
          } catch (_) {
            // Connection may already have rolled back on fatal abort.
          }
          throw e;
        } finally {
          depth--;
        }
      },
    };
    console.log(`SQLite running via built-in node:sqlite (fallback from better-sqlite3: ${err.code || err.message})`);
    return adapter;
  }
}

const db = createSqliteAdapter(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('supply_chain_manager','gate_stores_staff','production_supervisor','plant_leader')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  contact TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  part_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  uom TEXT NOT NULL,
  stock REAL NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_number TEXT NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  destination_store TEXT NOT NULL,
  expected_delivery TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Created' CHECK (status IN ('Created','Dispatched','Partially Received','Fully Received','Completed','Cancelled')),
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS purchase_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES materials(id),
  quantity REAL NOT NULL CHECK (quantity > 0),
  received_qty REAL NOT NULL DEFAULT 0 CHECK (received_qty >= 0 AND received_qty <= quantity),
  UNIQUE (po_id, material_id)
);
CREATE TABLE IF NOT EXISTS dispatches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dispatch_number TEXT NOT NULL UNIQUE,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
  carrier TEXT NOT NULL,
  vehicle_number TEXT NOT NULL,
  lot_number TEXT NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  dispatched_at TEXT NOT NULL,
  expected_arrival TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Transit' CHECK (status IN ('In Transit','Awaiting Stores Receipt','Received')),
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (po_id, lot_number)
);
CREATE TABLE IF NOT EXISTS gate_arrivals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dispatch_id INTEGER NOT NULL UNIQUE REFERENCES dispatches(id),
  vehicle_number TEXT NOT NULL,
  arrived_at TEXT NOT NULL,
  dock_number TEXT NOT NULL,
  carrier TEXT NOT NULL,
  remarks TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  txn_id TEXT NOT NULL UNIQUE,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
  dispatch_id INTEGER NOT NULL UNIQUE REFERENCES dispatches(id),
  lot_number TEXT NOT NULL,
  material_id INTEGER NOT NULL REFERENCES materials(id),
  expected_qty REAL NOT NULL,
  physical_qty REAL NOT NULL CHECK (physical_qty >= 0),
  damaged_qty REAL NOT NULL CHECK (damaged_qty >= 0),
  rejected_qty REAL NOT NULL CHECK (rejected_qty >= 0),
  accepted_qty REAL NOT NULL CHECK (accepted_qty >= 0),
  receiver_name TEXT NOT NULL,
  storage_location TEXT NOT NULL,
  remarks TEXT,
  received_at TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  UNIQUE (po_id, lot_number),
  CHECK (accepted_qty = physical_qty - damaged_qty - rejected_qty)
);
CREATE TABLE IF NOT EXISTS stock_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  txn_id TEXT NOT NULL UNIQUE,
  material_id INTEGER NOT NULL REFERENCES materials(id),
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
  receipt_id INTEGER NOT NULL UNIQUE REFERENCES receipts(id),
  previous_stock REAL NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  updated_stock REAL NOT NULL,
  type TEXT NOT NULL DEFAULT 'GOODS_RECEIPT',
  created_at TEXT NOT NULL,
  performed_by INTEGER NOT NULL REFERENCES users(id),
  CHECK (updated_stock = previous_stock + quantity)
);
CREATE TABLE IF NOT EXISTS production_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,
  product_name TEXT NOT NULL,
  planned_qty REAL NOT NULL CHECK (planned_qty > 0),
  scheduled_for TEXT NOT NULL,
  last_status TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS production_materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES materials(id),
  required_qty REAL NOT NULL CHECK (required_qty > 0),
  UNIQUE (production_order_id, material_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT 'event' CHECK (category IN ('event','alert')),
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info','success','warning','critical')),
  roles TEXT NOT NULL,
  related_po TEXT,
  alert_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  user_role TEXT,
  user_name TEXT,
  action TEXT NOT NULL,
  related_po TEXT,
  related_material TEXT,
  previous_state TEXT,
  new_state TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_disp_po ON dispatches(po_id);
CREATE INDEX IF NOT EXISTS idx_receipts_po ON receipts(po_id);
CREATE INDEX IF NOT EXISTS idx_ledger_mat ON stock_ledger(material_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notif_cat ON notifications(category, status);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(created_at);

CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT, 'audit_logs is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT, 'audit_logs is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON stock_ledger BEGIN SELECT RAISE(ABORT, 'stock_ledger is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON stock_ledger BEGIN SELECT RAISE(ABORT, 'stock_ledger is append-only'); END;
CREATE TRIGGER IF NOT EXISTS receipts_no_update BEFORE UPDATE ON receipts BEGIN SELECT RAISE(ABORT, 'receipts are immutable'); END;
CREATE TRIGGER IF NOT EXISTS receipts_no_delete BEFORE DELETE ON receipts BEGIN SELECT RAISE(ABORT, 'receipts are immutable'); END;
`);

module.exports = db;
