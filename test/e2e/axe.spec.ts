import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { distUrl } from './helpers.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const [name, size] of [
  ['desktop', { width: 1280, height: 900 }],
  ['mobile', { width: 375, height: 800 }],
] as const) {
  test(`page has no automatically detectable WCAG 2.2 AA violations (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(distUrl('index.html'));
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    await mkdir('dist/reports', { recursive: true });
    await writeFile(
      `dist/reports/axe-${name}.json`,
      JSON.stringify(
        {
          viewport: size,
          tags: TAGS,
          axeVersion: results.testEngine.version,
          violations: results.violations,
          passes: results.passes.length,
          incomplete: results.incomplete.length,
          inapplicable: results.inapplicable.length,
        },
        null,
        2,
      ),
    );
    expect(results.violations).toEqual([]);
  });
}
