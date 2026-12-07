import type { PDFDocument } from 'pdf-lib';

export type PdfMeta = { title: string; lang: string; author: string };

// One file per fix in rules/, named after the veraPDF rule id it addresses. A fix may satisfy several
// rules (one /Contents entry satisfies both link rules), hence `rules`.
export type FixRule = {
  rules: string[];
  summary: string;
  apply(doc: PDFDocument, meta: PdfMeta): void;
};
