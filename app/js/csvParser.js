/* ============================================================
   File Parser — CSV / TXT / Excel (.xlsx, .xls)
   Header-row detection, column auto-mapping, normalization of
   dates, times, durations, direction and service type.
   ============================================================ */

const CSVParser = (() => {
    const ALL_FIELDS = Settings.FIELDS.map(f => f.field);

    // Built-in header aliases (compared after removing spaces, _ - . / & ( ) #)
    const FIELD_MAP = {
        caller:        ['caller','calling','from','callernumber','callingnumber','anumber','aparty','apartyno','apartynumber','partya','msisdna','callingparty','msisdn','originator','source','sourcenumber','targetnumber','target','subscriber','mobileno','mobilenumber'],
        receiver:      ['receiver','called','to','callee','receivernumber','callednumber','bnumber','bparty','bpartyno','bpartynumber','partyb','msisdnb','calledparty','otherparty','othernumber','destination','destinationnumber','dialednumber','contact'],
        imsi:          ['imsi','subscriberid','imsia','callerimsi','imsino'],
        imei_caller:   ['imeicaller','imeia','callerimei','imeicalling','imei','devicea','imeino','handset'],
        imei_receiver: ['imeireceiver','imeib','receiverimei','imeicalled','deviceb'],
        date:          ['date','calldate','startdate','day','eventdate','recorddate'],
        time:          ['time','calltime','starttime','eventtime'],
        duration:      ['duration','callduration','length','dur','talktime','durationsec','durationsecs','durationseconds','durationinsec','durations','seconds','secs','callsec'],
        calltype:      ['calltype','type','direction','calldirection','callstatus','eventtype','recordtype','inout','moMt','momt','callcategory'],
        service:       ['service','servicetype','servicename','teleservice','usagetype','bearer','category'],
        call_start:    ['callstart','starttimestamp','startdatetime','begin','datetime','datentime','datetimeofcall','timestamp','calldatetime','eventdatetime','startedat','starttimedate'],
        call_end:      ['callend','endtimestamp','enddatetime','finish','end','endtime','enddate','endedat'],
        celltower:     ['celltower','tower','towerid','cellid','cgi','cell','lacci','lac','ci','cellglobalid','sitecode','siteid','bts','btsid','ecgi','lacid','cellidentity','firstcellid','acellid'],
        location:      ['location','loc','city','area','region','site','siteaddress','address','sitename','celladdress','locationaddress','towerlocation','cellsite','sitelocation','firstcelladdress','acelladdress','btslocation','district'],
        latitude:      ['latitude','lat','sitelat','celllat','ylat'],
        longitude:     ['longitude','long','lng','lon','sitelong','sitelng','celllong','celllng','xlong']
    };

    const clean = s => String(s ?? '').trim().toLowerCase().replace(/[\s_\-.\/&()#:]+/g, '');

    /** Map raw header to standard field (custom aliases + remembered mappings first) */
    function normalizeHeader(raw) {
        const s = Settings.get();
        const c = clean(raw);
        if (!c) return raw;
        for (const [field, list] of Object.entries(s.aliases || {})) {
            if (String(list).split(',').map(clean).filter(Boolean).includes(c)) return field;
        }
        for (const [standard, aliases] of Object.entries(FIELD_MAP)) {
            if (aliases.some(a => c === clean(a))) return standard;
        }
        // loose contains-matching for long operator headers
        if (/^(a|calling).*(no|number|party|msisdn)/.test(c)) return 'caller';
        if (/^(b|called).*(no|number|party|msisdn)/.test(c)) return 'receiver';
        if (c.includes('imei')) return 'imei_caller';
        if (c.includes('imsi')) return 'imsi';
        if (c.includes('duration')) return 'duration';
        if (c.includes('address') || c.includes('location')) return 'location';
        if (c.includes('cellid') || c.includes('lacci')) return 'celltower';
        return raw;
    }

    /* ---------------- CSV ---------------- */
    function detectDelimiter(text) {
        const sample = text.split(/\r?\n/).slice(0, 15).join('\n');
        const counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
        for (const ch of sample) if (ch in counts) counts[ch]++;
        return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    }

    function parseCSVText(text) {
        text = text.replace(/^\uFEFF/, '');
        const delim = detectDelimiter(text);
        const rows = []; let row = []; let cur = ''; let q = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (q) {
                if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
                else cur += ch;
            } else if (ch === '"') q = true;
            else if (ch === delim) { row.push(cur.trim()); cur = ''; }
            else if (ch === '\n' || ch === '\r') {
                if (ch === '\r' && text[i + 1] === '\n') i++;
                row.push(cur.trim()); rows.push(row); row = []; cur = '';
            } else cur += ch;
        }
        if (cur !== '' || row.length) { row.push(cur.trim()); rows.push(row); }
        return rows;
    }
    function parseLine(line) { return parseCSVText(line)[0] || []; }

    /* ---------------- Excel ---------------- */
    const pad = n => String(n).padStart(2, '0');
    function excelCellToString(cell) {
        if (!cell) return '';
        if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
            const d = XLSX.SSF.parse_date_code(cell.v);
            if (!d) return String(cell.v);
            const hasDate = cell.v >= 1, hasTime = (cell.v % 1) !== 0 || /h|s/i.test(cell.z.replace(/\[.*?\]/g, ''));
            const ds = `${d.y}-${pad(d.m)}-${pad(d.d)}`, ts = `${pad(d.H)}:${pad(d.M)}:${pad(Math.round(d.S))}`;
            if (hasDate && hasTime) return `${ds} ${ts}`;
            if (hasDate) return ds;
            // pure time value (or [h]:mm:ss duration)
            if (/\[h/i.test(cell.z)) { const t = Math.round(cell.v * 86400); return `${Math.floor(t/3600)}:${pad(Math.floor(t%3600/60))}:${pad(t%60)}`; }
            return ts;
        }
        if (cell.t === 'd' && cell.v instanceof Date) {
            const v = cell.v; return `${v.getFullYear()}-${pad(v.getMonth()+1)}-${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}`;
        }
        if (cell.t === 'n') {
            // keep long numbers (phone, IMEI) exact, no scientific notation
            return Number.isInteger(cell.v) ? BigInt(Math.round(cell.v)).toString() : String(cell.v);
        }
        return String(cell.w ?? cell.v ?? '').trim();
    }

    /** Text exactly as Excel shows it (for the Data Sheet print), but never 3.2E+11 or ##### */
    function excelCellToDisplay(cell) {
        if (!cell) return '';
        const w = cell.w != null ? String(cell.w).trim() : '';
        if (w && !/E[+-]\d/i.test(w) && !/^#+$/.test(w)) return w;
        return excelCellToString(cell);
    }

    function sheetToRows(ws) {
        if (!ws || !ws['!ref']) return [];
        const range = XLSX.utils.decode_range(ws['!ref']);
        const rows = [], disp = [];
        for (let r = range.s.r; r <= range.e.r; r++) {
            const row = [], drow = [];
            for (let c = range.s.c; c <= range.e.c; c++) {
                const cell = ws[XLSX.utils.encode_cell({ r, c })];
                row.push(excelCellToString(cell)); drow.push(excelCellToDisplay(cell));
            }
            rows.push(row); disp.push(drow);
        }
        rows.disp = disp;
        return rows;
    }

    /* ---------------- Header row detection ---------------- */
    function scoreHeaderRow(row) {
        let score = 0; const seen = new Set();
        row.forEach(h => { const f = normalizeHeader(h); if (ALL_FIELDS.includes(f) && !seen.has(f)) { seen.add(f); score++; } });
        return score;
    }
    function detectHeaderRow(rows) {
        let best = 0, bestScore = -1;
        const filled = r => (r || []).filter(v => String(v).trim() !== '').length;
        const width = Math.max(1, ...rows.slice(0, 60).map(filled));
        const isNum = v => /^[-+]?[\d,.]+$/.test(String(v).trim()) || /^\d{1,4}[-\/.]\d{1,2}[-\/.]\d{1,4}/.test(String(v).trim());
        rows.slice(0, 40).forEach((row, i) => {
            const cells = row.filter(v => String(v).trim() !== '');
            if (!cells.length) return;
            const fill = cells.length / width;                       // headings fill (almost) the whole width; titles don't
            const text = cells.filter(v => !isNum(v)).length / cells.length; // headings are words, not numbers or dates
            const uniq = new Set(cells.map(v => String(v).trim().toLowerCase())).size / cells.length;
            const next = rows.slice(i + 1, i + 4).filter(r => filled(r) >= cells.length * 0.5).length / 3; // data follows
            const sc = scoreHeaderRow(row) * 10 + fill * 4 + text * 3 + uniq * 1 + next * 2;
            if (sc > bestScore + 0.01) { bestScore = sc; best = i; }
        });
        return best;
    }

    /** Turn a 2-D array into { rawHeaders, normalizedHeaders, rawRows, headerRow } */
    function fromRows(allRows, headerRowSetting) {
        const s = Settings.get().import;
        const rows = allRows; // keep original numbering so "header row" matches the Excel row number
        if (rows.filter(r => r.some(v => String(v).trim() !== '')).length < 2) throw new Error('The file needs a header row and at least one data row.');
        const hr = (headerRowSetting === undefined || headerRowSetting === 'auto' || headerRowSetting === '')
            ? detectHeaderRow(rows) : Math.max(0, Number(headerRowSetting) - 1);
        let rawHeaders = rows[hr].map((h, i) => String(h).trim() || `Column ${i + 1}`);
        const width = Math.max(...rows.slice(hr).map(r => r.length));
        while (rawHeaders.length < width) rawHeaders.push(`Column ${rawHeaders.length + 1}`);
        const keep = [];
        rows.forEach((r, i) => { if (i > hr && (s.skipEmptyRows === false || r.join('').trim() !== '') && clean(r.join('')) !== clean(rawHeaders.join(''))) keep.push(i); }); // skip blanks + repeated headers
        const rawRows = keep.map(i => rows[i]);
        const rawDisp = keep.map(i => (rows.disp ? rows.disp[i] : rows[i]));
        return { rawHeaders, normalizedHeaders: rawHeaders.map(normalizeHeader), rawRows, rawDisp, headerRow: hr + 1, allRows: rows };
    }

    function parseRaw(csvText, headerRow) { return fromRows(parseCSVText(csvText), headerRow ?? Settings.get().import.headerRow); }

    /**
     * Read a File (browser) or {name, data:ArrayBuffer} (desktop).
     * onSuccess(raw) where raw also has: sheets[], sheetName, reparse(sheet, headerRow)
     */
    function readAny(name, arrayBuffer, onSuccess, onError) {
        try {
            const ext = name.toLowerCase().split('.').pop();
            const s = Settings.get().import;
            if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm' || ext === 'ods') {
                const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: false, cellNF: true, cellText: true });
                let sheetName = wb.SheetNames[0];
                if (s.sheet === 'largest') sheetName = wb.SheetNames.slice().sort((a, b) => sheetToRows(wb.Sheets[b]).length - sheetToRows(wb.Sheets[a]).length)[0];
                const build = (sheet, hr) => {
                    const raw = fromRows(sheetToRows(wb.Sheets[sheet]), hr ?? s.headerRow);
                    raw.sheets = wb.SheetNames; raw.sheetName = sheet; raw.reparse = build;
                    return raw;
                };
                onSuccess(build(sheetName));
            } else {
                let text = new TextDecoder('utf-8').decode(arrayBuffer);
                if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(arrayBuffer);
                const build = (_sheet, hr) => { const raw = fromRows(parseCSVText(text), hr ?? s.headerRow); raw.sheets = []; raw.reparse = build; return raw; };
                onSuccess(build());
            }
        } catch (err) { onError(err); }
    }

    function readFileRaw(file, onSuccess, onError) {
        if (!/\.(csv|txt|xlsx|xls|xlsm|ods)$/i.test(file.name)) { onError(new Error('Please choose an Excel (.xlsx/.xls) or CSV file.')); return; }
        const reader = new FileReader();
        reader.onload = e => readAny(file.name, e.target.result, onSuccess, onError);
        reader.onerror = () => onError(new Error('Failed to read file.'));
        reader.readAsArrayBuffer(file);
    }

    /* ---------------- Normalization ---------------- */
    const MONTHS = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12 };

    /** Returns { date:'YYYY-MM-DD', time:'HH:MM:SS' } from almost any date/time string */
    function parseDateTime(v) {
        v = String(v || '').trim();
        if (!v) return { date: '', time: '' };
        let fmt = Settings.get().import.dateFormat;
        if (fmt === 'auto' && fileDateFmt) fmt = fileDateFmt;
        let date = '', time = '';
        // time part
        const tm = v.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?\s*([AaPp][Mm])?/);
        if (tm) {
            let h = +tm[1]; const ap = (tm[4] || '').toLowerCase();
            if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
            time = `${pad(h)}:${tm[2]}:${tm[3] || '00'}`;
        }
        const dpart = tm ? v.replace(tm[0], ' ').trim() : v;
        let m;
        if ((m = dpart.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
        else if ((m = dpart.match(/(\d{1,2})[-\/.\s]([A-Za-z]{3,9})[-\/.\s,]*(\d{2,4})/))) {
            const mo = MONTHS[m[2].toLowerCase().slice(0, m[2].toLowerCase().startsWith('sept') ? 4 : 3)];
            let y = +m[3]; if (y < 100) y += 2000;
            if (mo) date = `${y}-${pad(mo)}-${pad(m[1])}`;
        } else if ((m = dpart.match(/([A-Za-z]{3,9})[\s\-\/.]+(\d{1,2})[,\s\-\/.]+(\d{2,4})/))) {
            const mo = MONTHS[m[1].toLowerCase().slice(0, 3)]; let y = +m[3]; if (y < 100) y += 2000;
            if (mo) date = `${y}-${pad(mo)}-${pad(m[2])}`;
        } else if ((m = dpart.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))) {
            let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
            let d, mo;
            if (fmt === 'MDY') { mo = a; d = b; }
            else if (fmt === 'DMY') { d = a; mo = b; }
            else { if (a > 12) { d = a; mo = b; } else if (b > 12) { mo = a; d = b; } else { d = a; mo = b; } } // auto: day-first (Pakistan / UK)
            date = `${y}-${pad(mo)}-${pad(d)}`;
        } else if ((m = dpart.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/))) {
            date = `${m[1]}-${m[2]}-${m[3]}`; if (m[4] && !time) time = `${m[4]}:${m[5] || '00'}:${m[6] || '00'}`;
        }
        return { date, time };
    }

    function parseDuration(v) {
        const s = String(v ?? '').trim();
        if (!s) return 0;
        const unit = Settings.get().import.durationUnit;
        if (/^\d+:\d{1,2}(:\d{1,2})?$/.test(s)) {
            const p = s.split(':').map(Number);
            return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
        }
        const n = parseFloat(s.replace(/[^\d.]/g, ''));
        if (isNaN(n)) return 0;
        if (unit === 'minutes' || /min/i.test(s)) return Math.round(n * 60);
        if (unit === 'milliseconds' || /ms$/i.test(s)) return Math.round(n / 1000);
        return Math.round(n);
    }

    function parseDirection(v) {
        const s = String(v || '').toLowerCase();
        if (!s) return '';
        if (/(^|[^a-z])(in|incoming|mtc|mt|mts|terminat|received|recv|inbound|sms[-_ ]?in|sms[-_ ]?mt|missed)/.test(s) || s.startsWith('in')) return 'Incoming';
        if (/(^|[^a-z])(out|outgoing|moc|mo|mos|originat|dial|outbound|sms[-_ ]?out|sms[-_ ]?mo|sent)/.test(s) || s.startsWith('out')) return 'Outgoing';
        return '';
    }
    function parseService(v, typeVal) {
        const s = (String(v || '') + ' ' + String(typeVal || '')).toLowerCase();
        if (/sms|text|msg|message/.test(s)) return 'SMS';
        if (/data|gprs|internet|lte|3g|4g/.test(s) && !/voice|call/.test(s)) return 'Data';
        if (/video/.test(s)) return 'Video';
        return 'Voice';
    }

    function normalizeRecord(obj) {
        const st = Settings.get().import;
        const cleanNum = n => { let x = String(n || '').trim().replace(/\.0+$/, ''); if (st.trimPlus) x = x.replace(/^\+/, ''); return x; };
        let { date, time } = parseDateTime(obj.date);
        if (obj.time) { const t = parseDateTime(obj.time); if (t.time) time = t.time; if (!date && t.date) date = t.date; }
        const start = parseDateTime(obj.call_start);
        if (!date && start.date) date = start.date;
        if (!time && start.time) time = start.time;
        let duration = parseDuration(obj.duration);
        const end = parseDateTime(obj.call_end);
        if (!duration && start.date && start.time && end.date && end.time) {
            duration = Math.max(0, Math.round((new Date(`${end.date}T${end.time}`) - new Date(`${start.date}T${start.time}`)) / 1000));
        }
        const callStart = date && time ? `${date} ${time}` : (obj.call_start || '');
        let callEnd = end.date ? `${end.date} ${end.time}`.trim() : (obj.call_end || '');
        if (!callEnd && date && time && duration) {
            const e = new Date(new Date(`${date}T${time}`).getTime() + duration * 1000);
            if (!isNaN(e)) callEnd = `${e.getFullYear()}-${pad(e.getMonth()+1)}-${pad(e.getDate())} ${pad(e.getHours())}:${pad(e.getMinutes())}:${pad(e.getSeconds())}`;
        }
        let lat = parseFloat(obj.latitude), lng = parseFloat(obj.longitude);
        let loc = String(obj.location || '').trim();
        // Jazz/Warid style: "Site address ... (2G)|30.9074|71.5045"
        const ll = loc.match(/\|\s*(-?\d{1,3}\s*\.\s*\d+)\s*\|\s*(-?\d{1,3}\s*\.\s*\d+)\s*$/);
        if (ll) { if (isNaN(lat)) { lat = +ll[1].replace(/\s/g, ''); lng = +ll[2].replace(/\s/g, ''); } loc = loc.slice(0, ll.index).trim(); }
        return {
            Caller:        cleanNum(obj.caller),
            Receiver:      cleanNum(obj.receiver),
            IMSI:          cleanNum(obj.imsi),
            IMEI_Caller:   cleanNum(obj.imei_caller),
            IMEI_Receiver: cleanNum(obj.imei_receiver),
            Date:          date,
            Time:          time,
            Duration:      duration,
            CallType:      parseDirection(obj.calltype) || 'Outgoing',
            Service:       parseService(obj.service, obj.calltype),
            Call_Start:    callStart,
            Call_End:      callEnd,
            CellTower:     String(obj.celltower || '').trim(),
            Location:      loc,
            Latitude:      isNaN(lat) ? '' : lat,
            Longitude:     isNaN(lng) ? '' : lng
        };
    }

    // Auto date order for the whole file: 03/20/2026 anywhere means MM/DD, 20/03/2026 means DD/MM
    let fileDateFmt = '';
    function detectFileDateFormat(rawRows, mapping) {
        const cols = Object.entries(mapping).filter(([, f]) => ['date', 'call_start', 'call_end'].includes(f)).map(([i]) => +i);
        let dmy = 0, mdy = 0;
        for (const r of rawRows.slice(0, 5000)) for (const c of cols) {
            const m = String(r[c] || '').match(/(^|\D)(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/);
            if (m) { if (+m[2] > 12) dmy++; else if (+m[3] > 12) mdy++; }
        }
        return mdy > dmy ? 'MDY' : dmy > 0 ? 'DMY' : '';
    }

    /** mapping: { colIndex → standardField } */
    function buildRecords(rawHeaders, rawRows, mapping) {
        fileDateFmt = detectFileDateFormat(rawRows, mapping);
        return rawRows.map((row, i) => {
            const obj = {};
            for (const [colIdx, fieldName] of Object.entries(mapping)) obj[fieldName] = row[Number(colIdx)] ?? '';
            const rec = normalizeRecord(obj);
            Object.defineProperty(rec, '_i', { value: i, enumerable: false }); // link back to the original file row
            return rec;
        }).filter(r => r.Caller || r.Receiver);
    }

    function parse(csvText) {
        const { rawHeaders, normalizedHeaders, rawRows } = parseRaw(csvText);
        const mapping = {};
        normalizedHeaders.forEach((h, i) => { if (ALL_FIELDS.includes(h) && !Object.values(mapping).includes(h)) mapping[i] = h; });
        return buildRecords(rawHeaders, rawRows, mapping);
    }

    return { parse, parseRaw, readAny, readFileRaw, buildRecords, normalizeHeader, parseLine, parseDateTime, parseDuration, ALL_FIELDS, clean };
})();
