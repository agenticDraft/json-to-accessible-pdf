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

## Showing it to someone (a five-minute demo)

The repo is meant to be shown. This order works, and each step maps to something a reader may be looking for.

### 1. Automated PDF creation from web technology

- Open the live page and the PDF side by side: <https://agenticdraft.github.io/json-to-accessible-pdf/> and <https://agenticdraft.github.io/json-to-accessible-pdf/resume.pdf>. It is the same HTML, printed.
- Run `npm run build`. It writes `dist/index.html` and both PDFs. The PDF step is `src/build-pdf.ts`: Playwright's `page.pdf()` with `tagged: true` and `outline: true`.

### 2. Accessible web development against WCAG

- Read `src/template.ts`: landmarks, one `h1`, ordered headings, `lang`, `<time>`.
- Run `npx playwright test test/e2e/axe.spec.ts`. The result is in `dist/reports/axe-desktop.json` and `axe-mobile.json`: 0 violations for the tags up to `wcag22aa`, at 1280 px and 375 px.

### 3. Accessible document formats and how they are checked (PDF/UA)

- Run `npm run verapdf`. It prints the raw Chromium PDF (3 failed rules) and the fixed PDF (0 failed rules), so the difference is visible.
- Open `dist/reports/verapdf-fixed.html` in a browser. That is the report a non-developer can read.

### 4. Break something, and show the gate fail

Each of these was run on this repository and then reverted.

- **Bad content.** Set `"start": "2024-13"` in `data/resume.json` and run `npm run build`. It stops and prints the failing JSON path. No file is written.
- **Low contrast.** Change `--muted: #4a4a4a;` to `--muted: #bbbbbb;` in `src/styles.css`, run `npm run build`, then the axe test. Both viewports fail on `color-contrast`.
- **Missing PDF fix.** Remove `fix718` from the `RULES` list in `src/fix-pdf/index.ts`, run `npm run build` and `npm run verapdf`. The fixed PDF fails `7.18.5-2` and `7.18.1-2`, and the run ends with `GATE FAILED: new failing rule(s)`.

### What to say when asked what this does not prove

- **No BITV or EN 301 549 test.** The page is tested with axe against WCAG tags. A conformance claim under BITV needs a manual test (keyboard only, screen reader, reading order, content review). That was not done.
- **One PDF/UA checker.** veraPDF was run. A second checker such as PAC was not.
- **Only part of the work is machine-testable.** 0 axe violations and 0 failed veraPDF rules mean "no automatically detectable failure", not "accessible".
- **What was fixed by code, and what was not.** The fixer adds XMP metadata and link descriptions. The tag structure is Chromium's, unchanged.

Saying this plainly is the point of the demo: the pipeline separates "the tool reports no error" from "the document is accessible".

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
