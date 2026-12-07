# json-to-accessible-pdf Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One fictional resume in JSON → validated → one semantic HTML page (web) → Chromium tagged PDF
(raw) → rule-driven pdf-lib fixes (fixed) → veraPDF PDF/UA-1 + axe WCAG 2.2 AA checks, locally and in
GitHub Actions, published on GitHub Pages.

**Architecture:** A linear build pipeline of small, pure-where-possible TypeScript modules: validate
(Ajv) → render (string template) → print (Playwright) → fix (pdf-lib, one function per veraPDF rule).
Checks sit beside the pipeline: Vitest for pure modules, Playwright Test for browser/PDF checks, a
Docker veraPDF run gated by a committed known-failures list.

**Tech Stack:** Node 24, TypeScript (run with `tsx`), Ajv 2020 + ajv-formats, Playwright (Chromium),
@axe-core/playwright, pdf-lib, pdfjs-dist (text extraction), fast-xml-parser (veraPDF report),
Vitest, Docker image `verapdf/cli`, GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-06-json-to-accessible-pdf-design.md`

## Global Constraints

- Fictional data only: person "Alex Example", emails end in `example.com`, phone uses `555`, fictional
  city and companies. No real personal data in code, fixtures, commits, screenshots or README.
- Before first use of a library, read its official docs and record the page URL in the commit body;
  mark anything unverified as unverified. Already checked: see spec "Docs checked".
- Never claim compliance not produced by this pipeline. README numbers come from real reports.
- No UI framework. One template serves web and PDF.
- `page.pdf` options: `format: 'A4'`, `printBackground: true`, `preferCSSPageSize: true`,
  `tagged: true`, `outline: true`.
- axe tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`; zero violations required.
- Fixer never changes page content streams or rewrites the structure tree.
- veraPDF pass/fail is read from the report, never from the exit code.
- Outputs: `dist/index.html`, `dist/resume.raw.pdf`, `dist/resume.pdf`, `dist/reports/`.
- Every task ends with the privacy email check (Phase 5 / Task 1 adds `npm run privacy`; before that,
  run the grep from the spec's Verification section).

## Review Focus

1. Optional content absent (no `projects`, position `end: null`, project without `url`) → no empty
   section or heading is rendered; `end: null` renders "Present". Test in Phase 3 / Task 1.
2. Content with HTML-special characters (`&`, `<`, `"`) → escaped in output, never injected as markup.
   Test in Phase 3 / Task 1.
3. Non-ASCII text (e.g. the fictional city "Nordvik Fjære") → embedded font renders it and PDF text
   extraction finds it. Test in Phase 4 / Task 1.
4. veraPDF run produced no report (Docker missing, wrong mount) → gate fails loudly, never passes on an
   empty result. Test in Phase 4 / Task 2.
5. A listed known failure starts passing → gate warns and still exits 0; a new failed rule → exits 1.
   Test in Phase 4 / Task 2.

---

## Phase 1 — Toolchain and unknowns

### Phase 1 / Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `.gitignore`,
  `.nvmrc`

**Interfaces:**
- Produces npm scripts (filled in by later tasks; create them now pointing at files that later tasks
  create): `build` = `tsx src/build.ts`, `test` = `npm run test:unit && npm run test:e2e`,
  `test:unit` = `vitest run`, `test:e2e` = `playwright test`, `verapdf` = `tsx src/verapdf/run.ts`,
  `privacy` = `bash scripts/privacy-guard.sh`.

- [ ] **Step 1:** `npm init -y`; set `"type": "module"`, `"private": true`, `"engines": {"node": ">=24"}`;
  `.nvmrc` = `24`.
- [ ] **Step 2:** Install dev deps: `typescript tsx vitest @playwright/test @axe-core/playwright ajv
  ajv-formats pdf-lib pdfjs-dist fast-xml-parser @types/node`. Then `npx playwright install chromium`.
- [ ] **Step 3:** `tsconfig.json`: `strict`, `module`/`moduleResolution` `NodeNext`, `target` `ES2023`,
  `noEmit`. `vitest.config.ts`: `include: ['test/unit/**/*.test.ts']`. `playwright.config.ts`:
  `testDir: 'test/e2e'`, Chromium project only.
- [ ] **Step 4:** `.gitignore`: `node_modules/`, `dist/`, `test-results/`, `playwright-report/`,
  `.privacy-denylist`, `.claude/artifacts/`.
- [ ] **Step 5:** Run `npx tsc --noEmit` → exits 0 (no sources yet is fine).
- [ ] **Step 6:** Commit `chore: project scaffold`.

### Phase 1 / Task 2: Prove veraPDF Docker run and pdf-lib XMP route

Spike that resolves the spec's three unverified points before real code depends on them. Output is
notes, not product code.

**Files:**
- Create: `docs/notes/toolchain-findings.md`

- [ ] **Step 1:** Create a throwaway tagged PDF in `$TMPDIR` with a 10-line Playwright script
  (`<html lang="en"><title>t</title><h1>Hi</h1>`, `tagged: true`).
- [ ] **Step 2:** Run `docker run --rm -v "$TMPDIR:/data" verapdf/cli -f ua1 --format xml /data/t.pdf`.
  Record: does it work without an explicit entrypoint; the report's root element; where
  `isCompliant` lives; how a failed rule is expressed (expected `<rule ... clause="X" testNumber="N"
  status="failed">`, **unverified**). Define rule id = `"<clause>-<testNumber>"` if that shape holds;
  otherwise record the real shape and use it in Phase 4 / Task 2.
- [ ] **Step 3:** Run the same with `--format html` and confirm it writes HTML to stdout.
- [ ] **Step 4:** In a throwaway script, with pdf-lib: load the PDF, build an XMP packet containing
  `pdfuaid:part=1` and `dc:title`, add it as a stream via `doc.context.stream(bytes, {Type:'Metadata',
  Subtype:'XML'})`, set `doc.catalog.set(PDFName.of('Metadata'), doc.context.register(stream))`, save
  with `useObjectStreams: false`, re-run veraPDF. Record whether the "no PDF/UA identifier" rule
  disappears and whether the structure tree survives (`StructTreeRoot` still in catalog).
- [ ] **Step 5:** Write the findings (commands, report excerpts with rule ids, which rules Chromium's
  minimal PDF fails) into `docs/notes/toolchain-findings.md`. Mark each point verified/unverified.
- [ ] **Step 6:** Commit `docs: toolchain findings for veraPDF docker and pdf-lib XMP`.

## Phase 2 — Content

### Phase 2 / Task 1: Schema, fixture and validator

**Files:**
- Create: `schema/resume.schema.json`, `data/resume.json`, `src/types.ts`, `src/validate.ts`
- Test: `test/unit/validate.test.ts`

**Interfaces:**
- Produces: `type Resume` (and `Person`, `SkillGroup`, `Position`, `Project`, `Education`,
  `Language`) in `src/types.ts`, matching the schema 1:1.
- Produces: `validateResume(data: unknown): Resume` — throws `ResumeValidationError` (`errors:
  string[]`, each `"<instancePath> <message>"`).
- Produces: `loadResume(path: string): Promise<Resume>` — reads JSON, then validates.

Schema (draft 2020-12, `additionalProperties: false` on every object):
`lang` (string, pattern `^[a-z]{2}(-[A-Z]{2})?$`), `person` {`name`, `headline`, `email` (format
email), `phone`, `location`, `links`: [{`label`, `url` (format uri)}]}, `summary` (string),
`skills`: [{`name`, `items`: string[] minItems 1}], `positions`: [{`title`, `company`, `location`,
`start` (pattern `^\d{4}-(0[1-9]|1[0-2])$`), `end` (same pattern or null), `bullets`: string[],
`stack`: string[]}] minItems 1, `projects` (optional): [{`name`, `description`, `url`? , `stack`}],
`education`: [{`degree`, `institution`, `start`, `end`}], `languages`: [{`name`, `level`}].
Required: all top-level keys except `projects`.

Fixture: Alex Example, `alex@example.com`, `+1 555 0100`, city "Nordvik Fjære" (fictional, non-ASCII on
purpose), companies "Lumen Ledger GmbH", "Northwind Paperworks" (fictional), at least 3 positions with
3+ bullets each (enough to span 2 PDF pages), one position with `end: null`, one bullet containing
`R&D` and `<form>` text.

- [ ] **Step 1: Write failing tests** in `test/unit/validate.test.ts`:
  - `accepts data/resume.json` → `validateResume(fixture).person.name === 'Alex Example'`
  - `rejects unknown property` → `{...fixture, extra: 1}` throws `ResumeValidationError`, `errors`
    contains a string including `must NOT have additional properties`
  - `rejects bad date` → position `start: '2024-13'` throws, error path includes `/positions/0/start`
  - `rejects missing person.email` → throws, message mentions `email`
  - `accepts missing projects` → deletes `projects`, no throw
- [ ] **Step 2:** `npx vitest run test/unit/validate.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement with `Ajv2020` from `ajv/dist/2020` + `addFormats`, `allErrors: true`.
  Check <https://ajv.js.org/json-schema.html#draft-2020-12> and
  <https://github.com/ajv-validator/ajv-formats> first.
- [ ] **Step 4:** Run tests → PASS.
- [ ] **Step 5:** Commit `feat: resume schema, fictional fixture and validator`.

## Phase 3 — HTML

### Phase 3 / Task 1: Template mapping

**Files:**
- Create: `src/template.ts`, `src/escape.ts`
- Test: `test/unit/template.test.ts`

**Interfaces:**
- Consumes: `Resume` from Phase 2 / Task 1.
- Produces: `renderResume(resume: Resume, opts: { cssHref: string }): string` — a full HTML5 document.
- Produces: `escapeHtml(s: string): string`.
- Produces: `formatMonth(ym: string | null, lang: string): string` — `"2021-03"` → `"Mar 2021"` via
  `Intl.DateTimeFormat(lang, {month:'short', year:'numeric'})`; `null` → `"Present"`.

Structure (exact): `<html lang={resume.lang}>`, `<title>{name} — Resume</title>`, `<header>` with the
only `<h1>` and `<address>` holding a `<ul>` of contact items (email as `mailto:` link), `<main>` with
`<section aria-labelledby="sec-<id>">` + `<h2 id="sec-<id>">` for: summary, experience, projects,
skills, education, languages (in that order). Each position and project is an `<article>` with `<h3>`;
dates in `<time datetime="YYYY-MM">`; bullets and stack as `<ul>`.

Tests parse the output with Vitest's `jsdom` environment (`// @vitest-environment jsdom`, add `jsdom`
dev dep).

