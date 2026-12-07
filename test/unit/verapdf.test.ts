import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseVeraReport } from '../../src/verapdf/report.js';
import { gate } from '../../src/verapdf/gate.js';

const pass = readFileSync('test/fixtures/verapdf-pass.xml', 'utf8');
const fail = readFileSync('test/fixtures/verapdf-fail.xml', 'utf8');

describe('parseVeraReport', () => {
  it('parses a passing report', () => {
    expect(parseVeraReport(pass)).toEqual({ compliant: true, failedRules: [] });
  });

  it('parses a failing report', () => {
    const r = parseVeraReport(fail);
    expect(r.compliant).toBe(false);
    expect(r.failedRules.map((x) => x.id).sort()).toEqual(['7.1-8', '7.18.1-2', '7.18.5-2']);
    expect(r.failedRules[0].description.length).toBeGreaterThan(10);
    expect(r.failedRules.every((x) => x.failedChecks === 1)).toBe(true);
  });

  it('throws on empty or unrelated XML', () => {
    expect(() => parseVeraReport('')).toThrow('veraPDF report has no validation result');
    expect(() => parseVeraReport('<x/>')).toThrow('veraPDF report has no validation result');
  });
});

describe('gate', () => {
  const result = parseVeraReport(fail);

  it('new failure → ok false', () => {
    const g = gate(result, [{ rule: '7.1-8', reason: 'x' }]);
    expect(g.ok).toBe(false);
    expect(g.newFailures.sort()).toEqual(['7.18.1-2', '7.18.5-2']);
  });

  it('all failures known → ok true', () => {
    const known = result.failedRules.map((r) => ({ rule: r.id, reason: 'x' }));
    expect(gate(result, known)).toEqual({ newFailures: [], resolved: [], ok: true });
  });

  it('known rule now passing → listed in resolved, ok true', () => {
    const g = gate(parseVeraReport(pass), [{ rule: '7.1-8', reason: 'x' }]);
    expect(g).toEqual({ newFailures: [], resolved: ['7.1-8'], ok: true });
  });

  it('non-compliant report with no rule entries → ok false', () => {
    const g = gate({ compliant: false, failedRules: [] }, []);
    expect(g.ok).toBe(false);
    expect(g.newFailures.length).toBe(1);
  });
});
