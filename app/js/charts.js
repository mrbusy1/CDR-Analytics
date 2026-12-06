/* ============================================================
   Charts Module — Chart.js Integration
   Manages all interactive charts for CDR analytics
   ============================================================ */

const Charts = (() => {
    // Store chart instances for later destruction / update
    const instances = {};

    /* ---------- Theme-aware colors ---------- */
    function getThemeColors() {
        const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
        return {
            text:  isDark ? '#e2e8f0' : '#334155',
            grid:  isDark ? 'rgba(148,163,184,0.08)' : 'rgba(0,0,0,0.06)',
            palette: ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#ec4899','#14b8a6']
        };
    }

    function baseOptions(title) {
        const c = getThemeColors();
        return {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { labels: { color: c.text, font: { size: 11 } } },
                tooltip: {
                    backgroundColor: 'rgba(15,23,42,0.9)',
                    titleFont: { size: 12 },
                    bodyFont: { size: 11 },
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: { ticks: { color: c.text, font: { size: 10 } }, grid: { color: c.grid } },
                y: { ticks: { color: c.text, font: { size: 10 } }, grid: { color: c.grid } }
            }
        };
    }

    /* ---------- Helper: destroy old chart ---------- */
    function createOrUpdate(id, config) {
        if (instances[id]) instances[id].destroy();
        const ctx = document.getElementById(id);
        if (!ctx) return null;
        instances[id] = new Chart(ctx, config);
        return instances[id];
    }

    /* ---------- 1. Daily Call Activity (Line) ---------- */
    function renderDailyChart(dailyData) {
        const c = getThemeColors();
        createOrUpdate('daily-chart', {
            type: 'line',
            data: {
                labels: dailyData.map(d => d[0].slice(5)), // MM-DD
                datasets: [{
                    label: 'Calls per Day',
                    data: dailyData.map(d => d[1]),
                    borderColor: c.palette[0],
                    backgroundColor: c.palette[0] + '20',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 4,
                    pointBackgroundColor: c.palette[0],
                    borderWidth: 2
                }]
            },
            options: baseOptions()
        });
    }

    /* ---------- 2. Incoming vs Outgoing (Pie / Doughnut) ---------- */
    function renderCallTypeChart(ratio) {
        const c = getThemeColors();
        createOrUpdate('calltype-chart', {
            type: 'doughnut',
            data: {
                labels: ['Incoming', 'Outgoing'],
                datasets: [{
                    data: [ratio.incoming, ratio.outgoing],
                    backgroundColor: [c.palette[1], c.palette[0]],
                    borderColor: 'transparent',
                    borderWidth: 2,
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                cutout: '55%',
                plugins: {
                    legend: { position: 'bottom', labels: { color: c.text, padding: 16, font: { size: 12 } } }
                }
            }
        });
    }

    /* ---------- 3. Top Contacts (Bar) ---------- */
    function renderContactsChart(contactData) {
        const c = getThemeColors();
        createOrUpdate('contacts-chart', {
            type: 'bar',
            data: {
                labels: contactData.map(d => '...' + d[0].slice(-4)),
                datasets: [{
                    label: 'Call Count',
                    data: contactData.map(d => d[1]),
                    backgroundColor: contactData.map((_, i) => c.palette[i % c.palette.length] + 'CC'),
                    borderRadius: 6,
                    borderSkipped: false,
                    barThickness: 28
                }]
            },
            options: {
                ...baseOptions(),
                indexAxis: 'y',
                scales: {
                    x: { ticks: { color: c.text }, grid: { color: c.grid } },
                    y: { ticks: { color: c.text, font: { size: 11 } }, grid: { display: false } }
                }
            }
        });
    }

    /* ---------- 4. Duration Distribution (Bar) ---------- */
    function renderDurationChart(durationData) {
        const c = getThemeColors();
        createOrUpdate('duration-chart', {
            type: 'bar',
            data: {
                labels: durationData.map(d => d[0]),
                datasets: [{
                    label: 'Number of Calls',
                    data: durationData.map(d => d[1]),
                    backgroundColor: c.palette.slice(0, durationData.length).map(col => col + 'CC'),
                    borderRadius: 6,
                    borderSkipped: false
                }]
            },
            options: baseOptions()
        });
    }

    /* ---------- 5. Network Graph (Canvas 2D) ---------- */
    function renderNetworkGraph(graphData) {
        const canvas = document.getElementById('network-graph');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = 500 * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = '500px';
        ctx.scale(dpr, dpr);
        const W = rect.width, H = 500;

        const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
        const bgColor = isDark ? '#111827' : '#f8fafc';
        const nodeColor = '#3b82f6';
        const edgeColor = isDark ? 'rgba(148,163,184,0.25)' : 'rgba(100,116,139,0.2)';
        const textColor = isDark ? '#e2e8f0' : '#334155';

        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, W, H);

        const { nodes, edges } = graphData;
        if (nodes.length === 0) {
            ctx.fillStyle = textColor;
            ctx.font = '14px Segoe UI';
            ctx.textAlign = 'center';
            ctx.fillText('No network data available', W / 2, H / 2);
            return;
        }

        // Position nodes in a circle
        const cx = W / 2, cy = H / 2, radius = Math.min(W, H) * 0.35;
        const positioned = nodes.map((n, i) => {
            const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
            return { ...n, x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
        });
        const posMap = {};
        positioned.forEach(p => { posMap[p.id] = p; });

        // Draw edges
        edges.forEach(e => {
            const from = posMap[e.from], to = posMap[e.to];
            if (!from || !to) return;
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.strokeStyle = edgeColor;
            ctx.lineWidth = Math.min(e.weight * 1.5, 6);
            ctx.stroke();

            // Weight label
            const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
            ctx.fillStyle = textColor;
            ctx.font = '10px Segoe UI';
            ctx.textAlign = 'center';
            ctx.fillText(e.weight, mx, my - 4);
        });

        // Draw nodes
        positioned.forEach(p => {
            // Glow
            ctx.beginPath();
            ctx.arc(p.x, p.y, 24, 0, 2 * Math.PI);
            ctx.fillStyle = nodeColor + '20';
            ctx.fill();

            // Circle
            ctx.beginPath();
            ctx.arc(p.x, p.y, 18, 0, 2 * Math.PI);
            ctx.fillStyle = nodeColor;
            ctx.fill();

            // Label
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 10px Segoe UI';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.label, p.x, p.y);

            // Full number below
            ctx.fillStyle = textColor;
            ctx.font = '10px Segoe UI';
            ctx.fillText(p.id, p.x, p.y + 30);
        });
    }

    /** Destroy all chart instances */
    function destroyAll() {
        Object.values(instances).forEach(c => c.destroy());
    }

    return {
        renderDailyChart, renderCallTypeChart, renderContactsChart,
        renderDurationChart, renderNetworkGraph, destroyAll
    };
})();
