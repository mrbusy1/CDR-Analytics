/* ============================================================
   Reports — Excel export (formatted, print-ready), CSV export,
   text summary and the printable HTML report used by Print
   Preview, Print and Save-as-PDF.
   ============================================================ */

const Reports = (() => {
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };

    /* ---------- Saving (desktop dialog or browser download) ---------- */
    async function saveBytes(defaultName, bytes, mime, filters) {
        if (window.desktop) {
            const p = await window.desktop.saveFile(defaultName, bytes, filters);
            if (p) App.toast(`Saved: ${p}`);
            return p;
        }
        const blob = new Blob([bytes], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = defaultName;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
        return defaultName;
    }

    function cellValue(r, key, forExcel) {
        if (key === 'Duration') {
            const mode = forExcel ? Settings.get().excel.durationAs : Settings.get().general.durationFormat;
            return mode === 'seconds' && forExcel ? Number(r.Duration) || 0 : Settings.fmtDuration(r.Duration, mode === 'seconds' ? 'seconds' : mode);
        }
        return r[key] ?? '';
    }

    /* ---------- CSV ---------- */
    function exportCSV(data) {
        const cols = Settings.visibleColumns(data);
        const q = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
        const lines = [cols.map(c => q(c.label)).join(',')]
            .concat(data.map(r => cols.map(c => q(cellValue(r, c.key, false))).join(',')));
        const bytes = new TextEncoder().encode('\uFEFF' + lines.join('\r\n'));
        return saveBytes(`CDR_Export_${stamp()}.csv`, bytes, 'text/csv', [{ name: 'CSV', extensions: ['csv'] }]);
    }

    /* ---------- Stats used by every report ---------- */
    function stats(data, allData) {
        const ratio = Analytics.incomingOutgoingRatio(data);
        const dates = data.map(r => r.Date).filter(Boolean).sort();
        const sms = data.filter(r => r.Service === 'SMS').length;
        return {
            total: data.length, duration: Analytics.totalDuration(data), durationSec: Analytics.totalDurationSeconds(data),
            contacts: Analytics.uniqueContacts(data), top: Analytics.mostFrequentContact(data),
            incoming: ratio.incoming, outgoing: ratio.outgoing, sms, voice: data.length - sms,
            from: dates[0] || '-', to: dates[dates.length - 1] || '-',
            imeis: new Set(data.map(r => r.IMEI_Caller).filter(Boolean)).size,
            locations: new Set(data.map(r => r.Location).filter(Boolean)).size,
            suspicious: Analytics.detectSuspicious(allData || data)
        };
    }

    /* ---------- Excel (ExcelJS) ---------- */
    const PAPER = { A4: 9, A3: 8, Letter: 1, Legal: 5 };

    async function exportExcel(data, allData) {
        if (!data.length) { App.toast('No data to export', 'warn'); return; }
        const S = Settings.get(), X = S.excel, P = S.print;
        const cols = Settings.visibleColumns(data);
        const wb = new ExcelJS.Workbook();
        wb.creator = 'CDR Analytics'; wb.created = new Date();
        const head = { font: { bold: true, color: { argb: 'FF' + X.headerFont } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + X.headerColor } }, alignment: { vertical: 'middle', horizontal: 'center', wrapText: true } };
        const border = { top: { style: 'thin', color: { argb: 'FFBFBFBF' } }, left: { style: 'thin', color: { argb: 'FFBFBFBF' } }, bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } }, right: { style: 'thin', color: { argb: 'FFBFBFBF' } } };
        const setup = ws => {
            ws.pageSetup = {
                paperSize: PAPER[P.paper] || 9, orientation: P.orientation,
                fitToPage: !!X.fitToWidth, fitToWidth: 1, fitToHeight: 0,
                margins: { left: P.marginLeft / 25.4, right: P.marginRight / 25.4, top: P.marginTop / 25.4, bottom: P.marginBottom / 25.4, header: 0.2, footer: 0.2 },
                printTitlesRow: '1:1', horizontalCentered: true, showGridLines: !!P.gridlines
            };
            ws.headerFooter.oddHeader = `&L&B${(P.organization || '').replace(/&/g, '&&')}&C&B${(P.title || '').replace(/&/g, '&&')}&R${P.caseNo ? 'Case: ' + P.caseNo.replace(/&/g, '&&') : ''}`;
            ws.headerFooter.oddFooter = `&L${(P.footerText || '').replace(/&/g, '&&')}&CPage &P of &N&RPrinted &D &T`;
        };
        const styleTable = (ws, nCols, nRows) => {
            ws.getRow(1).height = 22;
            for (let c = 1; c <= nCols; c++) Object.assign(ws.getRow(1).getCell(c), head);
            for (let r = 1; r <= nRows + 1; r++) for (let c = 1; c <= nCols; c++) {
                const cell = ws.getRow(r).getCell(c); cell.border = border;
                if (r > 1 && X.zebra && r % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F6FC' } };
            }
            if (X.freezeHeader) ws.views = [{ state: 'frozen', ySplit: 1 }];
            if (X.autoFilter && nRows) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: nCols } };
        };

        // 1. Records
        const ws = wb.addWorksheet((X.sheetName || 'CDR Records').slice(0, 31));
        const showNo = P.rowNumbers;
        ws.columns = (showNo ? [{ header: 'S.No', key: '_n', width: 6 }] : [])
            .concat(cols.map(c => ({ header: c.label, key: c.key, width: Number(c.width) || 14 })));
        data.forEach((r, i) => {
            const row = { _n: i + 1 };
            cols.forEach(c => { row[c.key] = cellValue(r, c.key, true); });
            ws.addRow(row);
        });
        // keep phone / IMEI / IMSI as text so Excel never shows 9.2E+11
        cols.forEach((c, i) => { if (['Caller','Receiver','IMSI','IMEI_Caller','IMEI_Receiver','CellTower'].includes(c.key)) ws.getColumn(i + 1 + (showNo ? 1 : 0)).numFmt = '@'; });
        styleTable(ws, ws.columns.length, data.length); setup(ws);

        const st = stats(data, allData);
        // 2. Summary
        if (X.includeSummary) {
            const s = wb.addWorksheet('Summary');
            s.columns = [{ header: 'Metric', key: 'k', width: 28 }, { header: 'Value', key: 'v', width: 40 }];
            [['Report', P.title], ['Organization', P.organization], ['Case / Ref No', P.caseNo], ['Target Number', P.target], ['Prepared by', P.officer],
             ['Generated', new Date().toLocaleString()], ['Period', `${st.from} to ${st.to}`], ['Total records', st.total], ['Voice / SMS', `${st.voice} / ${st.sms}`],
             ['Incoming', st.incoming], ['Outgoing', st.outgoing], ['Total duration', `${st.duration} (${st.durationSec} sec)`], ['Unique numbers', st.contacts],
             ['Unique IMEIs', st.imeis], ['Unique locations', st.locations], ['Most frequent number', st.top]]
                .forEach(([k, v]) => s.addRow({ k, v }));
            styleTable(s, 2, 16); setup(s);
        }
        // 3. Contacts
        if (X.includeContacts) {
            const c = wb.addWorksheet('Top Contacts');
            c.columns = [{ header: 'Rank', key: 'n', width: 6 }, { header: 'Number', key: 'number', width: 18 }, { header: 'Total', key: 'calls', width: 9 },
                { header: 'Incoming', key: 'incoming', width: 10 }, { header: 'Outgoing', key: 'outgoing', width: 10 }, { header: 'Duration (sec)', key: 'totalDuration', width: 14 }, { header: 'Duration', key: 'hms', width: 12 }];
            const list = Analytics.contactAnalysis(data);
            list.forEach((x, i) => c.addRow({ n: i + 1, ...x, hms: Settings.fmtDuration(x.totalDuration, 'hms') }));
            c.getColumn(2).numFmt = '@'; styleTable(c, 7, list.length); setup(c);
        }
        // 4. Locations
        if (X.includeLocations) {
            const l = wb.addWorksheet('Locations');
            l.columns = [{ header: 'Location', key: 'loc', width: 40 }, { header: 'Records', key: 'n', width: 10 }, { header: '%', key: 'p', width: 8 }];
            const list = Analytics.locationFrequency(data);
            list.forEach(([loc, n]) => l.addRow({ loc, n, p: +(n / data.length * 100).toFixed(1) }));
            styleTable(l, 3, list.length); setup(l);
        }
        // 5. Suspicious
        if (X.includeSuspicious && st.suspicious.length) {
            const a = wb.addWorksheet('Alerts');
            a.columns = [{ header: 'Type', key: 'type', width: 22 }, { header: 'Detail', key: 'detail', width: 90 }];
            st.suspicious.forEach(x => a.addRow(x));
            styleTable(a, 2, st.suspicious.length); setup(a);
        }

        const buf = await wb.xlsx.writeBuffer();
        return saveBytes(`CDR_Report_${stamp()}.xlsx`, new Uint8Array(buf), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', [{ name: 'Excel', extensions: ['xlsx'] }]);
    }

    /* ---------- Text summary ---------- */
    function generateSummary(data, allData) {
        const s = stats(data, allData), P = Settings.get().print;
        let t = `${P.title || 'CDR ANALYTICS SUMMARY REPORT'}\n${'='.repeat(50)}\n`;
        if (P.organization) t += `Organization : ${P.organization}\n`;
        if (P.caseNo) t += `Case / Ref   : ${P.caseNo}\n`;
        if (P.target) t += `Target       : ${P.target}\n`;
        t += `Generated    : ${new Date().toLocaleString()}\nPeriod       : ${s.from} to ${s.to}\n\n`;
        t += `OVERVIEW\n  Total records   : ${s.total}\n  Voice / SMS     : ${s.voice} / ${s.sms}\n  Incoming        : ${s.incoming}\n  Outgoing        : ${s.outgoing}\n  Total duration  : ${s.duration}\n  Unique numbers  : ${s.contacts}\n  Unique IMEIs    : ${s.imeis}\n  Most frequent   : ${s.top}\n\n`;
        t += 'TOP CONTACTS\n'; Analytics.contactFrequency(data, 10).forEach(([n, c], i) => { t += `  ${String(i + 1).padStart(2)}. ${n.padEnd(18)} ${c} records\n`; });
        t += '\nTOP LOCATIONS\n'; Analytics.locationFrequency(data).slice(0, 10).forEach(([l, c]) => { t += `  - ${l}: ${c}\n`; });
        if (s.suspicious.length) { t += '\nALERTS\n'; s.suspicious.forEach(a => { t += `  ! [${a.type}] ${a.detail}\n`; }); }
        return t + `\n${'-'.repeat(50)}\nEnd of report\n`;
    }
    function downloadSummary(data, allData) {
        return saveBytes(`CDR_Summary_${stamp()}.txt`, new TextEncoder().encode(generateSummary(data, allData)), 'text/plain', [{ name: 'Text', extensions: ['txt'] }]);
    }

    /* ---------- Printable HTML (used by preview, print, PDF) ---------- */
    function buildPrintHTML(data, allData, P) {
        P = P || Settings.get().print;
        const cols = Settings.visibleColumns(data);
        const s = stats(data, allData);
        const totalW = cols.reduce((a, c) => a + (Number(c.width) || 14), 0) + (P.rowNumbers ? 5 : 0);
        const pct = w => ((Number(w) || 14) / totalW * 100).toFixed(2) + '%';
        const footer = [];
        if (P.pageNumbers) footer.push(`@bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 8pt; color: #555; }`);
        if (P.footerText) footer.push(`@bottom-left { content: "${esc(P.footerText).replace(/"/g, '')}"; font-size: 8pt; color: #555; }`);
        if (P.printedOn) footer.push(`@bottom-center { content: "Printed ${new Date().toLocaleString()}"; font-size: 8pt; color: #555; }`);

        const header = `
          <div class="rh">
            <div><div class="org">${esc(P.organization)}</div><h1>${esc(P.title || 'CDR Analysis Report')}</h1></div>
            <table class="meta">
              ${P.caseNo ? `<tr><td>Case / Ref</td><td>${esc(P.caseNo)}</td></tr>` : ''}
              ${P.target ? `<tr><td>Target</td><td>${esc(P.target)}</td></tr>` : ''}
              <tr><td>Period</td><td>${esc(s.from)} to ${esc(s.to)}</td></tr>
              <tr><td>Records</td><td>${s.total.toLocaleString()}</td></tr>
              ${P.officer ? `<tr><td>Prepared by</td><td>${esc(P.officer)}</td></tr>` : ''}
            </table>
          </div>`;

        let body = header;
        if (P.includeSummary) body += `
          <h2>Summary</h2>
          <div class="kpis">
            ${[['Total records', s.total], ['Incoming', s.incoming], ['Outgoing', s.outgoing], ['Voice / SMS', `${s.voice} / ${s.sms}`],
               ['Total duration', s.duration], ['Unique numbers', s.contacts], ['Unique IMEIs', s.imeis], ['Most frequent', s.top]]
              .map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}
          </div>`;
        const n = Number(P.topN) || 10;
        if (P.includeContacts) {
            const list = Analytics.contactAnalysis(data).slice(0, n);
            body += `<h2>Top ${n} Contacts</h2><table class="grid small"><thead><tr><th>#</th><th>Number</th><th>Total</th><th>Incoming</th><th>Outgoing</th><th>Duration</th></tr></thead><tbody>
              ${list.map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.number)}</td><td>${c.calls}</td><td>${c.incoming}</td><td>${c.outgoing}</td><td>${Settings.fmtDuration(c.totalDuration, 'hms')}</td></tr>`).join('')}</tbody></table>`;
        }
        if (P.includeLocations) {
            const list = Analytics.locationFrequency(data).slice(0, n);
            if (list.length) body += `<h2>Top ${n} Locations</h2><table class="grid small"><thead><tr><th>#</th><th>Location</th><th>Records</th><th>%</th></tr></thead><tbody>
              ${list.map(([l, c], i) => `<tr><td>${i + 1}</td><td>${esc(l)}</td><td>${c}</td><td>${(c / data.length * 100).toFixed(1)}%</td></tr>`).join('')}</tbody></table>`;
        }
        if (P.includeSuspicious && s.suspicious.length) {
            body += `<h2>Alerts</h2><table class="grid small"><thead><tr><th style="width:22%">Type</th><th>Detail</th></tr></thead><tbody>
              ${s.suspicious.map(a => `<tr><td>${esc(a.type)}</td><td>${esc(a.detail)}</td></tr>`).join('')}</tbody></table>`;
        }
        if (P.includeRecords) {
            const fixed = P.columnWidths === 'settings';
            const wrapKeys = ['Location'];
            const thead = `<thead><tr>${P.rowNumbers ? `<th ${fixed ? `style="width:${pct(5)}"` : ''}>S.No</th>` : ''}${cols.map(c => `<th ${fixed ? `style="width:${pct(c.width)}"` : ''}>${esc(c.label)}</th>`).join('')}</tr></thead>`;
            const rowHTML = (r, i) => `<tr>${P.rowNumbers ? `<td class="c">${i + 1}</td>` : ''}${cols.map(c => `<td${!fixed && !wrapKeys.includes(c.key) ? ' class="nw"' : ''}>${esc(cellValue(r, c.key, false))}</td>`).join('')}</tr>`;
            const per = Number(P.rowsPerPage) || 0;
            body += `<h2 class="${(P.includeSummary || P.includeContacts || P.includeLocations) ? 'newpage' : ''}">Call Detail Records (${data.length.toLocaleString()})</h2>`;
            if (per > 0) {
                for (let i = 0; i < data.length; i += per) {
                    body += `<table class="grid records ${fixed ? 'fixed' : ''} ${i + per < data.length ? 'brk' : ''}">${thead}<tbody>${data.slice(i, i + per).map((r, j) => rowHTML(r, i + j)).join('')}</tbody></table>`;
                }
            } else {
                body += `<table class="grid records ${fixed ? 'fixed' : ''}">${thead}<tbody>${data.map(rowHTML).join('')}</tbody></table>`;
            }
        }
        if (P.signature) body += `<div class="sign"><div>Prepared by: ${esc(P.officer) || '____________________'}</div><div>Signature: ____________________</div><div>Date: ____________</div></div>`;

        return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(P.title)}</title><style>
          @page { size: ${P.paper} ${P.orientation}; margin: ${P.marginTop}mm ${P.marginRight}mm ${P.marginBottom}mm ${P.marginLeft}mm; ${footer.join(' ')} }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { font-family: "Segoe UI", Arial, sans-serif; font-size: ${P.fontSize}pt; color: #111; margin: 0; background: #fff; }
          .rh { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1F4E78; padding-bottom: 6px; margin-bottom: 8px; }
          .org { font-size: 1.1em; font-weight: 600; color: #1F4E78; text-transform: uppercase; letter-spacing: .5px; }
          h1 { font-size: 1.9em; margin: 2px 0 0; }
          h2 { font-size: 1.25em; color: #1F4E78; margin: 12px 0 5px; border-left: 4px solid #1F4E78; padding-left: 6px; }
          .newpage { break-before: page; }
          .meta td { padding: 1px 6px; font-size: .95em; } .meta td:first-child { color: #555; text-align: right; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
          .kpi { border: 1px solid #c9d3e0; border-radius: 4px; padding: 5px 7px; } .kpi span { display: block; color: #555; font-size: .85em; } .kpi b { font-size: 1.15em; word-break: break-all; }
          table.grid { width: 100%; border-collapse: collapse; table-layout: auto; margin-bottom: 4px; }
          table.grid.fixed { table-layout: fixed; } td.nw { white-space: nowrap; } table.records:not(.fixed) td:not(.nw) { min-width: 35mm; }
          table.grid.small { width: auto; min-width: 60%; table-layout: auto; }
          .grid th { background: #1F4E78; color: #fff; font-weight: 600; text-align: left; padding: 3px 4px; }
          .grid td { padding: 2px 4px; overflow-wrap: break-word; vertical-align: top; }
          .grid th { font-size: .92em; line-height: 1.15; }
          ${P.gridlines ? '.grid th, .grid td { border: 1px solid #b7c2d0; }' : '.grid td { border-bottom: 1px solid #e3e8ef; }'}
          ${P.zebra ? '.grid tbody tr:nth-child(even) td { background: #f1f5fb; }' : ''}
          ${P.repeatHeader ? 'thead { display: table-header-group; }' : 'thead { display: table-row-group; }'}
          tr { break-inside: avoid; } .brk { break-after: page; } td.c { text-align: center; color: #555; }
          .sign { display: flex; justify-content: space-between; margin-top: 28px; font-size: 1em; }
          ${P.watermark ? `body::before { content: "${esc(P.watermark).replace(/"/g, '')}"; position: fixed; top: 45%; left: 0; right: 0; text-align: center; font-size: 80pt; color: rgba(200,0,0,.08); transform: rotate(-25deg); z-index: -1; font-weight: 800; }` : ''}
          @media screen { body { padding: 10mm; } }
        </style></head><body><div id="fit">${body}</div>${P.fitWidth !== false ? fitScript(P) : ''}</body></html>`;
    }

    /* ---------- Fit-to-page-width (shrinks the content like Excel "Fit All Columns on One Page") ---------- */
    const PAPER_MM = { A4: [210, 297], Letter: [215.9, 279.4], Legal: [215.9, 355.6], A3: [297, 420] };
    function contentWidthPx(P) {
        const [w, h] = PAPER_MM[P.paper] || PAPER_MM.A4;
        const pageW = P.orientation === 'landscape' ? h : w;
        return Math.floor((pageW - (Number(P.marginLeft) || 0) - (Number(P.marginRight) || 0)) * 96 / 25.4);
    }
    function fitScript(P) {
        return `<script>(function(){var W=${contentWidthPx(P)};var f=document.getElementById('fit');f.style.width=W+'px';
          var w=0;f.querySelectorAll('table').forEach(function(t){w=Math.max(w,t.scrollWidth);});
          if(w>W+1){f.style.width=w+'px';f.style.zoom=(W/w).toFixed(4);}})();<\/script>`;
    }

    /* ---------- Data Sheet: the original file's columns, printed like Excel ---------- */
    function sheetPrep(sheet, rows) {
        const cols = Settings.sheetColumns(sheet.headers);
        const maxLen = cols.map(c => Math.max(String(sheet.headers[c]).length, ...rows.slice(0, 2000).map(r => String(r[c] ?? '').length)));
        return { cols, maxLen, long: maxLen.map(l => l > 32) };
    }

    function buildSheetHTML(sheet, rows, P) {
        P = P || Settings.get().print;
        const { cols, long } = sheetPrep(sheet, rows);
        const footer = [];
        if (P.pageNumbers) footer.push(`@bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 7pt; color: #444; }`);
        if (P.footerText) footer.push(`@bottom-left { content: "${esc(P.footerText).replace(/"/g, '')}"; font-size: 7pt; color: #444; }`);
        if (P.printedOn) footer.push(`@bottom-center { content: "Printed ${new Date().toLocaleString()}"; font-size: 7pt; color: #444; }`);
        const head = `<thead><tr>${P.rowNumbers ? '<th>S.No</th>' : ''}${cols.map(c => `<th>${esc(sheet.headers[c])}</th>`).join('')}</tr></thead>`;
        const tr = (r, i) => `<tr>${P.rowNumbers ? `<td>${i + 1}</td>` : ''}${cols.map((c, j) => `<td class="${long[j] ? 'w' : 'nw'}">${esc(r[c])}</td>`).join('')}</tr>`;
        const per = Number(P.rowsPerPage) || 0;
        let tables = '';
        if (per > 0) for (let i = 0; i < rows.length; i += per) tables += `<table class="${i + per < rows.length ? 'brk' : ''}">${head}<tbody>${rows.slice(i, i + per).map((r, j) => tr(r, i + j)).join('')}</tbody></table>`;
        else tables = `<table>${head}<tbody>${rows.map(tr).join('')}</tbody></table>`;
        const title = P.sheetTitle ? `<div class="st"><b>${esc(P.organization)}</b> ${esc(P.title)}${P.caseNo ? ' &middot; Case: ' + esc(P.caseNo) : ''}${P.target ? ' &middot; Target: ' + esc(P.target) : ''}</div>` : '';
        return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(sheet.name || 'Data')}</title><style>
          @page { size: ${P.paper} ${P.orientation}; margin: ${P.marginTop}mm ${P.marginRight}mm ${P.marginBottom}mm ${P.marginLeft}mm; ${footer.join(' ')} }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { margin: 0; background: #fff; color: #000; font-family: Calibri, "Segoe UI", Arial, sans-serif; font-size: ${P.fontSize}pt; }
          .st { font-size: 1.15em; margin-bottom: 4px; }
          table { width: 100%; border-collapse: collapse; table-layout: auto; }
          th, td { border: ${P.gridlines !== false ? "0.6pt solid #000" : "0"}; padding: 2px 4px; vertical-align: middle; ${P.centerCells !== false ? 'text-align: center;' : 'text-align: left;'} }
          th { font-weight: 600; ${P.headerShade !== false ? 'background: #e7e6e6;' : ''} padding: 5px 4px; }
          td.nw { white-space: nowrap; } td.w { min-width: 95mm; white-space: normal; overflow-wrap: break-word; }
          ${P.zebra ? 'tbody tr:nth-child(even) td { background: #f3f3f3; }' : ''}
          ${P.repeatHeader !== false ? 'thead { display: table-header-group; }' : 'thead { display: table-row-group; }'}
          tr { break-inside: avoid; } .brk { break-after: page; }
          ${P.watermark ? `body::before { content: "${esc(P.watermark).replace(/"/g, '')}"; position: fixed; top: 45%; left: 0; right: 0; text-align: center; font-size: 80pt; color: rgba(200,0,0,.08); transform: rotate(-25deg); z-index: -1; font-weight: 800; }` : ''}
          @media screen { body { padding: 8mm; } }
        </style></head><body><div id="fit">${title}${tables}</div>${P.fitWidth !== false ? fitScript(P) : ''}</body></html>`;
    }

    /** Excel copy of the Data Sheet with the same columns, borders, wrap and print setup */
    async function exportSheetExcel(sheet, rows) {
        if (!sheet || !rows.length) { App.toast('No data to export', 'warn'); return; }
        const P = Settings.get().print;
        const { cols, maxLen, long } = sheetPrep(sheet, rows);
        const wb = new ExcelJS.Workbook(); wb.creator = 'CDR Analytics';
        const ws = wb.addWorksheet('Data');
        const thin = { style: 'thin', color: { argb: 'FF000000' } };
        const border = { top: thin, left: thin, bottom: thin, right: thin };
        const hdrs = (P.rowNumbers ? ['S.No'] : []).concat(cols.map(c => sheet.headers[c]));
        ws.addRow(hdrs);
        rows.forEach((r, i) => ws.addRow((P.rowNumbers ? [i + 1] : []).concat(cols.map(c => {
            const v = String(r[c] ?? '');
            return /^-?\d+(\.\d+)?$/.test(v) && v.replace(/[-.]/g, '').length < 11 && !/^0\d/.test(v) ? Number(v) : v; // long ids & leading-zero numbers stay text
        }))));
        const off = P.rowNumbers ? 1 : 0;
        if (off) ws.getColumn(1).width = 6;
        cols.forEach((c, j) => { ws.getColumn(j + 1 + off).width = long[j] ? 48 : Math.min(Math.max(maxLen[j] + 2, 8), 28); });
        ws.eachRow((row, rn) => row.eachCell({ includeEmpty: true }, (cell, cn) => {
            cell.border = border;
            const isLong = cn > off && long[cn - 1 - off];
            cell.alignment = { vertical: 'middle', horizontal: P.centerCells !== false ? 'center' : 'left', wrapText: rn === 1 || isLong };
            if (rn === 1) { cell.font = { bold: true }; if (P.headerShade !== false) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } }; }
        }));
        ws.views = [{ state: 'frozen', ySplit: 1 }];
        ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: hdrs.length } };
        ws.pageSetup = { paperSize: PAPER[P.paper] || 9, orientation: P.orientation, fitToPage: true, fitToWidth: 1, fitToHeight: 0,
            margins: { left: P.marginLeft / 25.4, right: P.marginRight / 25.4, top: P.marginTop / 25.4, bottom: P.marginBottom / 25.4, header: 0.2, footer: 0.2 },
            printTitlesRow: '1:1', horizontalCentered: true };
        ws.headerFooter.oddFooter = `&L${(P.footerText || '').replace(/&/g, '&&')}&CPage &P of &N`;
        const buf = await wb.xlsx.writeBuffer();
        const base = String(sheet.name || 'data').replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '_');
        return saveBytes(`${base}_formatted.xlsx`, new Uint8Array(buf), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', [{ name: 'Excel', extensions: ['xlsx'] }]);
    }

    function printReport(data, allData) { App.navigateTo('print-preview'); }

    return { buildSheetHTML, exportSheetExcel, exportCSV, exportExcel, generateSummary, downloadSummary, buildPrintHTML, printReport, saveBytes, stats };
})();
