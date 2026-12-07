import { XMLParser } from 'fast-xml-parser';

export type FailedRule = { id: string; description: string; failedChecks: number };
export type VeraResult = { compliant: boolean; failedRules: FailedRule[] };

// Report shape verified against veraPDF 1.30.4 output, see docs/notes/toolchain-findings.md.
// Rule id = "<clause>-<testNumber>", e.g. "7.1-8".
export function parseVeraReport(xml: string): VeraResult {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    isArray: (tag) => tag === 'rule' || tag === 'job',
  });
  const doc = parser.parse(xml);
  const vr = doc?.report?.jobs?.job?.[0]?.validationReport;
  if (!vr || typeof vr['@_isCompliant'] === 'undefined') {
    throw new Error('veraPDF report has no validation result');
  }
  const rules: Record<string, string>[] = vr.details?.rule ?? [];
  return {
    compliant: String(vr['@_isCompliant']) === 'true',
    failedRules: rules
      .filter((r) => r['@_status'] === 'failed')
      .map((r) => ({
        id: `${r['@_clause']}-${r['@_testNumber']}`,
        description: String(r.description ?? ''),
        failedChecks: Number(r['@_failedChecks']),
      })),
  };
}
