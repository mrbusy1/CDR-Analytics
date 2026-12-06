/* ============================================================
   Print Preview — live, paginated preview with quick options,
   Print (Windows print dialog) and Save as PDF.
   ============================================================ */

const PrintPreview = (() => {
    const $ = id => document.getElementById(id);
    let scope = 'filtered';
    let lastURL = null;
    let timer = null;

    function options() {
        const P = Settings.get().print;
        const sel = (key, opts) => `<select data-k="${key}">${opts.map(([v, t]) => `<option value="${v}" ${String(P[key]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
        const chk = (key, t) => `<label class="chk"><input type="checkbox" data-k="${key}" ${P[key] ? 'checked' : ''}> ${t}</label>`;
        const num = (key, min, max, step = 1) => `<input type="number" data-k="${key}" value="${P[key]}" min="${min}" max="${max}" step="${step}">`;
        const txt = key => `<input type="text" data-k="${key}" value="${String(P[key] ?? '').replace(/"/g, '&quot;')}">`;
        const sheetMode = P.layout === 'sheet';
        const sh = App.data().sheet;
        const sheetColsHTML = sh ? (() => {
            const key = h => String(h).trim().toLowerCase();
            const order = Settings.sheetColumns(sh.headers);
            const hidden = sh.headers.map((h, i) => i).filter(i => !order.includes(i));
            return order.concat(hidden).map((i, n) => `<div class="pp-col"><label class="chk"><input type="checkbox" data-col="${i}" ${order.includes(i) ? 'checked' : ''}> ${String(sh.headers[i]).replace(/</g, '&lt;')}</label>
                <span><button class="icon-btn" data-up="${i}" ${n === 0 || !order.includes(i) ? 'disabled' : ''}><i class="fas fa-arrow-up"></i></button><button class="icon-btn" data-down="${i}" ${n >= order.length - 1 ? 'disabled' : ''}><i class="fas fa-arrow-down"></i></button></span></div>`).join('');
        })() : '<div class="muted">Open a file first.</div>';
        $('pp-options').innerHTML = `
          <h3><i class="fas fa-th"></i> Print style</h3>
          <div class="pp-field"><select data-k="layout">
            <option value="sheet" ${sheetMode ? 'selected' : ''}>Data Sheet (original columns, like Excel)</option>
            <option value="report" ${!sheetMode ? 'selected' : ''}>Analysis Report (summary + tables)</option></select></div>
          ${chk('fitWidth', 'Fit all columns to page width')}
          ${sheetMode ? `<h3><i class="fas fa-columns"></i> Columns of your file</h3><div class="pp-cols">${sheetColsHTML}</div>
            <div class="set-inline"><button class="btn btn-secondary btn-sm" id="pp-cols-all">Show all</button><button class="btn btn-secondary btn-sm" id="pp-cols-reset">Original order</button></div>
            <button class="btn btn-secondary btn-sm" style="margin-top:8px;width:100%" id="pp-sheet-xlsx"><i class="fas fa-file-excel"></i> Save as formatted Excel</button>` : ''}
          <h3><i class="fas fa-sliders-h"></i> Layout</h3>
          <div class="pp-field"><span>Records</span><select id="pp-scope"><option value="filtered" ${scope === 'filtered' ? 'selected' : ''}>Current filter / search</option><option value="all" ${scope === 'all' ? 'selected' : ''}>All records</option></select></div>
          <div class="pp-field"><span>Paper</span>${sel('paper', [['A4', 'A4'], ['Legal', 'Legal'], ['Letter', 'Letter'], ['A3', 'A3']])}</div>
          <div class="pp-field"><span>Orientation</span>${sel('orientation', [['landscape', 'Landscape'], ['portrait', 'Portrait']])}</div>
          <div class="pp-field"><span>Font size (pt)</span>${num('fontSize', 6, 14, 0.5)}</div>
          <div class="pp-field"><span>Rows per page</span>${num('rowsPerPage', 0, 500)}</div>
          <div class="pp-field"><span>Margins mm (T R B L)</span><div class="pp-margins">${num('marginTop', 0, 50)}${num('marginRight', 0, 50)}${num('marginBottom', 0, 50)}${num('marginLeft', 0, 50)}</div></div>
          <div class="pp-field"><span>Copies</span>${num('copies', 1, 50)}</div>
          <h3><i class="fas fa-heading"></i> Header</h3>
          <div class="pp-field"><span>Organization</span>${txt('organization')}</div>
          <div class="pp-field"><span>Title</span>${txt('title')}</div>
          <div class="pp-field"><span>Case / Ref No</span>${txt('caseNo')}</div>
          <div class="pp-field"><span>Target</span>${txt('target')}</div>
          <div class="pp-field"><span>Prepared by</span>${txt('officer')}</div>
          ${sheetMode ? chk('sheetTitle', 'Print title line above table') : `<h3><i class="fas fa-layer-group"></i> Include</h3>
          ${chk('includeSummary', 'Summary')}${chk('includeContacts', 'Top contacts')}${chk('includeLocations', 'Top locations')}
          ${chk('includeSuspicious', 'Alerts')}${chk('includeRecords', 'Call records')}${chk('signature', 'Signature block')}`}
          <h3><i class="fas fa-table"></i> Table</h3>
          ${chk('repeatHeader', 'Repeat titles each page')}${chk('gridlines', 'Gridlines')}${chk('zebra', 'Row shading')}${chk('rowNumbers', 'S.No')}${chk('pageNumbers', 'Page numbers')}
          ${sheetMode ? chk('headerShade', 'Grey header row') + chk('centerCells', 'Center text in cells') : ''}
          ${sheetMode ? '' : `<button class="btn btn-secondary btn-sm" style="margin-top:10px;width:100%" onclick="App.navigateTo('settings'); SettingsUI.tab('columns')"><i class="fas fa-columns"></i> Choose / order columns</button>`}`;
        $('pp-options').querySelectorAll('[data-k]').forEach(el => el.addEventListener('change', () => {
            const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
            Settings.set('print', { [el.dataset.k]: v });
            if (el.dataset.k === 'layout') options();
            schedule();
        }));
        // Data Sheet column picker
        if (sh) {
            const key = h => String(h).trim().toLowerCase();
            const sc = () => { const c = Settings.get().sheetCols || (Settings.get().sheetCols = { hidden: [], order: [] }); return c; };
            const saveOrder = list => { sc().order = list.map(i => key(sh.headers[i])); Settings.save(); options(); schedule(); };
            $('pp-options').querySelectorAll('[data-col]').forEach(el => el.onchange = () => {
                const k = key(sh.headers[+el.dataset.col]); const c = sc();
                c.hidden = el.checked ? c.hidden.filter(x => x !== k) : c.hidden.concat(k); Settings.save(); options(); schedule();
            });
            $('pp-options').querySelectorAll('[data-up],[data-down]').forEach(el => el.onclick = () => {
                const list = Settings.sheetColumns(sh.headers); const i = +(el.dataset.up ?? el.dataset.down); const p = list.indexOf(i);
                const q = el.dataset.up !== undefined ? p - 1 : p + 1; if (p < 0 || q < 0 || q >= list.length) return;
                [list[p], list[q]] = [list[q], list[p]]; saveOrder(list);
            });
            const all = $('pp-cols-all'); if (all) all.onclick = () => { sc().hidden = []; Settings.save(); options(); schedule(); };
            const rs = $('pp-cols-reset'); if (rs) rs.onclick = () => { sc().order = []; Settings.save(); options(); schedule(); };
            const xl = $('pp-sheet-xlsx'); if (xl) xl.onclick = () => Reports.exportSheetExcel(sh, App.sheetRows(scope));
        }
        $('pp-scope').onchange = e => { scope = e.target.value; schedule(); };
    }

    function dataset() { const d = App.data(); return scope === 'all' ? d.all : d.filtered; }
    function isSheet() { return Settings.get().print.layout === 'sheet' && App.data().sheet; }
    function count() { return isSheet() ? App.sheetRows(scope).length : dataset().length; }
    function makeHTML(P) { return isSheet() ? Reports.buildSheetHTML(App.data().sheet, App.sheetRows(scope), P) : Reports.buildPrintHTML(dataset(), App.data().all, P); }
    function schedule() { clearTimeout(timer); timer = setTimeout(refresh, 300); }

    async function refresh() {
        const P = Settings.get().print;
        const frame = $('pp-frame');
        const n = count();
        if (!n) { frame.removeAttribute('src'); frame.srcdoc = '<p style="font-family:sans-serif;padding:40px;color:#666">Load a CDR file first.</p>'; $('pp-info').textContent = ''; return; }
        const html = makeHTML(P);
        const nCols = isSheet() ? Settings.sheetColumns(App.data().sheet.headers).length : Settings.visibleColumns(dataset()).length;
        $('pp-info').textContent = `${n.toLocaleString()} rows · ${P.paper} ${P.orientation} · ${nCols} columns`;
        if (window.desktop && window.desktop.pdfPreview) {
            $('pp-info').textContent += ' · rendering…';
            try {
                const bytes = await window.desktop.pdfPreview(html, P);
                if (lastURL) URL.revokeObjectURL(lastURL);
                lastURL = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
                frame.removeAttribute('srcdoc');
                frame.src = lastURL + '#toolbar=0&view=FitH';
                $('pp-info').textContent = $('pp-info').textContent.replace(' · rendering…', '');
                return;
            } catch (e) { console.warn(e); }
        }
        frame.removeAttribute('src');
        frame.srcdoc = html;
    }

    async function doPrint() {
        if (!count()) return App.toast('No data to print', 'warn');
        const P = Settings.get().print; const html = makeHTML(P);
        if (window.desktop) { await window.desktop.printHTML(html, P); return; }
        const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.onload = () => w.print();
    }
    async function doPDF() {
        if (!count()) return App.toast('No data', 'warn');
        const P = Settings.get().print; const html = makeHTML(P);
        if (window.desktop) { const p = await window.desktop.pdfHTML(html, P, `CDR_Report_${(P.caseNo || 'report').replace(/[^\w-]+/g, '_')}.pdf`); if (p) App.toast('PDF saved: ' + p); return; }
        doPrint(); // browser: choose "Save as PDF" in the print dialog
    }

    function init() {
        $('pp-refresh').onclick = refresh;
        $('pp-print').onclick = doPrint;
        $('pp-pdf').onclick = doPDF;
    }
    function show() { options(); refresh(); }

    return { init, show, refresh, doPrint, doPDF };
})();
