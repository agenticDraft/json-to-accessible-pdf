import { readFile } from 'node:fs/promises';
// Legacy build is the one pdf.js documents for Node.js (FAQ: "Node.js 22+ ... legacy"); the API shape
// below (getDocument({data}), getTextContent(), item.str / item.hasEOL) was read from the installed
// package's type definitions (pdfjs-dist 6.5.438), not from the web docs.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export async function extractPdfText(path: string): Promise<string> {
  const data = new Uint8Array(await readFile(path));
  const task = getDocument({ data, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    let text = '';
    for (const item of content.items) {
      if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
    }
    pages.push(text);
  }
  await task.destroy();
  return pages.join('\n');
}
