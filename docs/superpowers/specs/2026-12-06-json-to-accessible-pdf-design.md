# json-to-accessible-pdf — design

Date: 2026-12-06

## Intent

A small, honest public demo: one structured content source (JSON) produces both an accessible web
page and an accessible PDF, and the PDF is checked automatically. It shows the pattern a knowledge
platform needs: content data in, web page and PDF export out, both barrier-free (WCAG 2.2 AA for the
HTML, PDF/UA-1 for the PDF). Audience: recruiters and engineers who open the live page, the PDF and the
README. The content is the resume of a fictional person.

## Goals

- `data/resume.json` validated against `schema/resume.schema.json`; the build fails on invalid content.
- One TypeScript template renders semantic HTML5 + CSS (screen and print). Web and PDF come from the
  same HTML, so they never drift.
- Playwright (Chromium) prints the HTML to PDF with `tagged: true` and `outline: true`.
- Two PDFs: `dist/resume.raw.pdf` (Chromium as-is) and `dist/resume.pdf` (post-processed). veraPDF
  PDF/UA-1 runs on both; both reports are kept.
- Checks locally and in GitHub Actions on every push and pull request: schema, axe (WCAG 2.2 AA),
  veraPDF, template unit tests, PDF text test.
- GitHub Pages serves `index.html`, `resume.pdf` and the veraPDF reports.
- README (readme-writer skill) shows the real veraPDF and axe results, failures included.

## Non-goals

- No UI framework, no CMS, no editor, no multi-template theming, no i18n beyond one `lang`.
- No manual PDF remediation in Acrobat or similar. Every fix is code in the repo, reproducible.
- No PDF/UA-2, no PDF/A.

## Anti-goals (failure even if it "works")

- Any real personal data anywhere: code, fixtures, commits, screenshots, README.
- Any compliance claim not backed by a report produced by this pipeline.
- Hiding the raw Chromium result so the fixed one looks like Chromium's own achievement.
- The post-processor touching content tags (structure tree) silently. It may only change document-level
  entries listed below; anything else must be named in the README.

## Constraints

- Node 24 locally; Java is not installed locally, Docker is.
- Fictional data only: name "Alex Example", `@example.com` email, a 555 phone number, fictional city and
  companies. A grep guard runs before commits and in CI.
- Official docs checked before using each tool (pages listed below).

## Approaches

Decided with the user:

1. **PDF handling — Raw + fixed (picked).** Keep Chromium's output unchanged and add a small pdf-lib
   step that fixes only document-level PDF/UA gaps; validate both, report both. Alternatives: fixed only
   (hides what Chromium gives you), raw only (honest but almost certainly fails PDF/UA-1).
2. **Post-processing tool — pdf-lib (picked).** Keeps the toolchain one language. Alternative:
   qpdf/pikepdf (more powerful, adds Python).
3. **veraPDF runner — official `verapdf/cli` Docker image locally and in CI (picked).** Same version
   everywhere, no Java needed. Alternative: native Java + veraPDF install in CI (local/CI drift).
4. **Tests — Vitest for template/schema units, Playwright Test for browser checks (picked).**
   Alternative: Playwright Test for everything (clumsier for pure functions).

## Design

### Repository layout

```text
data/resume.json              fictional content
schema/resume.schema.json     JSON Schema (draft 2020-12)
src/validate.ts               Ajv validation, throws with readable errors
src/template.ts               renderResume(resume): string  — pure function, HTML document
src/styles.css                screen + print CSS
src/build-html.ts             validate → render → write dist/index.html (+ css, fonts)
src/build-pdf.ts              Playwright: open dist/index.html → dist/resume.raw.pdf
src/fix-pdf.ts                pdf-lib: raw → dist/resume.pdf (document-level fixes only)
scripts/verapdf.sh            docker run verapdf/cli -f ua1 on both PDFs → dist/reports/
scripts/privacy-guard.sh      grep guard for real-looking emails/phones/names
assets/fonts/                 one OFL font, self-hosted
test/unit/*.test.ts           Vitest: schema + template mapping
test/e2e/*.spec.ts            Playwright Test: axe on page, PDF text contains known strings
.github/workflows/ci.yml      build + checks + artifacts + Pages deploy (main only)
```

### Content and schema

Schema covers: `person` (name, headline, email, phone, location, links), `summary`, `skills` (groups:
name + items), `positions` (title, company, location, start, end or null, bullets, stack), `projects`
(name, description, url?, stack), `education` (degree, institution, start, end), `languages` (name,
level). Plus top-level `lang` (BCP 47, e.g. `en`). Dates as `YYYY-MM` strings. `additionalProperties:
false` everywhere so typos fail. Validation with Ajv (`ajv/dist/2020`) plus `ajv-formats` for email/uri.

### HTML

- `<html lang>` from `resume.lang`; `<title>` = "Alex Example — Resume".
- Landmarks: `<header>` (name as the only `<h1>`, contact as `<address>` with a list), `<main>` with one
  `<section aria-labelledby>` per block, each with `<h2>`; each position/project is an `<article>` with
  `<h3>`. Lists are `<ul>`. Dates use `<time datetime>`.
- No images (so no alt-text problem); decorative separators are CSS only.
- CSS: fluid single column on small screens, two-column (sidebar for skills/languages) from ~48rem.
  Print: `@page { size: A4; margin: … }`, single column, `break-inside: avoid` on articles,
  `break-after: avoid` on headings, link URLs shown where useful, contrast ≥ 4.5:1.
- Font: one OFL font in the repo, loaded with `@font-face` and a relative URL, so Chromium embeds it.
  Choice of font is a builder call.

### PDF

