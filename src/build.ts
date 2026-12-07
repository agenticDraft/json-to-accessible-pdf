import { buildHtml } from './build-html.js';
import { buildPdf } from './build-pdf.js';

const { htmlPath } = await buildHtml({ dataPath: 'data/resume.json', outDir: 'dist' });
console.log(`wrote ${htmlPath}`);
await buildPdf(htmlPath, 'dist/resume.raw.pdf');
console.log('wrote dist/resume.raw.pdf');