- [ ] **Step 1: Write failing tests:**
  - `sets lang and title` → `documentElement.lang === 'en'`, `title === 'Alex Example — Resume'`
  - `exactly one h1 and headings do not skip levels` → walk `h1..h6` in order; each level ≤ previous+1
  - `has header, main landmarks and one section per block` → `section` count = 6 with fixture
  - `renders every position as article with h3 and time datetime` → count = `positions.length`;
    first `time` has `datetime === positions[0].start`
  - `renders end null as Present`
  - `omits projects section when projects absent` → no `#sec-projects`, no empty `h2`
  - `escapes HTML-special characters` → output contains `R&amp;D` and `&lt;form&gt;`; no `form`
    element in the parsed DOM
  - `contains every bullet text from the fixture` → each bullet string found in `body.textContent`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `src/escape.ts` and `src/template.ts` with tagged template strings;
  every interpolated content value goes through `escapeHtml`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: semantic HTML template for resume`.

### Phase 3 / Task 2: CSS, font and HTML build

**Files:**
- Create: `src/styles.css`, `assets/fonts/<font>.woff2` (+ its `OFL.txt`), `src/build-html.ts`,
  `src/build.ts`
- Test: `test/unit/build-html.test.ts`

**Interfaces:**
- Consumes: `loadResume`, `renderResume`.
- Produces: `buildHtml(opts: { dataPath: string; outDir: string }): Promise<{ htmlPath: string;
  resume: Resume }>` — writes `index.html`, `styles.css`, `fonts/…` into `outDir`.
- Produces: `src/build.ts` — the `npm run build` entry; for now calls only `buildHtml({dataPath:
  'data/resume.json', outDir: 'dist'})`; Phase 4 tasks append steps.

CSS requirements: `@font-face` with relative `url(fonts/…)`; text/background contrast ≥ 4.5:1; single
column below `48rem`, two-column grid (main + aside-like skills/languages column) at ≥ `48rem`;
`@media print` → single column, `@page { size: A4; margin: 18mm 16mm; }`, `article { break-inside:
avoid; }`, `h2, h3 { break-after: avoid; }`. Font: any OFL font with Latin Extended coverage
(builder's call; record source URL in the commit body).

- [ ] **Step 1: Write failing tests:**
  - `buildHtml writes index.html, styles.css and the font` into a `mkdtemp` dir → all three exist
  - `buildHtml fails on invalid data` → temp JSON with `start: 'x'` rejects with
    `ResumeValidationError`, and no `index.html` is written
  - `print CSS keeps entries together` → `styles.css` contains `break-inside: avoid` and `@page`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; then `npm run build` and open `dist/index.html` in Playwright at 375px and
  1280px widths, take one screenshot each into `$TMPDIR` and look at them.
- [ ] **Step 5:** Commit `feat: responsive and print CSS, embedded font, HTML build`.

### Phase 3 / Task 3: axe check on the page

**Files:**
- Create: `test/e2e/axe.spec.ts`, `test/e2e/helpers.ts`

**Interfaces:**
- Produces: `distUrl(file: string): string` in `test/e2e/helpers.ts` — `file://` URL of `dist/<file>`.
- Produces: `dist/reports/axe.json` (written by the test: `{ violations, passes: number,
  incomplete: number, tags }`), used by the README.

