import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateResume, ResumeValidationError } from '../../src/validate.js';

const fixture = () => JSON.parse(readFileSync('data/resume.json', 'utf8'));

describe('validateResume', () => {
  it('accepts data/resume.json', () => {
    expect(validateResume(fixture()).person.name).toBe('Alex Example');
  });

  it('rejects unknown property', () => {
    const bad = { ...fixture(), extra: 1 };
    expect(() => validateResume(bad)).toThrow(ResumeValidationError);
    try {
      validateResume(bad);
    } catch (e) {
      expect((e as ResumeValidationError).errors.join('\n')).toContain(
        'must NOT have additional properties',
      );
    }
  });

  it('rejects bad date', () => {
    const bad = fixture();
    bad.positions[0].start = '2024-13';
    try {
      validateResume(bad);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ResumeValidationError);
      expect((e as ResumeValidationError).errors.join('\n')).toContain('/positions/0/start');
    }
  });

  it('rejects missing person.email', () => {
    const bad = fixture();
    delete bad.person.email;
    expect(() => validateResume(bad)).toThrow(/email/);
  });

  it('accepts missing projects', () => {
    const ok = fixture();
    delete ok.projects;
    expect(() => validateResume(ok)).not.toThrow();
  });

  it.each(['skills', 'education', 'languages'])('rejects empty %s', (key) => {
    const bad = fixture();
    bad[key] = [];
    expect(() => validateResume(bad)).toThrow(ResumeValidationError);
  });
});
