import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gate, type KnownFailure } from './gate.js';
import { parseVeraReport, type VeraResult } from './report.js';

const DIST = resolve('dist');
const exists = (p: string) => access(p).then(() => true, () => false);

// veraPDF's exit code is not documented; pass/fail is read from the report (isCompliant, failed rules).
function vera(pdf: string, format: 'xml' | 'html'): string {
  const r = spawnSync(
    'docker',
    ['run', '--rm', '-v', `${DIST}:/data`, 'verapdf/cli', '-f', 'ua1', '--format', format, `/data/${pdf}`],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (r.error) throw r.error;
  if (!r.stdout.trim()) throw new Error(`veraPDF produced no ${format} report for ${pdf}: ${r.stderr}`);
  return r.stdout;
}

async function check(kind: 'raw' | 'fixed', pdf: string): Promise<VeraResult | null> {
  if (!(await exists(`${DIST}/${pdf}`))) return null;
  await mkdir(`${DIST}/reports`, { recursive: true });
  const xml = vera(pdf, 'xml');
  await writeFile(`${DIST}/reports/verapdf-${kind}.xml`, xml);
  await writeFile(`${DIST}/reports/verapdf-${kind}.html`, vera(pdf, 'html'));
  return parseVeraReport(xml);
}

function show(label: string, r: VeraResult | null) {
  if (!r) return console.log(`${label}: not built`);
  console.log(`${label}: ${r.compliant ? 'COMPLIANT' : 'NOT compliant'} (PDF/UA-1), ${r.failedRules.length} failed rule(s)`);
  for (const f of r.failedRules) console.log(`  - ${f.id} (${f.failedChecks}×) ${f.description.slice(0, 110)}`);
}

const known: KnownFailure[] = JSON.parse(await readFile('verapdf/known-failures.json', 'utf8'));
const raw = await check('raw', 'resume.raw.pdf');
const fixed = await check('fixed', 'resume.pdf');
if (!raw) throw new Error('dist/resume.raw.pdf is missing: run `npm run build` first');
show('raw  (Chromium as printed)', raw);
show('fixed (after pdf-lib fixes)', fixed);

const gated = fixed ?? raw;
if (!fixed) console.warn('WARNING: dist/resume.pdf missing, gating on the raw PDF instead');
const g = gate(gated, known);
await writeFile(
  `${DIST}/reports/verapdf-summary.json`,
  JSON.stringify({ raw, fixed, gatedOn: fixed ? 'fixed' : 'raw', gate: g, known }, null, 2),
);
for (const id of g.resolved) console.warn(`NOTE: known failure ${id} now passes; remove it from verapdf/known-failures.json`);
if (!g.ok) {
  console.error(`GATE FAILED: new failing rule(s): ${g.newFailures.join(', ')}`);
  process.exit(1);
}
console.log('gate ok');
