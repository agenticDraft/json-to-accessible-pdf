import { cp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderResume } from './template.js';
import { loadResume } from './validate.js';
import type { Resume } from './types.js';

export async function buildHtml(opts: {
  dataPath: string;
  outDir: string;
}): Promise<{ htmlPath: string; resume: Resume }> {
  // Validation happens first: invalid content must not leave any output behind.
  const resume = await loadResume(opts.dataPath);
  await mkdir(opts.outDir, { recursive: true });
  await cp('src/styles.css', join(opts.outDir, 'styles.css'));
  await cp('assets/fonts', join(opts.outDir, 'fonts'), { recursive: true });
  const htmlPath = join(opts.outDir, 'index.html');
  await writeFile(htmlPath, renderResume(resume, { cssHref: 'styles.css' }));
  return { htmlPath, resume };
}
