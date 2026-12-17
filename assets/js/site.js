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
  const top = $('.totop');
  if (top) { addEventListener('scroll', () => { top.hidden = scrollY < 900; }, { passive: true }); top.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' })); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

  // ---------- checklist ----------
  const tool = $('#checklist-tool');
  if (tool) {
    const KEY = tool.dataset.store || 'pdiguru-checklist';
    const forced = tool.dataset.fuel || '';
    const S = Object.assign({ fuel: forced || 'petrol', gear: 'manual', extra: [], items: {}, notes: '' }, store.get(KEY) || {});
    if (forced) { S.fuel = forced; if (forced === 'ev') S.gear = 'at'; }
    const FUEL = ['petrol', 'diesel', 'cng', 'ev'], GEAR = ['manual', 'at'];
    $$('.it-btns', tool).forEach(b => b.hidden = false);
    $$('.filters input', tool).forEach(inp => {
      if (inp.name === 'extra') inp.checked = S.extra.includes(inp.value); else inp.checked = S[inp.name] === inp.value;
      inp.addEventListener('change', () => {
        if (inp.name === 'extra') S.extra = $$('.filters input[name=extra]:checked', tool).map(x => x.value); else S[inp.name] = inp.value;
        if (inp.name === 'fuel' && inp.value === 'ev') { S.gear = 'at'; const a = $('.filters input[name=gear][value=at]', tool); if (a) a.checked = true; }
        save(); apply();
      });
    });
    const visible = el => {
      const only = (el.dataset.only || '').split(' ').filter(Boolean);
      if (!only.length) return true;
      return only.some(t => (FUEL.includes(t) && t === S.fuel) || (GEAR.includes(t) && t === S.gear) || S.extra.includes(t));
    };
    const notes = $('#cl-notes', tool);
    if (notes) { notes.value = S.notes || ''; notes.addEventListener('input', () => { S.notes = notes.value; save(); }); }
    function save() { store.set(KEY, S); }
    function apply() {
      let tot = 0, done = 0; const issues = [];
      $$('.cl-sec', tool).forEach(sec => {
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
    const issueText = () => `Problems found at PDI (${new Date().toLocaleDateString('en-IN')}):\n` + tool._issues.map(([s, t], k) => `${k + 1}. ${s}: ${t}`).join('\n') + (S.notes ? `\n\nNotes: ${S.notes}` : '') + '\n\nChecked with the PDIGURU checklist: https://pdiguru.in/pdi-checklist-for-cars-in-india/';
    $('#cl-copy') && $('#cl-copy').addEventListener('click', async e => {
      const t = issueText();
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (x) { if (x.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Share or copy the list', 1800); } catch (x) {}
    });
    $('#cl-print').addEventListener('click', () => print());
    $('#cl-reset').addEventListener('click', () => {
      if (!confirm('Clear all ticks and notes on this phone?')) return;
      S.items = {}; S.notes = ''; if (notes) notes.value = ''; store.del(KEY); apply();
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
})();
