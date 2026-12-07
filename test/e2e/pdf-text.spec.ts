import { test, expect } from '@playwright/test';
import { access, readFile } from 'node:fs/promises';
import { extractPdfText } from '../../src/pdf-text.js';
import { distPath } from './helpers.js';
import type { Resume } from '../../src/types.js';

const exists = (p: string) => access(p).then(() => true, () => false);

async function load() {
  const fixed = distPath('resume.pdf');
  const pdf = (await exists(fixed)) ? fixed : distPath('resume.raw.pdf');
  const resume: Resume = JSON.parse(await readFile('data/resume.json', 'utf8'));
  return { text: await extractPdfText(pdf), resume };
}

test('PDF contains the person name, a company, a bullet and the non-ASCII city', async () => {
  const { text, resume } = await load();
  const flat = text.replace(/\s+/g, ' ');
  expect(flat).toContain('Alex Example');
  expect(flat).toContain('Lumen Ledger GmbH');
  expect(flat).toContain(resume.positions[0].bullets[0]);
  expect(flat).toContain('Nordvik Fjære');
});

test('PDF contains every h2 section title', async () => {
  const { text } = await load();
  for (const h of ['Summary', 'Experience', 'Projects', 'Skills', 'Education', 'Languages']) {
    // Print CSS keeps the source case; uppercase comes from text-transform, which PDF text may reflect.
    expect(text.toLowerCase()).toContain(h.toLowerCase());
  }
});