- [ ] **Step 1: Write the test** `page has no automatically detectable WCAG 2.2 AA violations`: goto
  `distUrl('index.html')`, `new AxeBuilder({ page }).withTags([...5 tags])`.analyze(), write the summary
  JSON, `expect(results.violations).toEqual([])`. Add a second test running the same at viewport
  `375x800`.
- [ ] **Step 2:** `npm run build && npx playwright test test/e2e/axe.spec.ts` → PASS, or fix the
  template/CSS until it passes (do not disable rules).
- [ ] **Step 3:** Commit `test: axe WCAG 2.2 AA check on the built page`.

## Phase 4 — PDF

### Phase 4 / Task 1: Chromium tagged PDF and text check

**Files:**
- Create: `src/build-pdf.ts`, `test/e2e/pdf-text.spec.ts`, `src/pdf-text.ts`
- Modify: `src/build.ts` (append PDF step)

**Interfaces:**
- Produces: `buildPdf(htmlPath: string, outPath: string): Promise<void>` — launches Chromium, `goto`
  the `file://` URL, `await page.evaluate(() => document.fonts.ready)`, `page.pdf` with the Global
  Constraints options.
- Produces: `extractPdfText(path: string): Promise<string>` — pdfjs-dist legacy build, all pages,
  joined with `\n`. Check <https://mozilla.github.io/pdf.js/> getting-started / API docs first.
