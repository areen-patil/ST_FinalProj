// Shared test fixture: identical to Playwright's `test`, plus page-flow recording.
// Every main-frame navigation is logged as a step { from, to, kind }:
//   kind 'direct' - caused by page.goto()/page.reload() in the test (an entry point, not a user transition)
//   kind 'ui'     - caused by the application itself (link click, form submit, redirect, route guard)
// The log is appended to results/flow/<project>.jsonl and analysed by scripts/flow-coverage.js.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export const FLOW_DIR = path.resolve('results', 'flow');

/** Start recording navigations of `page`. Returns the step list (filled while the test runs). */
export function trackPage(page) {
  const steps = [];
  let last = null;
  let direct = false;
  for (const fn of ['goto', 'reload']) {
    const orig = page[fn].bind(page);
    page[fn] = async (...args) => { direct = true; return orig(...args); };
  }
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return;
    let u;
    try { u = new URL(frame.url()); } catch { return; }
    if (!u.protocol.startsWith('http')) return;
    steps.push({ from: last, to: u.pathname, kind: direct ? 'direct' : 'ui' });
    last = u.pathname;
    direct = false;
  });
  return steps;
}

export function saveFlow(testInfo, steps, actor = 'main') {
  fs.mkdirSync(FLOW_DIR, { recursive: true });
  fs.appendFileSync(path.join(FLOW_DIR, `${testInfo.project.name}.jsonl`),
    JSON.stringify({ test: testInfo.title, actor, steps }) + '\n');
}

export const test = base.extend({
  page: async ({ page }, use, testInfo) => {
    const steps = trackPage(page);
    await use(page);
    saveFlow(testInfo, steps);
  },
});

export { expect };
