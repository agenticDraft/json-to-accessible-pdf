import { escapeHtml as e } from './escape.js';
import type { Education, Position, Project, Resume } from './types.js';

export function formatMonth(ym: string | null, lang: string): string {
  if (ym === null) return 'Present';
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(lang, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

const time = (ym: string | null, lang: string) =>
  ym === null ? 'Present' : `<time datetime="${e(ym)}">${e(formatMonth(ym, lang))}</time>`;

const list = (items: string[], cls?: string) =>
  items.length
    ? `<ul${cls ? ` class="${cls}"` : ''}>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`
    : '';

const section = (id: string, title: string, body: string) =>
  `<section id="${id}" aria-labelledby="${id}-h">\n<h2 id="${id}-h">${e(title)}</h2>\n${body}\n</section>`;

const position = (p: Position, lang: string) => `<article>
<h3>${e(p.title)}, ${e(p.company)}</h3>
<p class="meta">${time(p.start, lang)} – ${time(p.end, lang)} · ${e(p.location)}</p>
${list(p.bullets)}
${p.stack.length ? `<p class="stack"><span class="label">Stack:</span> ${e(p.stack.join(', '))}</p>` : ''}
</article>`;

const project = (p: Project) => `<article>
<h3>${p.url ? `<a href="${e(p.url)}">${e(p.name)}</a>` : e(p.name)}</h3>
<p>${e(p.description)}</p>
${p.stack.length ? `<p class="stack"><span class="label">Stack:</span> ${e(p.stack.join(', '))}</p>` : ''}
</article>`;

const education = (ed: Education, lang: string) => `<article>
<h3>${e(ed.degree)}, ${e(ed.institution)}</h3>
<p class="meta">${time(ed.start, lang)} – ${time(ed.end, lang)}</p>
</article>`;

// Section ids are the contract with the tests and the CSS: sec-summary, sec-experience, sec-projects,
// sec-skills, sec-education, sec-languages.
export function renderResume(r: Resume, opts: { cssHref: string }): string {
  const { person: p, lang } = r;
  const contact = [
    `<a href="mailto:${e(p.email)}">${e(p.email)}</a>`,
    e(p.phone),
    e(p.location),
    ...p.links.map((l) => `<a href="${e(l.url)}">${e(l.label)}</a>`),
  ];
  const primary = [
    section('sec-summary', 'Summary', `<p>${e(r.summary)}</p>`),
    section('sec-experience', 'Experience', r.positions.map((x) => position(x, lang)).join('\n')),
    r.projects?.length ? section('sec-projects', 'Projects', r.projects.map(project).join('\n')) : '',
  ].filter(Boolean);
  const secondary = [
    section(
      'sec-skills',
      'Skills',
      r.skills.map((g) => `<h3>${e(g.name)}</h3>\n${list(g.items)}`).join('\n'),
    ),
    section('sec-education', 'Education', r.education.map((x) => education(x, lang)).join('\n')),
    section(
      'sec-languages',
      'Languages',
      `<ul>${r.languages.map((l) => `<li>${e(l.name)} — ${e(l.level)}</li>`).join('')}</ul>`,
    ),
  ];

  return `<!doctype html>
<html lang="${e(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(p.name)} — Resume</title>
<link rel="stylesheet" href="${e(opts.cssHref)}">
</head>
<body>
<header>
<h1>${e(p.name)}</h1>
<p class="headline">${e(p.headline)}</p>
<address><p class="contact">${contact.map((c) => `<span>${c}</span>`).join(' ')}</p></address>
</header>
<main>
<div class="col-primary">
${primary.join('\n')}
</div>
<div class="col-secondary">
${secondary.join('\n')}
</div>
</main>
</body>
</html>
`;
}
