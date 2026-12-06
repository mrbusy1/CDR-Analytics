/* ============================================================
   App Controller — Main Application Logic
   Orchestrates navigation, data loading, rendering & events
   ============================================================ */

const App = (() => {
    // Application state
    let allData = [];       // Full dataset
    let filteredData = [];  // After filters applied
    let sheet = null;       // original file table { name, headers, rows } for the Data Sheet print
    let plainMode = false;  // file imported as plain data (not a CDR)
    let sheetRaw = null;    // parsed file behind `sheet` (sheets list, header row, reparse)

    /* ---------- Initialization ---------- */
    function init() {
        setupNavigation();
        setupThemeToggle();
        setupGitHubCard();
        setupUpload();
        setupFilters();
        setupSearch();
        setupReports();
        setupMobileMenu();
        setupResponsive();
        SettingsUI.init();
        PrintPreview.init();
        applyTheme();
        setupDesktop();
        setupKeyboard();
    }

    /* ---------- Desktop (Electron) integration ---------- */
    function setupDesktop() {
        if (!window.desktop) return;
        document.body.classList.add('is-desktop');
        window.desktop.onOpenFile(f => { navigateTo('upload'); handleBuffer(f.name, f.data); });
        window.desktop.onMenu(cmd => {
            if (cmd.startsWith('go:')) return navigateTo(cmd.slice(3));
            if (cmd === 'sample') { navigateTo('upload'); loadSampleData(); }
            if (cmd === 'export-excel') Reports.exportExcel(filteredData, allData);
            if (cmd === 'export-csv') Reports.exportCSV(filteredData);
            if (cmd === 'export-sheet') Reports.exportSheetExcel(sheet, App.sheetRows('filtered'));
            if (cmd === 'print') navigateTo('print-preview');
            if (cmd === 'settings') navigateTo('settings');
        });
        // In the desktop app the "Select File" button uses the native Open dialog
        const btn = document.querySelector('#upload-box .btn');
        if (btn) btn.onclick = e => { e.preventDefault(); e.stopPropagation(); window.desktop.openDialog(); };
    }

    function setupKeyboard() {
        if (window.desktop) return; // menu accelerators handle it
        document.addEventListener('keydown', e => {
            if (!e.ctrlKey) return;
            if (e.key === 'p') { e.preventDefault(); navigateTo('print-preview'); }
            if (e.key === 'e') { e.preventDefault(); Reports.exportExcel(filteredData, allData); }
            if (e.key === 'o') { e.preventDefault(); document.getElementById('file-input').click(); }
        });
    }

    function applyTheme() {
        const t = Settings.get().general.theme || 'dark';
        document.documentElement.setAttribute('data-theme', t);
        document.body.classList.toggle('compact', !!Settings.get().table.compact);
        const btn = document.getElementById('theme-toggle');
        if (btn) btn.innerHTML = t === 'light' ? '<i class="fas fa-moon"></i><span>Dark Mode</span>' : '<i class="fas fa-sun"></i><span>Light Mode</span>';
    }

    /** Re-render whatever page is showing (after settings change) */
    function refreshAll() {
        applyTheme();
        const active = document.querySelector('.page.active')?.id;
        if (active === 'dashboard') renderDashboard();
        if (active === 'call-analysis') renderCallAnalysis();
        if (active === 'contact-analysis') renderContactAnalysis();
        if (document.getElementById('upload-preview')?.style.display === 'block') renderPreviewTable(allData);
    }

    function toast(msg, kind = 'ok') {
        const wrap = document.getElementById('toast-wrap'); if (!wrap) return;
        const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
        wrap.appendChild(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3100);
    }

    /* ---------- Navigation ---------- */
    function setupNavigation() {
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', e => {
                e.preventDefault();
                const page = item.dataset.page;
                navigateTo(page);
            });
        });
    }

    function navigateTo(page) {
        // Update nav active state
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        document.querySelector(`.nav-item[data-page="${page}"]`)?.classList.add('active');

        // Show/hide pages
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById(page)?.classList.add('active');

        // Page-specific rendering
        if (page === 'dashboard')         renderDashboard();
        if (page === 'call-analysis')     renderCallAnalysis();
        if (page === 'contact-analysis')  renderContactAnalysis();
        if (page === 'location-analysis') LocationModule.render(filteredData);
        if (page === 'settings')          SettingsUI.render();
        if (page === 'print-preview')     PrintPreview.show();
        if (page === 'data-sheet')        DataSheet.render();
        window.scrollTo(0, 0);
    }

    /* ---------- Theme Toggle ---------- */
    function setupThemeToggle() {
        const btn = document.getElementById('theme-toggle');
        btn?.addEventListener('click', () => {
            const html = document.documentElement;
            const isLight = html.getAttribute('data-theme') === 'light';
            Settings.set('general', { theme: isLight ? 'dark' : 'light' });
            applyTheme();
            // Re-render charts with new theme colors
            renderDashboard();
        });
    }

    /* ---------- GitHub star / share card ---------- */
    const GITHUB_REPO = 'https://github.com/mrbusy1/CDR-Analytics';

    function setupGitHubCard() {
        const shareBtn = document.getElementById('gh-share');
        const menu = document.getElementById('gh-menu');
        const card = shareBtn?.closest('.gh-card');
        if (!shareBtn || !menu) return;

        const close = () => { menu.hidden = true; shareBtn.setAttribute('aria-expanded', 'false'); };
        const open = () => { menu.hidden = false; shareBtn.setAttribute('aria-expanded', 'true'); };

        shareBtn.addEventListener('click', e => { e.stopPropagation(); menu.hidden ? open() : close(); });
        document.addEventListener('click', e => {
            if (!menu.hidden && !menu.contains(e.target) && !shareBtn.contains(e.target)) close();
        });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

        menu.querySelector('[data-share="copy"]').addEventListener('click', async () => {
            const ok = await copyText(GITHUB_REPO);
            close();
            if (ok) toast('Repository link copied — paste it anywhere');
            else window.prompt('Copy this repository link:', GITHUB_REPO);
        });
        menu.querySelectorAll('a').forEach(a => a.addEventListener('click', close));

        // Star opens the repo; remember the visit so the card reflects it
        card?.querySelector('.gh-star')?.addEventListener('click', () => {
            card.classList.add('gh-done');
            toast('Opening GitHub — press Star there to support the project');
        });
    }

    /** Clipboard write: native bridge first, then the web API, then execCommand */
    async function copyText(text) {
        if (window.desktop && window.desktop.copyText) {
            try { return await window.desktop.copyText(text); } catch (e) { /* fall through */ }
        }
        try {
            if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
        } catch (e) { /* fall through to execCommand */ }
        try {
            const ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            const ok = document.execCommand('copy'); ta.remove(); return ok;
        } catch (e) { return false; }
    }

    /* ---------- Mobile Menu ---------- */
    function setupMobileMenu() {
        const topNav = document.querySelector('.top-nav');
        const btn = document.createElement('button');
        btn.className = 'menu-toggle';
        btn.innerHTML = '<i class="fas fa-bars"></i>';
        btn.addEventListener('click', () => {
            document.querySelector('.sidebar').classList.toggle('open');
        });
        topNav.prepend(btn);

        // Close sidebar on main-content click (mobile)
        document.querySelector('.main-content')?.addEventListener('click', () => {
            document.querySelector('.sidebar').classList.remove('open');
        });
    }

    /* ---------- Responsive helpers ---------- */
    function setupResponsive() {
        // Debounced resize: re-render charts and map on window resize
        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                const activePage = document.querySelector('.page.active')?.id;
                if (activePage === 'dashboard' && allData.length > 0) renderDashboard();
                if (activePage === 'contact-analysis') Charts.renderNetworkGraph(Analytics.networkGraphData(filteredData));
            }, 250);
        });
    }

    /* ---------- File Upload ---------- */
    function setupUpload() {
        const uploadBox = document.getElementById('upload-box');
        const fileInput = document.getElementById('file-input');
        const sampleBtn = document.getElementById('load-sample');

        // Drag & drop
        uploadBox?.addEventListener('dragover', e => { e.preventDefault(); uploadBox.classList.add('dragover'); });
        uploadBox?.addEventListener('dragleave', () => uploadBox.classList.remove('dragover'));
        uploadBox?.addEventListener('drop', e => {
            e.preventDefault();
            uploadBox.classList.remove('dragover');
            if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
        });

        // File input change
        fileInput?.addEventListener('change', e => {
            if (e.target.files[0]) handleFile(e.target.files[0]);
        });

        // Load sample data
        sampleBtn?.addEventListener('click', loadSampleData);
    }

    // Preview table pagination state
    let previewPage = 1;
    let previewPageSize = 10;
    let previewSearchQuery = '';
    let previewChartInstance = null;
    let currentFilename = 'Sample Data';

    // Column mapper state
    let mapperRawData = null;   // { rawHeaders, normalizedHeaders, rawRows }
    let mapperMapping = {};      // { colIndex → standardField | null }

    function handleFile(file) {
        currentFilename = file.name;
        CSVParser.readFileRaw(file,
            rawData => onFileRead(rawData),
            err => alert('Error: ' + err.message)
        );
    }

    /** Desktop: file bytes from the native dialog / double-click */
    function handleBuffer(name, bytes) {
        currentFilename = name;
        const ab = bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
        CSVParser.readAny(name, ab,
            rawData => onFileRead(rawData),
            err => alert('Error: ' + err.message));
    }

    /** A CDR goes to the column mapper; any other sheet opens straight in the Data Sheet */
    function onFileRead(rawData) {
        mapperRawData = rawData;
        const vals = Object.values(autoMapping(rawData));
        if (!vals.includes('caller') && !vals.includes('receiver')) { openAsSheet(rawData); toast('Opened as Data Sheet. Use ▾ on a heading to filter'); return; }
        showColumnMapper(rawData);
    }
    function openAsSheet(raw) {
        sheetRaw = raw;
        sheet = { name: currentFilename, headers: raw.rawHeaders, rows: raw.rawDisp || raw.rawRows };
        plainMode = true; allData = []; filteredData = [];
        document.getElementById('column-mapper').style.display = 'none';
        navigateTo('data-sheet');
    }
    function reopenSheet(sheetName, headerRow) {
        const src = sheetRaw || mapperRawData;
        if (!src?.reparse) return;
        try { const raw = src.reparse(sheetName || src.sheetName, headerRow); mapperRawData = raw; openAsSheet(raw); }
        catch (e) { toast(e.message, 'warn'); }
    }

    function loadSampleData() {
        currentFilename = 'sample_data.csv';
        allData = SampleData.records().map((r, i) => { const o = { Service: 'Voice', Latitude: '', Longitude: '', ...r }; Object.defineProperty(o, '_i', { value: i }); return o; });
        const H = ['CallType','Caller','Receiver','Call_Start','Duration','CellTower','IMSI','IMEI_Caller','Location'];
        sheet = { name: 'sample_data.csv', headers: H, rows: allData.map(r => H.map(h => String(r[h] ?? ''))) }; sheetRaw = null;
        plainMode = false;
        filteredData = [...allData];
        // Skip mapper for sample data — go straight to preview
        document.getElementById('column-mapper').style.display = 'none';
        showUploadPreview(allData);
    }

    /* ============================================================
       COLUMN MAPPER — choose which columns to import
       ============================================================ */

    const FIELD_LABELS = {
        caller: 'Caller Number', receiver: 'Receiver Number', imsi: 'IMSI',
        imei_caller: 'IMEI (Caller)', imei_receiver: 'IMEI (Receiver)',
        date: 'Date', time: 'Time', duration: 'Duration',
        calltype: 'Call Type', call_start: 'Call Start', call_end: 'Call End',
        celltower: 'Cell Tower', location: 'Location',
        service: 'Service (Voice/SMS)', latitude: 'Latitude', longitude: 'Longitude'
    };

    /** Auto mapping without duplicates; saved profile wins when headers match */
    function autoMapping(rawData, noProfile) {
        const map = {};
        const prof = noProfile ? null : findProfile(rawData);
        if (prof) {
            rawData.rawHeaders.forEach((h, i) => { map[i] = prof.mapping[CSVParser.clean(h)] || null; });
            return map;
        }
        const used = new Set();
        rawData.normalizedHeaders.forEach((h, i) => {
            let f = CSVParser.ALL_FIELDS.includes(h) ? h : null;
            if (f && used.has(f)) f = (f === 'imei_caller' && !used.has('imei_receiver')) ? 'imei_receiver' : null;
            if (f) used.add(f);
            map[i] = f;
        });
        return map;
    }
    function findProfile(rawData) {
        const heads = rawData.rawHeaders.map(CSVParser.clean);
        for (const [name, p] of Object.entries(Settings.get().profiles || {})) {
            const keys = Object.keys(p.mapping);
            if (keys.length && keys.every(k => heads.includes(k))) { p._name = name; return p; }
        }
        return null;
    }
    function renderRawPreview(rawData) {
        const t = document.getElementById('mapper-raw-table'); if (!t) return;
        const esc = v => String(v ?? '').replace(/</g, '&lt;');
        t.innerHTML = '<thead><tr>' + rawData.rawHeaders.map(h => `<th>${esc(h)}</th>`).join('') + '</tr></thead><tbody>' +
            rawData.rawRows.slice(0, 5).map(r => '<tr>' + rawData.rawHeaders.map((_, i) => `<td>${esc(r[i])}</td>`).join('') + '</tr>').join('') + '</tbody>';
    }
    function setupMapperSource(rawData) {
        const sheetSel = document.getElementById('mapper-sheet');
        const wrap = document.getElementById('mapper-sheet-wrap');
        if (wrap) wrap.style.display = rawData.sheets && rawData.sheets.length > 1 ? '' : 'none';
        if (sheetSel) {
            sheetSel.innerHTML = (rawData.sheets || []).map(n => `<option ${n === rawData.sheetName ? 'selected' : ''}>${n}</option>`).join('');
            sheetSel.onchange = () => reread(sheetSel.value, 'auto');
        }
        const hr = document.getElementById('mapper-headerrow'); if (hr) hr.value = rawData.headerRow;
        const re = document.getElementById('mapper-reload'); if (re) re.onclick = () => reread(sheetSel?.value, hr.value || 'auto');
        const rowsEl = document.getElementById('mapper-rows'); if (rowsEl) rowsEl.textContent = `${rawData.rawRows.length.toLocaleString()} data rows found`;
        const ps = document.getElementById('mapper-profile');
        if (ps) {
            const prof = findProfile(rawData);
            ps.innerHTML = '<option value="">-- none --</option>' + Object.keys(Settings.get().profiles || {}).map(n => `<option ${prof && prof._name === n ? 'selected' : ''}>${n}</option>`).join('');
            ps.onchange = () => {
                const p = Settings.get().profiles[ps.value];
                if (p) { if (p.headerRow && p.headerRow !== rawData.headerRow) return reread(sheetSel?.value, p.headerRow, ps.value);
                    rawData.rawHeaders.forEach((h, i) => { mapperMapping[i] = p.mapping[CSVParser.clean(h)] || null; }); }
                else mapperMapping = autoMapping(rawData);
                renderMapperGrid(rawData); updateMapperCount();
            };
        }
        const sp = document.getElementById('mapper-save-profile');
        if (sp) sp.onclick = () => {
            const name = prompt('Profile name (e.g. Jazz, Zong, Telenor, Ufone):', ps?.value || '');
            if (!name) return;
            const mapping = {};
            Object.entries(mapperMapping).forEach(([i, f]) => { if (f) mapping[CSVParser.clean(rawData.rawHeaders[i])] = f; });
            Settings.get().profiles[name] = { headerRow: rawData.headerRow, mapping }; Settings.save();
            setupMapperSource(rawData); toast(`Profile "${name}" saved`);
        };
    }
    function reread(sheet, headerRow, profileName) {
        if (!mapperRawData?.reparse) return;
        try {
            const raw = mapperRawData.reparse(sheet || mapperRawData.sheetName, headerRow);
            mapperRawData = raw; showColumnMapper(raw);
            if (profileName) { const p = Settings.get().profiles[profileName]; raw.rawHeaders.forEach((h, i) => { mapperMapping[i] = p.mapping[CSVParser.clean(h)] || null; }); renderMapperGrid(raw); updateMapperCount(); }
        } catch (e) { alert(e.message); }
    }

    function showColumnMapper(rawData) {
        const el = document.getElementById('column-mapper');
        if (!el) return;
        el.style.display = 'block';
        document.getElementById('upload-preview').style.display = 'none';

        mapperMapping = autoMapping(rawData);
        setupMapperSource(rawData);
        renderRawPreview(rawData);
        renderMapperGrid(rawData);
        updateMapperCount();
        setupMapperButtons(rawData);
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }

    function renderMapperGrid(rawData) {
        const grid = document.getElementById('mapper-grid');
        if (!grid) return;
        const showSample = document.getElementById('mapper-show-sample')?.checked ?? true;

        grid.innerHTML = rawData.rawHeaders.map((rawH, i) => {
            const currentField = mapperMapping[i];
            const isActive = currentField !== null;
            const sampleVal = rawData.rawRows[0]?.[i] || '';

            // Build dropdown options
            let options = '<option value="">-- Skip --</option>';
            CSVParser.ALL_FIELDS.forEach(f => {
                const selected = currentField === f ? 'selected' : '';
                // Check if already assigned to another column
                const usedElsewhere = Object.entries(mapperMapping).some(([idx, v]) => Number(idx) !== i && v === f);
                const disabled = usedElsewhere ? 'disabled' : '';
                options += `<option value="${f}" ${selected} ${disabled}>${FIELD_LABELS[f] || f}</option>`;
            });

            return `<div class="mapper-col-card ${isActive ? 'active' : ''}" data-col="${i}">
                <div class="mapper-col-top">
                    <span class="mapper-col-name">${rawH}</span>
                    <label class="mapper-toggle">
                        <input type="checkbox" ${isActive ? 'checked' : ''} onchange="App.mapperToggleCol(${i}, this.checked)">
                        <span class="slider"></span>
                    </label>
                </div>
                <div class="mapper-col-sample" ${showSample ? '' : 'style="display:none"'}>
                    Sample: <em>${sampleVal || '(empty)'}</em>
                </div>
                <div class="mapper-col-controls">
                    <select onchange="App.mapperSetField(${i}, this.value)" ${isActive ? '' : 'disabled'}>
                        ${options}
                    </select>
                </div>
            </div>`;
        }).join('');
    }

    function setupMapperButtons(rawData) {
        // Clone-and-replace to remove old listeners
        const rebind = (id, handler) => {
            const el = document.getElementById(id);
            if (!el) return;
            const clone = el.cloneNode(true);
            el.parentNode.replaceChild(clone, el);
            clone.addEventListener('click', handler);
        };

        rebind('mapper-auto', () => {
            mapperMapping = autoMapping(rawData, true); // ignore saved profiles
            renderMapperGrid(rawData);
            updateMapperCount();
        });

        rebind('mapper-select-all', () => {
            rawData.rawHeaders.forEach((_, i) => {
                if (mapperMapping[i] === null) {
                    // Assign first unused field or leave as first field
                    const used = new Set(Object.values(mapperMapping).filter(Boolean));
                    const firstAvail = CSVParser.ALL_FIELDS.find(f => !used.has(f));
                    mapperMapping[i] = firstAvail || CSVParser.ALL_FIELDS[0];
                }
            });
            renderMapperGrid(rawData);
            updateMapperCount();
        });

        rebind('mapper-deselect', () => {
            rawData.rawHeaders.forEach((_, i) => { mapperMapping[i] = null; });
            renderMapperGrid(rawData);
            updateMapperCount();
        });

        rebind('mapper-cancel', () => {
            document.getElementById('column-mapper').style.display = 'none';
        });

        rebind('mapper-sheet', () => { if (mapperRawData) openAsSheet(mapperRawData); });
        rebind('mapper-confirm', () => {
            // Build records from selected mappings
            const activeMap = {};
            for (const [idx, field] of Object.entries(mapperMapping)) {
                if (field !== null) activeMap[idx] = field;
            }
            if (Object.keys(activeMap).length === 0) {
                alert('Please select at least one column to import.');
                return;
            }
            const vals = Object.values(activeMap);
            sheet = { name: currentFilename, headers: rawData.rawHeaders, rows: rawData.rawDisp || rawData.rawRows }; sheetRaw = rawData;
            if (!vals.includes('caller') && !vals.includes('receiver')) {
                if (!confirm('No Caller / Receiver column is mapped.\n\nImport this file as a plain data sheet (for printing and Excel export only)?')) return;
                plainMode = true; allData = []; filteredData = [];
                document.getElementById('column-mapper').style.display = 'none';
                toast(`${sheet.rows.length.toLocaleString()} rows ready to print`);
                navigateTo('data-sheet');
                return;
            }
            plainMode = false;
            const records = CSVParser.buildRecords(rawData.rawHeaders, rawData.rawRows, activeMap);
            if (!records.length) { alert('No records could be read. Check the header row and the column mapping.'); return; }
            toast(`${records.length.toLocaleString()} records imported`);
            allData = records;
            filteredData = [...allData];
            document.getElementById('column-mapper').style.display = 'none';
            showUploadPreview(records);
        });

        // Show/hide sample values toggle
        const sampleCheck = document.getElementById('mapper-show-sample');
        if (sampleCheck) {
            const clone = sampleCheck.cloneNode(true);
            sampleCheck.parentNode.replaceChild(clone, sampleCheck);
            clone.addEventListener('change', () => {
                document.querySelectorAll('.mapper-col-sample').forEach(el => {
                    el.style.display = clone.checked ? '' : 'none';
                });
            });
        }
    }

    /** Toggle a column on/off from the mapper */
    function mapperToggleCol(colIdx, checked) {
        if (checked) {
            // Assign the auto-detected field or first available
            const detected = mapperRawData.normalizedHeaders[colIdx];
            const used = new Set(Object.values(mapperMapping).filter(Boolean));
            if (CSVParser.ALL_FIELDS.includes(detected) && !used.has(detected)) {
                mapperMapping[colIdx] = detected;
            } else {
                const firstAvail = CSVParser.ALL_FIELDS.find(f => !used.has(f));
                mapperMapping[colIdx] = firstAvail || detected;
            }
        } else {
            mapperMapping[colIdx] = null;
        }
        renderMapperGrid(mapperRawData);
        updateMapperCount();
    }

    /** Set the field mapping for a column via dropdown */
    function mapperSetField(colIdx, field) {
        mapperMapping[colIdx] = field || null;
        renderMapperGrid(mapperRawData);
        updateMapperCount();
    }

    function updateMapperCount() {
        const total = mapperRawData?.rawHeaders.length || 0;
        const count = Object.values(mapperMapping).filter(v => v !== null).length;
        setText('mapper-count', count);
        setText('mapper-total', total);
    }

    /* ---------- Enhanced Upload Preview ---------- */
    function showUploadPreview(records) {
        const preview = document.getElementById('upload-preview');
        if (!preview) return;
        preview.style.display = 'block';

        setTimeout(() => preview.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
        renderPreviewMeta(records);
        renderPreviewInsights(records);
        resetPreviewTable();
        setupPreviewControls(records);

        // Proceed to Dashboard button
        const btn = document.getElementById('proceed-dashboard');
        if (btn) btn.onclick = () => navigateTo('dashboard');
    }

    /** Populate the meta strip at the top */
    function renderPreviewMeta(records) {
        setText('preview-filename', currentFilename);
        setText('preview-total', records.length.toLocaleString());

        // Date range
        const dates = records.map(r => r.Date).filter(Boolean).sort();
        setText('preview-daterange', dates.length ? `${dates[0].slice(5)} → ${dates[dates.length - 1].slice(5)}` : '-');

        // Call split
        const ratio = Analytics.incomingOutgoingRatio(records);
        setText('preview-callsplit', `${ratio.incoming} In / ${ratio.outgoing} Out`);

        // Avg duration
        const avgSec = records.length ? Math.round(records.reduce((s, r) => s + r.Duration, 0) / records.length) : 0;
        setText('preview-avgdur', formatDuration(avgSec));
    }

    /** Render insight cards: mini chart, quality, locations */
    function renderPreviewInsights(records) {
        // 1. Call type doughnut
        if (previewChartInstance) previewChartInstance.destroy();
        const canvas = document.getElementById('preview-calltype-chart');
        if (canvas) {
            const ratio = Analytics.incomingOutgoingRatio(records);
            const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
            previewChartInstance = new Chart(canvas, {
                type: 'doughnut',
                data: {
                    labels: ['Incoming', 'Outgoing'],
                    datasets: [{ data: [ratio.incoming, ratio.outgoing], backgroundColor: ['#10b981', '#3b82f6'], borderWidth: 0, hoverOffset: 6 }]
                },
                options: {
                    responsive: true, maintainAspectRatio: true, cutout: '60%',
                    plugins: { legend: { position: 'bottom', labels: { color: isDark ? '#e2e8f0' : '#334155', padding: 12, font: { size: 11 } } } }
                }
            });
        }

        // 2. Data quality bars
        const qualityEl = document.getElementById('preview-quality');
        if (qualityEl) {
            const fields = Settings.FIELDS.map(f => f.key);
            const total = records.length || 1;
            qualityEl.innerHTML = fields.map(f => {
                const filled = records.filter(r => r[f] !== undefined && r[f] !== '' && r[f] !== 0).length;
                const pct = Math.round((filled / total) * 100);
                const level = pct >= 80 ? 'high' : pct >= 50 ? 'medium' : 'low';
                return `<div class="quality-row">
                    <span class="quality-label">${f}</span>
                    <div class="quality-track"><div class="quality-fill ${level}" style="width:${pct}%"></div></div>
                    <span class="quality-pct">${pct}%</span>
                </div>`;
            }).join('');
        }

        // 3. Top locations
        const locEl = document.getElementById('preview-locations');
        if (locEl) {
            const locs = Analytics.locationFrequency(records).slice(0, 5);
            locEl.innerHTML = locs.length
                ? locs.map(([loc, count]) => `<div class="preview-loc-item"><span class="loc-name">${loc}</span><span class="loc-count">${count} calls</span></div>`).join('')
                : '<div style="color:var(--text-muted);font-size:0.85rem;">No location data</div>';
        }
    }

    /** Reset preview table pagination state */
    function resetPreviewTable() {
        previewPage = 1;
        previewSearchQuery = '';
        const searchInput = document.getElementById('preview-search');
        if (searchInput) searchInput.value = '';
    }

    /** Render the paginated preview table */
    function renderPreviewTable(records) {
        const table = document.getElementById('preview-table');
        const paginationEl = document.getElementById('preview-pagination');
        if (!table) return;

        // Apply search filter
        let display = records;
        if (previewSearchQuery) {
            display = Analytics.filterData(records, { search: previewSearchQuery });
        }

        const totalRecords = display.length;
        const pageSize = previewPageSize === 0 ? totalRecords : previewPageSize;
        const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
        if (previewPage > totalPages) previewPage = totalPages;

        const start = (previewPage - 1) * pageSize;
        const pageRecords = pageSize === 0 ? display : display.slice(start, start + pageSize);

        table.innerHTML = buildTableHTML(pageRecords, pageSize === 0 ? 0 : start);

        // Render pagination
        if (paginationEl && pageSize > 0 && totalPages > 1) {
            let pHtml = '';
            pHtml += `<button ${previewPage <= 1 ? 'disabled' : ''} onclick="App.previewGoPage(${previewPage - 1})">&laquo;</button>`;

            // Show page buttons (max 7 visible)
            const maxVisible = 7;
            let startP = Math.max(1, previewPage - 3);
            let endP = Math.min(totalPages, startP + maxVisible - 1);
            if (endP - startP < maxVisible - 1) startP = Math.max(1, endP - maxVisible + 1);

            if (startP > 1) pHtml += `<button onclick="App.previewGoPage(1)">1</button><span class="page-info">...</span>`;
            for (let p = startP; p <= endP; p++) {
                pHtml += `<button class="${p === previewPage ? 'active' : ''}" onclick="App.previewGoPage(${p})">${p}</button>`;
            }
            if (endP < totalPages) pHtml += `<span class="page-info">...</span><button onclick="App.previewGoPage(${totalPages})">${totalPages}</button>`;

            pHtml += `<button ${previewPage >= totalPages ? 'disabled' : ''} onclick="App.previewGoPage(${previewPage + 1})">&raquo;</button>`;
            pHtml += `<span class="page-info">${start + 1}–${Math.min(start + pageSize, totalRecords)} of ${totalRecords}</span>`;
            paginationEl.innerHTML = pHtml;
        } else if (paginationEl) {
            paginationEl.innerHTML = totalRecords > 0 ? `<span class="page-info">${totalRecords} records</span>` : '';
        }
    }

    /** Setup search & page-size controls */
    function setupPreviewControls(records) {
        const searchInput = document.getElementById('preview-search');
        const pageSizeSelect = document.getElementById('preview-pagesize');

        // Remove old listeners by cloning
        const newSearch = searchInput?.cloneNode(true);
        searchInput?.parentNode.replaceChild(newSearch, searchInput);
        newSearch?.addEventListener('input', e => {
            previewSearchQuery = e.target.value.trim();
            previewPage = 1;
            renderPreviewTable(records);
        });

        const newSize = pageSizeSelect?.cloneNode(true);
        pageSizeSelect?.parentNode.replaceChild(newSize, pageSizeSelect);
        newSize?.addEventListener('change', e => {
            previewPageSize = parseInt(e.target.value, 10);
            previewPage = 1;
            renderPreviewTable(records);
        });

        renderPreviewTable(records);
    }

    /** Navigate preview table pages (exposed globally for onclick) */
    function previewGoPage(page) {
        previewPage = page;
        renderPreviewTable(allData);
    }

    /* ---------- Table Builder (uses Settings → Columns) ---------- */
    function buildTableHTML(records, offset = 0) {
        const cols = Settings.visibleColumns(records.length ? records : null);
        const showNo = Settings.get().table.rowNumbers;
        if (records.length === 0) return `<tbody><tr><td colspan="${cols.length + 1}" class="empty-state"><i class="fas fa-inbox"></i><h3>No data available</h3></td></tr></tbody>`;
        const esc = v => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        let html = '<thead><tr>' + (showNo ? '<th>#</th>' : '') + cols.map(c => `<th>${esc(c.label)}</th>`).join('') + '</tr></thead><tbody>';
        records.forEach((r, i) => {
            html += '<tr>' + (showNo ? `<td class="rowno">${offset + i + 1}</td>` : '');
            cols.forEach(c => {
                if (c.key === 'CallType') html += `<td><span class="call-badge ${r.CallType === 'Incoming' ? 'incoming' : 'outgoing'}">${r.CallType}</span></td>`;
                else if (c.key === 'Service') html += `<td><span class="svc-badge svc-${(r.Service || '').toLowerCase()}">${r.Service || ''}</span></td>`;
                else if (c.key === 'Duration') html += `<td>${formatDuration(r.Duration)}</td>`;
                else html += `<td>${esc(r[c.key])}</td>`;
            });
            html += '</tr>';
        });
        return html + '</tbody>';
    }

    function formatDuration(sec) { return Settings.fmtDuration(sec); }

    /* ---------- Dashboard Rendering ---------- */
    function renderDashboard() {
        if (allData.length === 0) return;
        const data = filteredData;

        // Stats cards
        setText('total-calls', Analytics.totalCalls(data));
        setText('total-duration', Analytics.totalDuration(data));
        setText('unique-contacts', Analytics.uniqueContacts(data));
        setText('most-frequent', Analytics.mostFrequentContact(data));

        // Charts
        Charts.renderDailyChart(Analytics.dailyActivity(data));
        Charts.renderCallTypeChart(Analytics.incomingOutgoingRatio(data));
        Charts.renderContactsChart(Analytics.contactFrequency(data, 8));
        Charts.renderDurationChart(Analytics.durationDistribution(data));

        // Suspicious activity
        renderSuspiciousActivity();
    }

    function renderSuspiciousActivity() {
        const container = document.getElementById('suspicious-activity');
        if (!container) return;
        const alerts = Analytics.detectSuspicious(allData);
        if (alerts.length === 0) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-shield-alt"></i><h3>No suspicious activity detected</h3></div>';
            return;
        }
        container.innerHTML = alerts.map(a => `
            <div class="suspicious-item">
                <i class="fas ${a.icon}"></i>
                <span class="alert-type">${a.type}</span>
                <span class="alert-detail">${a.detail}</span>
            </div>
        `).join('');
    }

    /* ---------- Call Analysis Page ---------- */
    let callPage = 1;
    function renderCallAnalysis() {
        const table = document.getElementById('call-table');
        if (!table) return;
        const size = Number(Settings.get().table.pageSize) || filteredData.length || 1;
        const pages = Math.max(1, Math.ceil(filteredData.length / size));
        if (callPage > pages) callPage = pages;
        const start = (callPage - 1) * size;
        table.innerHTML = buildTableHTML(filteredData.slice(start, start + size), start);
        setText('call-count', `(${filteredData.length.toLocaleString()} of ${allData.length.toLocaleString()})`);
        const pg = document.getElementById('call-pagination');
        if (pg) pg.innerHTML = pages > 1 ? `<button ${callPage <= 1 ? 'disabled' : ''} onclick="App.callGoPage(${callPage - 1})">&laquo;</button>
            <span class="page-info">Page ${callPage} of ${pages}</span>
            <button ${callPage >= pages ? 'disabled' : ''} onclick="App.callGoPage(${callPage + 1})">&raquo;</button>
            <span class="page-info">${start + 1}–${Math.min(start + size, filteredData.length)} of ${filteredData.length}</span>` : '';
    }
    function callGoPage(p) { callPage = p; renderCallAnalysis(); }

    /* ---------- Filters ---------- */
    function setupFilters() {
        document.getElementById('apply-filters')?.addEventListener('click', applyFilters);
        document.getElementById('reset-filters')?.addEventListener('click', resetFilters);
    }

    function applyFilters() {
        filteredData = Analytics.filterData(allData, {
            dateStart:   document.getElementById('filter-date-start')?.value || '',
            dateEnd:     document.getElementById('filter-date-end')?.value || '',
            callType:    document.getElementById('filter-calltype')?.value || '',
            service:     document.getElementById('filter-service')?.value || '',
            number:      document.getElementById('filter-number')?.value.trim() || '',
            durationMin: document.getElementById('filter-duration-min')?.value || '',
            durationMax: document.getElementById('filter-duration-max')?.value || ''
        });
        callPage = 1;
        renderCallAnalysis();
        renderDashboard();
        toast(`${filteredData.length.toLocaleString()} records match`);
    }

    function resetFilters() {
        ['filter-date-start','filter-date-end','filter-calltype','filter-service','filter-number','filter-duration-min','filter-duration-max']
            .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        filteredData = [...allData];
        renderCallAnalysis();
        renderDashboard();
    }

    /* ---------- Global Search ---------- */
    function setupSearch() {
        document.getElementById('global-search')?.addEventListener('input', e => {
            const q = e.target.value.trim();
            if (q.length > 0) {
                filteredData = Analytics.filterData(allData, { search: q });
            } else {
                filteredData = [...allData];
            }
            // Live update whatever page is active
            const activePage = document.querySelector('.page.active')?.id;
            if (activePage === 'dashboard')       renderDashboard();
            if (activePage === 'call-analysis')    renderCallAnalysis();
            if (activePage === 'contact-analysis') renderContactAnalysis();
            if (activePage === 'location-analysis') LocationModule.render(filteredData);
        });
    }

    /* ---------- Contact Analysis Page ---------- */
    function renderContactAnalysis() {
        const table = document.getElementById('contact-table');
        if (!table) return;
        const contacts = Analytics.contactAnalysis(filteredData);

        if (contacts.length === 0) {
            table.innerHTML = '<tbody><tr><td colspan="5" class="empty-state"><i class="fas fa-users"></i><h3>No contact data</h3></td></tr></tbody>';
        } else {
            let html = '<thead><tr><th>Number</th><th>Total Calls</th><th>Incoming</th><th>Outgoing</th><th>Total Duration</th></tr></thead><tbody>';
            contacts.forEach(c => {
                html += `<tr>
                    <td><strong>${c.number}</strong></td>
                    <td>${c.calls}</td>
                    <td>${c.incoming}</td>
                    <td>${c.outgoing}</td>
                    <td>${formatDuration(c.totalDuration)}</td>
                </tr>`;
            });
            html += '</tbody>';
            table.innerHTML = html;
        }

        // Network graph
        Charts.renderNetworkGraph(Analytics.networkGraphData(filteredData));
    }

    /* ---------- Reports Page ---------- */
    function setupReports() {
        document.getElementById('export-excel')?.addEventListener('click', () => Reports.exportExcel(filteredData, allData));
        document.getElementById('export-csv')?.addEventListener('click', () => {
            Reports.exportCSV(filteredData);
        });
        document.getElementById('print-report')?.addEventListener('click', () => {
            Reports.printReport(filteredData, allData);
        });
        document.getElementById('download-summary')?.addEventListener('click', () => {
            Reports.downloadSummary(filteredData, allData);
        });
    }

    /* ---------- Utility ---------- */
    function setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    return { init, previewGoPage, callGoPage, mapperToggleCol, mapperSetField, navigateTo, refreshAll, applyTheme, toast,
             data: () => ({ all: allData, filtered: filteredData, sheet, plainMode }),
             /** original-file rows for the Data Sheet (follows filters unless scope = 'all') */
             sheetRows: scope => DataSheet.apply(baseSheetRows(scope)),
             sheetBaseRows: () => baseSheetRows('filtered'),
             sheetSource: () => sheetRaw, reopenSheet };
    /** original-file rows, following the CDR filters (before Data Sheet column filters) */
    function baseSheetRows(scope) {
        if (!sheet) return [];
        if (plainMode || scope === 'all') return sheet.rows;
        return filteredData.filter(r => r._i !== undefined).map(r => sheet.rows[r._i]).filter(Boolean);
    }
})();

/* ---------- Boot the app when DOM is ready ---------- */
document.addEventListener('DOMContentLoaded', App.init);
