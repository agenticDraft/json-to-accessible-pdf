import { buildHtml } from './build-html.js';

const { htmlPath } = await buildHtml({ dataPath: 'data/resume.json', outDir: 'dist' });
console.log(`wrote ${htmlPath}`);
