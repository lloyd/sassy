// Builds the GitHub Pages site into dist/. The spec section is rendered from
// spec/sassy.md on every build, so the site cannot drift from the spec.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { LIMITS, READ_WPM } from '../lib/sow-lint.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const read = (p) => readFileSync(join(root, p), 'utf8');

const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const specMd = read('spec/sassy.md');
const version = /\|\s*([\d.]+)\s*\|\s*(\w+)\s*\|\s*([\d-]+)\s*\|/.exec(specMd);
const [specVersion, specStatus, specDate] = version ? version.slice(1) : ['?', '?', '?'];

// The page has its own hero, so the spec's title block (everything before
// section 1) is replaced by the version strip and abstract rendered below.
const firstSection = specMd.indexOf('\n## ');
const preamble = specMd.slice(0, firstSection);
const body = specMd.slice(firstSection);
const abstract = /\*\*Abstract\.\*\*\s*(.+)/.exec(preamble)?.[1] ?? '';
const status = /\*\*Status\.\*\*\s*(.+)/.exec(preamble)?.[1] ?? '';

const toc = [];
const marked = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const id = 'spec-' + slug(text);
      if (depth === 2) {
        const m = /^(\d+)\.\s*(.*)$/.exec(text);
        toc.push({ id, n: m ? m[1] : '', title: m ? m[2] : text });
        return `<h2 id="${id}"><a class="anchor" href="#${id}">${m ? `<span class="secnum">${m[1]}</span>` : ''}${m ? m[2] : text}</a></h2>\n`;
      }
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
    },
    table(token) {
      return `<div class="table-wrap">${this.constructor.prototype.table.call(this, token)}</div>`;
    },
  },
});

let specHtml = marked.parse(body);
specHtml = specHtml
  .replace(/<li><strong>(R\d+)<\/strong>\s*([\s\S]*?)<\/li>/g, (_, r, t) => `<li class="req" id="${r.toLowerCase()}"><a class="req-id" href="#${r.toLowerCase()}">${r}</a><span>${t}</span></li>`)
  .replace(/<p><em>((?:Figure|Table) \d+)\.\s*([\s\S]*?)<\/em><\/p>/g, '<p class="caption"><span>$1</span> $2</p>')
  .replace(/\b(MUST NOT|MUST|SHOULD|MAY)\b(?![^<]*>)/g, '<span class="kw">$1</span>')
  .replace(/<strong><span class="kw">([A-Z ]+)<\/span><\/strong>/g, '<strong class="kw">$1</strong>');

const tocHtml = toc.map((t) => `<li><a href="#${t.id}"><span>${t.n}</span>${t.title}</a></li>`).join('\n');

let history = [];
try {
  history = execFileSync('git', ['log', '--format=%h%x09%as%x09%s', '-n', '400'], { cwd: root, encoding: 'utf8' })
    .trim().split('\n').filter((l) => /\t\[SOW /.test(l)).map((l) => l.split('\t'));
} catch {}
const historyJson = JSON.stringify(history.map(([h, d, s]) => ({ h, d, s })));

const sowTemplate = read('templates/sow.md');
// The core block is shown from the README template, so the page shows exactly what adopters paste.
const readmeTemplate = read('templates/README.md');
const coreStart = readmeTemplate.indexOf('## Sassy core');
const coreEnd = readmeTemplate.indexOf('\n## ', coreStart + 1);
const coreBlock = readmeTemplate.slice(coreStart, coreEnd).trim();
const vars = {
  SPEC: specHtml,
  TOC: tocHtml,
  VERSION: specVersion,
  STATUS: specStatus,
  DATE: specDate,
  ABSTRACT: marked.parseInline(abstract),
  SPEC_STATUS: marked.parseInline(status),
  TLDR_WORDS: LIMITS.tldrWords,
  SOW_WORDS: LIMITS.sowWords,
  GOAL_WORDS: LIMITS.goalWords,
  CONTEXT_WORDS: LIMITS.contextWords,
  WPM: READ_WPM,
  SOW_TEMPLATE: esc(sowTemplate),
  CORE: esc(coreBlock),
  HISTORY: historyJson.replace(/</g, '\\u003c'),
};

let html = read('site/index.html');
html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'templates'), { recursive: true });
writeFileSync(join(out, 'index.html'), html);
for (const f of ['style.css', 'app.js', 'favicon.svg']) copyFileSync(join(root, 'site', f), join(out, f));
copyFileSync(join(root, 'lib/sow-lint.mjs'), join(out, 'sow-lint.mjs'));
copyFileSync(join(root, 'spec/sassy.md'), join(out, 'sassy.md'));
copyFileSync(join(root, 'templates/sow.md'), join(out, 'templates/sow.md'));
copyFileSync(join(root, 'templates/README.md'), join(out, 'templates/README.md'));
writeFileSync(join(out, '.nojekyll'), '');
writeFileSync(join(out, 'llms.txt'), `# Sassy

> Simple Anti-drift Spec SYstem, v${specVersion}. One README states what is true; one short SOW per change in flight; no other hand-written prose.

- [The spec (markdown)](sassy.md)
- [SOW template](templates/sow.md)
- [README template](templates/README.md)
- [Linter source](sow-lint.mjs)
`);
console.log(`built dist/ from spec v${specVersion} (${toc.length} sections, ${history.length} SOW commits)`);
