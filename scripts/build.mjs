// PDIGURU static site build. Run: node scripts/build.mjs
// Reads src/, writes the public site into the repo root (Hostinger serves the root).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { diagram as drawDiagram } from './diagrams.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : ROOT;
const site = JSON.parse(fs.readFileSync(path.join(SRC, 'site.json'), 'utf8'));
const checklist = JSON.parse(fs.readFileSync(path.join(SRC, 'data/checklist.json'), 'utf8'));
const checklistBike = JSON.parse(fs.readFileSync(path.join(SRC, 'data/checklist-bike.json'), 'utf8'));
// Checklist variants: dataset, storage key, forced tokens, filter keys shown
const VARIANTS = {
  car: { data: checklist, store: 'pdiguru-checklist', force: '', filters: null, title: 'Car PDI checklist' },
  ev: { data: checklist, store: 'pdiguru-checklist-ev', force: 'ev at', filters: ['extra'], title: 'EV PDI checklist' },
  bike: { data: checklistBike, store: 'pdiguru-checklist-bike', force: '', filters: null, title: 'Bike / scooter PDI checklist' },
  ebike: { data: checklistBike, store: 'pdiguru-checklist-ebike', force: 'electric', filters: ['type', 'extra'], title: 'EV bike / scooter PDI checklist' }
};
const variantOf = page => VARIANTS[page.only || page.variant || 'car'];
// Sections/items for a variant (EV drops petrol-only content)
function variantSections(v) {
  if (v === VARIANTS.ebike) return checklistBike.sections.filter(s => !s.only || s.only.includes('electric')).map(s => ({ ...s, items: s.items.filter(it => !it.only || !it.only.includes('petrol')) }));
  if (v !== VARIANTS.ev) return v.data.sections;
  return checklist.sections.filter(s => !s.only || s.only.includes('ev')).map(s => ({ ...s, items: s.items.filter(it => !it.only || it.only.includes('ev') || it.only.some(x => ['sunroof', 'adas', 'at'].includes(x))) }));
}
const vin = JSON.parse(fs.readFileSync(path.join(SRC, 'data/vin.json'), 'utf8'));
const redirects = JSON.parse(fs.readFileSync(path.join(SRC, 'data/redirects.json'), 'utf8'));
const TODAY = new Date().toISOString().slice(0, 10);
const errors = [], warnings = [];

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readDir = d => fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.md')).map(f => path.join(d, f)) : [];
const hash = s => crypto.createHash('md5').update(s).digest('hex').slice(0, 8);
const fmtDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function frontMatter(raw, file) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) { errors.push(`${file}: missing front matter`); return [{}, raw]; }
  const data = {}; let cur = null;
  for (const line of m[1].split('\n')) {
    if (/^\s*-\s+/.test(line) && cur) { data[cur].push(line.replace(/^\s*-\s+/, '').trim()); continue; }
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    cur = kv[1];
    data[cur] = kv[2] === '' ? [] : kv[2].trim().replace(/^"(.*)"$/, '$1');
  }
  return [data, m[2]];
}

// ---------- load content ----------
const pages = [];
for (const [dir, type] of [['guides', 'guide'], ['brands', 'brand'], ['models', 'model'], ['pages', 'page'], ['tools', 'tool']]) {
  for (const f of readDir(path.join(SRC, 'content', dir))) {
    const [fm, body] = frontMatter(fs.readFileSync(f, 'utf8'), f);
    if (fm.hold === 'true') continue;
    pages.push({ ...fm, type: fm.type || type, body, file: path.relative(ROOT, f) });
  }
}
const byKey = Object.fromEntries(pages.map(p => [p.key, p]));
for (const p of pages) {
  for (const k of ['key', 'path', 'title', 'description']) if (!p[k]) errors.push(`${p.file}: missing ${k}`);
  if (p.path && !/^\/([a-z0-9-]+\/)*$/.test(p.path)) errors.push(`${p.file}: bad path ${p.path}`);
}
const url = key => {
  if (key.startsWith('/')) return key;
  const p = byKey[key];
  if (!p) { errors.push(`unknown page key: ${key}`); return '/'; }
  return p.path;
};

