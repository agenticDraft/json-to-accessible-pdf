import { beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, PDFRawStream } from 'pdf-lib';
import linkRule from '../../src/fix-pdf/rules/7.18.5-2.js';
import { buildHtml } from '../../src/build-html.js';
import { buildPdf } from '../../src/build-pdf.js';
import { fixPdf } from '../../src/fix-pdf/index.js';
import { buildXmp } from '../../src/fix-pdf/xmp.js';
import { extractPdfText } from '../../src/pdf-text.js';

const meta = { title: 'Alex Example — Resume', lang: 'en', author: 'Alex Example' };
let dir: string;
let raw: string;
let fixed: string;
let result: { applied: string[] };

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'fix-'));
  const { htmlPath } = await buildHtml({ dataPath: 'data/resume.json', outDir: dir });
  raw = join(dir, 'raw.pdf');
  fixed = join(dir, 'fixed.pdf');
  await buildPdf(htmlPath, raw);
  result = await fixPdf(raw, fixed, meta, join(dir, 'fixes.json'));
}, 60_000);

const load = async (p: string) => PDFDocument.load(await readFile(p));

describe('buildXmp', () => {
  it('contains pdfuaid:part 1 and the escaped title', () => {
    const x = buildXmp({ ...meta, title: 'A & B <Resume>' });
    expect(x).toContain('<pdfuaid:part>1</pdfuaid:part>');
    expect(x).toContain('A &amp; B &lt;Resume&gt;');
    expect(x).toContain('xml:lang="x-default"');
  });
});

describe('fixPdf', () => {
  it('reports the rules it applied', () => {
    expect(result.applied).toEqual(expect.arrayContaining(['7.1-8', '7.18.5-2', '7.18.1-2']));
  });

  it('adds an XMP Metadata stream with the PDF/UA identifier', async () => {
    const doc = await load(fixed);
    const ref = doc.catalog.get(PDFName.of('Metadata'));
    const stream = doc.context.lookup(ref) as PDFRawStream;
    const xml = new TextDecoder().decode(stream.getContents());
    expect(xml).toContain('pdfuaid:part');
    expect(stream.dict.get(PDFName.of('Subtype'))).toEqual(PDFName.of('XML'));
  });

  it('gives every link annotation a non-empty /Contents', async () => {
    const doc = await load(fixed);
    let links = 0;
    for (const page of doc.getPages()) {
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      for (let i = 0; i < (annots?.size() ?? 0); i++) {
        const a = annots!.lookup(i, PDFDict);
        if (a.get(PDFName.of('Subtype')) !== PDFName.of('Link')) continue;
        links++;
        const c = a.lookup(PDFName.of('Contents'), PDFString);
        expect(c.decodeText().length).toBeGreaterThan(3);
      }
    }
    expect(links).toBe(4);
  });

  it('keeps the structure tree and MarkInfo', async () => {
    const doc = await load(fixed);
    expect(doc.catalog.has(PDFName.of('StructTreeRoot'))).toBe(true);
    expect(doc.catalog.has(PDFName.of('MarkInfo'))).toBe(true);
  });

  it('keeps page count and text', async () => {
    expect((await load(fixed)).getPageCount()).toBe((await load(raw)).getPageCount());
    expect(await extractPdfText(fixed)).toContain('Alex Example');
  });
});

describe('fixPdf leaves other entries alone', () => {
  it('keeps the Info dictionary (Producer, ModDate) from the raw PDF', async () => {
    const info = async (p: string) => {
      const d = await PDFDocument.load(await readFile(p), { updateMetadata: false });
      return { producer: d.getProducer(), mod: d.getModificationDate()?.toISOString() };
    };
    expect(await info(fixed)).toEqual(await info(raw));
  });
});

describe('link rule robustness', () => {
  it('handles hex-string URIs, internal links and null entries', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const ctx = doc.context;
    const link = (action: PDFDict) =>
      ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 10, 10], A: action });
    const hex = link(ctx.obj({ S: 'URI', URI: PDFHexString.fromText('https://example.com/h') }));
    const goto = link(ctx.obj({ S: 'GoTo', D: [] }));
    page.node.set(PDFName.of('Annots'), ctx.obj([ctx.register(hex), ctx.register(goto), ctx.obj(null)]));
    linkRule.apply(doc, meta);
    const annots = page.node.lookup(PDFName.of('Annots'), PDFArray);
    const text = (i: number) => annots.lookup(i, PDFDict).lookup(PDFName.of('Contents'), PDFString).decodeText();
    expect(text(0)).toBe('Link to https://example.com/h');
    expect(text(1)).toBe('Link within this document');
  });
});
