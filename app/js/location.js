/* ============================================================
   Location Analysis Module
   Location table rendering & Leaflet.js map integration
   ============================================================ */

const LocationModule = (() => {
    let map = null;
    let markers = [];

    // Approximate coordinates for known demo locations
    const GEO_DB = {
        'New York':      { lat: 40.7128, lng: -74.0060 },
        'Manhattan':     { lat: 40.7831, lng: -73.9712 },
        'Brooklyn':      { lat: 40.6782, lng: -73.9442 },
        'Queens':        { lat: 40.7282, lng: -73.7949 },
        'San Francisco': { lat: 37.7749, lng: -122.4194 },
        'Los Angeles':   { lat: 34.0522, lng: -118.2437 },
        'Chicago':       { lat: 41.8781, lng: -87.6298 },
        'Miami':         { lat: 25.7617, lng: -80.1918 },
        // Pakistan
        'Lahore': { lat: 31.5204, lng: 74.3587 }, 'Karachi': { lat: 24.8607, lng: 67.0011 }, 'Islamabad': { lat: 33.6844, lng: 73.0479 },
        'Rawalpindi': { lat: 33.5651, lng: 73.0169 }, 'Faisalabad': { lat: 31.4504, lng: 73.1350 }, 'Multan': { lat: 30.1575, lng: 71.5249 },
        'Peshawar': { lat: 34.0151, lng: 71.5249 }, 'Quetta': { lat: 30.1798, lng: 66.9750 }, 'Gujranwala': { lat: 32.1877, lng: 74.1945 },
        'Sialkot': { lat: 32.4945, lng: 74.5229 }, 'Hyderabad': { lat: 25.3960, lng: 68.3578 }, 'Bahawalpur': { lat: 29.3956, lng: 71.6836 },
        'Sargodha': { lat: 32.0836, lng: 72.6711 }, 'Sheikhupura': { lat: 31.7167, lng: 73.9850 }, 'Kasur': { lat: 31.1187, lng: 74.4630 },
        'Sahiwal': { lat: 30.6682, lng: 73.1114 }, 'Okara': { lat: 30.8138, lng: 73.4534 }, 'Gujrat': { lat: 32.5731, lng: 74.1005 },
        'Jhelum': { lat: 32.9425, lng: 73.7257 }, 'Sukkur': { lat: 27.7052, lng: 68.8574 }, 'Larkana': { lat: 27.5570, lng: 68.2264 },
        'Abbottabad': { lat: 34.1688, lng: 73.2215 }, 'Mardan': { lat: 34.2010, lng: 72.0440 }, 'Dera Ghazi Khan': { lat: 30.0459, lng: 70.6403 },
        'Rahim Yar Khan': { lat: 28.4202, lng: 70.2952 }, 'Muzaffarabad': { lat: 34.3700, lng: 73.4711 }, 'Gilgit': { lat: 35.9208, lng: 74.3089 }
    };
    let realCoords = {}; // location -> {lat,lng} averaged from Latitude/Longitude columns

    /** Get coordinates — uses built-in DB, falls back to random spread */
    function getCoords(location) {
        if (realCoords[location]) return realCoords[location];
        if (GEO_DB[location]) return GEO_DB[location];
        const hit = Object.keys(GEO_DB).find(k => location.toLowerCase().includes(k.toLowerCase()));
        if (hit) { const g = GEO_DB[hit], h = [...location].reduce((a, c) => a + c.charCodeAt(0), 0); return { lat: g.lat + ((h % 100) - 50) / 2000, lng: g.lng + (((h >> 3) % 100) - 50) / 2000 }; }
        // Fallback: generate deterministic pseudo-random coords
        let hash = 0;
        for (let i = 0; i < location.length; i++) hash = ((hash << 5) - hash) + location.charCodeAt(i);
        return { lat: 37 + (hash % 1000) / 100, lng: -95 + ((hash >> 10) % 1000) / 100 };
    }

    /** Render location frequency table */
    let towersByLoc = {};
    function renderTable(locationData) {
        const table = document.getElementById('location-table');
        if (!table) return;

        if (locationData.length === 0) {
            table.innerHTML = '<tbody><tr><td colspan="4" class="empty-state">No location data</td></tr></tbody>';
            return;
        }

        let html = '<thead><tr><th>Location</th><th>Call Count</th><th>Percentage</th><th>Cell Towers</th></tr></thead><tbody>';
        const total = locationData.reduce((s, l) => s + l[1], 0);
        locationData.forEach(([loc, count]) => {
            const pct = ((count / total) * 100).toFixed(1);
            html += `<tr>
                <td><strong>${loc}</strong></td>
                <td>${count}</td>
                <td>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <div style="flex:1;height:6px;background:var(--bg-input);border-radius:3px;max-width:120px;">
                            <div style="width:${pct}%;height:100%;background:var(--accent);border-radius:3px;"></div>
                        </div>
                        ${pct}%
                    </div>
                </td>
                <td>${(towersByLoc[loc] || []).length}</td>
            </tr>`;
        });
        html += '</tbody>';
        table.innerHTML = html;
    }

    /** Initialize or update Leaflet map with markers */
    function renderMap(locationData) {
        const mapEl = document.getElementById('map');
        if (!mapEl) return;

        // Initialize map once
        if (!map) {
            map = L.map('map').setView([39.8283, -98.5795], 4);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors',
                maxZoom: 18
            }).addTo(map);
        }

        // Remove old markers
        markers.forEach(m => map.removeLayer(m));
        markers = [];

        if (locationData.length === 0) return;

        const bounds = [];
        locationData.forEach(([loc, count]) => {
            const coords = getCoords(loc);
            const marker = L.circleMarker([coords.lat, coords.lng], {
                radius: Math.max(8, Math.min(count * 3, 30)),
                fillColor: '#3b82f6',
                fillOpacity: 0.6,
                color: '#3b82f6',
                weight: 2
            }).addTo(map);
            marker.bindPopup(`<strong>${loc}</strong><br>${count} calls`);
            markers.push(marker);
            bounds.push([coords.lat, coords.lng]);
        });

        // Fit bounds if we have locations
        if (bounds.length > 0) {
            map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
        }

        // Force map resize (fixes rendering issues on page switch)
        setTimeout(() => map.invalidateSize(), 200);
    }

    /** Full render: table + map */
    function render(data) {
        realCoords = {};
        const acc = {};
        data.forEach(r => { if (r.Location && r.Latitude !== '' && r.Longitude !== '' && !isNaN(r.Latitude)) {
            const a = acc[r.Location] || (acc[r.Location] = { lat: 0, lng: 0, n: 0 }); a.lat += +r.Latitude; a.lng += +r.Longitude; a.n++; } });
        Object.entries(acc).forEach(([k, a]) => { realCoords[k] = { lat: a.lat / a.n, lng: a.lng / a.n }; });
        const locData = Analytics.locationFrequency(data);
        towersByLoc = {};
        data.forEach(r => { if (r.Location && r.CellTower) { const s = towersByLoc[r.Location] || (towersByLoc[r.Location] = []); if (!s.includes(r.CellTower)) s.push(r.CellTower); } });
        renderTable(locData);
        renderMap(locData);
    }

    return { render, renderTable, renderMap };
})();
