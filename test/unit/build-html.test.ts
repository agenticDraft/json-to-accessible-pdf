import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildHtml } from '../../src/build-html.js';
import { ResumeValidationError } from '../../src/validate.js';

const exists = (p: string) => access(p).then(() => true, () => false);

describe('buildHtml', () => {
  it('writes index.html, styles.css and the fonts', async () => {
    const out = await mkdtemp(join(tmpdir(), 'bh-'));
    const { htmlPath } = await buildHtml({ dataPath: 'data/resume.json', outDir: out });
    expect(htmlPath).toBe(join(out, 'index.html'));
    expect(await exists(join(out, 'styles.css'))).toBe(true);
    expect(await exists(join(out, 'fonts/source-sans-3-latin-400-normal.woff2'))).toBe(true);
  });

  it('fails on invalid data and writes nothing', async () => {
    const out = await mkdtemp(join(tmpdir(), 'bh-'));
    const bad = JSON.parse(await readFile('data/resume.json', 'utf8'));
    bad.positions[0].start = 'x';
    const badPath = join(out, 'bad.json');
    await writeFile(badPath, JSON.stringify(bad));
    const target = join(out, 'dist');
    await expect(buildHtml({ dataPath: badPath, outDir: target })).rejects.toBeInstanceOf(
      ResumeValidationError,
    );
    expect(await exists(join(target, 'index.html'))).toBe(false);
  });

  it('print CSS keeps entries together', async () => {
    const css = await readFile('src/styles.css', 'utf8');
    expect(css).toContain('break-inside: avoid');
    expect(css).toContain('@page');
  });
});
