import { PDFName } from 'pdf-lib';
import type { FixRule } from '../types.js';
import { buildXmp } from '../xmp.js';

// veraPDF 7.1-8: the catalog must have a Metadata XMP stream (also carries the PDF/UA identifier).
// pdf-lib has no documented XMP API; this uses its low-level context/catalog (verified by veraPDF).
const rule: FixRule = {
  rules: ['7.1-8'],
  summary: 'Add an XMP metadata stream (dc:title, pdfuaid:part=1) to the catalog',
  apply(doc, meta) {
    const bytes = new TextEncoder().encode(buildXmp(meta));
    const stream = doc.context.stream(bytes, { Type: 'Metadata', Subtype: 'XML' });
    doc.catalog.set(PDFName.of('Metadata'), doc.context.register(stream));
  },
};
export default rule;
