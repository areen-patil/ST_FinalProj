// Runs once before the suite: clears the page-flow log of the previous run.
import fs from 'node:fs';
import path from 'node:path';

export default function globalSetup() {
  fs.rmSync(path.resolve('results', 'flow'), { recursive: true, force: true });
}
