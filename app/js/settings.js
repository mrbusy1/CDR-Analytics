/* ============================================================
   Settings Store — persisted in localStorage
   Columns (order / visibility / labels / widths), import rules,
   print layout, Excel export and saved mapping profiles.
   ============================================================ */

const Settings = (() => {
    const KEY = 'cdr.settings.v2';

    // Every CDR field the app understands, in default order
    const FIELDS = [
        { key: 'Caller',        field: 'caller',        label: 'A-Party (Caller)',   width: 16 },
        { key: 'Receiver',      field: 'receiver',      label: 'B-Party (Receiver)', width: 16 },
        { key: 'CallType',      field: 'calltype',      label: 'Direction',          width: 11 },
        { key: 'Service',       field: 'service',       label: 'Service',            width: 9  },
        { key: 'Date',          field: 'date',          label: 'Date',               width: 12 },
        { key: 'Time',          field: 'time',          label: 'Time',               width: 10 },
        { key: 'Duration',      field: 'duration',      label: 'Duration',           width: 10 },
        { key: 'Call_Start',    field: 'call_start',    label: 'Call Start',         width: 19 },
        { key: 'Call_End',      field: 'call_end',      label: 'Call End',           width: 19 },
        { key: 'IMSI',          field: 'imsi',          label: 'IMSI',               width: 17 },
        { key: 'IMEI_Caller',   field: 'imei_caller',   label: 'IMEI (A-Party)',     width: 17 },
        { key: 'IMEI_Receiver', field: 'imei_receiver', label: 'IMEI (B-Party)',     width: 17 },
        { key: 'CellTower',     field: 'celltower',     label: 'Cell ID / Tower',    width: 16 },
        { key: 'Location',      field: 'location',      label: 'Location / Site',    width: 28 },
        { key: 'Latitude',      field: 'latitude',      label: 'Latitude',           width: 11 },
        { key: 'Longitude',     field: 'longitude',     label: 'Longitude',          width: 11 }
    ];

    // still available in Settings → Columns; hidden so a default print fits on landscape A4
    const HIDDEN_BY_DEFAULT = ['Call_Start', 'Call_End', 'IMEI_Receiver', 'Latitude', 'Longitude'];

    const DEFAULTS = {
        general: { theme: 'dark', durationFormat: 'hms' },            // hms | seconds | minutes
        columns: FIELDS.map(f => ({ key: f.key, label: f.label, visible: !HIDDEN_BY_DEFAULT.includes(f.key), width: f.width })),
        table:   { pageSize: 25, hideEmpty: true, compact: false, rowNumbers: true },
        import:  { headerRow: 'auto', dateFormat: 'auto', durationUnit: 'auto', sheet: 'first', skipEmptyRows: true, trimPlus: false },
        print: {
            organization: '', title: 'CDR Analysis Report', caseNo: '', officer: '', target: '',
            paper: 'A4', orientation: 'landscape', copies: 1,
            marginTop: 12, marginRight: 10, marginBottom: 14, marginLeft: 10,   // mm
            layout: 'sheet', fitWidth: true, sheetTitle: false, headerShade: true, centerCells: true,
            fontSize: 8, rowsPerPage: 0, columnWidths: 'auto', repeatHeader: true, gridlines: true, zebra: true, rowNumbers: true,
            includeSummary: true, includeContacts: true, includeLocations: true, includeSuspicious: true, includeRecords: true,
            topN: 10, footerText: 'Confidential', pageNumbers: true, printedOn: true, watermark: '', signature: true
        },
        excel: {
            sheetName: 'CDR Records', headerColor: '1F4E78', headerFont: 'FFFFFF', freezeHeader: true, autoFilter: true, zebra: true,
            includeSummary: true, includeContacts: true, includeLocations: true, includeSuspicious: true,
            durationAs: 'seconds',  // seconds | hms
            fitToWidth: true        // uses the Print paper + orientation settings
        },
        sheetCols: { hidden: [], order: [] },   // Data Sheet layout: original file columns (by header name)
        aliases: {},          // field -> "custom header, another header"
        profiles: {}          // name -> { headerRow, mapping: { rawHeaderLower: field } }
    };

    let state = load();

    function deepMerge(base, over) {
        if (Array.isArray(base)) return Array.isArray(over) ? over : base;
        if (typeof base !== 'object' || base === null) return over === undefined ? base : over;
        const out = { ...base };
        for (const k of Object.keys(over || {})) out[k] = deepMerge(base[k], over[k]);
        return out;
    }

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
            const s = deepMerge(JSON.parse(JSON.stringify(DEFAULTS)), saved);
            // make sure any new fields appear in the columns list
            FIELDS.forEach(f => { if (!s.columns.find(c => c.key === f.key)) s.columns.push({ key: f.key, label: f.label, visible: true, width: f.width }); });
            s.columns = s.columns.filter(c => FIELDS.find(f => f.key === c.key));
            return s;
        } catch { return JSON.parse(JSON.stringify(DEFAULTS)); }
    }

    function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
    function get() { return state; }
    function set(section, values) { state[section] = { ...state[section], ...values }; save(); }
    function reset(section) {
        if (section) state[section] = JSON.parse(JSON.stringify(DEFAULTS[section]));
        else state = JSON.parse(JSON.stringify(DEFAULTS));
        save();
    }
    function exportJSON() { return JSON.stringify(state, null, 2); }
    function importJSON(text) { state = deepMerge(JSON.parse(JSON.stringify(DEFAULTS)), JSON.parse(text)); save(); }

    /** Visible columns, in user order, optionally dropping columns with no data */
    function visibleColumns(records, hideEmpty = state.table.hideEmpty) {
        return state.columns.filter(c => c.visible && (!hideEmpty || !records ||
            records.some(r => r[c.key] !== undefined && r[c.key] !== '' && r[c.key] !== 0)));
    }

    function label(key) { return (state.columns.find(c => c.key === key) || {}).label || key; }

    function fmtDuration(sec, mode = state.general.durationFormat) {
        sec = Number(sec) || 0;
        if (mode === 'seconds') return String(sec);
        if (mode === 'minutes') return (sec / 60).toFixed(1);
        const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
        return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(s).padStart(2, '0');
    }

    /** Data Sheet: indices of the file's columns to print, in the user's order */
    function sheetColumns(headers) {
        const key = h => String(h).trim().toLowerCase();
        const sc = state.sheetCols || { hidden: [], order: [] };
        const idx = headers.map((h, i) => i).filter(i => !sc.hidden.includes(key(headers[i])));
        const pos = i => { const p = sc.order.indexOf(key(headers[i])); return p < 0 ? 1000 + i : p; };
        return idx.sort((a, b) => pos(a) - pos(b));
    }

    return { sheetColumns, FIELDS, DEFAULTS, get, set, save, reset, exportJSON, importJSON, visibleColumns, label, fmtDuration };
})();
