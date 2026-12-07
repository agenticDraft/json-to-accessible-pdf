import { PDFArray, PDFDict, PDFHexString, PDFName, PDFString } from 'pdf-lib';
import type { FixRule } from '../types.js';

// veraPDF 7.18.5-2 and 7.18.1-2: link annotations need a /Contents alternate description.
// The description is derived from the link target, never from page content.
const rule: FixRule = {
  rules: ['7.18.5-2', '7.18.1-2'],
  summary: 'Set /Contents on every link annotation (from its URI target)',
  apply(doc) {
    for (const page of doc.getPages()) {
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      for (let i = 0; i < (annots?.size() ?? 0); i++) {
        const a = annots!.lookupMaybe(i, PDFDict);
        if (!a || a.get(PDFName.of('Subtype')) !== PDFName.of('Link')) continue;
        const uri = a.lookupMaybe(PDFName.of('A'), PDFDict)?.lookup(PDFName.of('URI'));
        const target =
          uri instanceof PDFString || uri instanceof PDFHexString ? uri.decodeText() : undefined;
        const text = !target
          ? 'Link within this document'
          : target.startsWith('mailto:')
            ? `Email ${target.slice(7)}`
            : `Link to ${target}`;
        a.set(PDFName.of('Contents'), PDFString.of(text));
      }
    }
  },
};
export default rule;
