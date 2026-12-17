(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  document.documentElement.classList.add('js');

  // menu, theme, back to top
  const menu = $('.menu'), nav = $('#nav');
  menu && menu.addEventListener('click', () => { const o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', o); });
  document.addEventListener('click', e => { if (nav && nav.classList.contains('open') && !e.target.closest('.top')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); } });
  $('.theme') && $('.theme').addEventListener('click', () => {
    const d = document.documentElement.dataset.theme === 'dark';
    if (d) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = 'dark';
    try { sessionStorage.setItem('theme', d ? 'light' : 'dark'); } catch (e) {}
  });
  // menu dropdowns
  $$('.dd').forEach(dd => {
    const b = $('.dd-btn', dd);
    b.addEventListener('click', e => { e.stopPropagation(); const o = !dd.classList.contains('open'); $$('.dd.open').forEach(x => { x.classList.remove('open'); $('.dd-btn', x).setAttribute('aria-expanded', 'false'); }); dd.classList.toggle('open', o); b.setAttribute('aria-expanded', o); });
  });
  document.addEventListener('click', e => { if (!e.target.closest('.dd')) $$('.dd.open').forEach(x => { x.classList.remove('open'); $('.dd-btn', x).setAttribute('aria-expanded', 'false'); }); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('.dd.open').forEach(x => { x.classList.remove('open'); const b = $('.dd-btn', x); b.setAttribute('aria-expanded', 'false'); b.focus(); }); });
  const top = $('.totop');
  if (top) { addEventListener('scroll', () => { top.hidden = scrollY < 900; }, { passive: true }); top.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' })); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

  // ---------- checklist ----------
  const tool = $('#checklist-tool');
  if (tool) {
    const KEY = tool.dataset.store || 'pdiguru-checklist';
    const forced = (tool.dataset.force || '').split(' ').filter(Boolean);
    const S = Object.assign({ sel: null, items: {}, notes: '' }, store.get(KEY) || {});
    if (!S.sel) S.sel = S.fuel ? [S.fuel, S.gear].concat(S.extra || []).filter(Boolean) : null; // older saved format
    delete S.fuel; delete S.gear; delete S.extra;
    const inputs = $$('.filters input', tool);
    if (S.sel) inputs.forEach(i => { i.checked = S.sel.includes(i.value); });
    // every radio group needs one choice
    [...new Set(inputs.filter(i => i.type === 'radio').map(i => i.name))].forEach(n => { const g = inputs.filter(i => i.name === n); if (!g.some(i => i.checked)) g[0].checked = true; });
    const readSel = () => { S.sel = inputs.filter(i => i.checked).map(i => i.value); };
    readSel();
    $$('.it-btns', tool).forEach(b => b.hidden = false);
    inputs.forEach(inp => inp.addEventListener('change', () => {
      if (inp.value === 'ev' && inp.checked) { const a = inputs.find(i => i.name === 'gear' && i.value === 'at'); if (a) a.checked = true; }
      readSel(); save(); apply();
    }));
    const visible = el => {
      const only = (el.dataset.only || '').split(' ').filter(Boolean);
      return !only.length || only.some(t => S.sel.includes(t) || forced.includes(t));
    };
    const notes = $('#cl-notes', tool);
    if (notes) { notes.value = S.notes || ''; notes.addEventListener('input', () => { S.notes = notes.value; save(); }); }
    function save() { store.set(KEY, S); }
    function apply() {
      let tot = 0, done = 0; const issues = [];
      $$('.cl-sec', tool).forEach(sec => {
        if (!$('.item', sec)) return;
        const sv = visible(sec); sec.toggleAttribute('data-hide', !sv);
        let st = 0, sd = 0;
        $$('.item', sec).forEach(it => {
          const v = sv && visible(it); it.toggleAttribute('data-hide', !v);
          const state = S.items[it.dataset.id];
          it.classList.toggle('is-ok', state === 'ok'); it.classList.toggle('is-bad', state === 'bad');
          $('.ok', it).setAttribute('aria-pressed', state === 'ok'); $('.bad', it).setAttribute('aria-pressed', state === 'bad');
          if (!v) return;
          st++; if (state) sd++;
          if (state === 'bad') issues.push([$('h2', sec).firstChild.textContent.trim(), $('.t', it).firstChild.textContent.trim()]);
        });
        tot += st; done += sd;
        const c = $('.count', sec); if (c) c.textContent = st ? `${sd}/${st}` : '';
      });
      $('#cl-done').textContent = `${done} of ${tot} checked`;
      $('#cl-bar').style.width = tot ? (done / tot * 100) + '%' : '0';
      const box = $('#cl-issues');
      box.hidden = !issues.length;
      $('#cl-issue-list').innerHTML = issues.map(([s, t]) => `<li><strong>${s}:</strong> ${t}</li>`).join('');
      tool._issues = issues;
    }
    tool.addEventListener('click', e => {
      const b = e.target.closest('.it-btns button'); if (!b) return;
      const id = b.closest('.item').dataset.id, val = b.classList.contains('ok') ? 'ok' : 'bad';
      S.items[id] = S.items[id] === val ? undefined : val; if (!S.items[id]) delete S.items[id];
      save(); apply();
    });
    const issueText = () => `Problems found at PDI (${new Date().toLocaleDateString('en-IN')}):\n` + tool._issues.map(([s, t], k) => `${k + 1}. ${s}: ${t}`).join('\n') + (S.notes ? `\n\nNotes: ${S.notes}` : '') + `\n\nChecked with the PDIGURU checklist: ${location.origin}${location.pathname}`;
    $('#cl-copy') && $('#cl-copy').addEventListener('click', async e => {
      const t = issueText();
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (x) { if (x.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Share or copy the list', 1800); } catch (x) {}
    });
    $('#cl-print').addEventListener('click', () => print());
    $('#cl-reset').addEventListener('click', () => {
      if (!confirm('Clear all ticks and notes on this phone?')) return;
      S.items = {}; S.notes = ''; if (notes) notes.value = ''; store.del(KEY); readSel(); apply();
    });
    apply();
  }

  // ---------- manufacturing date ----------
  const dec = $('#vin-tool');
  if (dec) {
    const D = JSON.parse($('#vin-data').textContent);
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const inp = $('#vin'), sel = $('#vin-brand'), alt = $('#vin-alt'), altWrap = $('#vin-alt-wrap'), out = $('#vin-out'), chars = $('#vin-chars');
    sel.innerHTML = '<option value="">Detect from VIN</option>' + D.brands.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
    const yearOf = c => { const i = D.yearCodes.indexOf(c); return i < 0 ? null : D.yearStart + i; };
    const monthOf = (c, b) => { if (b.monthCodes === 'tata') return D.tataMonths[c] || null; const i = D.monthLetters.indexOf(c); return i < 0 ? null : i + 1; };
    const ageText = (y, m) => {
      const now = new Date(); const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
      if (months < 0) return '<p class="warn">That date is in the future. Re-check the characters, or confirm on the door-frame label.</p>';
      if (months <= 3) return `<p class="good">About ${months || 'less than 1'} month${months === 1 ? '' : 's'} old. Fresh stock.</p>`;
      if (months <= 6) return `<p>About ${months} months old. Normal for many models, but worth knowing before you sign.</p>`;
      return `<p class="warn">About ${months} months old. Older stock: ask why, ask for a better deal, and check the tyres, battery and paint closely.</p>`;
    };
    const run = () => {
      const v = inp.value.toUpperCase().replace(/[^A-Z0-9~*]/g, '');
      if (inp.value !== v && document.activeElement === inp) { const p = inp.selectionStart; inp.value = v; inp.setSelectionRange(p, p); }
      let b = D.brands.find(x => x.id === sel.value) || D.brands.find(x => x.wmi.some(w => v.startsWith(w)));
      const ypos = b && typeof b.year === 'number' ? b.year : null, mpos = b && typeof b.month === 'number' ? b.month : null;
      chars.innerHTML = [...v].map((c, k) => `<span class="${k + 1 === ypos ? 'y' : ''}${k + 1 === mpos ? 'm' : ''}">${c}<small>${k + 1}</small></span>`).join('');
      altWrap.hidden = !(b && b.alt && /^(00|11)$/.test(v.slice(9, 11)));
      if (v.length < 10) { out.innerHTML = v ? '<p class="hint">Keep typing: at least 10 characters are needed.</p>' : ''; return; }
      const bad = /[IOQ]/.test(v.slice(0, 17)) ? '<p class="warn">The letters I, O and Q are not used in a VIN. Check for 1 and 0.</p>' : '';
      if (!b) { const y = yearOf(v[9]); out.innerHTML = `${bad}<p>We could not tell the brand from <code>${v.slice(0, 3)}</code>. Pick it from the list.</p>${y ? `<p>On most cars the 10th character is the model year: <code>${v[9]}</code> = <strong>${y}</strong>.</p>` : ''}`; return; }
      let y = null, m = null, how = '';
      if (b.id === 'toyota') {
        if (v.length >= 22) { m = +v.slice(18, 20); y = 2000 + +v.slice(20, 22); how = `characters 19–20 (<code>${v.slice(18, 20)}</code>) and 21–22 (<code>${v.slice(20, 22)}</code>)`; if (!(m >= 1 && m <= 12)) m = null; }
      } else {
        let yc = v[ypos - 1], mc = v[mpos - 1];
        if (b.alt && /^(00|11)$/.test(v.slice(9, 11))) {
          const a = alt.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (a.length === 2) { mc = a[0]; yc = a[1]; how = `the code after the X in the engine bay (<code>${a}</code>)`; }
          else { out.innerHTML = `${bad}<p>This ${b.name} VIN shows <code>${v.slice(9, 11)}</code> in places 10–11, so the date is not in it.</p><p>Type the two characters after the <strong>X</strong> on the engine-bay marking in the box above.</p>`; return; }
        } else how = `the ${ypos}th character (<code>${yc || '?'}</code>) for the year and the ${mpos}th (<code>${mc || '?'}</code>) for the month`;
        y = yc ? yearOf(yc) : null; m = mc ? monthOf(mc, b) : null;
      }
      const need = b.length === '19' && v.length < 19 ? `<p class="hint">${b.name} puts the month in the 19th character. The papers often show only 17. Read the full number stamped on the car.</p>` : (b.id === 'toyota' && v.length < 22 ? '<p class="hint">Toyota needs the longer 22-character frame number from the car.</p>' : '');
      if (!y) { out.innerHTML = `${bad}<p class="warn">We could not read a year for ${b.name}. Check the characters and try again.</p>${need}`; return; }
      out.innerHTML = `${bad}<div class="result"><p class="hint">${b.name} · read from ${how}</p><p class="big">${m ? MONTHS[m - 1] + ' ' : ''}${y}</p>${m ? ageText(y, m) : `<p>Month not found${need ? '' : ' in this number'}. Year only.</p>`}${need}${b.note ? `<p class="hint">${b.note}</p>` : ''}<p class="hint">Codes come from published guides, not from the carmaker. Always confirm against the label on the door frame, Form 22 or the invoice.</p></div>`;
    };
    [inp, sel, alt].forEach(el => el.addEventListener('input', run));
    run();

    const t = $('#dot'), tout = $('#dot-out');
    t && t.addEventListener('input', () => {
      const d = t.value.replace(/\D/g, '').slice(-4);
      if (d.length < 4) { tout.innerHTML = ''; return; }
      const w = +d.slice(0, 2), y = 2000 + +d.slice(2);
      if (w < 1 || w > 53) { tout.innerHTML = '<p class="warn">The first two digits are the week, so they must be 01 to 53.</p>'; return; }
      const dt = new Date(Date.UTC(y, 0, 1 + (w - 1) * 7));
      const months = (new Date().getFullYear() - y) * 12 + new Date().getMonth() - dt.getUTCMonth();
      tout.innerHTML = `<div class="result"><p class="big">Week ${w}, ${y}</p><p>Made around ${MONTHS[dt.getUTCMonth()]} ${y}${months >= 0 ? `, about ${months} month${months === 1 ? '' : 's'} ago` : ''}.</p>${months > 12 ? '<p class="warn">More than a year old on a new car. Ask about it.</p>' : ''}</div>`;
    });
  }
  // ---------- PDI report ----------
  const rep = $('#report-tool');
  if (rep) {
    const R = JSON.parse($('#report-data').textContent);
    const DK = 'pdiguru-report';
    const D = Object.assign({ kind: 'car' }, store.get(DK) || {});
    const qk = new URLSearchParams(location.search).get('kind'); if (R[qk]) D.kind = qk;
    const fields = $$('[data-f]', rep);
    fields.forEach(f => { f.value = D[f.dataset.f] || ''; f.addEventListener('input', () => { D[f.dataset.f] = f.value; store.set(DK, D); }); });
    if (!D.date) { const t = new Date(); $('[data-f=date]', rep).value = D.date = new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
    const kinds = $$('input[name=kind]', rep);
    kinds.forEach(k => { k.checked = k.value === D.kind; k.addEventListener('change', () => { D.kind = k.value; store.set(DK, D); draw(); }); });
    const links = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.path]));
    function collect() {
      const v = R[D.kind], st = store.get(v.store) || {};
      const sel = (st.sel || (st.fuel ? [st.fuel, st.gear].concat(st.extra || []) : null) || v.filters.filter(f => !f.multi).map(f => f.options[0][0])).concat(v.force.split(' ').filter(Boolean));
      const vis = o => !o || o.some(t => sel.includes(t));
      const secs = v.sections.filter(s => vis(s.only)).map(s => ({ title: s.title, items: s.items.filter(i => vis(i.only)).map(i => ({ t: i.t, s: (st.items || {})[i.id] || '' })) }));
      const all = secs.flatMap(s => s.items);
      return { v, secs, notes: st.notes || '', ok: all.filter(i => i.s === 'ok').length, bad: all.filter(i => i.s === 'bad').length, tot: all.length };
    }
    function draw() {
      const c = collect();
      $('#rp-open').href = links[D.kind];
      const issues = c.secs.flatMap(s => s.items.filter(i => i.s === 'bad').map(i => `<li><strong>${s.title}:</strong> ${i.t}</li>`));
      $('#rp-summary').innerHTML = `<p class="hint">From your ${c.v.title} on this phone</p><div class="stats"><span class="ok">${c.ok} OK</span><span class="bad">${c.bad} issues</span><span>${c.tot - c.ok - c.bad} not checked</span></div>${issues.length ? `<ol>${issues.join('')}</ol>` : (c.ok ? '<p>No issues marked.</p>' : `<p>Nothing marked yet. <a href="${links[D.kind]}">Open the checklist</a> and mark items OK or Issue; they appear here automatically.</p>`)}`;
    }
    draw();
    addEventListener('pageshow', draw); addEventListener('focus', draw);
    $('#rp-clear').addEventListener('click', () => { if (!confirm('Clear the vehicle details on this phone?')) return; fields.forEach(f => { f.value = ''; }); Object.keys(D).forEach(k => k !== 'kind' && delete D[k]); store.set(DK, D); });
    const loadPdf = () => window.jspdf ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/assets/js/vendor/jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ok({ d: c.toDataURL('image/png'), w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = () => ok(null); i.src = src; });
    $('#rp-pdf').addEventListener('click', async e => {
      const btn = e.currentTarget, label = btn.textContent; btn.disabled = true; btn.textContent = 'Making PDF…';
      try {
        await loadPdf(); const logo = await loadImg('/assets/img/logo-horizontal.png');
        const c = collect(); const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
        const W = 210, M = 16, G = [27, 127, 51], INK = [20, 25, 26], MUTE = [95, 105, 100], RED = [196, 48, 43];
        let y = 0;
        const head = () => { doc.setFillColor(234, 244, 236); doc.rect(0, 0, W, 24, 'F'); if (logo) doc.addImage(logo.d, 'PNG', M, 6, 12 * logo.w / logo.h, 12); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...INK); doc.text('PDI Report', W - M, 12, { align: 'right' }); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTE); doc.text(c.v.title, W - M, 18, { align: 'right' }); y = 34; };
        const need = h => { if (y + h > 280) { doc.addPage(); head(); } };
        const h2 = t => { need(14); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...G); doc.text(t, M, y); y += 2; doc.setDrawColor(214, 229, 218); doc.line(M, y, W - M, y); y += 6; };
        const para = (t, size = 10, color = INK, indent = 0) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(...color); const ls = doc.splitTextToSize(t, W - 2 * M - indent); ls.forEach(l => { need(6); doc.text(l, M + indent, y); y += size * 0.45; }); y += 1.5; };
        head();
        h2('Vehicle details');
        const rows = [['Make and model', D.model], ['Variant and colour', D.variant], ['VIN / chassis no.', (D.vin || '').toUpperCase()], ['Engine / motor no.', (D.engine || '').toUpperCase()], ['Manufacturing month', D.mfg], ['Odometer (km)', D.odo], ['Dealer', D.dealer], ['Sales advisor', D.advisor], ['Inspection date', D.date ? new Date(D.date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : ''], ['Inspected by', D.by]];
        doc.setFontSize(10);
        for (let k = 0; k < rows.length; k += 2) { need(8); [0, 1].forEach(j => { const r = rows[k + j]; if (!r) return; const x = M + j * 90; doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTE); doc.setFontSize(8); doc.text(r[0].toUpperCase(), x, y); doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK); doc.setFontSize(10.5); doc.text(doc.splitTextToSize(r[1] || '—', 86)[0], x, y + 5); }); y += 12; }
        h2('Summary');
        const boxes = [[`${c.ok}`, 'OK', [227, 245, 235], [19, 128, 75]], [`${c.bad}`, 'Issues', [253, 232, 231], RED], [`${c.tot - c.ok - c.bad}`, 'Not checked', [238, 242, 239], MUTE]];
        boxes.forEach(([n, l, bg, fg], k) => { const x = M + k * 60; doc.setFillColor(...bg); doc.roundedRect(x, y, 54, 18, 3, 3, 'F'); doc.setTextColor(...fg); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(n, x + 6, y + 11); doc.setFontSize(10); doc.text(l, x + 20, y + 11); });
        y += 26;
        const issues = c.secs.flatMap(s => s.items.filter(i => i.s === 'bad').map(i => `${s.title}: ${i.t}`));
        h2(issues.length ? `Problems found (${issues.length})` : 'Problems found');
        if (issues.length) issues.forEach((t, k) => para(`${k + 1}. ${t}`, 10.5, RED)); else para('No problems were marked during this inspection.');
        if (D.notes || c.notes) { h2('Notes'); if (D.notes) para(D.notes); if (c.notes) para(c.notes); }
        h2('Full checklist');
        c.secs.forEach(s => {
          need(12); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...INK); doc.text(s.title, M, y); y += 5.5;
          s.items.forEach(i => {
            const ls = doc.splitTextToSize(i.t, W - 2 * M - 30); need(ls.length * 4.6 + 2);
            const [lab, col] = i.s === 'ok' ? ['OK', [19, 128, 75]] : i.s === 'bad' ? ['ISSUE', RED] : ['—', MUTE];
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...col); doc.text(lab, M, y);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK); ls.forEach((l, k) => doc.text(l, M + 16, y + k * 4.4)); y += ls.length * 4.4 + 1.6;
          });
          y += 3;
        });
        need(40); h2('Sign-off');
        para('The problems listed above were shown to the dealer before the delivery note was signed.', 9.5, MUTE);
        y += 10; doc.setDrawColor(150); doc.line(M, y, M + 75, y); doc.line(W - M - 75, y, W - M, y); doc.setFontSize(9); doc.setTextColor(...MUTE); doc.text('Buyer: name, signature, date', M, y + 5); doc.text('Dealer representative: name, signature, date', W - M - 75, y + 5);
        const n = doc.getNumberOfPages();
        for (let k = 1; k <= n; k++) { doc.setPage(k); doc.setFontSize(8); doc.setTextColor(...MUTE); doc.text('Made with the free PDI checklist at pdiguru.in. General information, not mechanical or legal advice.', M, 291); doc.text(`Page ${k} of ${n}`, W - M, 291, { align: 'right' }); }
        const name = ['PDI-report', (D.model || '').replace(/[^A-Za-z0-9]+/g, '-'), D.date].filter(Boolean).join('-').replace(/-+/g, '-') + '.pdf';
        doc.save(name);
      } catch (err) { alert('Sorry, the PDF could not be made. Try the Print option on the checklist page instead.'); }
      btn.disabled = false; btn.textContent = label;
    });
  }
  // ---------- model variant check ----------
  $$('.vcheck').forEach(vc => {
    const sel = $('select', vc), items = $$('.vc-trims>li', vc);
    sel.addEventListener('change', () => {
      const n = sel.value === '' ? -1 : +sel.value;
      items.forEach((li, i) => { li.classList.toggle('off', n >= 0 && i > n); li.classList.toggle('inherited', n >= 0 && i < n); });
    });
  });
})();
