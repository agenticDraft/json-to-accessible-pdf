# json-to-accessible-pdf — one JSON resume, an accessible web page and an accessible PDF

Structured JSON goes in. One template renders it to semantic HTML, Chromium prints that HTML to a tagged PDF, and CI checks both: axe on the page, veraPDF (PDF/UA-1) on the PDF. The content is the resume of a fictional person, "Alex Example".

**The PDF is not a second document. It is the same HTML, printed, and then measured.**

## The problem it solves

A knowledge platform keeps content as data and has to ship it as a web page and as a PDF. Two templates drift apart. A PDF export that nobody checks is usually not accessible, and nobody finds out until a user with a screen reader does.

Here there is one template, so the two outputs cannot drift. The PDF is run through a PDF/UA-1 validator on every push, and the numbers below come from that run.

## How it handles it

1. **Content is validated first.** `data/resume.json` is checked against `schema/resume.schema.json` (Ajv, draft 2020-12, `additionalProperties: false`). Invalid content stops the build before any file is written.
2. **One template, two media.** `src/template.ts` renders landmarks, one `h1`, ordered headings, lists, `<time>`, `lang` and `<title>`. `src/styles.css` has the responsive screen layout and the print rules (`@page`, `break-inside: avoid`).
3. **Chromium prints it tagged.** Playwright's `page.pdf()` is called with `tagged: true` and `outline: true`.
4. **A small fixer closes what Chromium leaves open.** `src/fix-pdf/` has one file per veraPDF rule. It only touches catalog and annotation entries, never page content, the structure tree or the Info dictionary (a test checks that `/Producer` and `/ModDate` stay as Chromium wrote them).
5. **Two PDFs are validated, not one.** `dist/resume.raw.pdf` is Chromium as printed. `dist/resume.pdf` is the fixed one. veraPDF checks both and both reports are kept.
6. **A known-failures list gates CI.** `verapdf/known-failures.json` lists rule ids that are allowed to fail, each with a reason. A new failing rule on the fixed PDF fails the build. It is empty today.

## The flow

```text
data/resume.json
   ↓  Ajv validates against schema/resume.schema.json   (fails the build if invalid)
src/template.ts + src/styles.css
   ↓
dist/index.html ──→ axe-core via Playwright (WCAG 2.2 AA tags)   → dist/reports/axe-*.json
   ↓  Playwright / Chromium page.pdf({ tagged, outline })
dist/resume.raw.pdf ──→ veraPDF -f ua1                            → dist/reports/verapdf-raw.*
   ↓  pdf-lib: one fix per veraPDF rule
dist/resume.pdf     ──→ veraPDF -f ua1  + known-failures gate     → dist/reports/verapdf-fixed.*
```

The raw PDF is never gated, only reported. Only the fixed PDF can fail the build.

## What it looks like

These are the numbers from the GitHub Actions run on this branch (veraPDF 1.30.4, axe-core 4.14.1). A local run on macOS gave the same failed rules and the same `failedChecks`; its `passedChecks` were 11309 (raw) and 11325 (fixed), so that count depends on the machine that printed the PDF. The cause was not investigated.

**axe, tags `wcag2a wcag2aa wcag21a wcag21aa wcag22aa`, page at 1280 px and at 375 px**

```text
violations: 0    passes: 17    incomplete: 0    inapplicable: 47     (both widths)
```

**veraPDF, PDF/UA-1, raw Chromium PDF (`dist/resume.raw.pdf`)** (rule descriptions shortened; the full text is in `dist/reports/verapdf-raw.html`)

```text
PDF file is not compliant with Validation Profile requirements.
passedRules="103" failedRules="3" passedChecks="11361" failedChecks="9"
  7.1-8    (1x)  The catalog has no XMP metadata stream
  7.18.5-2 (4x)  Link annotations have no alternate description (/Contents)
  7.18.1-2 (4x)  Annotations have neither /Contents nor Alt in the structure element
```

**veraPDF, PDF/UA-1, fixed PDF (`dist/resume.pdf`)**

```text
PDF file is compliant with Validation Profile requirements.
passedRules="106" failedRules="0" passedChecks="11377" failedChecks="0"
```

**What the fixer changes** (`dist/reports/fixes.json`)

```text
7.1-8              add an XMP metadata stream (dc:title, pdfuaid:part=1) to the catalog
7.18.5-2, 7.18.1-2 set /Contents on every link annotation, derived from its URI target
```

Two more failures showed up on the first veraPDF run and were fixed in the template, so they are not in the numbers above:

- **7.2-20** — Chromium tags a list item that only holds a link as `LI > Link` with no `LBody`. The contact line is now a paragraph, not a list.
- **7.1-3** — the page fill was untagged content. `printBackground` is `false`, and the page has no backgrounds anyway.

Live, published by GitHub Pages from `main`:

- Page: <https://agenticdraft.github.io/json-to-accessible-pdf/>
- Fixed PDF: <https://agenticdraft.github.io/json-to-accessible-pdf/resume.pdf>
- Raw Chromium PDF: <https://agenticdraft.github.io/json-to-accessible-pdf/resume.raw.pdf>
- veraPDF and axe reports: `/reports/` under the same address (for example `/reports/verapdf-fixed.html`)

