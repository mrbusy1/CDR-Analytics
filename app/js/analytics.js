/* ============================================================
   Analytics Engine Module
   Computes all statistics, filtering, and suspicious detection
   ============================================================ */

const Analytics = (() => {

    /* ---------- Core Statistics ---------- */

    function totalCalls(data) { return data.length; }

    function totalDuration(data) {
        const sec = data.reduce((s, r) => s + r.Duration, 0);
        const hrs = Math.floor(sec / 3600);
        const min = Math.floor((sec % 3600) / 60);
        if (hrs > 0) return `${hrs}h ${min}m`;
        return `${min} min`;
    }

    function totalDurationSeconds(data) {
        return data.reduce((s, r) => s + r.Duration, 0);
    }

    function uniqueContacts(data) {
        const set = new Set();
        data.forEach(r => { set.add(r.Caller); set.add(r.Receiver); });
        return set.size;
    }

    function mostFrequentContact(data) {
        const counts = {};
        data.forEach(r => {
            counts[r.Receiver] = (counts[r.Receiver] || 0) + 1;
            counts[r.Caller]   = (counts[r.Caller]   || 0) + 1;
        });
        let best = '-', max = 0;
        for (const [num, c] of Object.entries(counts)) {
            if (c > max) { max = c; best = num; }
        }
        return best;
    }

    function incomingOutgoingRatio(data) {
        const inc = data.filter(r => r.CallType === 'Incoming').length;
        const out = data.filter(r => r.CallType === 'Outgoing').length;
        return { incoming: inc, outgoing: out };
    }

    /* ---------- Grouping Helpers ---------- */

    /** Group records by date → { "2024-11-01": count, ... } */
    function dailyActivity(data) {
        const map = {};
        data.forEach(r => { map[r.Date] = (map[r.Date] || 0) + 1; });
        // Sort by date
        return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]));
    }

    /** Contact frequency: top N numbers by call count */
    function contactFrequency(data, topN = 10) {
        const map = {};
        data.forEach(r => {
            const other = r.Receiver;
            map[other] = (map[other] || 0) + 1;
        });
        return Object.entries(map)
            .sort((a, b) => b[1] - a[1])
            .slice(0, topN);
    }

    /** Duration distribution in buckets */
    function durationDistribution(data) {
        const buckets = { '0-60s': 0, '1-5 min': 0, '5-10 min': 0, '10-20 min': 0, '20+ min': 0 };
        data.forEach(r => {
            const d = r.Duration;
            if (d <= 60) buckets['0-60s']++;
            else if (d <= 300) buckets['1-5 min']++;
            else if (d <= 600) buckets['5-10 min']++;
            else if (d <= 1200) buckets['10-20 min']++;
            else buckets['20+ min']++;
        });
        return Object.entries(buckets);
    }

    /* ---------- Contact Analysis ---------- */

    function contactAnalysis(data) {
        const map = {};
        data.forEach(r => {
            const key = r.Receiver;
            if (!map[key]) map[key] = { number: key, calls: 0, totalDuration: 0, incoming: 0, outgoing: 0 };
            map[key].calls++;
            map[key].totalDuration += r.Duration;
            if (r.CallType === 'Incoming') map[key].incoming++;
            else map[key].outgoing++;
        });
        return Object.values(map).sort((a, b) => b.calls - a.calls);
    }

    /* ---------- Location Analysis ---------- */

    function locationFrequency(data) {
        const map = {};
        data.forEach(r => {
            if (r.Location) map[r.Location] = (map[r.Location] || 0) + 1;
        });
        return Object.entries(map).sort((a, b) => b[1] - a[1]);
    }

    function cellTowerFrequency(data) {
        const map = {};
        data.forEach(r => {
            if (r.CellTower) map[r.CellTower] = (map[r.CellTower] || 0) + 1;
        });
        return Object.entries(map).sort((a, b) => b[1] - a[1]);
    }

    /* ---------- Filtering ---------- */

    function filterData(data, { search, dateStart, dateEnd, callType, service, number, durationMin, durationMax } = {}) {
        return data.filter(r => {
            if (search) {
                const q = search.toLowerCase();
                const hay = [r.Caller, r.Receiver, r.Location, r.IMEI_Caller, r.IMEI_Receiver, r.IMSI, r.CellTower].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (service && (r.Service || 'Voice') !== service) return false;
            if (number && !(String(r.Caller).includes(number) || String(r.Receiver).includes(number))) return false;
            if (dateStart && r.Date < dateStart) return false;
            if (dateEnd   && r.Date > dateEnd) return false;
            if (callType  && r.CallType !== callType) return false;
            if (durationMin !== undefined && durationMin !== '' && r.Duration < Number(durationMin)) return false;
            if (durationMax !== undefined && durationMax !== '' && r.Duration > Number(durationMax)) return false;
            return true;
        });
    }

    /* ---------- Suspicious Activity Detection ---------- */

    function detectSuspicious(data) {
        const alerts = [];

        // 1. Excessive calls from one number (>15 calls)
        const callerCounts = {};
        data.forEach(r => { callerCounts[r.Caller] = (callerCounts[r.Caller] || 0) + 1; });
        for (const [num, count] of Object.entries(callerCounts)) {
            if (count > 15) {
                alerts.push({
                    type: 'Excessive Calls',
                    icon: 'fa-phone-volume',
                    detail: `${num} made ${count} calls in the dataset`
                });
            }
        }

        // 2. Repeated short-duration calls (<30s, 3+ times between same pair within a day)
        const pairDay = {};
        data.forEach(r => {
            if (r.Duration < 30 && r.Service !== 'SMS') {
                const key = `${r.Caller}|${r.Receiver}|${r.Date}`;
                pairDay[key] = (pairDay[key] || 0) + 1;
            }
        });
        for (const [key, count] of Object.entries(pairDay)) {
            if (count >= 3) {
                const [caller, receiver, date] = key.split('|');
                alerts.push({
                    type: 'Short-Duration Loop',
                    icon: 'fa-redo',
                    detail: `${caller} → ${receiver} on ${date}: ${count} calls under 30s`
                });
            }
        }

        // 3. Frequent location changes (same caller in 3+ different locations within a day)
        const callerLocDay = {};
        data.forEach(r => {
            const key = `${r.Caller}|${r.Date}`;
            if (!callerLocDay[key]) callerLocDay[key] = new Set();
            callerLocDay[key].add(r.Location);
        });
        for (const [key, locs] of Object.entries(callerLocDay)) {
            if (locs.size >= 3) {
                const [caller, date] = key.split('|');
                alerts.push({
                    type: 'Location Hopping',
                    icon: 'fa-map-marked-alt',
                    detail: `${caller} on ${date}: appeared in ${locs.size} locations (${[...locs].join(', ')})`
                });
            }
        }

        return alerts;
    }

    /* ---------- Network Graph Data ---------- */

    function networkGraphData(data, topN = 15) {
        const contacts = contactFrequency(data, topN);
        const topNumbers = new Set(contacts.map(c => c[0]));

        // Also add the primary caller(s)
        const callerCounts = {};
        data.forEach(r => { callerCounts[r.Caller] = (callerCounts[r.Caller] || 0) + 1; });
        Object.entries(callerCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .forEach(([n]) => topNumbers.add(n));

        const nodes = [...topNumbers].map(n => ({ id: n, label: n.slice(-4) }));
        const nodeSet = new Set(nodes.map(n => n.id));

        const edgeMap = {};
        data.forEach(r => {
            if (nodeSet.has(r.Caller) && nodeSet.has(r.Receiver)) {
                const key = `${r.Caller}->${r.Receiver}`;
                edgeMap[key] = (edgeMap[key] || 0) + 1;
            }
        });
        const edges = Object.entries(edgeMap).map(([k, v]) => {
            const [from, to] = k.split('->');
            return { from, to, weight: v };
        });

        return { nodes, edges };
    }

    return {
        totalCalls, totalDuration, totalDurationSeconds, uniqueContacts,
        mostFrequentContact, incomingOutgoingRatio,
        dailyActivity, contactFrequency, durationDistribution,
        contactAnalysis, locationFrequency, cellTowerFrequency,
        filterData, detectSuspicious, networkGraphData
    };
})();