- `src/build.ts` now: `buildHtml` → `buildPdf('dist/index.html', 'dist/resume.raw.pdf')`.

- [ ] **Step 1: Write failing tests** in `pdf-text.spec.ts` (runs on `dist/resume.pdf` if it exists,
  else `dist/resume.raw.pdf`):
  - `contains the person name, a company, a bullet and the non-ASCII city` → text includes
    `Alex Example`, `Lumen Ledger GmbH`, `positions[0].bullets[0]`, `Nordvik Fjære`
  - `contains every h2 section title` → each of the 6 section headings is present
- [ ] **Step 2:** Run → FAIL (no PDF).
- [ ] **Step 3:** Implement `buildPdf`, `extractPdfText`, extend `build.ts`.
- [ ] **Step 4:** `npm run build && npx playwright test test/e2e/pdf-text.spec.ts` → PASS. Open the PDF,
  check that no article is split across pages and the outline shows the headings.
- [ ] **Step 5:** Commit `feat: tagged PDF via Playwright and PDF text check`.

### Phase 4 / Task 2: veraPDF run and known-failures gate

**Files:**
- Create: `src/verapdf/report.ts`, `src/verapdf/gate.ts`, `src/verapdf/run.ts`,
  `verapdf/known-failures.json` (start as `[]`)
