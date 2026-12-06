/**
 * Data Sheet: any Excel / CSV shown with its own headings, Excel-style
 * multi-select filters on every column, sorting, and print / export of the
 * filtered rows.
 */
const DataSheet = (() => {
    let current = null;          // the sheet object the filters belong to
    let filters = {};            // colIdx -> Set of allowed display values
    let sort = null;             // { col, dir: 1 | -1 }
    let search = '';
    let page = 1;
    const PAGE = 200;
    const BLANK = '(Blanks)';
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const val = (r, c) => { const v = String(r[c] ?? '').trim(); return v === '' ? BLANK : v; };

    function sync(sheet) {
        if (sheet !== current) { current = sheet; filters = {}; sort = null; search = ''; page = 1; }
    }

    const numRe = /^-?\d+(\.\d+)?$/;
    function cmp(a, b) {
        if (a === BLANK) return b === BLANK ? 0 : 1;
        if (b === BLANK) return -1;
        if (numRe.test(a) && numRe.test(b) && a.length < 16 && b.length < 16) return a - b;
        return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    }

    /** Apply the sheet filters + sort + search to any list of rows of the current sheet */
    function apply(rows, exceptCol) {
        const fs = Object.entries(filters).filter(([c]) => +c !== exceptCol);
        const q = search.toLowerCase();
        let out = rows.filter(r => fs.every(([c, set]) => set.has(val(r, +c))) && (!q || r.some(v => String(v ?? '').toLowerCase().includes(q))));
        if (sort && exceptCol === undefined) out = out.slice().sort((a, b) => cmp(val(a, sort.col), val(b, sort.col)) * sort.dir);
        return out;
    }
    function active() { return Object.keys(filters).length > 0 || !!sort || !!search; }

    /* ---------------- Page ---------------- */
    function render() {
        const d = App.data(); const sh = d.sheet;
        const body = $('ds-body');
        if (!sh) {
            $('ds-toolbar').innerHTML = '';
            body.innerHTML = `<div class="ds-empty"><i class="fas fa-table"></i><p>Open any Excel or CSV file to see it here with filters.</p>
              <button class="btn btn-primary" onclick="App.navigateTo('upload')"><i class="fas fa-folder-open"></i> Open a file</button></div>`;
            return;
        }
        sync(sh);
        const raw = App.sheetSource();
        const sheets = raw?.sheets || [];
        $('ds-toolbar').innerHTML = `
          <div class="ds-file"><i class="fas fa-file-excel"></i> <b>${esc(sh.name)}</b></div>
          ${sheets.length > 1 ? `<label class="ds-lbl">Sheet <select id="ds-sheet">${sheets.map(n => `<option ${n === raw.sheetName ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
          ${raw ? `<label class="ds-lbl" title="Row number in the file that holds the column headings">Heading row <input id="ds-hr" type="number" min="1" value="${raw.headerRow}"> <button class="btn btn-secondary btn-sm" id="ds-hr-auto">Auto</button></label>` : ''}
          <div class="ds-search"><i class="fas fa-search"></i><input id="ds-search" placeholder="Search all columns…" value="${esc(search)}"></div>
          <button class="btn btn-secondary btn-sm" id="ds-clear" ${active() ? '' : 'disabled'}><i class="fas fa-filter-circle-xmark"></i> Clear filters</button>
          <button class="btn btn-secondary btn-sm" id="ds-xlsx"><i class="fas fa-file-excel"></i> Export Excel</button>
          <button class="btn btn-primary btn-sm" id="ds-print"><i class="fas fa-print"></i> Print</button>`;
        bindToolbar(raw);
        renderTable();
    }

    function renderTable() {
        const sh = current; if (!sh) return;
        const base = App.sheetBaseRows();
        const rows = apply(base);
        const cols = Settings.sheetColumns(sh.headers);
        const pages = Math.max(1, Math.ceil(rows.length / PAGE)); if (page > pages) page = pages;
        const slice = rows.slice((page - 1) * PAGE, page * PAGE);
        const chips = Object.entries(filters).map(([c, set]) => `<span class="ds-chip">${esc(sh.headers[c])}: ${set.size === 1 ? esc([...set][0]) : set.size + ' values'} <button data-unfilter="${c}">&times;</button></span>`).join('');
        $('ds-body').innerHTML = `
          <div class="ds-status"><b>${rows.length.toLocaleString()}</b> of ${base.length.toLocaleString()} rows · ${cols.length} of ${sh.headers.length} columns ${chips ? '· ' + chips : ''}
            ${cols.length < sh.headers.length ? '<a href="#" id="ds-showcols">show all columns</a>' : ''}</div>
          <div class="ds-wrap"><table class="ds-table"><thead><tr><th class="ds-rn">#</th>${cols.map(c => {
              const on = filters[c], s = sort && sort.col === c ? (sort.dir > 0 ? 'fa-arrow-down-a-z' : 'fa-arrow-up-z-a') : '';
              return `<th><div class="ds-th"><span>${esc(sh.headers[c])}</span>${s ? `<i class="fas ${s} ds-sorted"></i>` : ''}<button class="ds-fbtn ${on ? 'on' : ''}" data-col="${c}" title="Filter / sort"><i class="fas ${on ? 'fa-filter' : 'fa-caret-down'}"></i></button></div></th>`;
          }).join('')}</tr></thead>
          <tbody>${slice.map((r, i) => `<tr><td class="ds-rn">${(page - 1) * PAGE + i + 1}</td>${cols.map(c => `<td>${esc(r[c])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="ds-none">No rows match the filters.</td></tr>`}</tbody></table></div>
          ${pages > 1 ? `<div class="ds-pager"><button class="btn btn-secondary btn-sm" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''}>&lsaquo; Prev</button> Page ${page} of ${pages} <button class="btn btn-secondary btn-sm" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''}>Next &rsaquo;</button></div>` : ''}`;
        $('ds-body').querySelectorAll('.ds-fbtn').forEach(b => b.onclick = e => { e.stopPropagation(); openMenu(+b.dataset.col, b); });
        $('ds-body').querySelectorAll('[data-unfilter]').forEach(b => b.onclick = () => { delete filters[b.dataset.unfilter]; changed(); });
        $('ds-body').querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { page = +b.dataset.pg; renderTable(); });
        const sc = $('ds-showcols'); if (sc) sc.onclick = e => { e.preventDefault(); Settings.get().sheetCols.hidden = []; Settings.save(); renderTable(); };
        const cl = $('ds-clear'); if (cl) cl.disabled = !active();
    }

    function changed() { page = 1; renderTable(); }

    function bindToolbar(raw) {
        const s = $('ds-search'); let t;
        s.oninput = () => { clearTimeout(t); t = setTimeout(() => { search = s.value.trim(); changed(); }, 250); };
        $('ds-clear').onclick = () => { filters = {}; sort = null; search = ''; s.value = ''; changed(); };
        $('ds-print').onclick = () => { Settings.set('print', { layout: 'sheet' }); App.navigateTo('print-preview'); };
        $('ds-xlsx').onclick = () => Reports.exportSheetExcel(current, App.sheetRows('filtered'));
        const sel = $('ds-sheet'); if (sel) sel.onchange = () => App.reopenSheet(sel.value, 'auto');
        const hr = $('ds-hr'); if (hr) hr.onchange = () => App.reopenSheet(raw.sheetName, hr.value);
        const au = $('ds-hr-auto'); if (au) au.onclick = () => App.reopenSheet(raw.sheetName, 'auto');
    }

    /* ---------------- Excel-style filter menu ---------------- */
    function closeMenu() { const m = $('ds-menu'); if (m) m.remove(); document.removeEventListener('mousedown', outside); }
    function outside(e) { const m = $('ds-menu'); if (m && !m.contains(e.target)) closeMenu(); }

    function openMenu(col, anchor) {
        closeMenu();
        const sh = current;
        const counts = new Map();
        for (const r of apply(App.sheetBaseRows(), col)) { const v = val(r, col); counts.set(v, (counts.get(v) || 0) + 1); }
        const values = [...counts.keys()].sort(cmp);
        const chosen = new Set(filters[col] ? [...filters[col]].filter(v => counts.has(v)) : values);
        let q = '';
        const LIMIT = 1000;

        const m = document.createElement('div'); m.id = 'ds-menu'; m.className = 'ds-menu';
        m.innerHTML = `
          <div class="ds-mtitle">${esc(sh.headers[col])}</div>
          <button class="ds-mi" data-sort="1"><i class="fas fa-arrow-down-a-z"></i> Sort A to Z / smallest first</button>
          <button class="ds-mi" data-sort="-1"><i class="fas fa-arrow-up-z-a"></i> Sort Z to A / largest first</button>
          <button class="ds-mi" data-clear ${filters[col] ? '' : 'disabled'}><i class="fas fa-filter-circle-xmark"></i> Clear filter from this column</button>
          <div class="ds-msearch"><i class="fas fa-search"></i><input placeholder="Search values…"></div>
          <div class="ds-mlist"></div>
          <div class="ds-mfoot"><span class="ds-mcount"></span><button class="btn btn-secondary btn-sm" data-cancel>Cancel</button><button class="btn btn-primary btn-sm" data-ok>OK</button></div>`;
        document.body.appendChild(m);
        const r = anchor.getBoundingClientRect();
        m.style.top = Math.min(r.bottom + 4, window.innerHeight - m.offsetHeight - 8) + 'px';
        m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 8)) + 'px';

        const list = m.querySelector('.ds-mlist');
        const shown = () => (q ? values.filter(v => v.toLowerCase().includes(q)) : values);
        function draw() {
            const vis = shown();
            const allOn = vis.length > 0 && vis.every(v => chosen.has(v));
            list.innerHTML = `<label class="ds-mrow ds-mall"><input type="checkbox" data-all ${allOn ? 'checked' : ''}> (Select All${q ? ' search results' : ''})</label>` +
                vis.slice(0, LIMIT).map((v, i) => `<label class="ds-mrow"><input type="checkbox" data-i="${i}" ${chosen.has(v) ? 'checked' : ''}> <span>${esc(v)}</span><em>${counts.get(v)}</em></label>`).join('') +
                (vis.length > LIMIT ? `<div class="ds-mmore">Showing first ${LIMIT} of ${vis.length.toLocaleString()} values. Type to search.</div>` : '') +
                (!vis.length ? '<div class="ds-mmore">No values match.</div>' : '');
            const all = list.querySelector('[data-all]');
            if (!allOn && vis.some(v => chosen.has(v))) all.indeterminate = true;
            all.onchange = () => { vis.forEach(v => all.checked ? chosen.add(v) : chosen.delete(v)); draw(); };
            list.querySelectorAll('[data-i]').forEach(cb => cb.onchange = () => { const v = vis[+cb.dataset.i]; cb.checked ? chosen.add(v) : chosen.delete(v); count(); const a = list.querySelector('[data-all]'); const on = vis.every(x => chosen.has(x)); a.checked = on; a.indeterminate = !on && vis.some(x => chosen.has(x)); });
            count();
        }
        function count() { m.querySelector('.ds-mcount').textContent = `${chosen.size.toLocaleString()} of ${values.length.toLocaleString()} selected`; m.querySelector('[data-ok]').disabled = chosen.size === 0; }
        draw();

        const si = m.querySelector('.ds-msearch input'); si.focus();
        si.oninput = () => {
            q = si.value.trim().toLowerCase();
            if (q) { chosen.clear(); shown().forEach(v => chosen.add(v)); } // like Excel: searching selects the matches
            else { chosen.clear(); (filters[col] ? [...filters[col]] : values).forEach(v => counts.has(v) && chosen.add(v)); }
            draw();
        };
        si.onkeydown = e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') closeMenu(); };
        function ok() {
            if (chosen.size === values.length) delete filters[col];
            else filters[col] = new Set(chosen);
            closeMenu(); changed();
        }
        m.querySelector('[data-ok]').onclick = ok;
        m.querySelector('[data-cancel]').onclick = closeMenu;
        m.querySelector('[data-clear]').onclick = () => { delete filters[col]; closeMenu(); changed(); };
        m.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { sort = { col, dir: +b.dataset.sort }; closeMenu(); changed(); });
        setTimeout(() => document.addEventListener('mousedown', outside), 0);
    }

    return { render, apply: rows => (current && App.data().sheet === current ? apply(rows) : rows), active, reset: () => { current = null; } };
})();
