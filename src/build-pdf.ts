import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// Options per https://playwright.dev/docs/api/class-page#page-pdf (`tagged`, `outline` since v1.42).
export async function buildPdf(htmlPath: string, outPath: string): Promise<void> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(resolve(htmlPath)).href);
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: outPath,
      format: 'A4',
      printBackground: false,
      preferCSSPageSize: true,
      tagged: true,
      outline: true,
    });
  } finally {
    await browser.close();
  }
}