- Test: `test/unit/verapdf.test.ts`, fixtures `test/fixtures/verapdf-pass.xml`,
  `test/fixtures/verapdf-fail.xml` (trimmed copies of real reports from Phase 1 / Task 2)

**Interfaces:**
- Produces: `type VeraResult = { compliant: boolean; failedRules: { id: string; description: string;
  failedChecks: number }[] }`.
- Produces: `parseVeraReport(xml: string): VeraResult` — throws `Error('veraPDF report has no
  validation result')` when the expected element is absent. Rule id format from Phase 1 / Task 2.
- Produces: `type KnownFailure = { rule: string; reason: string }`.
- Produces: `gate(result: VeraResult, known: KnownFailure[]): { newFailures: string[]; resolved:
  string[]; ok: boolean }` — `ok` = `newFailures.length === 0`.
- `run.ts`: for `raw` and `fixed` (`dist/resume.raw.pdf`, `dist/resume.pdf`; skip `fixed` with a
  warning if it does not exist yet): docker run `verapdf/cli -f ua1` twice (`--format xml`, `--format
  html`) with `dist` mounted at `/data`, write `dist/reports/verapdf-<kind>.{xml,html}`, write
  `dist/reports/verapdf-summary.json` (`{raw: VeraResult, fixed: VeraResult|null, gate}`), print a
  summary, exit 1 only if the gate on `fixed` is not ok or a report is missing. Until Phase 4 / Task 3
  exists, gate on `raw` instead and say so in the output.

- [ ] **Step 1: Write failing tests:**
  - `parses a passing report` → `compliant: true`, `failedRules: []`
  - `parses a failing report` → `compliant: false`, ids match fixture
  - `throws on empty or unrelated XML` → `parseVeraReport('<x/>')` throws
  - `gate: new failure → ok false` ; `gate: all failures known → ok true, newFailures []` ;
    `gate: known rule now passing → listed in resolved, ok true`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with `fast-xml-parser` (`ignoreAttributes: false`). Check
  <https://github.com/NaturalIntelligence/fast-xml-parser> docs first.
- [ ] **Step 4:** Run unit tests → PASS. Then `npm run build && npm run verapdf` and read
  `dist/reports/verapdf-raw.html`: record every failed rule of the raw PDF in the commit body.
- [ ] **Step 5:** Commit `feat: veraPDF PDF/UA-1 run with known-failures gate`.

### Phase 4 / Task 3: Rule-driven fixer

**Files:**
- Create: `src/fix-pdf/index.ts`, `src/fix-pdf/xmp.ts`, `src/fix-pdf/rules/<rule-id>.ts` (one per
  fixed rule)
- Modify: `src/build.ts` (append fix step), `verapdf/known-failures.json`
- Test: `test/unit/fix-pdf.test.ts`

**Interfaces:**
- Produces: `type PdfMeta = { title: string; lang: string; author: string }`.
- Produces: `type FixRule = { rule: string; summary: string; apply(doc: PDFDocument, meta: PdfMeta):
  void }` — each file in `rules/` default-exports one.
- Produces: `fixPdf(inPath: string, outPath: string, meta: PdfMeta): Promise<{ applied: string[] }>`
  — loads, applies every rule in `rules/` (static import list in `index.ts`, sorted by id), saves with
  `useObjectStreams: false`. Also writes `dist/reports/fixes.json` (`[{rule, summary}]`) for the README.
- Produces: `buildXmp(meta: PdfMeta): string` in `xmp.ts` — XMP packet with `dc:title` (x-default
  `lang`), `dc:creator`, `pdfuaid:part` `1`.
