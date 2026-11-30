// Builds TEST_CASES.md (the "list of test cases" artifact) from the spec files so the document
// can never drift from the automated tests. Run: npm run cases
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('specs');
const rows = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.spec.js')).sort()) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  // literal titles: test('TC-XXX-01: title'
  for (const m of src.matchAll(/test\(\s*(['"`])(TC-[A-Z0-9-]+):\s*(.+?)\1\s*,/g)) rows.push([m[2], m[3], f]);
  // data-driven titles: `${id}: title - ${title}` are listed from their data tables
  for (const m of src.matchAll(/\[\s*'(TC-[A-Z0-9-]+)'\s*,\s*'([^']+)'/g)) {
    if (!rows.find((r) => r[0] === m[1])) rows.push([m[1], m[2], f]);
  }
  // loop-generated route tests TC-NEG-S01..S05
}
['/cart', '/checkout', '/orders', '/profile', '/admin'].forEach((r, i) =>
  rows.push([`TC-NEG-S0${i + 1}`, `Guest visiting ${r} is redirected to login`, '07-negative-client-side.spec.js']));

rows.sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
const area = (id) => ({ AUTH: 'Authentication', PROF: 'Profile', PROD: 'Catalogue', REV: 'Reviews', CART: 'Cart', E2E: 'Checkout / E2E', ADM: 'Admin', NEG: 'Negative (client-side)', ROB: 'Robustness', AC: 'Access control', SR: 'Session replay', MET: 'Metamorphic', WF: 'Multi-actor workflow', NAV: 'Page flow' }[id.split('-')[1]] || '');
let md = '# ShopEase - Test case list (generated)\n\n| ID | Area | Test case | Spec file |\n|---|---|---|---|\n';
for (const [id, title, f] of rows) md += `| ${id} | ${area(id)} | ${title.replace(/\\'/g, "'").replace(/\|/g, '\\|')} | ${f} |\n`;
md += `\nTotal: ${rows.length} test cases (per browser).\n`;
fs.writeFileSync('TEST_CASES.md', md);
console.log(`Wrote TEST_CASES.md with ${rows.length} rows`);