// ---------- markdown ----------
function inline(s) {
  s = esc(s);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => {
    if (h.startsWith('page:')) { const [k, frag] = h.slice(5).split('#'); return `<a href="${url(k)}${frag ? '#' + frag : ''}">${t}</a>`; }
    if (/^https?:/.test(h)) return `<a href="${h}" rel="noopener" target="_blank">${t}</a>`;
    return `<a href="${h}">${t}</a>`;
  });
  return s;
}
const slugify = s => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function markdown(src, page) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = []; const toc = []; const faq = [];
  let i = 0, inFaq = false, lastQ = null;
  const para = [];
  const flush = () => { if (para.length) { const h = inline(para.join(' ')); out.push(`<p>${h}</p>`); if (inFaq && lastQ) lastQ.a.push(para.join(' ')); para.length = 0; } };
  while (i < lines.length) {
    const L = lines[i];
    if (!L.trim()) { flush(); i++; continue; }
    let m;
    if (/^<[a-z!]/.test(L)) { flush(); const raw = []; while (i < lines.length && lines[i].trim()) { raw.push(lines[i].replace(/\{\{url:([\w-]+)\}\}/g, (_, k) => url(k))); i++; } out.push(raw.join('\n')); continue; }
    if ((m = L.match(/^\[\[(\S+)\s*(.*?)\]\]$/))) { flush(); out.push(shortcode(m[1], m[2].trim(), page)); i++; continue; }
    if ((m = L.match(/^(#{2,3})\s+(.*)$/))) {
      flush();
      const lvl = m[1].length, txt = m[2], id = slugify(txt);
      if (lvl === 2) { inFaq = /frequently asked|^faq/i.test(txt); toc.push([id, txt]); lastQ = null; }
      if (lvl === 3 && inFaq) { lastQ = { q: txt, a: [] }; faq.push(lastQ); }
      out.push(`<h${lvl} id="${id}">${inline(txt)}</h${lvl}>`); i++; continue;
    }
    if (/^\s*[-*]\s+/.test(L) || /^\s*\d+\.\s+/.test(L)) {
      flush();
      const ordered = /^\s*\d+\./.test(L); const items = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]) || /^\s*\d+\.\s+/.test(lines[i]))) {
        items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '')); i++;
      }
      if (inFaq && lastQ) lastQ.a.push(items.join('. '));
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.map(t => `<li>${inline(t)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`); continue;
    }
    if (/^\|/.test(L)) {
      flush(); const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(rows[0]); const body = rows.slice(2).map(cells);
      out.push(`<div class="table"><table><thead><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^>\s?/.test(L)) {
      flush(); const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      const warn = /^\*\*(warning|safety)/i.test(q[0]);
      out.push(`<aside class="callout${warn ? ' warn' : ''}"><p>${inline(q.join(' '))}</p></aside>`); continue;
    }
    para.push(L.trim()); i++;
  }
  flush();
  return { html: out.join('\n'), toc, faq };
}

// ---------- shortcodes ----------
function shortcode(name, arg, page) {
  switch (name) {
    case 'cta': {
      const c = {
        checklist: ['Open the interactive PDI checklist', 'Tick items off on your phone at the showroom. Works offline, nothing is uploaded.', 'checklist'],
        'date-check': ['Check the manufacturing date', 'Paste the VIN or chassis number to see the build month and year.', 'date-check'],
        ev: ['EV PDI checklist', 'Battery, charging and high-voltage checks for electric cars.', 'ev-pdi-checklist'],
        complaints: ['Found a problem?', 'How to refuse delivery, get it in writing and escalate.', 'dealer-complaints'],
        report: ['Make a PDI report (PDF)', 'Turn your ticks into a report with the car details and every problem, ready to send to the dealer.', 'pdi-report'],
        december: ['Buying a car in December?', 'Year-end discounts are mostly on older stock. How to check the build month and judge the deal.', 'december-old-stock'],
        insurance: ['Insurance from the dealer or online?', 'What to check in the dealer\'s quote: IDV, add-ons, deductible and your no claim bonus.', 'new-car-insurance'],
        bike: ['Bike or scooter? Use the two-wheeler checklist', 'Chassis number, tyres, brakes, chain and battery checks for two-wheelers.', 'bike-checklist']
      }[arg];
      if (!c) { errors.push(`${page.file}: unknown cta ${arg}`); return ''; }
      return `<a class="cta" href="${url(c[2])}"><strong>${c[0]}</strong><span>${c[1]}</span></a>`;
    }
    case 'year-table': {
      const rows = []; for (let y = 2016; y <= 2030; y++) rows.push([vin.yearCodes[y - vin.yearStart], y]);
      const half = Math.ceil(rows.length / 2);
      return `<div class="table"><table class="codes"><thead><tr><th>10th character</th><th>Year</th><th>10th character</th><th>Year</th></tr></thead><tbody>${rows.slice(0, half).map((r, k) => `<tr><td><code>${r[0]}</code></td><td>${r[1]}</td>${rows[k + half] ? `<td><code>${rows[k + half][0]}</code></td><td>${rows[k + half][1]}</td>` : '<td></td><td></td>'}</tr>`).join('')}</tbody></table></div>`;
    }
    case 'month-table': {
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      let pairs;
      if (arg === 'tata') pairs = Object.entries(vin.tataMonths).map(([c, n]) => [c, months[n - 1]]);
      else pairs = [...vin.monthLetters].map((c, k) => [c, months[k]]);
      return `<div class="table"><table class="codes"><thead><tr><th>Code</th><th>Month</th><th>Code</th><th>Month</th></tr></thead><tbody>${pairs.slice(0, 6).map((r, k) => `<tr><td><code>${r[0]}</code></td><td>${r[1]}</td><td><code>${pairs[k + 6][0]}</code></td><td>${pairs[k + 6][1]}</td></tr>`).join('')}</tbody></table></div>`;
    }
    case 'vin-brands': {
      return `<div class="table"><table><thead><tr><th>Brand</th><th>Starts with</th><th>Year</th><th>Month</th></tr></thead><tbody>${vin.brands.map(b => `<tr><td>${esc(b.name)}</td><td><code>${b.wmi.join(', ')}</code></td><td>${typeof b.year === 'number' ? b.year + 'th character' : 'characters ' + b.year}</td><td>${typeof b.month === 'number' ? b.month + 'th character' : 'characters ' + b.month}</td></tr>`).join('')}</tbody></table></div>`;
    }
    case 'brand-vin': {
      const b = vin.brands.find(x => x.id === arg); if (!b) { errors.push(`${page.file}: unknown brand ${arg}`); return ''; }
      return `<dl class="facts"><div><dt>VIN starts with</dt><dd><code>${b.wmi.join('</code> or <code>')}</code></dd></div><div><dt>Year</dt><dd>${b.year}th character</dd></div><div><dt>Month</dt><dd>${typeof b.month === 'number' ? b.month + 'th character' : 'characters ' + b.month}</dd></div><div><dt>Where to find it</dt><dd>${esc(b.where)}</dd></div></dl>${b.note ? `<aside class="callout"><p>${esc(b.note)}</p></aside>` : ''}`;
    }
    case 'tool': {
      const f = path.join(SRC, 'tools', arg + '.html');
      if (!fs.existsSync(f)) { errors.push(`missing tool ${arg}`); return ''; }
      let h = fs.readFileSync(f, 'utf8');
      const v = variantOf(page);
      h = h.replace('{{kind}}', page.only || page.variant || 'car').replace('data-store="pdiguru-checklist"', `data-store="${v.store}" data-force="${v.force}"`);
      return h.replace(/\{\{checklist\}\}/g, renderChecklist(v)).replace(/\{\{filters\}\}/g, renderFilters(v)).replace(/\{\{reportjson\}\}/g, JSON.stringify(Object.fromEntries(Object.entries(VARIANTS).map(([k, x]) => [k, { store: x.store, force: x.force, title: x.title, path: ({ car: url('checklist'), ev: url('ev-pdi-checklist'), bike: url('bike-checklist'), ebike: url('ebike-checklist') })[k], filters: x.data.filters, sections: variantSections(x).map(sc => ({ id: sc.id, title: sc.title, only: sc.only, items: sc.items.map(it => ({ id: it.id, t: it.t, only: it.only })) })) }]))).replace(/</g, '\\u003c')).replace(/\{\{vinjson\}\}/g, JSON.stringify(vin).replace(/</g, '\\u003c')).replace(/\{\{url:([\w-]+)\}\}/g, (_, k) => url(k));
    }
    case 'list': {
      // [[list type]] by order · [[list type newest N]] newest first · [[list type start]] start-here picks · [[list type compact]] chips
      const [type, mode, n] = arg.split(/\s+/);
      let sel = pages.filter(p => p.type === type && !p.unlisted);
      const byOrder = (a, b) => (+a.order || 99) - (+b.order || 99);
      const pub = p => p.date || '';
      if (mode === 'newest') sel.sort((a, b) => pub(b).localeCompare(pub(a)) || (b.updated || '').localeCompare(a.updated || '') || byOrder(a, b));
      else if (mode === 'start') sel = sel.filter(p => p.start === 'true').sort(byOrder);
      if (mode === 'newest' && n === 'rest') sel = sel.filter(p => p.start !== 'true');
      if (mode === 'of') sel = sel.filter(p => p.parent === n).sort(byOrder);
      else sel.sort(byOrder);
      if (n && n !== 'rest' && mode !== 'of') sel = sel.slice(0, +n);
      if (!sel.length) return '';
      if (mode === 'compact') return `<div class="chips-row">${sel.map(p => `<a class="chip-link" href="${p.path}">${esc(p.crumb || p.card || p.title)}</a>`).join('')}</div>`;
      const isNew = p => (Date.parse(TODAY) - Date.parse(pub(p))) / 864e5 <= 45;
      const meta = p => mode === 'newest' && isNew(p) ? `<em class="card-date"><b>New</b> · ${fmtDate(pub(p))}</em>` : '';
      return `<div class="cards">${sel.map(p => `<a class="card" href="${p.path}">${meta(p)}<strong>${esc(p.card || p.title)}</strong><span>${esc(p.description)}</span></a>`).join('')}</div>`;
    }
    case 'model': {
      const f = path.join(SRC, 'data/models', arg + '.json');
      if (!fs.existsSync(f)) { errors.push(`${page.file}: unknown model ${arg}`); return ''; }
      const m = JSON.parse(fs.readFileSync(f, 'utf8'));
      const TAG = { cng: 'CNG', at: 'Automatic', manual: 'Manual', sunroof: 'Sunroof', adas: 'ADAS', diesel: 'Diesel' };
      const vinPin = { maruti: '3', tata: '2', hyundai: '4', kia: '2', mahindra: '3,2' }[m.brand] || '';
      return `<dl class="facts"><div><dt>Body</dt><dd>${esc(m.body)}</dd></div><div><dt>Engines</dt><dd>${esc(m.engines)}</dd></div><div><dt>Gearboxes</dt><dd>${esc(m.gearboxes)}</dd></div><div><dt>Latest update</dt><dd>${esc(m.update)}</dd></div></dl>
${m.note ? `<aside class="callout"><p>${m.note}</p></aside>` : ''}
<h2 id="variant-check">Did you get the right variant?</h2>
<p>Each trim adds to the one before it. Pick your trim to get a list of everything it should have, then tick each item off on the car.</p>
<div class="vcheck" data-model="${m.id}">
<label class="vc-pick">Your trim <select aria-label="Your ${esc(m.short)} trim"><option value="">Choose…</option>${m.trims.map(([t], i) => `<option value="${i}">${esc(t)}</option>`).join('')}</select></label>
<ol class="vc-trims">${m.trims.map(([t, pt, adds], i) => `<li data-i="${i}"><h3>${esc(t)}</h3><p class="tip">${esc(pt)}</p>${adds.length === 1 && adds[0] === 'Base trim' ? '<p class="small">Entry trim. Every trim above it includes its equipment.</p>' : `<ul>${adds.map(a => `<li><label><input type="checkbox" class="vc-box"> <span>${esc(a)}</span></label></li>`).join('')}</ul>`}</li>`).join('')}</ol>
<p class="small vc-note">Features are from published variant guides (checked ${fmtDate(m.checked)}). Carmakers revise equipment often: your brochure and the car's window sticker are the final word.</p>
</div>
<h2 id="model-checks">${esc(m.short)}-specific checks</h2>
<p>Do these on top of the full checklist. In the <a href="${url('checklist')}">PDI checklist</a>, choose: ${esc(m.filters)}.</p>
<ol class="cl static">${m.checks.map(([t, tip, only]) => `<li class="item"><div class="it-text"><span class="t">${esc(t)}${only ? ` <span class="badge alt">${TAG[only] || only}</span>` : ''}</span>${tip ? `<span class="tip">${esc(tip)}</span>` : ''}</div></li>`).join('')}</ol>
<h2 id="vin">Where to find the VIN on a ${esc(m.short)}</h2>
${shortcode('brand-vin', m.brand, page)}
${diagram('vin-car', vinPin, page)}
${shortcode('cta', 'checklist', page)}`;
    }
    case 'diagram': { const [n, hi] = arg.split(/\s+/); return diagram(n, hi || '', page); }
    case 'partner': {
      const [slot, subid] = arg.split(/\s+/);
      const c = (site.partners || {})[slot];
      if (!c || !c.enabled || !c.url) return `<!-- partner:${slot} (disabled) -->`;
      const href = c.url.replace('{subid}', encodeURIComponent(subid || c.subid || slot));
      return `<aside class="partner"><p class="partner-tag">Partner link</p><a class="btn" href="${href}" rel="sponsored noopener" target="_blank">${esc(c.label)} on ${esc(c.name)} ↗</a><p class="small">You compare and buy on ${esc(c.name)}'s own site, which is licensed for insurance. PDIGURU may earn a fee if you use this link. It does not change the price you pay, and we do not see your details.</p></aside>`;
    }
    case 'ad': return adSlot(arg || 'inline');
    default: errors.push(`${page.file}: unknown shortcode ${name}`); return '';
  }
}