- `src/build.ts` now: html → raw pdf → `fixPdf('dist/resume.raw.pdf', 'dist/resume.pdf', {title:
  '<name> — Resume', lang: resume.lang, author: resume.person.name})`.

Which rules exist is decided by the raw report from Phase 4 / Task 2, limited to non-content entries
(catalog, XMP, ViewerPreferences, page `/Tabs`, `MarkInfo`, annotation entries). Expected at least:
PDF/UA identifier in XMP, `DisplayDocTitle` (`setTitle(title, {showInWindowTitleBar: true})`), catalog
`/Lang` (`setLanguage`). Anything in the structure tree or content → `known-failures.json` with a
reason, not a fix.

- [ ] **Step 1: Write failing tests** (on a raw PDF built once in `beforeAll` via `buildHtml` +
  `buildPdf` into a temp dir):
  - `buildXmp contains pdfuaid:part 1 and the title` (string assertions)
  - `fixPdf sets /Lang, DisplayDocTitle and a Metadata stream` → reload with pdf-lib; catalog `Lang`
    = `(en)`; `ViewerPreferences.DisplayDocTitle` true; catalog has `Metadata`
  - `fixPdf keeps the structure tree` → catalog still has `StructTreeRoot` and `MarkInfo`
  - `fixPdf keeps page count and text` → same page count; `extractPdfText` still contains
    `Alex Example`
  - one test per extra rule file asserting the entry it sets
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `xmp.ts`, the rule files, `index.ts`; extend `build.ts`; switch `run.ts`
  to gate on `fixed`.
- [ ] **Step 4:** Unit tests → PASS. `npm run build && npm run verapdf`. For every remaining failed
  rule on the fixed PDF: if it is a non-content entry, add a rule and loop; otherwise add it to
  `known-failures.json` with a one-sentence reason. End state: `npm run verapdf` exits 0.
- [ ] **Step 5:** Commit `feat: rule-driven PDF/UA fixes and known-failures list` with the raw vs fixed
  failed-rule counts in the body.

## Phase 5 — Privacy guard

### Phase 5 / Task 1: Privacy guard and pre-commit hook

**Files:**
- Create: `scripts/privacy-guard.sh`, `.githooks/pre-commit`
- Modify: `package.json` (add `"prepare": "git config core.hooksPath .githooks || true"`)

Behavior (exact):
- Email check: `grep -rhoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'` over the repo excluding
  `node_modules`, `dist`, `.git`, `package-lock.json`, `test-results`, `playwright-report`; any hit not
  ending in `example.com` → print it, exit 1.
- Phone check: phone-shaped strings (`\+?[0-9][0-9 ().-]{7,}[0-9]`) in `data/`, `src/`, `test/`,
  `README.md` must contain `555`; otherwise print and exit 1.
- Name check: if `.privacy-denylist` exists, `grep -rniF -f .privacy-denylist` over the same scope
  (excluding the denylist itself) → any hit exits 1. If missing: print `denylist not found, name check
  skipped` and continue (CI path).
- Pre-commit hook runs `npm run privacy`.

- [ ] **Step 1:** Write the script; prove it fails: temporarily add an address on a non-`example.com` domain (any `.test` domain) to a scratch
  file in `src/` → `npm run privacy` exits 1 and prints it; remove the file → exits 0.
- [ ] **Step 2:** Same proof for the phone check with `+1 212 0100 999`.
- [ ] **Step 3:** Ask the owner to create `.privacy-denylist` by hand (one real name/city/employer per
  line) and say when done. Then `npm run privacy` → exits 0.
- [ ] **Step 4:** Commit `chore: privacy guard and pre-commit hook`.

## Phase 6 — CI and Pages

### Phase 6 / Task 1: GitHub Actions workflow

**Files:**
- Create: `.github/workflows/ci.yml`

