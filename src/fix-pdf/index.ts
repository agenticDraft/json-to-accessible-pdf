import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import fix718 from './rules/7.18.5-2.js';
import fix71 from './rules/7.1-8.js';
import type { FixRule, PdfMeta } from './types.js';

// Static list, sorted by first rule id. Add a file in rules/ and register it here.
const RULES: FixRule[] = [fix71, fix718];

export async function fixPdf(
  inPath: string,
  outPath: string,
  meta: PdfMeta,
  reportPath = 'dist/reports/fixes.json',
): Promise<{ applied: string[] }> {
  const doc = await PDFDocument.load(await readFile(inPath), { updateMetadata: false });
  for (const r of RULES) r.apply(doc, meta);
  // Object streams off: keeps the file easy to inspect and diff against the raw PDF.
  await writeFile(outPath, await doc.save({ useObjectStreams: false }));
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(
    reportPath,
    JSON.stringify(RULES.map((r) => ({ rules: r.rules, summary: r.summary })), null, 2),
  );
  return { applied: RULES.flatMap((r) => r.rules) };
}
