import { buildHtml } from './build-html.js';
import { buildPdf } from './build-pdf.js';
import { fixPdf } from './fix-pdf/index.js';

const { htmlPath, resume } = await buildHtml({ dataPath: 'data/resume.json', outDir: 'dist' });
console.log(`wrote ${htmlPath}`);
await buildPdf(htmlPath, 'dist/resume.raw.pdf');
console.log('wrote dist/resume.raw.pdf');
const { applied } = await fixPdf('dist/resume.raw.pdf', 'dist/resume.pdf', {
  title: `${resume.person.name} — Resume`,
  lang: resume.lang,
  author: resume.person.name,
});
console.log(`wrote dist/resume.pdf (fixes for: ${applied.join(', ')})`);
