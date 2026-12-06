/* ============================================================
   Sample CDR Dataset — 60 realistic demo records
   Fields: Caller, Receiver, IMSI, IMEI_Caller, IMEI_Receiver,
           Date, Time, Duration, CallType, Call_Start, Call_End,
           CellTower, Location
   ============================================================ */

const SampleData = (() => {
    // Consistent IMSI/IMEI per phone number
    const DEVICE_DB = {
        "+12125551001": { IMSI:"310260100001001", IMEI:"356938035641001" },
        "+12125552001": { IMSI:"310260100002001", IMEI:"356938035642001" },
        "+13105553001": { IMSI:"310260100003001", IMEI:"356938035643001" },
        "+14155554001": { IMSI:"310260100004001", IMEI:"356938035644001" },
        "+17185555001": { IMSI:"310260100005001", IMEI:"356938035645001" },
        "+12125556001": { IMSI:"310260100006001", IMEI:"356938035646001" },
        "+12125557001": { IMSI:"310260100007001", IMEI:"356938035647001" },
        "+12125558001": { IMSI:"310260100008001", IMEI:"356938035648001" },
        "+12125559001": { IMSI:"310260100009001", IMEI:"356938035649001" },
    };

    function getIMSI(num) { return (DEVICE_DB[num] || {}).IMSI || ''; }
    function getIMEI(num) { return (DEVICE_DB[num] || {}).IMEI || ''; }

    /** Compute ISO timestamp from date "YYYY-MM-DD" + time "HH:MM:SS" */
    function toTimestamp(date, time) { return `${date} ${time}`; }

    /** Compute end timestamp from start + duration in seconds */
    function computeEnd(date, time, durationSec) {
        const dt = new Date(`${date}T${time}`);
        dt.setSeconds(dt.getSeconds() + durationSec);
        const pad = n => String(n).padStart(2, '0');
        return `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
    }

    const rawData = [
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-01", Time:"08:12:34", Duration:245, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125552001", Receiver:"+12125551001", Date:"2024-11-01", Time:"09:05:10", Duration:132, CallType:"Incoming", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+13105553001", Date:"2024-11-01", Time:"10:45:22", Duration:540, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+14155554001", Receiver:"+12125551001", Date:"2024-11-01", Time:"11:30:00", Duration:67,  CallType:"Incoming", CellTower:"TWR-SFO-010", Location:"San Francisco" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-01", Time:"14:22:15", Duration:890, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+17185555001", Date:"2024-11-02", Time:"07:55:00", Duration:30,  CallType:"Outgoing", CellTower:"TWR-NYC-003", Location:"Brooklyn" },
        { Caller:"+17185555001", Receiver:"+12125551001", Date:"2024-11-02", Time:"08:10:45", Duration:25,  CallType:"Incoming", CellTower:"TWR-NYC-003", Location:"Brooklyn" },
        { Caller:"+12125551001", Receiver:"+17185555001", Date:"2024-11-02", Time:"08:15:30", Duration:18,  CallType:"Outgoing", CellTower:"TWR-NYC-003", Location:"Brooklyn" },
        { Caller:"+17185555001", Receiver:"+12125551001", Date:"2024-11-02", Time:"08:20:10", Duration:22,  CallType:"Incoming", CellTower:"TWR-NYC-003", Location:"Brooklyn" },
        { Caller:"+12125551001", Receiver:"+17185555001", Date:"2024-11-02", Time:"08:25:00", Duration:15,  CallType:"Outgoing", CellTower:"TWR-NYC-003", Location:"Brooklyn" },
        { Caller:"+13105553001", Receiver:"+12125551001", Date:"2024-11-02", Time:"12:00:00", Duration:420, CallType:"Incoming", CellTower:"TWR-LAX-005", Location:"Los Angeles" },
        { Caller:"+12125551001", Receiver:"+14155554001", Date:"2024-11-02", Time:"15:30:22", Duration:180, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-03", Time:"09:00:10", Duration:600, CallType:"Outgoing", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125556001", Receiver:"+12125551001", Date:"2024-11-03", Time:"10:45:00", Duration:95,  CallType:"Incoming", CellTower:"TWR-NYC-004", Location:"Manhattan" },
        { Caller:"+12125551001", Receiver:"+13105553001", Date:"2024-11-03", Time:"13:20:15", Duration:720, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-03", Time:"16:10:00", Duration:310, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+14155554001", Receiver:"+12125551001", Date:"2024-11-03", Time:"18:00:30", Duration:55,  CallType:"Incoming", CellTower:"TWR-SFO-010", Location:"San Francisco" },
        { Caller:"+12125551001", Receiver:"+12125557001", Date:"2024-11-04", Time:"07:30:00", Duration:150, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125557001", Receiver:"+12125551001", Date:"2024-11-04", Time:"08:00:10", Duration:200, CallType:"Incoming", CellTower:"TWR-NYC-005", Location:"Queens" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-04", Time:"11:15:45", Duration:445, CallType:"Outgoing", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+13105553001", Receiver:"+12125551001", Date:"2024-11-04", Time:"14:00:00", Duration:330, CallType:"Incoming", CellTower:"TWR-LAX-005", Location:"Los Angeles" },
        { Caller:"+12125551001", Receiver:"+14155554001", Date:"2024-11-04", Time:"17:45:20", Duration:275, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125558001", Receiver:"+12125551001", Date:"2024-11-05", Time:"06:50:00", Duration:40,  CallType:"Incoming", CellTower:"TWR-CHI-007", Location:"Chicago" },
        { Caller:"+12125551001", Receiver:"+12125558001", Date:"2024-11-05", Time:"07:00:30", Duration:35,  CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-05", Time:"09:30:00", Duration:520, CallType:"Outgoing", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125556001", Receiver:"+12125551001", Date:"2024-11-05", Time:"12:15:10", Duration:180, CallType:"Incoming", CellTower:"TWR-NYC-004", Location:"Manhattan" },
        { Caller:"+12125551001", Receiver:"+13105553001", Date:"2024-11-05", Time:"15:00:00", Duration:650, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125557001", Date:"2024-11-05", Time:"18:30:25", Duration:90,  CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125552001", Receiver:"+12125551001", Date:"2024-11-06", Time:"08:45:00", Duration:410, CallType:"Incoming", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+14155554001", Date:"2024-11-06", Time:"10:20:30", Duration:320, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125559001", Receiver:"+12125551001", Date:"2024-11-06", Time:"13:00:00", Duration:28,  CallType:"Incoming", CellTower:"TWR-MIA-009", Location:"Miami" },
        { Caller:"+12125551001", Receiver:"+12125559001", Date:"2024-11-06", Time:"13:05:15", Duration:22,  CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125559001", Receiver:"+12125551001", Date:"2024-11-06", Time:"13:10:40", Duration:19,  CallType:"Incoming", CellTower:"TWR-MIA-009", Location:"Miami" },
        { Caller:"+12125551001", Receiver:"+12125559001", Date:"2024-11-06", Time:"13:15:00", Duration:26,  CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-06", Time:"16:00:00", Duration:780, CallType:"Outgoing", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+13105553001", Receiver:"+12125551001", Date:"2024-11-07", Time:"09:30:00", Duration:510, CallType:"Incoming", CellTower:"TWR-LAX-005", Location:"Los Angeles" },
        { Caller:"+12125551001", Receiver:"+12125556001", Date:"2024-11-07", Time:"11:00:20", Duration:260, CallType:"Outgoing", CellTower:"TWR-NYC-004", Location:"Manhattan" },
        { Caller:"+12125551001", Receiver:"+12125558001", Date:"2024-11-07", Time:"14:30:45", Duration:175, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+14155554001", Receiver:"+12125551001", Date:"2024-11-07", Time:"17:15:10", Duration:140, CallType:"Incoming", CellTower:"TWR-SFO-010", Location:"San Francisco" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-08", Time:"08:00:00", Duration:390, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125557001", Receiver:"+12125551001", Date:"2024-11-08", Time:"10:30:30", Duration:210, CallType:"Incoming", CellTower:"TWR-NYC-005", Location:"Queens" },
        { Caller:"+12125551001", Receiver:"+13105553001", Date:"2024-11-08", Time:"13:45:00", Duration:480, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-08", Time:"16:30:15", Duration:560, CallType:"Outgoing", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125558001", Receiver:"+12125551001", Date:"2024-11-09", Time:"07:15:00", Duration:85,  CallType:"Incoming", CellTower:"TWR-CHI-007", Location:"Chicago" },
        { Caller:"+12125551001", Receiver:"+14155554001", Date:"2024-11-09", Time:"09:45:30", Duration:290, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125556001", Date:"2024-11-09", Time:"12:00:00", Duration:340, CallType:"Outgoing", CellTower:"TWR-NYC-004", Location:"Manhattan" },
        { Caller:"+12125552001", Receiver:"+12125551001", Date:"2024-11-09", Time:"15:20:10", Duration:475, CallType:"Incoming", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125557001", Date:"2024-11-09", Time:"18:00:00", Duration:120, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-10", Time:"08:30:00", Duration:630, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+13105553001", Receiver:"+12125551001", Date:"2024-11-10", Time:"11:15:20", Duration:395, CallType:"Incoming", CellTower:"TWR-LAX-005", Location:"Los Angeles" },
        { Caller:"+12125551001", Receiver:"+12125559001", Date:"2024-11-10", Time:"14:00:00", Duration:55,  CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+13105553001", Date:"2024-11-10", Time:"16:45:30", Duration:710, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+14155554001", Receiver:"+12125551001", Date:"2024-11-10", Time:"19:30:00", Duration:165, CallType:"Incoming", CellTower:"TWR-SFO-010", Location:"San Francisco" },
        { Caller:"+12125551001", Receiver:"+12125558001", Date:"2024-11-11", Time:"07:00:10", Duration:110, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125556001", Receiver:"+12125551001", Date:"2024-11-11", Time:"09:30:45", Duration:225, CallType:"Incoming", CellTower:"TWR-NYC-004", Location:"Manhattan" },
        { Caller:"+12125551001", Receiver:"+12125552001", Date:"2024-11-11", Time:"12:00:00", Duration:480, CallType:"Outgoing", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+14155554001", Date:"2024-11-11", Time:"15:15:30", Duration:350, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+12125552001", Receiver:"+12125551001", Date:"2024-11-11", Time:"17:45:00", Duration:290, CallType:"Incoming", CellTower:"TWR-NYC-002", Location:"New York" },
        { Caller:"+12125551001", Receiver:"+12125557001", Date:"2024-11-12", Time:"08:15:00", Duration:195, CallType:"Outgoing", CellTower:"TWR-NYC-001", Location:"New York" },
        { Caller:"+13105553001", Receiver:"+12125551001", Date:"2024-11-12", Time:"11:00:30", Duration:560, CallType:"Incoming", CellTower:"TWR-LAX-005", Location:"Los Angeles" },
    ];

    // Enrich with IMSI, IMEI, Call_Start, Call_End
    const records = rawData.map(r => ({
        ...r,
        IMSI:          getIMSI(r.Caller),
        IMEI_Caller:   getIMEI(r.Caller),
        IMEI_Receiver: getIMEI(r.Receiver),
        Call_Start:    toTimestamp(r.Date, r.Time),
        Call_End:      computeEnd(r.Date, r.Time, r.Duration)
    }));

    /** Generate CSV string from the sample records */
    function toCSV() {
        const headers = ["Caller","Receiver","IMSI","IMEI_Caller","IMEI_Receiver","Date","Time","Duration","CallType","Call_Start","Call_End","CellTower","Location"];
        const rows = records.map(r => headers.map(h => r[h]).join(","));
        return [headers.join(","), ...rows].join("\n");
    }

    return { records: () => JSON.parse(JSON.stringify(records)), toCSV };
})();
