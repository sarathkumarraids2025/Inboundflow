const iso = () => new Date().toISOString();
const ROLES = ['supply_chain_manager', 'gate_stores_staff', 'production_supervisor', 'plant_leader'];
const csv = (rows) => {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
};
module.exports = { iso, ROLES, csv };