Every CI run also uploads the same files as the artifact `resume-and-reports`.

## Running it yourself

1. Install Node 24 and Docker. Docker runs the veraPDF image, so no Java is needed.
2. Install dependencies and the browser:

   ```sh
   npm ci
   npx playwright install chromium
   docker pull verapdf/cli:v1.30.4
   ```

3. Build the page and both PDFs:

   ```sh
   npm run build
   ```

4. Run the unit tests, then the browser tests (axe and the PDF text check):

   ```sh
   npm test
   ```

5. Validate both PDFs with veraPDF and apply the known-failures gate:

   ```sh
   npm run verapdf
   ```

6. Check the output. `npm run verapdf` prints both verdicts and `gate ok`. The reports are in `dist/reports/`.
7. Optional: `npm run privacy` checks that every email ends in `example.com` and every phone number uses 555. It is a guard for this demo, which must contain only fictional data. A local, gitignored `.privacy-denylist` file (one word per line) adds a name check, but nothing needs it.

## Using it with your own content

1. Edit `data/resume.json`. The shape is defined in `schema/resume.schema.json`: `lang`, `person`, `summary`, `skills` (groups of items), `positions` (title, company, location, `start`, `end` or `null`, bullets, stack), optional `projects`, `education` and `languages`. Dates are `YYYY-MM`.
2. Run `npm run build`. If the JSON does not match the schema, the build stops with the failing path (for example `/positions/0/start must match pattern`) and writes nothing.
3. Open `dist/index.html` in a browser, and `dist/resume.pdf` in a PDF reader.
4. Change the look in `src/styles.css` (screen and print rules live in the same file) or the structure in `src/template.ts`. Both outputs change together.
5. Run `npm test` and `npm run verapdf` after every change. A template or CSS change can break a PDF/UA rule that the page itself does not show. If a new rule fails, either fix the markup, add a fix in `src/fix-pdf/rules/`, or, if you accept it, list it in `verapdf/known-failures.json` with a reason.
6. To publish, push to `main`. The workflow in `.github/workflows/ci.yml` builds, tests, validates and deploys `dist/` to GitHub Pages. Pages must be set to the "GitHub Actions" source once per repository.

## What each command does

- `npm run build` — validate `data/resume.json`, write `dist/index.html`, print `dist/resume.raw.pdf` with Chromium, write the fixed `dist/resume.pdf`.
- `npm test` — unit tests (schema, template, veraPDF report parsing, PDF fixes), then browser tests (axe on the page, expected text in the PDF).
- `npm run verapdf` — run veraPDF PDF/UA-1 on both PDFs through Docker, write reports to `dist/reports/`, fail if the fixed PDF has a rule failure that is not in `verapdf/known-failures.json`.
- `npm run typecheck` — TypeScript type check. CI runs it, `tsx` does not.
- `npm run privacy` — the fictional-data guard described above.

## Limits you should know

- **Automated checks are not a conformance claim.** axe found 0 violations and veraPDF found 0 failed PDF/UA-1 rules. Both check only what a machine can test. Nobody has opened this with a screen reader, and reading order was not checked by hand.
- **The link descriptions are generated from the target.** `/Contents` is set to `Link to <url>` or `Email <address>`. That passes the rule. Whether it is the best text for a person is a content decision.
- **The fixer works below the documented API.** pdf-lib has no documented XMP method. The XMP stream is written through its low-level `catalog` and `context` objects. veraPDF accepts the result, but it is not an API the pdf-lib docs describe.
- **Chromium's tagging is taken as is.** Two structure problems (7.2-20, 7.1-3) were avoided by changing the markup, not by editing tags. A different layout can trip other rules. The fixer does not rewrite the structure tree, so such a failure would go on the known-failures list.
- **veraPDF's exit code is not documented.** It returned 1 for a non-compliant file and 0 for a compliant one in this project's runs. The gate reads the report instead.
- **The pdf.js text extraction API was checked against the installed type definitions, not the web docs.** The web pages did not cover Node usage. This only affects the PDF text test.
- **One language, one template.** The `lang` field sets the page and PDF language. The section titles are English.
- **The name check in `npm run privacy` is optional and local.** It needs a gitignored `.privacy-denylist`. CI has no such file, so it checks emails and phone numbers only.
- **Unit tests start Chromium.** `test/unit/fix-pdf.test.ts` builds a real PDF, so `npm run test:unit` needs a working browser.

## Why it is built this way

An accessible export is a property of the whole pipeline, not of a file. If the page and the PDF come from different templates, one of them is going to be wrong. If the PDF is never validated, nobody knows which one.

This repo is a small instance of that: one source, one template, two outputs, and a validator in CI that reports failures instead of hiding them. The raw Chromium result is published next to the fixed one so the difference stays visible.

---

Source: <https://github.com/agenticDraft/json-to-accessible-pdf>
