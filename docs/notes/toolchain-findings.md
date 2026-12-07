# Toolchain findings (spike, 2026-12-07)

Throwaway page: `<html lang="en">`, title, `<h1>`, one paragraph with one `mailto`-free https link.
Printed with Playwright `page.pdf({ format: 'A4', tagged: true, outline: true })`.

## veraPDF Docker — verified

- Command: `docker run --rm -v "$DIR:/data" verapdf/cli -f ua1 --format xml /data/<file>.pdf`
  (image `verapdf/cli:latest`, veraPDF 1.30.4). No explicit entrypoint needed: arguments go to the CLI.
- Docs said nothing about the entrypoint or exit codes. Observed: exit 1 when non-compliant, exit 0 when
  compliant. **Observed, not documented** — the gate reads the report, not the exit code.
- XML shape: `<report><jobs><job><validationReport isCompliant="true|false">` with
  `<details passedRules failedRules passedChecks failedChecks>` and one
  `<rule clause="7.1" testNumber="8" status="failed" failedChecks="N"><description>…` per failed rule.
  Rule id = `"<clause>-<testNumber>"` (e.g. `7.1-8`).
- `--format html` prints HTML to stdout (used for the human-readable report).

## Raw Chromium output on the spike page — 3 failed rules

- `7.1-8` — catalog has no XMP metadata stream.
- `7.18.5-2` — link annotation has no `/Contents`.
- `7.18.1-2` — link annotation has neither `/Contents` nor an `Alt` in the structure element.

Chromium already wrote: `StructTreeRoot`, `MarkInfo`, `/Lang`, outline. The structure tree itself passed on
this tiny page; the real resume page may differ.

## pdf-lib fixes — verified on the spike page

- `doc.setTitle(title, { showInWindowTitleBar: true })`, `doc.setLanguage('en')`.
- XMP: stream via `doc.context.stream(bytes, { Type: 'Metadata', Subtype: 'XML' })`, registered, then
  `doc.catalog.set(PDFName.of('Metadata'), ref)`. Packet carries `dc:title` and `pdfuaid:part` = `1`.
  pdf-lib docs do not document this route (low-level `catalog`/`context`), but it works.
- Link annotations: set `/Contents` (PDFString) on each `/Subtype /Link` annotation.
- Saved with `useObjectStreams: false`; `StructTreeRoot` and `Metadata` present afterwards.
- veraPDF PDF/UA-1 result after the fixes: `isCompliant="true"`.
