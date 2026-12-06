/* ============================================================
   Settings page UI
   ============================================================ */

const SettingsUI = (() => {
    let current = 'columns';
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function init() {
        document.querySelectorAll('#settings-tabs button').forEach(b => b.addEventListener('click', () => tab(b.dataset.tab)));
    }
    function tab(name) {
        current = name;
        document.querySelectorAll('#settings-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
        render();
    }
    function render() { ({ columns, import: imp, aliases, print, excel, general })[current](); }

    /* ---- small form helpers ---- */
    const row = (label, input, hint = '') => `<div class="set-row"><label>${label}</label><div>${input}${hint ? `<small>${hint}</small>` : ''}</div></div>`;
    const sel = (sec, key, opts) => { const v = Settings.get()[sec][key]; return `<select data-sec="${sec}" data-key="${key}">${opts.map(([val, txt]) => `<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${txt}</option>`).join('')}</select>`; };
    const txt = (sec, key, ph = '') => `<input type="text" data-sec="${sec}" data-key="${key}" value="${esc(Settings.get()[sec][key])}" placeholder="${ph}">`;
    const num = (sec, key, min, max, step = 1) => `<input type="number" data-sec="${sec}" data-key="${key}" value="${Settings.get()[sec][key]}" min="${min}" max="${max}" step="${step}" style="width:100px">`;
    const chk = (sec, key, label) => `<label class="chk"><input type="checkbox" data-sec="${sec}" data-key="${key}" ${Settings.get()[sec][key] ? 'checked' : ''}> ${label}</label>`;
    const color = (sec, key) => `<input type="color" data-sec="${sec}" data-key="${key}" data-hex="1" value="#${Settings.get()[sec][key]}">`;

    function bindInputs(after) {
        $('settings-body').querySelectorAll('[data-sec]').forEach(el => {
            el.addEventListener('change', () => {
                let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
                if (el.dataset.hex) v = el.value.replace('#', '').toUpperCase();
                Settings.set(el.dataset.sec, { [el.dataset.key]: v });
                App.toast('Saved');
                after && after(el);
            });
        });
    }
    function footer(section, extra = '') {
        return `<div class="set-footer">${extra}<button class="btn btn-secondary btn-sm" onclick="SettingsUI.resetSection('${section}')"><i class="fas fa-undo"></i> Reset to default</button></div>`;
    }
    function resetSection(s) { if (confirm('Reset these settings to default?')) { Settings.reset(s); render(); App.refreshAll(); App.toast('Reset to default'); } }

    /* ---- Columns & Rows ---- */
    function columns() {
        const S = Settings.get();
        $('settings-body').innerHTML = `
          <h3>Columns &mdash; order, names, width, show/hide</h3>
          <p class="muted">Applies to the on-screen tables, Excel export, CSV export and printing. Width is in characters (Excel) and sets the relative width when printing.</p>
          <table class="set-cols">
            <thead><tr><th>Show</th><th>Order</th><th>Field</th><th>Column title</th><th>Width</th></tr></thead>
            <tbody>${S.columns.map((c, i) => `
              <tr data-i="${i}">
                <td><input type="checkbox" class="col-vis" ${c.visible ? 'checked' : ''}></td>
                <td class="nowrap"><button class="icon-btn col-up" ${i === 0 ? 'disabled' : ''} title="Move up"><i class="fas fa-arrow-up"></i></button><button class="icon-btn col-down" ${i === S.columns.length - 1 ? 'disabled' : ''} title="Move down"><i class="fas fa-arrow-down"></i></button></td>
                <td class="muted">${c.key}</td>
                <td><input type="text" class="col-label" value="${esc(c.label)}"></td>
                <td><input type="number" class="col-width" value="${c.width}" min="4" max="80" style="width:70px"></td>
              </tr>`).join('')}</tbody>
          </table>
          <div class="set-inline">
            <button class="btn btn-secondary btn-sm" id="cols-all"><i class="fas fa-check-double"></i> Show all</button>
            <button class="btn btn-secondary btn-sm" id="cols-basic"><i class="fas fa-compress"></i> Basic set (A/B party, date, time, duration, direction, location)</button>
          </div>
          <h3 style="margin-top:22px">Rows &amp; tables</h3>
          ${row('Rows per page (screen)', sel('table', 'pageSize', [[10, '10'], [25, '25'], [50, '50'], [100, '100'], [250, '250'], [0, 'All']]))}
          ${row('Hide empty columns', chk('table', 'hideEmpty', 'Don\'t show a column when the file has no data in it'))}
          ${row('Row numbers', chk('table', 'rowNumbers', 'Show S.No column on screen'))}
          ${row('Compact rows', chk('table', 'compact', 'Smaller row height'))}
          ${row('Duration shown as', sel('general', 'durationFormat', [['hms', 'h:mm:ss'], ['seconds', 'Seconds'], ['minutes', 'Minutes (decimal)']]))}
          ${footer('columns')}`;
        const cols = () => Settings.get().columns;
        const saveCols = (list, rerender = false) => { Settings.get().columns = list; Settings.save(); App.refreshAll(); if (rerender) columns(); };
        $('settings-body').querySelectorAll('tr[data-i]').forEach(tr => {
            const i = +tr.dataset.i;
            tr.querySelector('.col-vis').onchange = e => { const l = cols(); l[i].visible = e.target.checked; saveCols(l); };
            tr.querySelector('.col-label').onchange = e => { const l = cols(); l[i].label = e.target.value || l[i].key; saveCols(l); };
            tr.querySelector('.col-width').onchange = e => { const l = cols(); l[i].width = Number(e.target.value) || 12; saveCols(l); };
            tr.querySelector('.col-up').onclick = () => { const l = cols(); [l[i - 1], l[i]] = [l[i], l[i - 1]]; saveCols(l, true); };
            tr.querySelector('.col-down').onclick = () => { const l = cols(); [l[i + 1], l[i]] = [l[i], l[i + 1]]; saveCols(l, true); };
        });
        $('cols-all').onclick = () => { const l = cols(); l.forEach(c => c.visible = true); saveCols(l, true); };
        $('cols-basic').onclick = () => { const keep = ['Caller', 'Receiver', 'CallType', 'Date', 'Time', 'Duration', 'Location']; const l = cols(); l.forEach(c => c.visible = keep.includes(c.key)); saveCols(l, true); };
        bindInputs(() => App.refreshAll());
    }

    /* ---- Import ---- */
    function imp() {
        $('settings-body').innerHTML = `
          <h3>CDR file import</h3>
          ${row('Header row', `<input type="text" data-sec="import" data-key="headerRow" value="${esc(Settings.get().import.headerRow)}" style="width:100px">`, 'Type <b>auto</b> to detect it, or the row number (e.g. 5 when the operator file has 4 title rows on top).')}
          ${row('Excel sheet', sel('import', 'sheet', [['first', 'First sheet'], ['largest', 'Sheet with most rows']]), 'You can still pick another sheet in the mapping step.')}
          ${row('Date format', sel('import', 'dateFormat', [['auto', 'Auto (day first, e.g. 25/10/2026)'], ['DMY', 'DD/MM/YYYY'], ['MDY', 'MM/DD/YYYY'], ['YMD', 'YYYY-MM-DD']]))}
          ${row('Duration unit', sel('import', 'durationUnit', [['auto', 'Auto (seconds, or hh:mm:ss)'], ['seconds', 'Seconds'], ['minutes', 'Minutes'], ['milliseconds', 'Milliseconds']]))}
          ${row('Empty rows', chk('import', 'skipEmptyRows', 'Skip blank rows'))}
          ${row('Phone numbers', chk('import', 'trimPlus', 'Remove leading + from numbers'))}
          <h3 style="margin-top:22px">Saved mapping profiles</h3>
          <p class="muted">Save a profile in the mapping step (e.g. "Jazz", "Zong", "Telenor", "Ufone"). It is applied automatically when a file with the same headers is opened.</p>
          <div id="profile-list">${Object.keys(Settings.get().profiles).length ? Object.entries(Settings.get().profiles).map(([n, p]) =>
              `<div class="profile-item"><b>${esc(n)}</b><span class="muted">${Object.keys(p.mapping).length} columns, header row ${p.headerRow}</span><button class="icon-btn" onclick="SettingsUI.delProfile('${esc(n).replace(/'/g, "\\'")}')"><i class="fas fa-trash"></i></button></div>`).join('')
              : '<div class="muted">No profiles yet.</div>'}</div>
          ${footer('import')}`;
        bindInputs();
    }
    function delProfile(n) { const p = Settings.get().profiles; delete p[n]; Settings.save(); imp(); }

    /* ---- Aliases ---- */
    function aliases() {
        const A = Settings.get().aliases || {};
        $('settings-body').innerHTML = `
          <h3>Your column names</h3>
          <p class="muted">If your CDR files use headers the app doesn't recognise, add them here (comma separated). They will be mapped automatically every time.</p>
          ${Settings.FIELDS.map(f => row(f.label, `<input type="text" class="alias" data-field="${f.field}" value="${esc(A[f.field] || '')}" placeholder="e.g. ${f.field === 'caller' ? 'MSISDN, A Number, Target No' : f.field === 'location' ? 'Site Address, BTS Address' : ''}">`)).join('')}
          ${footer('aliases')}`;
        $('settings-body').querySelectorAll('.alias').forEach(el => el.onchange = () => {
            const a = Settings.get().aliases || {}; a[el.dataset.field] = el.value; Settings.get().aliases = a; Settings.save(); App.toast('Saved');
        });
    }

    /* ---- Print ---- */
    function print() {
        $('settings-body').innerHTML = `
          <h3>Report header</h3>
          ${row('Organization / Department', txt('print', 'organization', 'e.g. Cyber Crime Wing'))}
          ${row('Report title', txt('print', 'title'))}
          ${row('Case / FIR / Ref No', txt('print', 'caseNo'))}
          ${row('Target number', txt('print', 'target'))}
          ${row('Prepared by', txt('print', 'officer'))}
          <h3 style="margin-top:22px">Print style</h3>
          ${row('Layout', sel('print', 'layout', [['sheet', 'Data Sheet: original file columns, like Excel'], ['report', 'Analysis Report: summary + tables']]))}
          ${row('', chk('print', 'fitWidth', 'Fit all columns to the page width (shrinks text when needed)'))}
          ${row('', chk('print', 'headerShade', 'Grey header row (Data Sheet)'))}
          ${row('', chk('print', 'centerCells', 'Center text in cells (Data Sheet)'))}
          ${row('', chk('print', 'sheetTitle', 'Title line above the Data Sheet'))}
          <h3 style="margin-top:22px">Page</h3>
          ${row('Paper size', sel('print', 'paper', [['A4', 'A4'], ['Legal', 'Legal'], ['Letter', 'Letter'], ['A3', 'A3']]))}
          ${row('Orientation', sel('print', 'orientation', [['landscape', 'Landscape (recommended for CDR)'], ['portrait', 'Portrait']]))}
          ${row('Margins (mm)', `Top ${num('print', 'marginTop', 0, 50)} Right ${num('print', 'marginRight', 0, 50)} Bottom ${num('print', 'marginBottom', 0, 50)} Left ${num('print', 'marginLeft', 0, 50)}`)}
          ${row('Font size (pt)', num('print', 'fontSize', 6, 14, 0.5))}
          ${row('Column widths', sel('print', 'columnWidths', [['auto', 'Automatic (fit to content)'], ['settings', 'Use widths from Columns settings']]))}
          ${row('Rows per page', num('print', 'rowsPerPage', 0, 500), '0 = fit automatically. Set e.g. 30 to force a page break every 30 records.')}
          ${row('Copies', num('print', 'copies', 1, 50))}
          <h3 style="margin-top:22px">Table style</h3>
          ${row('', chk('print', 'repeatHeader', 'Repeat column titles on every page'))}
          ${row('', chk('print', 'gridlines', 'Gridlines'))}
          ${row('', chk('print', 'zebra', 'Alternate row shading'))}
          ${row('', chk('print', 'rowNumbers', 'S.No column'))}
          <h3 style="margin-top:22px">Sections</h3>
          ${row('', chk('print', 'includeSummary', 'Summary figures'))}
          ${row('', chk('print', 'includeContacts', 'Top contacts'))}
          ${row('', chk('print', 'includeLocations', 'Top locations'))}
          ${row('', chk('print', 'includeSuspicious', 'Alerts / suspicious activity'))}
          ${row('', chk('print', 'includeRecords', 'Full call records table'))}
          ${row('Top N', num('print', 'topN', 3, 100))}
          <h3 style="margin-top:22px">Footer</h3>
          ${row('Footer text', txt('print', 'footerText'))}
          ${row('', chk('print', 'pageNumbers', 'Page X of Y'))}
          ${row('', chk('print', 'printedOn', 'Printed date & time'))}
          ${row('', chk('print', 'signature', 'Signature block at the end'))}
          ${row('Watermark', txt('print', 'watermark', 'e.g. CONFIDENTIAL'))}
          ${footer('print', `<button class="btn btn-primary btn-sm" onclick="App.navigateTo('print-preview')"><i class="fas fa-eye"></i> Open Print Preview</button>`)}`;
        bindInputs();
    }

    /* ---- Excel ---- */
    function excel() {
        $('settings-body').innerHTML = `
          <h3>Excel export</h3>
          ${row('Records sheet name', txt('excel', 'sheetName'))}
          ${row('Header colours', `Fill ${color('excel', 'headerColor')} Text ${color('excel', 'headerFont')}`)}
          ${row('Duration column', sel('excel', 'durationAs', [['seconds', 'Seconds (number)'], ['hms', 'h:mm:ss (text)']]))}
          ${row('', chk('excel', 'freezeHeader', 'Freeze header row'))}
          ${row('', chk('excel', 'autoFilter', 'Filter buttons on header'))}
          ${row('', chk('excel', 'zebra', 'Alternate row shading'))}
          ${row('', chk('excel', 'fitToWidth', 'Fit all columns to one page width when printed from Excel'))}
          <p class="muted">Paper size, orientation, margins, header (organization, title, case no) and footer (page numbers) are taken from the Print settings, so the Excel file prints the same way.</p>
          <h3 style="margin-top:22px">Extra sheets</h3>
          ${row('', chk('excel', 'includeSummary', 'Summary'))}
          ${row('', chk('excel', 'includeContacts', 'Top Contacts'))}
          ${row('', chk('excel', 'includeLocations', 'Locations'))}
          ${row('', chk('excel', 'includeSuspicious', 'Alerts'))}
          ${footer('excel', `<button class="btn btn-primary btn-sm" onclick="Reports.exportExcel(App.data().filtered, App.data().all)"><i class="fas fa-file-excel"></i> Export now</button>`)}`;
        bindInputs();
    }

    /* ---- General ---- */
    function general() {
        $('settings-body').innerHTML = `
          <h3>General</h3>
          ${row('Theme', sel('general', 'theme', [['dark', 'Dark'], ['light', 'Light']]))}
          <h3 style="margin-top:22px">Backup settings</h3>
          <p class="muted">Move your columns, print setup and mapping profiles to another computer.</p>
          <div class="set-inline">
            <button class="btn btn-secondary btn-sm" id="set-export"><i class="fas fa-download"></i> Export settings</button>
            <button class="btn btn-secondary btn-sm" id="set-import"><i class="fas fa-upload"></i> Import settings</button>
            <input type="file" id="set-import-file" accept=".json" hidden>
            <button class="btn btn-secondary btn-sm" id="set-reset-all"><i class="fas fa-undo"></i> Reset everything</button>
          </div>
          <p class="muted" style="margin-top:22px">All CDR data is processed on this computer only. Nothing is uploaded. The map background needs internet; everything else works offline.</p>`;
        bindInputs(el => { if (el.dataset.key === 'theme') App.applyTheme(); });
        $('set-export').onclick = () => Reports.saveBytes('cdr_settings.json', new TextEncoder().encode(Settings.exportJSON()), 'application/json', [{ name: 'JSON', extensions: ['json'] }]);
        $('set-import').onclick = () => $('set-import-file').click();
        $('set-import-file').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { Settings.importJSON(t); App.applyTheme(); App.refreshAll(); App.toast('Settings imported'); render(); } catch (err) { alert('Invalid settings file'); } }); };
        $('set-reset-all').onclick = () => { if (confirm('Reset ALL settings, column layouts and profiles?')) { Settings.reset(); App.applyTheme(); App.refreshAll(); render(); } };
    }

    return { init, tab, render, resetSection, delProfile };
})();