function diagram(n, hi, page) { const h = drawDiagram(n, hi); if (!h) errors.push(`${page ? page.file : 'checklist'}: unknown diagram ${n}`); return h || ''; }
function renderFilters(v) {
  const fl = v.filters ? v.data.filters.filter(f => v.filters.includes(f.key)) : v.data.filters;
  return `<div class="filters" role="group" aria-label="Show checks for my vehicle">${fl.map(f => `<fieldset><legend>${f.label}</legend>${f.options.map(([val, l]) => `<label class="chip"><input type="${f.multi ? 'checkbox' : 'radio'}" name="${f.key}" value="${val}"${!f.multi && val === f.options[0][0] ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>`).join('')}</div>`;
}
function renderChecklist(v) {
  return variantSections(v).map(s => `<section class="cl-sec" id="sec-${s.id}"${s.only ? ` data-only="${s.only.join(' ')}"` : ''}><h2>${esc(s.title)} <span class="count" aria-live="polite"></span></h2>${s.intro ? `<p class="intro">${esc(s.intro)}</p>` : ''}${s.diagram ? diagram(s.diagram, '') : ''}<ol class="cl">${s.items.map(it => `<li class="item${it.key ? ' key' : ''}" data-id="${it.id}"${it.only ? ` data-only="${it.only.join(' ')}"` : ''}><div class="it-text"><span class="t">${esc(it.t)}${it.key ? ' <span class="badge">Must check</span>' : ''}</span>${it.tip ? `<span class="tip">${esc(it.tip)}${it.link ? ` <a href="${url(it.link)}">How to check</a>` : ''}</span>` : (it.link ? `<span class="tip"><a href="${url(it.link)}">How to check</a></span>` : '')}</div><div class="it-btns" hidden><button type="button" class="ok" aria-pressed="false" aria-label="OK: ${esc(it.t)}">OK</button><button type="button" class="bad" aria-pressed="false" aria-label="Problem: ${esc(it.t)}">Issue</button></div></li>`).join('')}</ol></section>`).join('\n');
}
const adSlot = name => site.adsEnabled && site.adsenseClient ? `<div class="ad" data-slot="${name}"><!-- ad:${name} --></div>` : `<!-- ad:${name} (disabled) -->`;

// ---------- layout ----------
const css = fs.readFileSync(path.join(SRC, 'assets/css/site.css'), 'utf8');
const js = fs.readFileSync(path.join(SRC, 'assets/js/site.js'), 'utf8');
const V = hash(css + js);
const IV = hash(fs.readFileSync(path.join(SRC, 'assets/img/favicon.svg'), 'utf8') + fs.readFileSync(path.join(SRC, 'assets/img/logo-512.png')).length);
const logo = fs.readFileSync(path.join(SRC, 'assets/img/logo-inline.svg'), 'utf8');
const heroOf = p => fs.existsSync(path.join(SRC, 'assets/hero', p.key + '.webp')) ? `/assets/hero/${p.key}.webp` : null;

function layout(p, body, extra) {
  const canonical = site.url + p.path;
  const hero = heroOf(p); const ogImg = site.url + (hero || '/assets/img/og.png');
  const title = p.seoTitle || `${p.title} | ${site.name}`;
  const crumbs = p.path === '/' ? [] : [['Home', '/'], ...(p.parent ? [[byKey[p.parent].card || byKey[p.parent].title, url(p.parent)]] : []), [p.crumb || p.card || p.title, p.path]];
  const ld = [];
  ld.push({ '@context': 'https://schema.org', '@type': 'Organization', '@id': site.url + '/#org', name: site.name, url: site.url + '/', logo: site.url + '/assets/img/logo-512.png', email: site.email });
  if (p.path === '/') ld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url: site.url + '/', inLanguage: 'en-IN', publisher: { '@id': site.url + '/#org' } });
  if (crumbs.length) ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], k) => ({ '@type': 'ListItem', position: k + 1, name: n, item: site.url + u })) });
  if (['guide', 'brand', 'model'].includes(p.type)) ld.push({ '@context': 'https://schema.org', '@type': 'Article', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated || p.date, author: { '@type': 'Organization', name: 'PDIGURU Editorial', url: site.url + '/about/' }, publisher: { '@id': site.url + '/#org' }, mainEntityOfPage: canonical, image: ogImg, inLanguage: 'en-IN' });
  if (p.type === 'tool') ld.push({ '@context': 'https://schema.org', '@type': 'WebApplication', name: p.card || p.title, url: canonical, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' }, description: p.description });
  if (extra.faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: extra.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a.join(' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '') } })) });

  const cur = k => url(k) === p.path || p.parent === k;
  const nav = site.nav.map(([l, k]) => Array.isArray(k)
    ? `<div class="dd"><button type="button" class="dd-btn${k.some(([, kk]) => cur(kk)) ? ' is-cur' : ''}" aria-expanded="false">${l}<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="dd-menu">${k.map(([ll, kk, sub]) => `<a href="${url(kk)}"${cur(kk) ? ' aria-current="page"' : ''}><strong>${ll}</strong>${sub ? `<span>${sub}</span>` : ''}</a>`).join('')}</div></div>`
    : `<a href="${url(k)}"${cur(k) ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  const analytics = site.cloudflareToken ? `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${site.cloudflareToken}"}'></script><!-- End Cloudflare Web Analytics -->` : '<!-- analytics: add cloudflareToken in src/site.json -->';
  const adsHead = site.adsEnabled && site.adsenseClient ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${site.adsenseClient}" crossorigin="anonymous"></script>` : '';
  const dateLine = ['guide', 'brand', 'model'].includes(p.type) ? `<p class="meta">By <a href="/about/">PDIGURU Editorial</a> · Updated <time datetime="${p.updated || p.date}">${fmtDate(p.updated || p.date)}</time>${p.read ? ` · ${p.read} min read` : ''}</p>` : '';
  const related = (p.related || []).map(k => byKey[k]).filter(Boolean);
  const sources = (p.sources || []).map(s => s.split(' | '));
  const toc = p.type === 'guide' && extra.toc.length > 3 ? `<details class="toc"><summary>On this page</summary><ol>${extra.toc.map(([id, t]) => `<li><a href="#${id}">${inline(t)}</a></li>`).join('')}</ol></details>` : '';

  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${canonical}">
${p.noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<meta name="theme-color" content="${site.themeColor}">
${site.googleVerification ? `<meta name="google-site-verification" content="${site.googleVerification}">` : ''}
<meta property="og:type" content="${['guide', 'brand', 'model'].includes(p.type) ? 'article' : 'website'}">
<meta property="og:site_name" content="${site.name}">
<meta property="og:locale" content="${site.locale}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico?v=${IV}" sizes="32x32">
<link rel="icon" href="/favicon.svg?v=${IV}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png?v=${IV}">
<link rel="manifest" href="/manifest.webmanifest?v=${IV}">
<link rel="stylesheet" href="/assets/css/site.css?v=${V}">
${hero && ['guide', 'brand', 'model'].includes(p.type) ? `<link rel="preload" as="image" href="${hero}">` : ''}
<script>try{if(sessionStorage.getItem('theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}</script>
${ld.map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n')}
${adsHead}
</head>
<body class="t-${p.type}">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
<a class="logo" href="/" aria-label="${site.name} home">${logo}</a>
<nav class="nav" id="nav" aria-label="Main">${nav}</nav>
<button class="icon theme" type="button" aria-label="Switch light or dark theme"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" fill="currentColor"/></svg></button>
<button class="icon menu" type="button" aria-label="Menu" aria-expanded="false" aria-controls="nav"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
</div></header>
<main id="main" class="wrap">
${crumbs.length ? `<nav class="crumbs" aria-label="Breadcrumb"><ol>${crumbs.map(([n, u], k) => k === crumbs.length - 1 ? `<li aria-current="page">${esc(n)}</li>` : `<li><a href="${u}">${esc(n)}</a></li>`).join('')}</ol></nav>` : ''}
<article class="${p.type}">
${p.hideH1 ? '' : `<header class="ph"><h1>${esc(p.h1 || p.title)}</h1>${p.lede ? `<p class="lede">${inline(p.lede)}</p>` : ''}${dateLine}</header>`}
${hero && ['guide', 'brand', 'model'].includes(p.type) ? `<figure class="hero-img"><img src="${hero}" width="1200" height="630" alt="${esc(p.h1 || p.title)}" fetchpriority="high" decoding="async"></figure>` : ''}
${toc}
${body}
${sources.length ? `<section class="sources"><h2 id="sources">Sources</h2><ul>${sources.map(([t, u]) => `<li><a href="${u}" rel="noopener" target="_blank">${esc(t)}</a></li>`).join('')}</ul><p class="small">Checked ${fmtDate(p.updated || p.date)}. Rules and portals change; if something here looks out of date, <a href="/contact/">tell us</a>.</p></section>` : ''}
</article>
${related.length ? `<aside class="related"><h2>Read next</h2><div class="cards">${related.map(r => `<a class="card" href="${r.path}"><strong>${esc(r.card || r.title)}</strong><span>${esc(r.description)}</span></a>`).join('')}</div></aside>` : ''}
${adSlot('footer')}
</main>
<footer class="foot"><div class="wrap">
<div><a class="logo" href="/" aria-label="${site.name} home">${logo}</a><p>${esc(site.tagline)}. Free, independent and not linked to any carmaker or dealer.</p></div>
<nav aria-label="Tools"><strong>Tools</strong><a href="${url('checklist')}">Car PDI Checklist</a><a href="${url('ev-pdi-checklist')}">EV Car PDI Checklist</a><a href="${url('bike-checklist')}">Bike PDI Checklist</a><a href="${url('ebike-checklist')}">EV Bike PDI Checklist</a><a href="${url('pdi-report')}">PDI Report</a><a href="${url('date-check')}">Manufacturing Date Check</a></nav>
<nav aria-label="Guides"><strong>Guides</strong><a href="${url('what-is-pdi')}">What is PDI?</a><a href="${url('how-pdi-is-done')}">How PDI is done</a><a href="${url('used-car-checklist')}">Used car checklist</a><a href="${url('guides')}">All guides</a></nav>
<nav aria-label="Site"><strong>PDIGURU</strong>${site.footer.map(([l, k]) => `<a href="${url(k)}">${l}</a>`).join('')}</nav>
</div><p class="wrap copy">© ${TODAY.slice(0, 4)} PDIGURU. Information only, not legal or mechanical advice.</p></footer>
<button class="totop" type="button" aria-label="Back to top" hidden>↑</button>
<script src="/assets/js/site.js?v=${V}" defer></script>
${analytics}
</body>
</html>
`;
}

// ---------- write ----------
const manifestFile = path.join(OUT, '.build-manifest.json');
const prev = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : [];
for (const f of prev) { const fp = path.join(OUT, f); if (fs.existsSync(fp)) fs.rmSync(fp); }
const written = [];
const write = (rel, content) => { const fp = path.join(OUT, rel); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, content); written.push(rel); };

const htmlByPath = {};
for (const p of pages) {
  const md = markdown(p.body, p);
  const html = layout(p, md.html, md);
  htmlByPath[p.path] = html;
  write(p.path === '/' ? 'index.html' : p.path.slice(1) + 'index.html', html);
  // SEO limits
  const t = p.seoTitle || `${p.title} | ${site.name}`;
  if (t.length > 65) warnings.push(`${p.path}: title ${t.length} chars`);
  if (p.description.length < 110 || p.description.length > 160) warnings.push(`${p.path}: description ${p.description.length} chars`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) errors.push(`${p.path}: needs exactly one h1`);
}

// 404
const p404 = { key: '404', path: '/404/', title: 'Page not found', description: 'This page does not exist. Try the PDI checklist, the manufacturing date check or the guides from PDIGURU instead.', type: 'page', noindex: true };
write('404.html', layout(p404, `<p>The page you were looking for has moved or never existed.</p>${shortcode('cta', 'checklist', p404)}${shortcode('cta', 'date-check', p404)}<p><a href="/blogs/">Browse all guides</a></p>`, { toc: [], faq: [] }));

// assets
const copyDir = (from, to) => { for (const f of fs.readdirSync(from)) { const s = path.join(from, f), d = path.join(to, f); if (fs.statSync(s).isDirectory()) copyDir(s, d); else write(path.relative(OUT, d), fs.readFileSync(s)); } };
copyDir(path.join(SRC, 'assets'), path.join(OUT, 'assets'));
if (fs.existsSync(path.join(SRC, 'downloads'))) copyDir(path.join(SRC, 'downloads'), path.join(OUT, 'downloads'));
for (const f of ['favicon.svg', 'favicon.ico']) if (fs.existsSync(path.join(SRC, 'assets/img', f))) write(f, fs.readFileSync(path.join(SRC, 'assets/img', f)));

// sitemap & robots
const indexable = pages.filter(p => !p.noindex);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map(p => `  <url><loc>${site.url}${p.path}</loc><lastmod>${p.updated || p.date}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /src/\nDisallow: /scripts/\n\nSitemap: ${site.url}/sitemap.xml\n`);
write('manifest.webmanifest', JSON.stringify({ name: 'PDIGURU', short_name: 'PDIGURU', start_url: '/pdi-checklist-for-cars-in-india/', display: 'standalone', background_color: '#ffffff', theme_color: site.themeColor, icons: [{ src: `/assets/img/icon-192.png?v=${IV}`, sizes: '192x192', type: 'image/png' }, { src: `/assets/img/logo-512.png?v=${IV}`, sizes: '512x512', type: 'image/png' }] }, null, 1));
const offline = [url('checklist'), url('date-check'), url('ev-pdi-checklist'), url('bike-checklist'), url('ebike-checklist'), url('pdi-report'), `/assets/css/site.css?v=${V}`, `/assets/js/site.js?v=${V}`, `/favicon.svg?v=${IV}`];
write('sw.js', `const C='pdiguru-${V}';const PRE=${JSON.stringify(offline)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(PRE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
e.respondWith(fetch(r).then(res=>{if(res.ok&&r.mode==='navigate'){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match(PRE[0]))))});
`);

// .htaccess (Hostinger / Apache / LiteSpeed)
const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactRules = Object.entries(redirects.exact).filter(([k]) => !k.startsWith('_')).map(([from, to]) => `RewriteRule ^${from.endsWith('/') ? rx(from.slice(1, -1)) + '/?' : rx(from.slice(1))}$ ${url(to)} [R=301,L]`);
const patRules = redirects.patterns.map(([from, to]) => `RewriteRule ${from.replace(/^\^\//, '^')} ${to.startsWith('/') ? to : url(to)} [R=301,L]`);
write('.htaccess', `# Generated by scripts/build.mjs — edit src/data/redirects.json instead.
Options -Indexes
DirectoryIndex index.html
ErrorDocument 404 /404.html

<IfModule mod_rewrite.c>
RewriteEngine On
# Force HTTPS and the bare domain
RewriteCond %{HTTPS} off [OR]
RewriteCond %{HTTP_HOST} ^www\\. [NC]
RewriteRule ^(.*)$ https://pdiguru.in/$1 [R=301,L]

# Hide source folders
RewriteRule ^(src|scripts|node_modules)(/|$) - [R=404,L]
RewriteRule ^(README\\.md|package\\.json|\\.build-manifest\\.json)$ - [R=404,L]

# Old WordPress URLs
${exactRules.join('\n')}
${patRules.join('\n')}
# Old WordPress query links (?p=123, ?s=search)
RewriteCond %{QUERY_STRING} (^|&)(p|page_id|s|cat|tag)= [NC]
RewriteRule ^$ /blogs/? [R=301,L]
RewriteRule ^(wp-admin|wp-login\\.php|xmlrpc\\.php|wp-json)(/|$) - [R=410,L]

# Add trailing slash to folder URLs
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_URI} !(\\.[a-z0-9]+|/)$ [NC]
RewriteCond %{DOCUMENT_ROOT}%{REQUEST_URI}/index.html -f
RewriteRule ^(.*)$ /$1/ [R=301,L]
</IfModule>

<IfModule mod_headers.c>
Header always set X-Content-Type-Options "nosniff"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
Header always set X-Frame-Options "SAMEORIGIN"
# CSS and JS are versioned (?v=), so they can be cached for a year
<FilesMatch "\\.(css|js|woff2)$">
Header set Cache-Control "public, max-age=31536000, immutable"
</FilesMatch>
# Images, icons and PDFs keep their names when redrawn, so re-check daily
<FilesMatch "\\.(svg|png|jpg|webp|ico|pdf)$">
Header set Cache-Control "public, max-age=86400"
</FilesMatch>
<FilesMatch "\\.(html|xml|txt|webmanifest)$|^sw\\.js$">
Header set Cache-Control "public, max-age=300, must-revalidate"
</FilesMatch>
</IfModule>
<IfModule mod_deflate.c>
AddOutputFilterByType DEFLATE text/html text/css application/javascript image/svg+xml application/json text/xml
</IfModule>
`);

// ---------- checks ----------
if (site.cloudflareToken) for (const f of written.filter(f => f.endsWith('.html'))) { if (!fs.readFileSync(path.join(OUT, f), 'utf8').includes(`"token": "${site.cloudflareToken}"`)) errors.push(`${f}: missing Cloudflare Web Analytics`); }
const known = new Set([...Object.keys(htmlByPath), '/404.html', '/sitemap.xml']);
for (const [p, html] of Object.entries(htmlByPath)) {
  for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) {
    const h = m[1];
    if (h.startsWith('/assets/') || h.startsWith('/downloads/') || /\.(svg|ico|webmanifest|png|xml|pdf)$/.test(h)) { if (!fs.existsSync(path.join(OUT, h))) errors.push(`${p}: missing file ${h}`); continue; }
    if (!known.has(h)) errors.push(`${p}: dead link ${h}`);
  }
  for (const m of html.matchAll(/href="#([^"]+)"/g)) if (!html.includes(`id="${m[1]}"`)) errors.push(`${p}: missing anchor #${m[1]}`);
}
for (const [from] of Object.entries(redirects.exact)) if (!from.startsWith('_') && known.has(from)) errors.push(`redirect source ${from} is also a live page`);

fs.writeFileSync(manifestFile, JSON.stringify(written.sort(), null, 1));
console.log(`Built ${pages.length} pages, ${written.length} files.`);
warnings.forEach(w => console.log('WARN ' + w));
if (errors.length) { errors.forEach(e => console.error('ERROR ' + e)); process.exit(1); }
console.log('OK: no errors.');
