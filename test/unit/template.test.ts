// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderResume, formatMonth } from '../../src/template.js';
import { escapeHtml } from '../../src/escape.js';
import type { Resume } from '../../src/types.js';

const fixture = (): Resume => JSON.parse(readFileSync('data/resume.json', 'utf8'));
const dom = (r: Resume) => new DOMParser().parseFromString(renderResume(r, { cssHref: 'styles.css' }), 'text/html');

describe('renderResume', () => {
  it('sets lang and title', () => {
    const d = dom(fixture());
    expect(d.documentElement.lang).toBe('en');
    expect(d.title).toBe('Alex Example — Resume');
  });

  it('has exactly one h1 and headings do not skip levels', () => {
    const d = dom(fixture());
    expect(d.querySelectorAll('h1').length).toBe(1);
    let prev = 0;
    for (const h of d.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
      const level = Number(h.tagName[1]);
      expect(level).toBeLessThanOrEqual(prev + 1);
      prev = level;
    }
  });

  it('has header and main landmarks and one section per block', () => {
    const d = dom(fixture());
    expect(d.querySelectorAll('body > header').length).toBe(1);
    expect(d.querySelectorAll('body > main').length).toBe(1);
    expect(d.querySelectorAll('main > section').length).toBe(6);
    for (const s of d.querySelectorAll('main > section')) {
      const id = s.getAttribute('aria-labelledby')!;
      expect(d.getElementById(id)?.tagName).toBe('H2');
    }
  });

  it('renders every position as article with h3 and time datetime', () => {
    const r = fixture();
    const articles = dom(r).querySelectorAll('#sec-experience article');
    expect(articles.length).toBe(r.positions.length);
    expect(articles[0].querySelector('h3')).not.toBeNull();
    expect(articles[0].querySelector('time')!.getAttribute('datetime')).toBe(r.positions[0].start);
  });

  it('renders end null as Present', () => {
    const first = dom(fixture()).querySelector('#sec-experience article')!;
    expect(first.textContent).toContain('Present');
  });

  it('omits projects section when projects absent', () => {
    const r = fixture();
    delete r.projects;
    const d = dom(r);
    expect(d.getElementById('sec-projects')).toBeNull();
    expect(d.querySelectorAll('main > section').length).toBe(5);
    for (const h of d.querySelectorAll('h2')) expect(h.textContent!.trim()).not.toBe('');
  });

  it('escapes HTML-special characters', () => {
    const html = renderResume(fixture(), { cssHref: 'styles.css' });
    expect(html).toContain('R&amp;D');
    expect(html).toContain('&lt;form&gt;');
    expect(dom(fixture()).querySelector('form')).toBeNull();
  });

  it('contains every bullet text from the fixture', () => {
    const r = fixture();
    const text = dom(r).body.textContent!;
    for (const p of r.positions) for (const b of p.bullets) expect(text).toContain(b);
  });

  it('omits the link for a project without url', () => {
    const r = fixture();
    const noUrl = [...dom(r).querySelectorAll('#sec-projects article')].find((a) =>
      a.textContent!.includes('Contrast Lint'),
    )!;
    expect(noUrl.querySelector('a')).toBeNull();
  });
});

describe('formatMonth', () => {
  it('formats a month and null', () => {
    expect(formatMonth('2021-03', 'en')).toBe('Mar 2021');
    expect(formatMonth(null, 'en')).toBe('Present');
  });
});

describe('escapeHtml', () => {
  it('escapes & < > " \'', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});