`page.goto(file://…/dist/index.html)`, wait for `document.fonts.ready`, then
`page.pdf({ path, format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true,
outline: true })`.

### Fix step (rule-driven, never content)

Decided with the user: the fixer may change any non-content PDF entry that a veraPDF PDF/UA-1 rule
calls for (catalog, XMP, ViewerPreferences, page `/Tabs`, `MarkInfo`, annotation entries such as
`/Contents`). Each fix is one small function in `src/fix-pdf/` named after the veraPDF rule id it
addresses, and the README lists every fix with its rule. It never changes page content streams or
rewrites the structure tree (no re-tagging).

Expected gaps (to be confirmed by the first veraPDF run on the raw PDF — the list is driven by the
report, not by assumption):

- XMP metadata stream with `pdfuaid:part=1` and `dc:title` — needs low-level pdf-lib
  (`catalog`/`context`), **unverified** in the pdf-lib docs.
- `ViewerPreferences/DisplayDocTitle true` — `setTitle(title, { showInWindowTitleBar: true })`.
- Catalog `/Lang` — `setLanguage()`.

If a failure is in the structure tree (content tagging), it is **not** fixed in v1; it goes into the
known-failures list (below) and the README with the rule id and why.

### Known-failures gate (decided with the user)

`verapdf/known-failures.json` is committed: an array of `{ "rule": "<veraPDF rule id>", "reason":
"…" }`. The veraPDF script parses the report for the **fixed** PDF (pass/fail read from the report's
`isCompliant` and failed-rule entries, not the exit code, which veraPDF does not document) and:

- fails if any failed rule is **not** in the list (regression);
- warns (does not fail) if a listed rule now passes, so the list can be shrunk;
- never gates on the raw PDF (informational only).

The README renders this list as "remaining failures". CI stays green with known failures, so Pages
deploys.

### Checks

- `npm run build`: validate → html → pdf(raw) → fix → pdf.
- `npm test`: Vitest units, Playwright e2e (axe with tags `wcag2a, wcag2aa, wcag21a, wcag21aa,
  wcag22aa`; zero violations required), PDF text test (extract text from `dist/resume.pdf` and assert
  known strings from resume.json are present — extraction library is a builder call, e.g. `pdfjs-dist`).
- `npm run verapdf`: Docker veraPDF on both PDFs, writes `dist/reports/verapdf-raw.{xml,html}` and
  `verapdf-fixed.{xml,html}`, then applies the known-failures gate above.
- `npm run privacy` (my call, the user can override):
  - every email-shaped string (`[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`) must end in
    `example.com`;
  - every phone-shaped string must use the 555 exchange;
  - names: reads a gitignored `.privacy-denylist` (one real name, city or employer per line, filled in
    by the owner by hand) and fails on any case-insensitive hit. A denylist of real names cannot be
    committed to a public repo, so this part runs locally and in a git pre-commit hook only; CI
    runs the email and phone checks;
  - excludes `node_modules/`, `dist/`, `.git/`, `package-lock.json`.

### CI (GitHub Actions)

On push and pull_request: `npm ci`, `npx playwright install --with-deps chromium`, build, test,
veraPDF (Docker is available on `ubuntu-latest`), privacy guard. Upload `dist/` (both PDFs + reports) as
an artifact on every run, even when a step fails (`if: always()`). On push to `main` only, deploy
`dist/` to GitHub Pages with `actions/configure-pages@v5`, `actions/upload-pages-artifact@v4`,
`actions/deploy-pages@v4`, permissions `pages: write`, `id-token: write`, environment `github-pages`.
The repo's Pages source must be set to "GitHub Actions" first; done via `gh api` after the owner
confirms (outward-facing setting change).

### README

Written with the readme-writer skill after the first real green or red run: thesis, problem, ASCII flow,
real axe + veraPDF output for raw and fixed PDFs, numbered run steps, limits, links to live page and PDF.

## Left to the builder

- Font choice (any OFL font), exact colors (must pass contrast), CSS breakpoints.
- Fictional content details.
- PDF text extraction library.
- Exact Ajv error formatting.

## Docs checked

- <https://playwright.dev/docs/api/class-page#page-pdf> — `tagged`, `outline` (v1.42), `preferCSSPageSize`.
- <https://playwright.dev/docs/accessibility-testing> — `@axe-core/playwright`, `AxeBuilder.withTags`.
- <https://github.com/dequelabs/axe-core/blob/develop/doc/API.md> — tag `wcag22aa` exists.
- <https://docs.verapdf.org/cli/validation/> — `-f ua1`, `--format`; exit codes **not documented**.
- <https://hub.docker.com/r/verapdf/cli> — image `verapdf/cli`, mount `$(pwd):/data`; entrypoint
  **unverified**.
- <https://pdf-lib.js.org/docs/api/classes/pdfdocument> — `setTitle` + `showInWindowTitleBar`,
  `setLanguage`; XMP API **not documented**.
- <https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages>
  — Pages actions and permissions.

## Verification

Done when, from a clean clone:

```sh
npm ci && npm run build && npm test && npm run verapdf && npm run privacy
```

passes locally (with `.privacy-denylist` filled in by the owner); the GitHub Actions run is green with
`resume.pdf`, `resume.raw.pdf` and both veraPDF PDF/UA-1 reports in its artifacts; the README states
the real veraPDF verdict for both PDFs and lists every entry of `verapdf/known-failures.json` with its
reason; and the email check returns only addresses ending in `example.com`:

```sh
grep -rhoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' . \
  --exclude-dir={node_modules,dist,.git} --exclude=package-lock.json | grep -v 'example\.com$'
```

prints nothing.