Jobs:
- `check` (on `push`, `pull_request`), `ubuntu-latest`, `permissions: contents: read`:
  `actions/checkout@v6` → `actions/setup-node` (node-version-file `.nvmrc`, cache npm) → `npm ci` →
  `npx playwright install --with-deps chromium` → `docker pull verapdf/cli:latest` → `npm run privacy`
  → `npm run build` → `npm test` → `npm run verapdf` → `actions/upload-artifact` (`if: always()`, name
  `resume-and-reports`, path `dist/`) → `actions/upload-pages-artifact@v4` (path `dist/`, only on
  `push` to `main`).
- `deploy` (`needs: check`, only on `push` to `main`): `permissions: pages: write, id-token: write`,
  `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }`,
  `actions/configure-pages@v5`, `actions/deploy-pages@v4` (`id: deployment`).

Check current major versions of `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` on
their GitHub README pages before writing; record URLs in the commit body.

- [ ] **Step 1:** Write the workflow.
- [ ] **Step 2:** Lint locally if `actionlint` is available; otherwise skip and say so.
- [ ] **Step 3:** Commit `ci: build, checks, veraPDF report artifact and Pages deploy`.

### Phase 6 / Task 2: Push, PR and first CI run

- [ ] **Step 1:** Run the `security-review` skill on the branch; fix or document each finding.
- [ ] **Step 2:** Push `feat/pipeline` (SSH remote) and open a PR against `main`.
- [ ] **Step 3:** Watch the run (`gh run watch`). If red, debug with superpowers:systematic-debugging;
  fix, push again.
- [ ] **Step 4:** Download the artifact (`gh run download`) and confirm it contains `resume.pdf`,
  `resume.raw.pdf`, `reports/verapdf-raw.*`, `reports/verapdf-fixed.*`.
- [ ] **Step 5:** Ask the owner before setting Pages source to "GitHub Actions"
  (`gh api -X POST repos/agenticDraft/json-to-accessible-pdf/pages -f build_type=workflow`). Deploy
  happens after the owner merges.

## Phase 7 — README

### Phase 7 / Task 1: README from real results

**Files:**
- Modify: `README.md`
- Create: `scripts/readme-results.ts` (prints a Markdown block from `dist/reports/verapdf-summary.json`,
  `axe.json`, `fixes.json`, `verapdf/known-failures.json`)

- [ ] **Step 1:** Invoke the `readme-writer` skill.
- [ ] **Step 2:** Generate the results block with `npx tsx scripts/readme-results.ts` from the CI
  artifact of the latest green run, paste it in. Required sections: one-line thesis, the problem it
  solves, ASCII flow `resume.json → schema → HTML → Chromium PDF (raw) → pdf-lib fixes → veraPDF`,
  real output (axe result, veraPDF raw verdict + failed-rule count, fixed verdict, list of fixes with
  rule ids, list of known failures with reasons), numbered run steps (including Docker requirement),
  limits (what Chromium tagging does not cover, what was fixed by code, what was not fixed), links to
  the live page and PDF (`https://agenticdraft.github.io/json-to-accessible-pdf/` and `…/resume.pdf`,
  live only after merge).
- [ ] **Step 3:** `npm run privacy` → exits 0.
- [ ] **Step 4:** Commit `docs: README with real axe and veraPDF results`; push.

## Phase 8 — Verification

### Phase 8 / Task 1: Clean-clone verification

- [ ] **Step 1:** `git clone` the branch into `$TMPDIR/verify`, then:

```sh
npm ci && npm run build && npm test && npm run verapdf && npm run privacy
```

Expected: every command exits 0; `npm run verapdf` prints raw and fixed verdicts and `gate ok`.

- [ ] **Step 2:** Email check prints nothing:

```sh
grep -rhoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' . \
  --exclude-dir={node_modules,dist,.git} --exclude=package-lock.json | grep -v 'example\.com$'
```

- [ ] **Step 3:** Latest GitHub Actions run on the PR is green, and its `resume-and-reports` artifact
  contains `resume.pdf`, `resume.raw.pdf` and both veraPDF PDF/UA-1 reports.
- [ ] **Step 4:** README's veraPDF section matches `dist/reports/verapdf-summary.json` from that run, and
  lists every entry of `verapdf/known-failures.json`.
