/**
 * Generates and displays the PDF-friendly Internal Engineering Sign-Off
 * Cylindrical Involute Gear Design Calculation Report.
 * Ordered 1–8 to match the calculator tabs; sections missing inputs/results are omitted.
 * @param {string|null} currentPower
 */
function generateReport(currentPower) {
    const projNameInput = (document.getElementById('project-name')?.value || '').trim();
    const reportTitle = projNameInput ? `Gear Calculation Report — ${projNameInput}` : 'Cylindrical Involute Gear Calculation Report';
    const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
    const lenUnit = isUS ? 'in' : 'mm';
    const microUnit = isUS ? 'mil' : '&mu;m';
    const torqueUnit = isUS ? 'lbf-ft' : 'Nm';
    const powerUnit = isUS ? 'hp' : 'kW';
    const tempUnit = isUS ? '&deg;F' : '&deg;C';
    const stressUnit = isUS ? 'ksi' : 'MPa';
    const lenDec = isUS ? 4 : 3;
    const microDec = isUS ? 2 : 1;
    const fmtMu1 = v => `${Units ? Units.formatNum(v, 'micro', 1) : v.toFixed(microDec)} ${microUnit}`;
    const fmtMu2 = fmtMu1;
    const fmtForce = v => Units ? Units.format(v, 'force', 1) : `${v.toFixed(1)} N`;
    const fmtStiff = v => Units ? `${Units.formatNum(v, 'stiffness', 2)} ${Units.htmlLabel('stiffness')}` : `${v.toFixed(2)} N/(mm&middot;&mu;m)`;

    const fmtFixed = (raw, dec) => {
        if (raw === null || raw === undefined) return '—';
        const s = String(raw).trim();
        if (!s || s === '—' || s === '-' || s === '--') return '—';
        const n = parseFloat(s);
        return isFinite(n) ? n.toFixed(dec) : s;
    };

    const fmtPowerStr = (str) => {
        if (!str) return '—';
        return String(str).replace(/([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/, (m) => {
            const n = parseFloat(m);
            return isFinite(n) ? (/[eE]/.test(m) ? n.toExponential(2) : n.toFixed(2)) : m;
        });
    };

    const fmtSciInText = (str) => {
        if (!str) return '—';
        return String(str).replace(/([+-]?\d+(?:\.\d+)?[eE][+-]?\d+)/g, (m) => {
            const n = parseFloat(m);
            return isFinite(n) ? n.toExponential(2) : m;
        });
    };

    const formatCellNumbers = (html, dec) => {
        if (html === null || html === undefined || html === '—' || html === '-') return '—';
        const str = String(html);
        if (/Auto|Def\.|N\/A/i.test(str)) return str;
        return str.split(/(<[^>]+>)/g).map(part => {
            if (part.startsWith('<')) return part;
            if (/&#9888;|⚠|&lt;\s*1\.0/.test(part)) return part;
            return part.replace(/(M\d+-\d+\w*:?)|([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (match, meshTag, numStr) => {
                if (meshTag) return meshTag;
                const n = parseFloat(numStr);
                if (!isFinite(n)) return numStr;
                if (/[eE]/.test(numStr)) return n.toExponential(2);
                return n.toFixed(dec);
            });
        }).join('');
    };

    // 24-hour date/time without seconds: YYYY-MM-DD HH:MM
    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const timestampStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

    // Saved "Prepared By" default from localStorage
    let savedPreparedBy = '';
    try { savedPreparedBy = localStorage.getItem('gearReportPreparedBy') || ''; } catch (e) { /* ignore */ }

    const config = document.getElementById('gear-config')?.value || 'pair';
    const configSelect = document.getElementById('gear-config');
    const configText = (configSelect && configSelect.selectedIndex >= 0) ? configSelect.options[configSelect.selectedIndex].text : config;
    let gearsCount = 2;
    if (config === 'planetary' || config === '3-train') gearsCount = 3;
    if (config === '4-train') gearsCount = 4;

    const gearTitle = (i) => {
        if (config === 'planetary') {
            if (i === 1) return 'Gear 1 (Sun)';
            if (i === 2) return 'Gear 2 (Planet)';
            if (i === 3) return 'Gear 3 (Ring)';
        }
        return `Gear ${i}`;
    };

    const gearShort = (i) => {
        if (config === 'planetary') {
            if (i === 1) return 'G1 (Sun)';
            if (i === 2) return 'G2 (Planet)';
            if (i === 3) return 'G3 (Ring)';
        }
        return `Gear ${i}`;
    };

    const getText = (id, fallback = '—') => {
        const el = document.getElementById(id);
        if (!el) return fallback;
        const t = el.textContent.trim();
        return (t && t !== '--' && t !== '-') ? t : fallback;
    };

    const getHTML = (id, fallback = '—') => {
        const el = document.getElementById(id);
        if (!el) return fallback;
        const t = el.textContent.trim();
        return (t && t !== '--' && t !== '-') ? el.innerHTML : fallback;
    };

    const getVal = (id, fallback = '—') => {
        const el = document.getElementById(id);
        if (!el) return fallback;
        const v = String(el.value ?? '').trim();
        return v !== '' ? v : fallback;
    };

    const hasVal = (id) => {
        const el = document.getElementById(id);
        return Boolean(el && String(el.value ?? '').trim() !== '');
    };

    const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    // Strip redundant unit spans / trailing unit strings when a dedicated Unit column already shows them
    const stripUnits = (val) => {
        if (val === null || val === undefined) return '—';
        let s = String(val);
        // Remove inline unit-only spans like <span ...>mm</span>, <span ...>in</span>, etc.
        s = s.replace(/\s*<span[^>]*>\s*(?:mm|in|µm|&mu;m|mil|MPa|ksi)\s*<\/span>/gi, '');
        // Remove bare trailing units at end of string or right before a closing tag (e.g. </div>)
        s = s.replace(/\s+(?:mm|in|µm|&mu;m|mil|MPa|ksi)(?=\s*(?:<\/|$))/gi, '');
        return s.trim();
    };

    // Helper: compact multi-gear comparison table
    // rows: [{ label, symbol?, unit?, values: [g1, g2, ...] }]
    const buildGearTable = (rows, showSymbol = false) => {
        const activeRows = rows.filter(r => r && r.values && r.values.some(v => v !== '—' && v !== '-' && v !== '' && v !== null && v !== undefined));
        if (!activeRows.length) return '';
        let thead = '<tr><th class="col-param">Parameter</th>';
        if (showSymbol) thead += '<th class="col-sym">Symbol</th>';
        for (let i = 1; i <= gearsCount; i++) {
            thead += `<th class="col-num">${gearShort(i)}</th>`;
        }
        thead += '<th class="col-unit">Unit</th></tr>';

        const tbody = activeRows.map(r => {
            const hasUnitCol = Boolean(r.unit && r.unit !== '—' && r.unit !== '-');
            let tr = `<tr><td class="col-param">${r.label}</td>`;
            if (showSymbol) tr += `<td class="col-sym">${r.symbol || ''}</td>`;
            for (let i = 0; i < gearsCount; i++) {
                const raw = (r.values[i] !== undefined && r.values[i] !== null && r.values[i] !== '') ? r.values[i] : '—';
                let v = (hasUnitCol && raw !== '—') ? stripUnits(raw) : raw;
                if (r.dec !== undefined && v !== '—') v = formatCellNumbers(v, r.dec);
                tr += `<td class="col-num">${v}</td>`;
            }
            tr += `<td class="col-unit">${r.unit || ''}</td></tr>`;
            return tr;
        }).join('');

        return `<table class="eng-table"><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
    };

    // Helper: 2-column key-value grid
    const buildKvGrid = (items) => {
        const valid = items.filter(it => it && it.val !== '—' && it.val !== '' && it.val !== null && it.val !== undefined);
        if (!valid.length) return '';
        return `<div class="kv-grid">${valid.map(it =>
            `<div class="kv-item"><span class="kv-label">${it.label}</span><span class="kv-val${it.cls ? ' ' + it.cls : ''}">${it.val}</span></div>`
        ).join('')}</div>`;
    };

    // Helper: pair figure cards in 2-column print-safe rows
    const buildPairedFigures = (headingHTML, cards) => {
        if (!cards.length) return '';
        const firstRow = cards.slice(0, 2).join('');
        let restRows = '';
        for (let r = 2; r < cards.length; r += 2) {
            restRows += `<div class="report-grid">${cards.slice(r, r + 2).join('')}</div>`;
        }
        return `
            <div class="report-keep-block">
                ${headingHTML}
                <div class="report-grid">${firstRow}</div>
            </div>
            ${restRows}
        `;
    };

    // =========================================================================
    // EXECUTIVE SUMMARY STRIP (Page 1 KPI Bar)
    // =========================================================================
    const modVal = getVal('module', '');
    const hasBasicInputs = Boolean(modVal && hasVal('z1') && hasVal('z2'));

    let execSummaryHTML = '';
    if (hasBasicInputs) {
        const awParts = [];
        if (config === 'pair' || config === 'planetary') {
            if (hasVal('aw1')) awParts.push(`${fmtFixed(getVal('aw1'), lenDec)} ${lenUnit}`);
        } else {
            if (hasVal('aw1')) awParts.push(`1-2: ${fmtFixed(getVal('aw1'), lenDec)}`);
            if (hasVal('aw2')) awParts.push(`2-3: ${fmtFixed(getVal('aw2'), lenDec)}`);
            if (config === '4-train' && hasVal('aw3')) awParts.push(`3-4: ${fmtFixed(getVal('aw3'), lenDec)}`);
            if (awParts.length) awParts[awParts.length - 1] += ` ${lenUnit}`;
        }

        // Compute ratio display
        const z1Num = Math.abs(parseFloat(document.getElementById('z1')?.value) || 0);
        const z2Num = Math.abs(parseFloat(document.getElementById('z2')?.value) || 0);
        const z3Num = Math.abs(parseFloat(document.getElementById('z3')?.value) || 0);
        const z4Num = Math.abs(parseFloat(document.getElementById('z4')?.value) || 0);
        let ratioStr = '—';
        if (config === 'planetary' && z1Num > 0 && z3Num > 0) {
            ratioStr = `${(1 + z3Num / z1Num).toFixed(3)} : 1`;
        } else if (config === 'pair' && z1Num > 0 && z2Num > 0) {
            ratioStr = `${(z2Num / z1Num).toFixed(3)} : 1`;
        } else if (config === '3-train' && z1Num > 0 && z3Num > 0) {
            ratioStr = `${(z3Num / z1Num).toFixed(3)} : 1`;
        } else if (config === '4-train' && z1Num > 0 && z4Num > 0) {
            ratioStr = `${(z4Num / z1Num).toFixed(3)} : 1`;
        }

        // Minimum ISO 6336 safety factors across all meshes
        let minSH = Infinity, minSF = Infinity, minSFF = Infinity;
        const hasRating = Array.isArray(window.isoRatingResults) && window.isoRatingResults.length > 0;
        if (hasRating) {
            window.isoRatingResults.forEach(r => {
                if (isFinite(r.SH1)) minSH = Math.min(minSH, r.SH1);
                if (isFinite(r.SH2)) minSH = Math.min(minSH, r.SH2);
                if (isFinite(r.SF1)) minSF = Math.min(minSF, r.SF1);
                if (isFinite(r.SF2)) minSF = Math.min(minSF, r.SF2);
                if (isFinite(r.SFF1)) minSFF = Math.min(minSFF, r.SFF1);
                if (isFinite(r.SFF2)) minSFF = Math.min(minSFF, r.SFF2);
            });
        }

        const kpiCells = [
            `<div class="kpi-cell"><div class="kpi-label">Gear Ratio</div><div class="kpi-value">${ratioStr}</div><div class="kpi-sub">${isUS ? `P<sub>nd</sub> = ${fmtFixed(modVal, 3)}` : `m<sub>n</sub> = ${fmtFixed(modVal, 3)} mm`} &bull; &beta; = ${fmtFixed(getVal('helix-angle', '0'), 3)}&deg;</div></div>`,
            `<div class="kpi-cell"><div class="kpi-label">Center Distance</div><div class="kpi-value">${awParts.join(' / ') || '—'}</div><div class="kpi-sub">${config === 'planetary' ? `${getVal('num-planets', '—')} Planets &bull; ${getText('planet-phasing-out', '')}` : configText}</div></div>`,
            `<div class="kpi-cell"><div class="kpi-label">Transmitted Power</div><div class="kpi-value">${fmtPowerStr(currentPower)}</div><div class="kpi-sub">Input Speed: ${fmtFixed(getVal('speed-1', ''), 2)} RPM</div></div>`
        ];

        if (hasRating && isFinite(minSH) && isFinite(minSF)) {
            const shOk = minSH >= 1.0;
            const sfOk = minSF >= 1.4;
            const sffOk = !isFinite(minSFF) || minSFF >= 1.2;
            kpiCells.push(`
                <div class="kpi-cell">
                    <div class="kpi-label">Min. ISO 6336 Safety</div>
                    <div class="kpi-value">
                        <span class="${shOk ? 'status-pass' : 'status-fail'}">S<sub>H</sub> ${minSH.toFixed(2)}</span>
                        <span class="kpi-sep">/</span>
                        <span class="${sfOk ? 'status-pass' : 'status-fail'}">S<sub>F</sub> ${minSF.toFixed(2)}</span>
                    </div>
                    <div class="kpi-sub">${isFinite(minSFF) ? `Flank Fracture S<sub>FF</sub>: <strong class="${sffOk ? 'status-pass' : 'status-fail'}">${minSFF.toFixed(2)}</strong>` : 'ISO 6336-2 / -3'}</div>
                </div>
            `);
        }

        execSummaryHTML = `<div class="kpi-strip">${kpiCells.join('')}</div>`;
    }

    // =========================================================================
    // SECTION 1: BASIC DATA
    // =========================================================================
    let sec1HTML = '';
    if (hasBasicInputs) {
        const genItems = [
            { label: 'Configuration', val: configText },
            { label: isUS ? 'Normal Diametral Pitch (P<sub>nd</sub>)' : 'Normal Module (m<sub>n</sub>)', val: `${fmtFixed(modVal, 3)} ${isUS ? '1/in' : 'mm'}` },
            { label: 'Normal Pressure Angle (&alpha;<sub>n</sub>)', val: hasVal('pressure-angle') ? `${fmtFixed(getVal('pressure-angle'), 3)}&deg;` : '—' },
            { label: 'Helix Angle (&beta;)', val: hasVal('helix-angle') ? `${fmtFixed(getVal('helix-angle'), 3)}&deg;` : `${(0).toFixed(3)}&deg;` },
            { label: 'Gear 1 Hand of Helix', val: getText('gear1-helix-hand-out') }
        ];
        if (config === 'pair' || config === 'planetary') {
            genItems.push({ label: 'Working Center Distance (a<sub>w</sub>)', val: hasVal('aw1') ? `${fmtFixed(getVal('aw1'), lenDec)} ${lenUnit}` : '—' });
        } else if (config === '3-train') {
            genItems.push({ label: 'Working Center Distance 1-2 (a<sub>w,12</sub>)', val: hasVal('aw1') ? `${fmtFixed(getVal('aw1'), lenDec)} ${lenUnit}` : '—' });
            genItems.push({ label: 'Working Center Distance 2-3 (a<sub>w,23</sub>)', val: hasVal('aw2') ? `${fmtFixed(getVal('aw2'), lenDec)} ${lenUnit}` : '—' });
        } else if (config === '4-train') {
            genItems.push({ label: 'Working Center Distance 1-2 (a<sub>w,12</sub>)', val: hasVal('aw1') ? `${fmtFixed(getVal('aw1'), lenDec)} ${lenUnit}` : '—' });
            genItems.push({ label: 'Working Center Distance 2-3 (a<sub>w,23</sub>)', val: hasVal('aw2') ? `${fmtFixed(getVal('aw2'), lenDec)} ${lenUnit}` : '—' });
            genItems.push({ label: 'Working Center Distance 3-4 (a<sub>w,34</sub>)', val: hasVal('aw3') ? `${fmtFixed(getVal('aw3'), lenDec)} ${lenUnit}` : '—' });
        }
        if (config === 'planetary') {
            genItems.push({ label: 'Number of Planets (N<sub>p</sub>)', val: getVal('num-planets') });
            genItems.push({ label: 'Planet Phasing', val: getText('planet-phasing-out') });
        }

        const macroRows = [
            { label: 'Number of Teeth', symbol: 'z', unit: '—', values: Array.from({ length: gearsCount }, (_, idx) => getVal('z' + (idx + 1))) },
            { label: 'Reference Diameter', symbol: 'd', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('d' + (idx + 1) + '-out').replace(/\s*(mm|in)$/i, '')) },
            { label: 'Operating Pitch Diameter', symbol: 'd<sub>w</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('dw' + (idx + 1) + '-out')) },
            { label: 'Base Diameter', symbol: 'd<sub>b</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('db' + (idx + 1) + '-out').replace(/\s*(mm|in)$/i, '')) },
            { label: 'Facewidth', symbol: 'b', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getVal('b' + (idx + 1))) },
            {
                label: 'Profile Shift Coefficient', symbol: 'x', unit: '—', dec: 4,
                values: Array.from({ length: gearsCount }, (_, idx) => idx === 0 ? getVal('x1') : getText('x' + (idx + 1) + '-out'))
            }
        ];

        sec1HTML = `
            <section class="rep-section" id="sec-1">
                <h2>1. Basic Data &amp; Macrogeometry</h2>
                ${buildKvGrid(genItems)}
                ${buildGearTable(macroRows, true)}
            </section>
        `;
    }

    // =========================================================================
    // SECTION 2: PROFILE
    // =========================================================================
    let sec2HTML = '';
    if (hasBasicInputs) {
        const mnMetric = (typeof Units !== 'undefined' && Units) ? (Units.readInputMetric('module', 'pitch') || 0) : (parseFloat(modVal) || 0);
        const anyShaper = Array.from({ length: gearsCount }, (_, idx) => {
            const sel = document.getElementById('tool-type-' + (idx + 1));
            return sel && sel.value !== 'hob';
        }).some(Boolean);

        const profRows = [
            {
                label: 'Manufacturing Process', symbol: '—', unit: '—',
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const sel = document.getElementById('tool-type-' + (idx + 1));
                    return (sel && sel.selectedIndex >= 0) ? sel.options[sel.selectedIndex].text : '—';
                })
            }
        ];
        if (anyShaper) {
            profRows.push({
                label: 'Shaper Cutter Teeth', symbol: 'z<sub>0</sub>', unit: '—',
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const sel = document.getElementById('tool-type-' + (idx + 1));
                    if (sel && sel.value === 'hob') return 'N/A';
                    return getVal('cutter-teeth-' + (idx + 1));
                })
            });
        }
        profRows.push(
            {
                label: 'Reference Profile', symbol: '—', unit: '—',
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const sel = document.getElementById('reference-profile-' + (idx + 1));
                    return (sel && sel.selectedIndex >= 0) ? sel.options[sel.selectedIndex].text : 'Manual';
                })
            },
            { label: 'Addendum Coefficient', symbol: 'h<sub>aP</sub>*', unit: '—', dec: 4, values: Array.from({ length: gearsCount }, (_, idx) => getVal('addendum-coeff-' + (idx + 1))) },
            { label: 'Dedendum Coefficient', symbol: 'h<sub>fP</sub>*', unit: '—', dec: 4, values: Array.from({ length: gearsCount }, (_, idx) => getVal('dedendum-coeff-' + (idx + 1))) },
            { label: 'Root Radius Coefficient', symbol: '&rho;<sub>fP</sub>*', unit: '—', dec: 4, values: Array.from({ length: gearsCount }, (_, idx) => getVal('root-radius-coeff-' + (idx + 1))) },
            {
                label: isUS ? 'Tip Alteration (k / P<sub>nd</sub>)' : 'Tip Alteration (k&middot;m<sub>n</sub>)', symbol: 'k&middot;m<sub>n</sub>', unit: lenUnit, dec: lenDec,
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const v = parseFloat(document.getElementById('tip-alteration-' + (idx + 1))?.value);
                    return !isNaN(v) ? v.toFixed(lenDec) : '—';
                })
            },
            {
                label: 'Tip Alteration Coefficient', symbol: 'k', unit: '—', dec: 4,
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const el = document.getElementById('tip-alteration-coeff-' + (idx + 1));
                    if (el && el.textContent.trim() && el.textContent.trim() !== '--') return el.textContent.trim();
                    const tipMm = (typeof Units !== 'undefined' && Units) ? Units.readInputMetric('tip-alteration-' + (idx + 1), 'length') : parseFloat(document.getElementById('tip-alteration-' + (idx + 1))?.value);
                    return (!isNaN(tipMm) && mnMetric > 0) ? (tipMm / mnMetric).toFixed(4) : '—';
                })
            }
        );

        sec2HTML = `
            <section class="rep-section" id="sec-2">
                <h2>2. Profile &amp; Tooling Parameters</h2>
                ${buildGearTable(profRows, true)}
            </section>
        `;
    }

    // =========================================================================
    // SECTION 3: TOLERANCES & MESHING PROPERTIES
    // =========================================================================
    let sec3HTML = '';
    const hasTolCalc = Array.from({ length: gearsCount }, (_, idx) => {
        const i = idx + 1;
        return getText('da-max-' + i + '-out') !== '—' || getText('fpt-' + i + '-out') !== '—' || hasVal('quality-grade-' + i);
    }).some(Boolean);

    if (hasBasicInputs && hasTolCalc) {
        const cdMeshes = [
            { id: 1, title: config === 'planetary' ? 'Sun–Planet (1-2)' : 'Mesh 1-2' },
            { id: 2, title: config === 'planetary' ? 'Planet–Ring (2-3)' : 'Mesh 2-3' },
            { id: 3, title: 'Mesh 3-4' }
        ];
        const cdItems = [];
        cdMeshes.forEach(m => {
            const grp = document.getElementById('aw-tol-group-' + m.id);
            if (grp && !grp.classList.contains('hidden') && hasVal('aw-tol-' + m.id)) {
                cdItems.push({ label: `Center Distance Tol. — ${m.title}`, val: `&plusmn; ${fmtFixed(getVal('aw-tol-' + m.id), lenDec)} ${lenUnit}` });
            }
        });

        const minMaxPair = (minId, maxId) => {
            const lo = getText(minId);
            const hi = getText(maxId);
            if (lo === '—' && hi === '—') return '—';
            return `${lo} / ${hi}`;
        };

        const mfgMeshRows = [
            { label: 'ISO 1328-1:2013 Tolerance Class', symbol: 'Q', unit: '—', values: Array.from({ length: gearsCount }, (_, idx) => getVal('quality-grade-' + (idx + 1))) },
            { label: 'Facewidth (min / max)', symbol: 'b<sub>min/max</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('b-min-' + (idx + 1) + '-out', 'b-max-' + (idx + 1) + '-out')) },
            { label: 'Generating Profile Shift (min / max)', symbol: 'x<sub>E</sub>', unit: '—', dec: 4, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('xe-min-' + (idx + 1) + '-out', 'xe-max-' + (idx + 1) + '-out')) },
            { label: 'Transverse Tooth Thickness (min / max)', symbol: 's<sub>t</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('st-min-' + (idx + 1) + '-out', 'st-max-' + (idx + 1) + '-out')) },
            { label: 'Normal Tooth Thickness (min / max)', symbol: 's<sub>n</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('sn-min-' + (idx + 1) + '-out', 'sn-max-' + (idx + 1) + '-out')) },
            {
                label: 'Measuring Ball Diameter', symbol: 'd<sub>M</sub>', unit: lenUnit, dec: lenDec,
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const dm = (typeof Units !== 'undefined' && Units) ? Units.readInputMetric('dm-' + (idx + 1), 'length') : parseFloat(document.getElementById('dm-' + (idx + 1))?.value);
                    return (!isNaN(dm) && dm > 0) ? (Units ? Units.formatNum(dm, 'length', 3) : dm.toFixed(lenDec)) : '—';
                })
            },
            { label: 'Dim. Over/Between Balls (min / max)', symbol: 'M<sub>dK</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('md-min-' + (idx + 1) + '-out', 'md-max-' + (idx + 1) + '-out')) },
            { label: 'Teeth Spanned', symbol: 'k', unit: '—', values: Array.from({ length: gearsCount }, (_, idx) => getVal('k-spanned-' + (idx + 1))) },
            {
                label: 'Span Measurement (min / max)', symbol: 'W<sub>k</sub>', unit: lenUnit, dec: lenDec,
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const i = idx + 1;
                    const pair = minMaxPair('wk-min-' + i + '-out', 'wk-max-' + i + '-out');
                    if (pair === '—') return '—';
                    const feas = window.spanFeasibilityCache ? window.spanFeasibilityCache[i] : null;
                    if (feas && !feas.isPossible) {
                        return `<span class="status-fail">${pair}</span><div class="status-fail" style="font-size:7pt;">&#9888; Exceeds b<sub>min</sub></div>`;
                    }
                    if (feas && feas.isTightEdge) {
                        return `${pair}<div class="status-warn" style="font-size:7pt;">&#9888; Tight edge</div>`;
                    }
                    return pair;
                })
            },
            { label: 'Span Measurement Diameter', symbol: 'd<sub>M,span</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('dm-span-' + (idx + 1) + '-val').replace(/\s*(mm|in)$/i, '')) },
            { label: 'V-Circle at Max Tooth Thickness', symbol: 'd<sub>v</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('dv-max-' + (idx + 1) + '-out')) },
            { label: 'Tip Diameter (min / max)', symbol: 'd<sub>a</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('da-min-' + (idx + 1) + '-out', 'da-max-' + (idx + 1) + '-out')) },
            { label: 'Root Diameter (min / max)', symbol: 'd<sub>f</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => minMaxPair('df-min-' + (idx + 1) + '-out', 'df-max-' + (idx + 1) + '-out')) },
            { label: 'Root Form Diameter', symbol: 'd<sub>Ff</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('dff-' + (idx + 1) + '-out')) },
            { label: 'Active Root Diameter', symbol: 'd<sub>Nf</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('dnf-' + (idx + 1) + '-out')) },
            { label: 'Active Profile Reserve', symbol: '—', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('reserve-' + (idx + 1) + '-out')) },
            { label: 'Root Clearance (worst-case)', symbol: 'c', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('root-clearance-' + (idx + 1) + '-out')) },
            { label: 'HPSTC / HPDTC (nominal)', symbol: '—', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('hpstc-' + (idx + 1) + '-out')) },
            { label: 'LPSTC / LPDTC (nominal)', symbol: '—', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('lpstc-' + (idx + 1) + '-out')) },
            { label: 'Transverse Contact Ratio (min/max)', symbol: '&epsilon;<sub>&alpha;</sub>', unit: '—', dec: 3, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('eps-alpha-' + (idx + 1) + '-out')) },
            { label: 'Overlap Ratio (min/max)', symbol: '&epsilon;<sub>&beta;</sub>', unit: '—', dec: 3, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('eps-beta-' + (idx + 1) + '-out')) },
            { label: 'Total Contact Ratio (min/max)', symbol: '&epsilon;<sub>&gamma;</sub>', unit: '—', dec: 3, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('eps-gamma-' + (idx + 1) + '-out')) },
            { label: 'Tight Mesh Center Distance', symbol: 'a<sub>w,tight</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('aw-tight-' + (idx + 1) + '-out')) },
            { label: 'Tight Mesh Active Root Dia.', symbol: 'd<sub>Nf,tight</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('dnf-tight-' + (idx + 1) + '-out')) },
            { label: 'Tight Mesh Reserve', symbol: '—', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('reserve-tight-' + (idx + 1) + '-out')) },
            { label: 'Tight Mesh Root Clearance', symbol: 'c<sub>tight</sub>', unit: lenUnit, dec: lenDec, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('root-clearance-tight-' + (idx + 1) + '-out')) },
            { label: 'Max Specific Sliding (nominal)', symbol: '|&zeta;|<sub>max</sub>', unit: '—', dec: 3, values: Array.from({ length: gearsCount }, (_, idx) => getHTML('max-sliding-' + (idx + 1) + '-out')) }
        ];

        const iso1328Rows = [
            { label: 'Runout Tolerance', symbol: 'F<sub>rT</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('Frt-' + (idx + 1) + '-out')) },
            { label: 'Single Pitch Tolerance', symbol: 'f<sub>pT</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('fpt-' + (idx + 1) + '-out')) },
            { label: 'Cumulative Pitch Tolerance', symbol: 'F<sub>pT</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('Fpt-' + (idx + 1) + '-out')) },
            { label: 'Profile Slope Tolerance (&plusmn;)', symbol: 'f<sub>H&alpha;T</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('fHalpha-' + (idx + 1) + '-out')) },
            { label: 'Profile Form Tolerance', symbol: 'f<sub>f&alpha;T</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('ffalpha-' + (idx + 1) + '-out')) },
            { label: 'Total Profile Tolerance', symbol: 'F<sub>&alpha;T</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('Falpha-' + (idx + 1) + '-out')) },
            { label: 'Helix Slope Tolerance (&plusmn;)', symbol: 'f<sub>H&beta;T</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('fHbeta-' + (idx + 1) + '-out')) },
            { label: 'Helix Form Tolerance', symbol: 'f<sub>f&beta;T</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('ffbeta-' + (idx + 1) + '-out')) },
            { label: 'Total Helix Tolerance', symbol: 'F<sub>&beta;T</sub>', unit: microUnit, dec: microDec, values: Array.from({ length: gearsCount }, (_, idx) => getText('Fbeta-' + (idx + 1) + '-out')) }
        ];

        // Sliding Conditions plots (if cached)
        let slidingHTML = '';
        if (window.slidingConditionsCache && typeof buildSlidingPlotsHTML === 'function') {
            const slideCards = [];
            for (let i = 1; i <= gearsCount; i++) {
                const col = document.getElementById('gear-col-' + i);
                if (!col || col.classList.contains('hidden')) continue;
                const entries = window.slidingConditionsCache[i] || [];
                entries.forEach(entry => {
                    const plotHTML = buildSlidingPlotsHTML(entry, { theme: 'light', width: 540 });
                    slideCards.push(`
                        <div class="report-fig-card sliding-card">
                            <h4>${entry.gearLabel} &mdash; Mesh ${entry.meshTag} (Mating with ${entry.mateLabel})</h4>
                            ${plotHTML}
                        </div>
                    `);
                });
            }
            if (slideCards.length) {
                slidingHTML = buildPairedFigures('<h3 class="sub-heading">Sliding Conditions (ISO 21771:2007 Section 5.6 &mdash; Nominal Geometry)</h3>', slideCards);
            }
        }

        const iso1328Table = buildGearTable(iso1328Rows, true);
        sec3HTML = `
            <section class="rep-section" id="sec-3">
                <h2>3. Tolerances &amp; Meshing Properties</h2>
                ${buildKvGrid(cdItems)}
                <h3 class="sub-heading">Manufacturing Tolerances &amp; Meshing Properties</h3>
                ${buildGearTable(mfgMeshRows, true)}
                ${iso1328Table ? `<div class="report-keep-block"><h3 class="sub-heading">Flank Tolerances per ISO 1328-1:2013</h3>${iso1328Table}</div>` : ''}
                ${slidingHTML}
            </section>
        `;
    }

    // =========================================================================
    // SECTION 4: RATING (ISO 6336)
    // =========================================================================
    let sec4HTML = '';
    const hasRatingResults = Array.isArray(window.isoRatingResults) && window.isoRatingResults.length > 0;
    const hasOperatingLoad = hasVal('speed-1') || hasVal('torque-1') || hasVal('power-1') || hasVal('speed-2') || hasVal('torque-2');

    if (hasBasicInputs && (hasRatingResults || hasOperatingLoad)) {
        const hardEntries = Array.from({ length: gearsCount }, (_, idx) => {
            const i = idx + 1;
            const v = getVal('mat-hard-' + i, '');
            const lbl = document.getElementById('mat-hard-label-' + i);
            const u = lbl && lbl.textContent.includes('HBW') ? 'HBW' : 'HV';
            return { v, u };
        });
        const activeHardUnits = [...new Set(hardEntries.filter(e => e.v).map(e => e.u))];
        const sharedHardUnit = activeHardUnits.length === 1 ? activeHardUnits[0] : '—';

        const matRows = [
            {
                label: 'Material / Heat Treatment', symbol: '—', unit: '—',
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const sel = document.getElementById('mat' + (idx + 1));
                    return (sel && sel.selectedIndex >= 0) ? sel.options[sel.selectedIndex].text : '—';
                })
            },
            {
                label: 'Material Quality', symbol: '—', unit: '—',
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const sel = document.getElementById('mat-qual-' + (idx + 1));
                    return (sel && sel.selectedIndex >= 0) ? sel.options[sel.selectedIndex].text : '—';
                })
            },
            {
                label: 'Surface Hardness', symbol: '—', unit: sharedHardUnit,
                values: hardEntries.map(e => !e.v ? '—' : (sharedHardUnit !== '—' ? e.v : `${e.v} ${e.u}`))
            },
            {
                label: 'Core Hardness', symbol: '—', unit: 'HV',
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const v = getVal('core-hard-' + (idx + 1), '');
                    return v || '350 (Def.)';
                })
            },
            {
                label: 'Case Depth (CHD<sub>550</sub>)', symbol: 'CHD', unit: lenUnit, dec: lenDec,
                values: Array.from({ length: gearsCount }, (_, idx) => {
                    const v = getVal('chd-' + (idx + 1), '');
                    return v || (isUS ? 'Auto (0.2/Pnd)' : 'Auto (0.2·mn)');
                })
            },
            { label: 'Allowable Contact Stress', symbol: '&sigma;<sub>H,lim</sub>', unit: stressUnit, values: Array.from({ length: gearsCount }, (_, idx) => getText('sigma-H-lim-' + (idx + 1) + '-out').replace(/\s*(MPa|ksi)$/i, '')) },
            { label: 'Allowable Bending Stress', symbol: '&sigma;<sub>F,lim</sub>', unit: stressUnit, values: Array.from({ length: gearsCount }, (_, idx) => getText('sigma-F-lim-' + (idx + 1) + '-out').replace(/\s*(MPa|ksi)$/i, '')) }
        ];

        // Operating speeds / torques / powers
        const refGearVal = (document.querySelector('input[name="reference-gear"]:checked') || {}).value || '1';
        let opRowsHTML = '';
        for (let i = 1; i <= gearsCount; i++) {
            const isRef = String(i) === String(refGearVal);
            let title = gearTitle(i);
            let role = isRef ? 'Reference' : 'Output';
            if (config === 'planetary') {
                if (i === 1) role = isRef ? 'Reference (Input)' : 'Input';
                else if (i === 2) { title = 'Carrier'; role = isRef ? 'Reference (Output)' : 'Output'; }
                else if (i === 3) role = 'Fixed (Reaction)';
            }
            opRowsHTML += `<tr>
                <td class="col-param">${title}</td>
                <td class="col-num">${fmtFixed(getVal('speed-' + i), 2)}</td>
                <td class="col-num">${fmtFixed(getVal('torque-' + i), 2)}</td>
                <td class="col-num">${fmtFixed(getVal('power-' + i), 2)}</td>
                <td class="col-unit" style="text-align:left;${isRef ? 'font-weight:600;color:#b34d00;' : ''}">${role}</td>
            </tr>`;
        }

        const lubeTypeSel = document.getElementById('lube-type');
        const lubeMethodSel = document.getElementById('lube-method');
        const lubeStr = `${(lubeTypeSel && lubeTypeSel.selectedIndex >= 0) ? lubeTypeSel.options[lubeTypeSel.selectedIndex].text : '—'}, ISO VG ${getVal('viscosity-grade', '220')} @ ${getVal('oil-temp', isUS ? '158' : '70')}${tempUnit} (${(lubeMethodSel && lubeMethodSel.selectedIndex >= 0) ? lubeMethodSel.options[lubeMethodSel.selectedIndex].text : '—'})`;

        const kGammaVal = parseFloat(document.getElementById('k-gamma-factor')?.value || '1');
        const opMetaItems = [
            { label: 'Transmitted Power', val: fmtPowerStr(currentPower) },
            { label: 'Target Design Life', val: `${getVal('target-life-hours', '20000')} h` },
            { label: 'Application Factor (K<sub>A</sub>)', val: fmtFixed(getVal('ka-factor', '1.25'), 3) },
            { label: 'Mesh Load Factor (K<sub>&gamma;</sub>)', val: fmtFixed(getVal('k-gamma-factor', '1.0'), 3), cls: kGammaVal > 1.0 ? 'status-warn' : '' },
            { label: 'Reversed Bending', val: document.getElementById('reversed-bending-check')?.checked ? 'Yes (Y<sub>M</sub> = 0.700)' : 'No (Idlers/Planets auto)' },
            { label: 'Lubrication', val: lubeStr }
        ];

        // Load Spectrum (ISO 6336-6) — only if enabled
        let specHTML = '';
        if (document.getElementById('use-load-spectrum')?.checked) {
            const tbody = document.getElementById('load-spectrum-tbody');
            const rows = tbody ? Array.from(tbody.querySelectorAll('tr')) : [];
            let freqSum = 0;
            const sRows = rows.map((tr, idx) => {
                const fRaw = tr.querySelector('.spectrum-freq')?.value ?? '';
                const tRaw = tr.querySelector('.spectrum-torque')?.value ?? '';
                const sRaw = tr.querySelector('.spectrum-speed')?.value ?? '';
                const fNum = parseFloat(fRaw);
                if (!isNaN(fNum)) freqSum += fNum;
                return `<tr><td class="col-num" style="text-align:left;">Bin ${idx + 1}</td><td class="col-num">${fmtFixed(fRaw, 4)}</td><td class="col-num">${fmtFixed(tRaw, 3)}</td><td class="col-num">${fmtFixed(sRaw, 3)}</td></tr>`;
            }).join('');
            const sumValid = Math.abs(freqSum - 1.0) <= 0.005;
            specHTML = `
                <div class="report-keep-block">
                    <h3 class="sub-heading">Load Spectrum (ISO 6336-6) &mdash; <span class="${sumValid ? 'status-pass' : 'status-fail'}">&Sigma;freq = ${freqSum.toFixed(4)}</span></h3>
                    <table class="eng-table">
                        <thead><tr><th style="text-align:left;">Bin</th><th class="col-num">Frequency</th><th class="col-num">Torque Factor</th><th class="col-num">Speed Factor</th></tr></thead>
                        <tbody>${sRows || '<tr><td colspan="4" class="muted">No bins defined.</td></tr>'}</tbody>
                    </table>
                </div>
            `;
        }

        // ISO 6336 Safety Factors & Detailed Factors
        let ratingSummaryHTML = '';
        if (hasRatingResults) {
            const formatMiner = (u) => {
                if (u === undefined || u === null || isNaN(u)) return '—';
                if (!isFinite(u)) return '&gt; 100';
                if (u === 0) return '0';
                if (u < 0.001 || u >= 1000) return u.toExponential(2);
                return u.toFixed(4);
            };
            const fmtStress = (v) => (v !== undefined && isFinite(v)) ? (Units ? Units.formatNum(v, 'stress', 1) : v.toFixed(1)) : '—';

            const summaryRows = window.isoRatingResults.map(r => {
                const shPass = (r.SH1 >= 1.0 && r.SH2 >= 1.0);
                const sfPass = (r.SF1 >= 1.4 && r.SF2 >= 1.4);
                const sffPass = (r.SFF1 >= 1.2 && r.SFF2 >= 1.2);
                const sbPass = (r.SB === null || r.SB === undefined) ? true : (r.SB >= 1.5);
                const sintPass = (r.SintS === null || r.SintS === undefined) ? true : (r.SintS >= 1.5);
                const mpPass = (r.S_lambda === null || r.S_lambda === undefined) ? true : (r.S_lambda >= 1.0);
                const sffText = (r.SFF1 !== undefined && r.SFF2 !== undefined) ? `${r.SFF1.toFixed(2)} / ${r.SFF2.toFixed(2)}` : '—';
                const sbText = (r.SB !== null && r.SB !== undefined) ? r.SB.toFixed(2) : '—';
                const sintText = (r.SintS !== null && r.SintS !== undefined) ? r.SintS.toFixed(2) : '—';
                const mpText = (r.S_lambda !== null && r.S_lambda !== undefined) ? r.S_lambda.toFixed(2) : '—';
                const pitLife = (r.lifePitting1 && r.lifePitting2) ? `${fmtSciInText(r.lifePitting1)} / ${fmtSciInText(r.lifePitting2)}` : '—';
                const bendLife = (r.lifeBending1 && r.lifeBending2) ? `${fmtSciInText(r.lifeBending1)} / ${fmtSciInText(r.lifeBending2)}` : '—';
                const modeBadge = (r.isVariableLoad && r.spectrumSummary) ? ` <span class="badge">ISO 6336-6 (${r.spectrumSummary.binCount} bins)</span>` : '';
                return `<tr>
                    <td class="col-param"><strong>${r.meshTitle}</strong>${modeBadge}</td>
                    <td class="col-num ${shPass ? 'status-pass' : 'status-fail'}">${r.SH1.toFixed(2)} / ${r.SH2.toFixed(2)}</td>
                    <td class="col-num ${sfPass ? 'status-pass' : 'status-fail'}">${r.SF1.toFixed(2)} / ${r.SF2.toFixed(2)}</td>
                    <td class="col-num ${sffPass ? 'status-pass' : 'status-fail'}">${sffText}</td>
                    <td class="col-num ${sbPass ? 'status-pass' : 'status-fail'}">${sbText}</td>
                    <td class="col-num ${sintPass ? 'status-pass' : 'status-fail'}">${sintText}</td>
                    <td class="col-num ${mpPass ? 'status-pass' : 'status-fail'}">${mpText}</td>
                    <td class="col-num">${pitLife}</td>
                    <td class="col-num">${bendLife}</td>
                </tr>`;
            }).join('');

            const detailBlocks = window.isoRatingResults.map(r => {
                const sp = r.isVariableLoad ? r.spectrumSummary : null;
                const staticWarn = sp && (sp.staticSH1 < 1.0 || sp.staticSH2 < 1.0 || sp.staticSF1 < 1.0 || sp.staticSF2 < 1.0);
                return `
                    <div class="detail-strip">
                        <div class="detail-strip-title">${r.meshTitle} &mdash; Factors &amp; Stresses${sp ? ` (ISO 6336-6, ${sp.binCount} bins)` : ''}</div>
                        <div class="detail-strip-items">
                            <span>K<sub>v</sub>: <strong>${r.Kv.toFixed(3)}</strong></span>
                            <span>K<sub>H&beta;</sub>/K<sub>F&beta;</sub>: <strong>${r.KHbeta.toFixed(3)} / ${r.KFbeta.toFixed(3)}</strong></span>
                            <span>K<sub>H&alpha;</sub>/K<sub>F&alpha;</sub>: <strong>${r.KHalpha.toFixed(3)} / ${r.KFalpha.toFixed(3)}</strong></span>
                            <span>&sigma;<sub>H</sub>: <strong>${fmtStress(r.sigma_H1)} / ${fmtStress(r.sigma_H2)} ${stressUnit}</strong></span>
                            <span>&sigma;<sub>HP</sub>: <strong>${fmtStress(r.sigma_HP1)} / ${fmtStress(r.sigma_HP2)} ${stressUnit}</strong></span>
                            <span>&sigma;<sub>F</sub>: <strong>${fmtStress(r.sigma_F1)} / ${fmtStress(r.sigma_F2)} ${stressUnit}</strong></span>
                            <span>&sigma;<sub>FP</sub>: <strong>${fmtStress(r.sigma_FP1)} / ${fmtStress(r.sigma_FP2)} ${stressUnit}</strong></span>
                        </div>
                        ${(r.scuffFlash || r.scuffInt || r.micropit) ? `
                        <div class="detail-strip-items detail-strip-sub">
                            ${r.scuffFlash ? `<span>&Theta;<sub>B,max</sub>/&Theta;<sub>S</sub>: <strong>${Units ? Units.format(r.scuffFlash.thetaBmax, 'temp', 1) : r.scuffFlash.thetaBmax.toFixed(1)} / ${Units ? Units.format(r.scuffFlash.thetaS, 'temp', 1) : r.scuffFlash.thetaS.toFixed(1)}</strong></span>` : ''}
                            ${r.scuffInt ? `<span>&vartheta;<sub>int</sub>/&vartheta;<sub>intS</sub>: <strong>${Units ? Units.format(r.scuffInt.thetaInt, 'temp', 1) : r.scuffInt.thetaInt.toFixed(1)} / ${Units ? Units.format(r.scuffInt.thetaIntS, 'temp', 1) : r.scuffInt.thetaIntS.toFixed(1)}</strong></span>` : ''}
                            ${r.micropit ? `<span>h<sub>min</sub> (${r.micropit.critPoint}): <strong>${r.micropit.hMin.toFixed(3)} &mu;m</strong></span><span>&lambda;<sub>GF,min</sub>/&lambda;<sub>GFP</sub>: <strong>${r.micropit.lambdaMin.toFixed(3)} / ${r.micropit.lambdaGFP.toFixed(3)}</strong></span>` : ''}
                        </div>` : ''}
                        ${sp ? `
                        <div class="detail-strip-items detail-strip-sub">
                            <span>Miner U<sub>H</sub>: <strong>${formatMiner(sp.minerH1)} / ${formatMiner(sp.minerH2)}</strong></span>
                            <span>Miner U<sub>F</sub>: <strong>${formatMiner(sp.minerF1)} / ${formatMiner(sp.minerF2)}</strong></span>
                            <span>S<sub>H,stat</sub>: <strong class="${(sp.staticSH1 < 1 || sp.staticSH2 < 1) ? 'status-fail' : 'status-pass'}">${sp.staticSH1.toFixed(2)} / ${sp.staticSH2.toFixed(2)}</strong></span>
                            <span>S<sub>F,stat</sub>: <strong class="${(sp.staticSF1 < 1 || sp.staticSF2 < 1) ? 'status-fail' : 'status-pass'}">${sp.staticSF1.toFixed(2)} / ${sp.staticSF2.toFixed(2)}</strong></span>
                            ${staticWarn ? '<span class="status-fail"><strong>&#9888; Peak bin exceeds static yield limit</strong></span>' : ''}
                        </div>` : ''}
                    </div>
                `;
            }).join('');

            ratingSummaryHTML = `
                <div class="report-keep-block">
                    <h3 class="sub-heading">ISO 6336 Rating &amp; Safety Factors</h3>
                    <table class="eng-table">
                        <thead><tr>
                            <th class="col-param">Mesh</th>
                            <th class="col-num">S<sub>H1</sub> / S<sub>H2</sub></th>
                            <th class="col-num">S<sub>F1</sub> / S<sub>F2</sub></th>
                            <th class="col-num">S<sub>FF1</sub> / S<sub>FF2</sub></th>
                            <th class="col-num">S<sub>B</sub></th>
                            <th class="col-num">S<sub>intS</sub></th>
                            <th class="col-num">S<sub>&lambda;</sub></th>
                            <th class="col-num">Pitting Life</th>
                            <th class="col-num">Bending Life</th>
                        </tr></thead>
                        <tbody>${summaryRows}</tbody>
                    </table>
                    ${detailBlocks}
                </div>
            `;
        }

        sec4HTML = `
            <section class="rep-section" id="sec-4">
                <h2>4. Load Capacity Rating (ISO 6336)</h2>
                <h3 class="sub-heading">Materials &amp; Heat Treatment</h3>
                ${buildGearTable(matRows, false)}
                <h3 class="sub-heading">Operating Conditions &amp; Lubrication</h3>
                <table class="eng-table" style="margin-bottom:6px;">
                    <thead><tr>
                        <th class="col-param">Gear / Member</th>
                        <th class="col-num">Speed (RPM)</th>
                        <th class="col-num">Torque (${torqueUnit})</th>
                        <th class="col-num">Power (${powerUnit})</th>
                        <th class="col-unit" style="text-align:left;">Role</th>
                    </tr></thead>
                    <tbody>${opRowsHTML}</tbody>
                </table>
                ${buildKvGrid(opMetaItems)}
                ${specHTML}
                ${ratingSummaryHTML}
            </section>
        `;
    }

    // =========================================================================
    // SECTION 5: MODIFICATIONS (Omitted if not calculated)
    // =========================================================================
    let sec5HTML = '';
    if (window.modificationsResults && typeof buildModificationsPlotsHTML === 'function') {
        const modEntries = Object.values(window.modificationsResults).filter(r => r && r.success);
        if (modEntries.length > 0) {
            const sysRes = window.systemModificationsResult;
            const sysHeaderHTML = (sysRes && sysRes.success) ? `
                <div class="detail-strip">
                    <div class="detail-strip-title">Coupled System Summary &mdash; ${sysRes.objectiveLabel}</div>
                    <div class="detail-strip-items">
                        <span>Input Speed: <strong>${sysRes.inputSpeedRpm.toFixed(2)} RPM</strong></span>
                        <span>System RMS STE: <strong>${fmtMu2(sysRes.systemSummary.rmsModStePP)}</strong> (Opt: <strong>${fmtMu2(sysRes.systemSummary.rmsOptStePP)}</strong>)</span>
                    </div>
                    ${(sysRes.couplingNotes || []).map(n => `<div class="status-warn" style="font-size:0.76rem;margin-top:2px;">&#9888; ${n}</div>`).join('')}
                </div>` : '';

            const modSections = modEntries.map((res, idx) => {
                const s = res.summary;
                const fbA = res.feedback.approach;
                const fbR = res.feedback.recess;
                const mi = res.modelInfo;
                const sens = res.sensitivity;
                const ac = res.acoustics;
                const fl = res.faceLoad;
                const dyn = res.dynamics;
                const ltca = res.ltca;
                const lspec = res.loadSpectrum;
                const plotsHTML = buildModificationsPlotsHTML(res, { theme: 'light', width: 540 });

                return `
                    <div class="report-keep-block">
                        ${idx === 0 ? `<h2>5. Profile &amp; Helix Modifications (LTCA, STE &amp; Dynamic TE)</h2>${sysHeaderHTML}` : ''}
                        <div class="mod-mesh-block">
                            <div class="mod-mesh-title">
                                ${res.meshTitle} &mdash; ${mi.isHelical ? `Helical Coupled 2.5D (${mi.numSlices} slices)` : (ltca && ltca.coupledSlices ? `Spur Coupled 2.5D (${mi.numSlices} slices)` : 'Spur (1 slice)')}${mi.isInternal ? ' &bull; Internal Ring' : ''} &bull; ${res.gear1Label}: ${mi.type1Label}, ${res.gear2Label}: ${mi.type2Label} @ ${res.load.loadPercent}% Load (F<sub>n</sub> = ${fmtForce(res.load.Fn)})
                            </div>
                            <table class="eng-table">
                                <tbody>
                                    <tr>
                                        <td class="col-param">Peak-to-Peak STE (Unmod / Mod / Opt)</td>
                                        <td class="col-num"><strong>${fmtMu2(s.baseStePP)}</strong> (${s.baseStePPArcsec.toFixed(1)}&Prime;) / <strong>${fmtMu2(s.modStePP)}</strong> (${s.modStePPArcsec.toFixed(1)}&Prime;) / <strong>${fmtMu2(s.optStePP)}</strong></td>
                                    </tr>
                                    ${dyn ? `<tr>
                                        <td class="col-param">Dynamic TE &amp; Resonance (Unmod / Mod / Opt)</td>
                                        <td class="col-num"><strong>${fmtMu2(dyn.baseDtePP)}</strong> / <strong>${fmtMu2(dyn.modDtePP)}</strong> / <strong>${fmtMu2(dyn.optDtePP)}</strong> | K<sub>v</sub>=${dyn.modKv.toFixed(2)} | f<sub>n</sub>=${dyn.fnHz.toFixed(0)} Hz${dyn.freqRatio > 0 ? ` (f<sub>m</sub>/f<sub>n</sub>=${dyn.freqRatio.toFixed(2)})` : ''}</td>
                                    </tr>` : ''}
                                    ${ltca ? `<tr>
                                        <td class="col-param">LTCA Peak Contact Stress (&sigma;<sub>H,max</sub>) &amp; &epsilon;<sub>eff</sub></td>
                                        <td class="col-num"><strong>${Units ? Units.formatNum(ltca.sigmaHMaxMpa, 'stress', 0) : ltca.sigmaHMaxMpa.toFixed(0)} ${stressUnit}</strong> (Pitch: ${Units ? Units.formatNum(ltca.sigmaHPitchMpa, 'stress', 0) : ltca.sigmaHPitchMpa.toFixed(0)} ${stressUnit}) | &epsilon;<sub>eff</sub>=${ltca.loadedContactRatio.toFixed(2)}${ltca.cornerContactDetected ? ' | Tip-corner contact active' : ''}</td>
                                    </tr>` : ''}
                                    ${lspec ? `<tr>
                                        <td class="col-param">Load-Spectrum RMS STE (25&ndash;100% Torque)</td>
                                        <td class="col-num">Unmod: ${fmtMu2(lspec.rmsBaseStePP)} / Mod: <strong>${fmtMu2(lspec.rmsModStePP)}</strong> / Opt: <strong>${fmtMu2(lspec.rmsOptStePP)}</strong></td>
                                    </tr>` : ''}
                                    ${sens ? `<tr>
                                        <td class="col-param">Sensitivity P-P STE (Min / Mean / Max)</td>
                                        <td class="col-num">${fmtMu2(sens.stePPMin)} / ${fmtMu2(sens.stePPMean)} / ${fmtMu2(sens.stePPMax)} (&Delta;C=&plusmn;${Units.formatNum(sens.deltaC1, 'micro', 1)}/${Units.formatNum(sens.deltaC2, 'micro', 1)}${sens.helixActive ? `, K<sub>H&beta;</sub>=${sens.khBetaMin.toFixed(3)}&ndash;${sens.khBetaMax.toFixed(3)}` : ''})</td>
                                    </tr>` : ''}
                                    ${ac ? `<tr>
                                        <td class="col-param">NVH Whine Change &amp; Orders (1/2/3 f<sub>m</sub>)</td>
                                        <td class="col-num ${(ac.nvhChangeDb || 0) <= 0 ? 'status-pass' : 'status-fail'}">${(ac.nvhChangeDb || 0) > 0.05 ? '+' : ''}${(ac.nvhChangeDb || 0).toFixed(1)} dB(A) | f<sub>m</sub>=${ac.meshFreqHz.toFixed(1)} Hz (${Units.formatNum(ac.harmonics?.[0]?.ampUm || 0, 'micro', 1)} / ${Units.formatNum(ac.harmonics?.[1]?.ampUm || 0, 'micro', 1)} / ${Units.formatNum(ac.harmonics?.[2]?.ampUm || 0, 'micro', 1)} ${microUnit})</td>
                                    </tr>` : ''}
                                    ${fl ? `<tr>
                                        <td class="col-param">Face Load Distribution (K<sub>H&beta;</sub> Unmod / Mod)</td>
                                        <td class="col-num">${fl.baseKHbeta.toFixed(3)} / <strong>${fl.modKHbeta.toFixed(3)}</strong> (${fl.modContactPct.toFixed(0)}% contact) | Misalign: ${fmtMu1(fl.misalignUm)}</td>
                                    </tr>` : ''}
                                    <tr>
                                        <td class="col-param">STE Reduction (Current vs. Unmodified)</td>
                                        <td class="col-num ${s.steReductionPct >= 0 ? 'status-pass' : 'status-fail'}">${s.steReductionPct >= 0 ? '-' : '+'}${Math.abs(s.steReductionPct).toFixed(1)}% (Optimal possible: -${s.optReductionPct.toFixed(1)}%)</td>
                                    </tr>
                                    <tr>
                                        <td class="col-param">Continuous Tooth Deflection (Max / Mean)</td>
                                        <td class="col-num">${fmtMu2(s.maxToothDeflUm)} / ${fmtMu2(s.meanToothDeflUm)}</td>
                                    </tr>
                                    <tr>
                                        <td class="col-param">Effective Mesh Stiffness (Mean / Range)</td>
                                        <td class="col-num">${fmtStiff(s.kEffMean)} (${Units.formatNum(s.kEffMin, 'stiffness', 1)}&ndash;${Units.formatNum(s.kEffMax, 'stiffness', 1)})</td>
                                    </tr>
                                    <tr>
                                        <td class="col-param">${fbA.zoneLabel} Relief (Rec. / Applied)</td>
                                        <td class="col-num">Rec: ${fmtMu1(fbA.recommendedUm)} | Applied: ${fmtMu1(fbA.appliedUm)} (${fbA.g1Role}: ${Units.formatNum(fbA.appliedG1Um, 'micro', 1)} + ${fbA.g2Role}: ${Units.formatNum(fbA.appliedG2Um, 'micro', 1)}) &mdash; ${fbA.statusText}</td>
                                    </tr>
                                    <tr>
                                        <td class="col-param">${fbR.zoneLabel} Relief (Rec. / Applied)</td>
                                        <td class="col-num">Rec: ${fmtMu1(fbR.recommendedUm)} | Applied: ${fmtMu1(fbR.appliedUm)} (${fbR.g1Role}: ${Units.formatNum(fbR.appliedG1Um, 'micro', 1)} + ${fbR.g2Role}: ${Units.formatNum(fbR.appliedG2Um, 'micro', 1)}) &mdash; ${fbR.statusText}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                    <div class="mod-plots-wrap">${plotsHTML}</div>
                `;
            }).join('');

            sec5HTML = `<section class="rep-section" id="sec-5">${modSections}</section>`;
        }
    }

    // =========================================================================
    // SECTION 6: MANUFACTURING (Omitted if no charts/rollouts generated)
    // =========================================================================
    let sec6HTML = '';
    {
        const getSvgContent = (svgStr, wrapId) => {
            if (svgStr && svgStr.includes('<svg')) return svgStr;
            const el = document.getElementById(wrapId);
            if (el && el.innerHTML.includes('<svg')) return el.innerHTML;
            return '';
        };

        const tableCards = [], profCards = [], helixCards = [], rolloutCards = [], rollout2dCards = [], cutterCards = [];

        for (let i = 1; i <= gearsCount; i++) {
            const titleEl = document.getElementById('mfg-table-title-' + i);
            const label = (titleEl && titleEl.textContent.trim()) ? titleEl.textContent.trim() : gearTitle(i);
            const chartEntry = window.mfgChartCache ? window.mfgChartCache[i] : null;
            const rollEntry = window.mfgRolloutCache ? window.mfgRolloutCache[i] : null;

            const tSvg = getSvgContent(chartEntry?.tableSvg, 'mfg-table-wrap-' + i);
            if (tSvg) tableCards.push(`<div class="report-fig-card table-card"><h4>${label}</h4>${tSvg}</div>`);

            const pSvg = getSvgContent(chartEntry?.profSvg, 'mfg-prof-wrap-' + i);
            if (pSvg) profCards.push(`<div class="report-fig-card"><h4>${label}</h4>${pSvg}</div>`);

            const hSvg = getSvgContent(chartEntry?.helixSvg, 'mfg-helix-wrap-' + i);
            if (hSvg) helixCards.push(`<div class="report-fig-card"><h4>${label}</h4>${hSvg}</div>`);

            const rSvg = getSvgContent(rollEntry?.svg, 'mfg-rollout-wrap-' + i);
            if (rSvg) {
                const offEl = document.getElementById('rollout-offset-' + i);
                const angEl = document.getElementById('rollout-alpha-pr-' + i);
                const resEl = document.getElementById('rollout-residual-' + i);
                const summaryEl = document.getElementById('rollout-summary-' + i);
                const warnEl = document.getElementById('rollout-warn-' + i);

                const offDisp = (offEl && offEl.value !== '') ? `${fmtFixed(offEl.value, lenDec)} ${lenUnit}` : (offEl?.placeholder || 'Default');
                const angDisp = (angEl && angEl.value !== '') ? `${fmtFixed(angEl.value, 3)}&deg;` : (angEl?.placeholder || 'Default');
                const resDisp = (resEl && resEl.value !== '') ? `${fmtFixed(resEl.value, lenDec)} ${lenUnit}` : (resEl?.placeholder || `${(0.02).toFixed(lenDec)} ${lenUnit}`);
                const summaryHTML = (summaryEl && summaryEl.innerHTML.trim()) ? `<div class="rollout-summary-grid">${summaryEl.innerHTML}</div>` : '';
                const warnHTML = (warnEl && !warnEl.classList.contains('hidden') && warnEl.innerHTML.trim())
                    ? `<div class="rep-warn-box">${warnEl.innerHTML}</div>` : '';

                rolloutCards.push(`
                    <div class="report-fig-card rollout-card">
                        <h4>${label}</h4>
                        <div class="rollout-meta">
                            <div class="rollout-meta-row"><span>Protuberance Offset:</span><strong>${offDisp}</strong></div>
                            <div class="rollout-meta-row"><span>Protuberance Angle:</span><strong>${angDisp}</strong></div>
                            <div class="rollout-meta-row"><span>Residual Undercut:</span><strong>${resDisp}</strong></div>
                            ${summaryHTML}
                            ${warnHTML}
                        </div>
                        ${rSvg}
                    </div>`);
            }

            const r2dSvg = getSvgContent(rollEntry?.svg2d, 'mfg-rollout2d-wrap-' + i);
            if (r2dSvg) rollout2dCards.push(`<div class="report-fig-card"><h4>${label}</h4>${r2dSvg}</div>`);

            const cutSvg = getSvgContent(rollEntry?.svgCut, 'mfg-cutter-wrap-' + i);
            if (cutSvg) cutterCards.push(`<div class="report-fig-card"><h4>${label}</h4>${cutSvg}</div>`);
        }

        const mfgSubs = [];
        if (tableCards.length) mfgSubs.push({ title: 'Gear Macrogeometry &amp; Quality Data Tables', cards: tableCards });
        if (profCards.length) mfgSubs.push({ title: 'Profile Control Charts', cards: profCards });
        if (helixCards.length) mfgSubs.push({ title: 'Helix / Lead Control Charts', cards: helixCards });
        if (rolloutCards.length) mfgSubs.push({ title: 'Semi-Finishing Rollout (Protuberance Tool)', cards: rolloutCards });
        if (rollout2dCards.length) mfgSubs.push({ title: '2D Tooth Profile Rollout', cards: rollout2dCards });
        if (cutterCards.length) mfgSubs.push({ title: 'Cutting Tool Normal Cross Section', cards: cutterCards });

        if (mfgSubs.length > 0) {
            const body = mfgSubs.map((sub, idx) =>
                buildPairedFigures(`${idx === 0 ? '<h2>6. Manufacturing Data &amp; Tooling</h2>' : ''}<h3 class="sub-heading">${sub.title}</h3>`, sub.cards)
            ).join('');
            sec6HTML = `<section class="rep-section" id="sec-6">${body}</section>`;
        }
    }

    // =========================================================================
    // SECTION 7: BACKLASH ANALYSIS (Omitted if not calculated)
    // =========================================================================
    let sec7HTML = '';
    if (Array.isArray(window.backlashResults) && window.backlashResults.length > 0) {
        const hMatSel = document.getElementById('backlash-housing-mat');
        const hMatText = (hMatSel && hMatSel.selectedIndex >= 0) ? hMatSel.options[hMatSel.selectedIndex].text : 'Steel';
        const cteUnit = isUS ? '&times;10<sup>&minus;6</sup>/&deg;F' : '&times;10<sup>&minus;6</sup>/&deg;C';
        const blMeta = [
            { label: 'Housing / Carrier Material', val: hMatText },
            { label: 'Housing / Carrier CTE', val: `${fmtFixed(getVal('backlash-housing-cte'), isUS ? 2 : 1)} ${cteUnit}` },
            { label: 'Reference Temperature', val: `${fmtFixed(getVal('backlash-temp-ref', '20'), 1)}${tempUnit}` },
            { label: 'Operating Temp Range', val: `${fmtFixed(getVal('backlash-temp-min', '-20'), 1)}${tempUnit} to ${fmtFixed(getVal('backlash-temp-max', '85'), 1)}${tempUnit}` },
            { label: 'Gear-to-Housing &Delta;T', val: `+${fmtFixed(getVal('backlash-temp-delta', '10'), 1)}${tempUnit}` },
            { label: 'Geometric Error Method', val: 'ISO/TR 10064-2 RSS (F<sub>rT</sub>, f<sub>pT</sub>, F<sub>&alpha;T</sub>)' }
        ];

        const blRows = window.backlashResults.map(r => {
            const fail = r.jtMin <= 0;
            return `<tr>
                <td class="col-param"><strong>${r.meshTitle}</strong></td>
                <td class="col-num ${fail ? 'status-fail' : 'status-pass'}">${Units ? Units.formatNum(r.jtMin, 'micro', 1) : r.jtMin.toFixed(microDec)}</td>
                <td class="col-num">${Units ? Units.formatNum(r.jtNom, 'micro', 1) : r.jtNom.toFixed(microDec)}</td>
                <td class="col-num">${Units ? Units.formatNum(r.jtMax, 'micro', 1) : r.jtMax.toFixed(microDec)}</td>
                <td class="col-num">${r.angMinA.toFixed(3)}&deg; / ${r.angMaxA.toFixed(3)}&deg;</td>
                <td class="col-num">${r.angMinB.toFixed(3)}&deg; / ${r.angMaxB.toFixed(3)}&deg;</td>
            </tr>`;
        }).join('');

        sec7HTML = `
            <section class="rep-section" id="sec-7">
                <div class="report-keep-block">
                    <h2>7. Operating Backlash Analysis</h2>
                    ${buildKvGrid(blMeta)}
                    <table class="eng-table">
                        <thead><tr>
                            <th class="col-param">Mesh</th>
                            <th class="col-num">Min j<sub>t</sub> (${microUnit})</th>
                            <th class="col-num">Nom j<sub>t</sub> (${microUnit})</th>
                            <th class="col-num">Max j<sub>t</sub> (${microUnit})</th>
                            <th class="col-num">Gear A Ang. (Min/Max)</th>
                            <th class="col-num">Gear B Ang. (Min/Max)</th>
                        </tr></thead>
                        <tbody>${blRows}</tbody>
                    </table>
                </div>
            </section>
        `;
    }

    // =========================================================================
    // SECTION 8: GRAPHICS (Omitted if canvases are unrendered/blank)
    // =========================================================================
    let sec8HTML = '';
    if (hasBasicInputs) {
        const captureCanvasImg = (canvasId, altText) => {
            const canvas = document.getElementById(canvasId);
            if (!canvas || canvas.width === 0 || canvas.height === 0) return '';
            try {
                const dataUrl = canvas.toDataURL('image/png');
                return `<img src="${dataUrl}" alt="${altText}" />`;
            } catch (e) {
                return '';
            }
        };

        const profileCards = [];
        const inMeshCards = [];
        for (let i = 1; i <= gearsCount; i++) {
            const label = gearTitle(i);
            const pImg = captureCanvasImg('canvas-2d-' + i, `${label} 2D Gear Profile`);
            if (pImg) profileCards.push(`<div class="report-fig-card"><h4>${label}</h4>${pImg}</div>`);
            const mImg = captureCanvasImg('canvas-inmesh-' + i, `${label} 2D In-Mesh Tool View`);
            if (mImg) inMeshCards.push(`<div class="report-fig-card"><h4>${label}</h4>${mImg}</div>`);
        }
        const assemblyImg = captureCanvasImg('canvas-assembly', '2D Full Assembly Meshing View');

        if (profileCards.length || assemblyImg || inMeshCards.length) {
            let gBody = '';
            let headingPlaced = false;
            if (profileCards.length) {
                gBody += buildPairedFigures('<h2>8. Meshing Graphics</h2><h3 class="sub-heading">2D Gear Profiles</h3>', profileCards);
                headingPlaced = true;
            }
            if (assemblyImg) {
                gBody += `
                    <div class="report-keep-block">
                        ${!headingPlaced ? '<h2>8. Meshing Graphics</h2>' : ''}
                        <h3 class="sub-heading">2D Full Assembly Meshing View</h3>
                        <div class="report-fig-card assembly-card">${assemblyImg}</div>
                    </div>
                `;
                headingPlaced = true;
            }
            if (inMeshCards.length) {
                gBody += buildPairedFigures(`${!headingPlaced ? '<h2>8. Meshing Graphics</h2>' : ''}<h3 class="sub-heading">2D In-Mesh Tool View</h3>`, inMeshCards);
            }
            sec8HTML = `<section class="rep-section" id="sec-8">${gBody}</section>`;
        }
    }

    // =========================================================================
    // SECTION 9: 2D FEA ROOT, RIM & FRACTURE ANALYSIS (Omitted if not run)
    // =========================================================================
    let sec9HTML = '';
    if (window.feaResultsByGear) {
        const feaEntries = Object.values(window.feaResultsByGear).filter(e => e && e.summary);
        if (feaEntries.length > 0) {
            const fmtSt = (v) => Units ? `${Units.formatNum(v, 'stress', 1)} ${stressUnit}` : `${v.toFixed(1)} MPa`;
            const feaBlocks = feaEntries.map((fe, idx) => {
                const s = fe.summary;
                const cyc = fe.cycle;
                const lefm = cyc && cyc.lefm;
                return `
                    <div class="report-keep-block">
                        ${idx === 0 ? '<h2>9. 2D FEA Root, Rim &amp; Fracture Analysis</h2>' : ''}
                        <div class="mod-mesh-block">
                            <div class="mod-mesh-title">
                                ${escHtml(fe.gearLabel)} &mdash; ${fe.isInternal ? 'Internal' : 'External'} T6 Mesh (${fe.nElems} elems, ${fe.nNodes} nodes) &bull; BC: ${escHtml(fe.bcMode)}${fe.holesCount > 0 ? ` &bull; ${fe.holesCount} ${fe.holeFunction === 'mounting' ? 'Bolt' : 'Lightening'} Hole(s)` : ''}
                            </div>
                            <table class="eng-table">
                                <tbody>
                                    <tr>
                                        <td class="col-param">Peak Root Tensile / Compressive Stress (&sigma;<sub>F,FEA</sub>)</td>
                                        <td class="col-num"><strong>${fmtSt(s.maxRootTensileMpa)}</strong> / ${fmtSt(s.maxRootCompMpa)}${fe.isoSigmaF ? ` (ISO 6336-3 &sigma;<sub>F</sub>: ${fmtSt(fe.isoSigmaF)})` : ''}</td>
                                    </tr>
                                    ${cyc ? `<tr>
                                        <td class="col-param">Modified Goodman Fatigue SF (Root / Rim${cyc.holeFatigue ? ' / Hole' : ''})</td>
                                        <td class="col-num"><strong>S<sub>root</sub>=${cyc.rootFatigue.minSF.toFixed(2)}</strong> / <strong>S<sub>rim</sub>=${cyc.rimFatigue.minSF.toFixed(2)}</strong>${cyc.holeFatigue ? ` / <strong>S<sub>hole</sub>=${cyc.holeFatigue.minSF.toFixed(2)}</strong>` : ''}</td>
                                    </tr>
                                    <tr>
                                        <td class="col-param">Rim-Fracture Risk &amp; Backup Ratio (m<sub>B</sub>)</td>
                                        <td class="col-num ${cyc.rimRiskLevel === 'high' ? 'status-fail' : (cyc.rimRiskLevel === 'moderate' ? 'status-warn' : 'status-pass')}"><strong>${escHtml(cyc.rimRiskLabel)}</strong> | m<sub>B</sub>=${s.backupRatio.toFixed(2)} | Rim/Root &sigma;<sub>a</sub>=${(cyc.rimAltRatio * 100).toFixed(0)}%</td>
                                    </tr>` : ''}
                                    ${lefm && lefm.root ? `<tr>
                                        <td class="col-param">LEFM Crack Screening (a<sub>0</sub>=${lefm.a0Mm.toFixed(2)} mm)</td>
                                        <td class="col-num">&Delta;K<sub>I</sub>=<strong>${lefm.root.deltaKI.toFixed(2)} MPa&radic;m</strong> (${lefm.root.propagating ? 'Propagating' : 'Arrested'}, &Delta;K<sub>th</sub>=${lefm.deltaKthMpaSqrtM.toFixed(1)}) | K<sub>Ic</sub> SF=${lefm.root.fractureSF.toFixed(1)} | Path: <strong>${escHtml(lefm.crackPathLabel)}</strong></td>
                                    </tr>` : ''}
                                    ${fe.meshQuality ? `<tr>
                                        <td class="col-param">T6 Mesh Quality (${escHtml(fe.meshQuality.rating)})</td>
                                        <td class="col-num">Worst AR=<strong>${fe.meshQuality.worstAspectRatio.toFixed(2)}</strong> | Mean Quality q=${fe.meshQuality.meanQuality.toFixed(2)} | q&lt;0.20: ${fe.meshQuality.poorPct.toFixed(2)}% | AR&gt;5: ${fe.meshQuality.arOver5Pct.toFixed(2)}% | Min &ang;=${fe.meshQuality.minAngleDeg.toFixed(1)}&deg;</td>
                                    </tr>` : ''}
                                </tbody>
                            </table>
                            ${fe.contourDataUrl ? `<div style="margin-top:8px;text-align:center;"><img src="${fe.contourDataUrl}" alt="2D FEA Contour" style="max-width:100%;max-height:320px;border:1px solid #cbd5e1;border-radius:4px;"/></div>` : ''}
                        </div>
                    </div>
                `;
            }).join('');
            sec9HTML = `<section class="rep-section" id="sec-9">${feaBlocks}</section>`;
        }
    }

    // =========================================================================
    // SECTION 10: INSPECTION (Omitted unless Inspection TE results exist)
    // =========================================================================
    let sec10HTML = '';
    {
        const inspWrap = document.getElementById('insp-te-results-wrap');
        if (inspWrap && inspWrap.innerHTML.includes('<svg')) {
            sec10HTML = `
                <section class="rep-section" id="sec-10">
                    <h2>10. Inspection &amp; As-Inspected Transmission Error</h2>
                    <div class="insp-report-wrap">${inspWrap.innerHTML}</div>
                </section>
            `;
        }
    }

    // =========================================================================
    // COMPACT CLICKABLE TABLE OF CONTENTS (Page 1, only present sections)
    // =========================================================================
    const tocEntries = [
        { html: sec1HTML, id: 'sec-1', label: '1. Basic Data &amp; Macrogeometry' },
        { html: sec2HTML, id: 'sec-2', label: '2. Profile &amp; Tooling Parameters' },
        { html: sec3HTML, id: 'sec-3', label: '3. Tolerances &amp; Meshing Properties' },
        { html: sec4HTML, id: 'sec-4', label: '4. Load Capacity Rating (ISO 6336)' },
        { html: sec5HTML, id: 'sec-5', label: '5. Profile &amp; Helix Modifications' },
        { html: sec6HTML, id: 'sec-6', label: '6. Manufacturing Data &amp; Tooling' },
        { html: sec7HTML, id: 'sec-7', label: '7. Operating Backlash Analysis' },
        { html: sec8HTML, id: 'sec-8', label: '8. Meshing Graphics' },
        { html: sec9HTML, id: 'sec-9', label: '9. 2D FEA Root, Rim &amp; Fracture' },
        { html: sec10HTML, id: 'sec-10', label: '10. Inspection &amp; As-Inspected TE' }
    ].filter(e => Boolean(e.html));

    const tocHTML = tocEntries.length > 1 ? `
        <nav class="toc-box">
            <div class="toc-title">Contents</div>
            <div class="toc-grid">
                ${tocEntries.map(e => `<a class="toc-link" href="#${e.id}">${e.label}</a>`).join('')}
            </div>
        </nav>
    ` : '';

    // =========================================================================
    // ASSEMBLE FULL HTML DOCUMENT
    // =========================================================================
    const escCssStr = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
    const footerLeftText = escCssStr(`${projNameInput || 'Cylindrical Gear Design'}  |  ${timestampStr}`);

    const reportContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${escHtml(reportTitle)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap" rel="stylesheet">
    <style>
        @page {
            size: letter portrait;
            margin: 0.45in 0.45in 0.6in 0.45in;
            @bottom-left {
                content: "${footerLeftText}";
                font-family: 'Roboto', 'Segoe UI', system-ui, sans-serif;
                font-size: 7.5pt;
                color: #4b5563;
                border-top: 0.5pt solid #cbd5e1;
                padding-top: 4pt;
                vertical-align: top;
            }
            @bottom-right {
                content: "Page " counter(page) " of " counter(pages);
                font-family: 'Roboto', 'Segoe UI', system-ui, sans-serif;
                font-size: 7.5pt;
                font-weight: 500;
                color: #4b5563;
                border-top: 0.5pt solid #cbd5e1;
                padding-top: 4pt;
                vertical-align: top;
            }
        }
        * { box-sizing: border-box; }
        body {
            font-family: 'Roboto', 'Segoe UI', system-ui, -apple-system, sans-serif;
            font-variant-numeric: tabular-nums;
            font-size: 9.2pt;
            line-height: 1.35;
            color: #1b1f26;
            background: #c5cbd3;
            margin: 0;
            padding: 0 16px 32px 16px;
        }

        /* Screen-only toolbar */
        .rep-toolbar {
            position: sticky;
            top: 0;
            z-index: 100;
            max-width: 8.5in;
            margin: 0 auto 14px auto;
            background: #2c313a;
            color: #f1f5f9;
            padding: 8px 14px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            border-bottom: 2px solid #ff800d;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
        }
        .rep-toolbar-left {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 0.85rem;
        }
        .rep-toolbar label {
            color: #cbd5e1;
            font-weight: 500;
            white-space: nowrap;
        }
        .rep-toolbar input {
            background: #edf0f3;
            color: #1b1f26;
            border: 1px solid #9da6b3;
            border-radius: 3px;
            padding: 4px 8px;
            font-family: inherit;
            font-size: 0.85rem;
            width: 210px;
        }
        .rep-toolbar input:focus {
            outline: 2px solid #ff800d;
            outline-offset: -1px;
        }
        .btn-print {
            background: #ff800d;
            color: #141517;
            border: none;
            padding: 6px 14px;
            border-radius: 4px;
            font-family: inherit;
            font-size: 0.85rem;
            font-weight: 600;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .btn-print:hover { background: #e87000; }

        /* Paper sheet */
        .sheet {
            max-width: 8.5in;
            margin: 0 auto;
            background: #ffffff;
            padding: 0.42in 0.45in;
            border: 1px solid #9da6b3;
            box-shadow: 0 2px 12px rgba(0,0,0,0.14);
        }

        /* Formal Engineering Title Block */
        .title-block {
            border-top: 3px solid #e87000;
            border-bottom: 1.5px solid #1b1f26;
            border-left: 1px solid #cbd5e1;
            border-right: 1px solid #cbd5e1;
            margin-bottom: 10px;
        }
        .title-block-top {
            display: flex;
            justify-content: space-between;
            align-items: stretch;
        }
        .title-main {
            flex: 1.25;
            padding: 8px 12px;
            border-right: 1px solid #cbd5e1;
            display: flex;
            flex-direction: column;
            justify-content: center;
        }
        .doc-kicker {
            font-size: 7.2pt;
            font-weight: 700;
            letter-spacing: 0.9px;
            text-transform: uppercase;
            color: #b34d00;
            margin-bottom: 2px;
        }
        .title-main h1 {
            margin: 0;
            font-size: 14.5pt;
            font-weight: 700;
            color: #1b1f26;
            line-height: 1.2;
        }
        .title-meta {
            flex: 1;
            display: grid;
            grid-template-columns: auto 1fr;
            font-size: 8pt;
        }
        .title-meta-lbl {
            padding: 3px 8px;
            background: #f1f5f9;
            color: #4b5563;
            font-weight: 600;
            border-bottom: 1px solid #e2e8f0;
            border-right: 1px solid #e2e8f0;
            white-space: nowrap;
        }
        .title-meta-val {
            padding: 3px 8px;
            color: #1b1f26;
            font-weight: 500;
            border-bottom: 1px solid #e2e8f0;
        }
        .title-meta-lbl:nth-last-child(2),
        .title-meta-val:last-child { border-bottom: none; }
        .title-standards {
            padding: 3px 12px;
            background: #f8fafc;
            border-top: 1px solid #cbd5e1;
            font-size: 7.4pt;
            color: #4b5563;
            display: flex;
            justify-content: space-between;
            gap: 12px;
        }

        /* Page-1 Executive Summary KPI Strip */
        .kpi-strip {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            border: 1px solid #cbd5e1;
            background: #f8fafc;
            margin-bottom: 12px;
        }
        .kpi-cell {
            padding: 6px 9px;
            border-right: 1px solid #cbd5e1;
        }
        .kpi-cell:last-child { border-right: none; }
        .kpi-label {
            font-size: 7pt;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #4b5563;
            margin-bottom: 2px;
        }
        .kpi-value {
            font-size: 10.5pt;
            font-weight: 700;
            color: #1b1f26;
        }
        .kpi-sub {
            font-size: 7.4pt;
            color: #4b5563;
            margin-top: 1px;
        }
        .kpi-sep { color: #94a3b8; margin: 0 3px; font-weight: 400; }

        /* Compact Clickable Table of Contents */
        .toc-box {
            border: 1px solid #cbd5e1;
            background: #f8fafc;
            padding: 6px 10px;
            margin-bottom: 10px;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .toc-title {
            font-size: 7.4pt;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.6px;
            color: #4b5563;
            margin-bottom: 4px;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 2px;
        }
        .toc-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 2px 16px;
        }
        .toc-link {
            font-size: 8.2pt;
            font-weight: 500;
            color: #1b1f26;
            text-decoration: none;
            padding: 1px 0;
        }
        .toc-link:hover {
            color: #b34d00;
            text-decoration: underline;
        }

        /* Sections & Headings */
        .rep-section { margin-bottom: 12px; }
        h2 {
            margin: 12px 0 6px 0;
            padding: 3px 8px;
            font-size: 10pt;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            color: #1b1f26;
            background: #eef1f5;
            border-left: 3px solid #e87000;
            border-bottom: 1px solid #cbd5e1;
            break-after: avoid;
            page-break-after: avoid;
        }
        .rep-section:first-of-type h2 { margin-top: 4px; }
        h3.sub-heading {
            margin: 8px 0 4px 0;
            font-size: 8.8pt;
            font-weight: 700;
            color: #334155;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 2px;
            break-after: avoid;
            page-break-after: avoid;
        }

        /* 2-Column Compact Key-Value Grid */
        .kv-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            border-top: 1px solid #cbd5e1;
            border-left: 1px solid #cbd5e1;
            margin-bottom: 6px;
        }
        .kv-item {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 8px;
            padding: 3px 7px;
            border-right: 1px solid #cbd5e1;
            border-bottom: 1px solid #cbd5e1;
            font-size: 8.3pt;
        }
        .kv-label { color: #4b5563; font-weight: 500; }
        .kv-val { color: #1b1f26; font-weight: 600; text-align: right; }

        /* High-Density Engineering Tables */
        .eng-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 6px;
            font-size: 8.5pt;
            border: 1px solid #cbd5e1;
        }
        .eng-table thead th {
            background: #f1f5f9;
            color: #1b1f26;
            font-weight: 700;
            padding: 4px 6px;
            border-bottom: 1.5px solid #64748b;
            border-right: 1px solid #e2e8f0;
            text-align: left;
            white-space: nowrap;
        }
        .eng-table thead th:last-child,
        .eng-table tbody td:last-child { border-right: none; }
        .eng-table tbody td {
            padding: 2.5px 6px;
            border-bottom: 1px solid #e2e8f0;
            border-right: 1px solid #f1f5f9;
            vertical-align: top;
            color: #1b1f26;
        }
        .eng-table td div,
        .eng-table td span {
            font-size: inherit !important;
            line-height: 1.3 !important;
            margin-top: 0 !important;
        }
        .eng-table tbody tr:nth-child(even) td { background: #f8fafc; }
        .eng-table .col-param { text-align: left; color: #334155; font-weight: 500; }
        .eng-table .col-sym { text-align: center; color: #4b5563; white-space: nowrap; width: 56px; }
        .eng-table .col-num { text-align: right; font-weight: 500; }
        .eng-table .col-unit { text-align: center; color: #4b5563; white-space: nowrap; width: 52px; font-size: 8pt; }
        .eng-table th.col-num { text-align: right; }
        .eng-table th.col-sym, .eng-table th.col-unit { text-align: center; }

        /* Status colors (print-safe) */
        .status-pass { color: #15803d !important; font-weight: 700 !important; }
        .status-fail { color: #b91c1c !important; font-weight: 700 !important; }
        .status-warn { color: #b34d00 !important; font-weight: 600 !important; }
        .muted { color: #64748b; font-style: italic; }

        .badge {
            display: inline-block;
            font-size: 7pt;
            font-weight: 600;
            padding: 1px 5px;
            border: 1px solid #cbd5e1;
            background: #f1f5f9;
            color: #334155;
            border-radius: 2px;
            margin-left: 4px;
        }

        /* Compact Detail Strip */
        .detail-strip {
            border: 1px solid #cbd5e1;
            background: #f8fafc;
            padding: 5px 8px;
            margin-bottom: 5px;
            font-size: 7.8pt;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .detail-strip-title {
            font-weight: 700;
            color: #1b1f26;
            margin-bottom: 2px;
        }
        .detail-strip-items {
            display: flex;
            flex-wrap: wrap;
            gap: 2px 12px;
            color: #334155;
        }
        .detail-strip-sub {
            margin-top: 3px;
            padding-top: 3px;
            border-top: 1px solid #e2e8f0;
        }

        /* Modifications block */
        .mod-mesh-block { margin-bottom: 6px; }
        .mod-mesh-title {
            font-size: 8.3pt;
            font-weight: 700;
            color: #1b1f26;
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            border-bottom: none;
            padding: 4px 7px;
        }
        .mod-plots-wrap { margin: 4px 0 10px 0; }
        .mod-plots-wrap > div {
            display: grid !important;
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 7px !important;
        }
        .mod-plots-wrap > div > div {
            break-inside: avoid;
            page-break-inside: avoid;
            border-radius: 2px !important;
        }
        .mod-plots-wrap svg { width: 100% !important; height: auto !important; max-height: 2.35in; display: block; }

        /* Figure Cards & Grids */
        .report-keep-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 8px; }
        .report-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            margin-top: 5px;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .report-fig-card {
            background: #ffffff;
            border: 1px solid #cbd5e1;
            padding: 6px;
            break-inside: avoid;
            page-break-inside: avoid;
            overflow: hidden;
        }
        .report-fig-card h4 {
            margin: 0 0 4px 0;
            font-size: 8pt;
            font-weight: 700;
            color: #1b1f26;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 2px;
            break-after: avoid;
            page-break-after: avoid;
        }
        .report-fig-card svg { width: 100%; height: auto; max-height: 3.6in; display: block; margin: 0 auto; }
        .report-fig-card.table-card svg { max-height: 5.5in; }
        .report-fig-card.rollout-card svg { max-height: 2.7in; }
        .report-fig-card img { width: 100%; height: auto; max-height: 3.3in; object-fit: contain; display: block; margin: 0 auto; background: #ffffff; }
        .report-fig-card.assembly-card img { max-height: 3.5in; }
        .sliding-card svg { width: 100% !important; height: auto !important; max-height: 2.3in; display: block; }

        .rollout-meta {
            font-size: 7.2pt;
            color: #334155;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            padding: 4px 6px;
            margin-bottom: 4px;
            line-height: 1.3;
        }
        .rollout-meta-row { display: flex; justify-content: space-between; padding: 1px 0; gap: 8px; }
        .rollout-summary-grid {
            display: flex;
            flex-wrap: wrap;
            gap: 2px 10px;
            font-size: 6.9pt;
            color: #475569;
            margin-top: 3px;
            padding-top: 3px;
            border-top: 1px solid #e2e8f0;
        }
        .rep-warn-box {
            margin-top: 3px;
            padding: 3px 5px;
            background: #fef2f2;
            border: 1px solid #fecaca;
            color: #b91c1c;
            font-size: 7pt;
        }

        .insp-report-wrap svg { width: 100% !important; height: auto !important; max-height: 2.6in; }

        @media print {
            .no-print { display: none !important; }
            body { background: #ffffff; padding: 0; margin: 0; }
            .sheet { border: none; box-shadow: none; padding: 0; max-width: 100%; width: 100%; margin: 0; }
        }
    </style>
</head>
<body>
    <div class="rep-toolbar no-print">
        <div class="rep-toolbar-left">
            <label for="prepared-by-input">Prepared By:</label>
            <input type="text" id="prepared-by-input" value="${escHtml(savedPreparedBy)}" placeholder="Engineer Name / Initials" autocomplete="name">
        </div>
        <button class="btn-print" onclick="window.print()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            Print / Save as PDF
        </button>
    </div>

    <div class="sheet">
        <header class="title-block">
            <div class="title-block-top">
                <div class="title-main">
                    <h1>${escHtml(projNameInput || 'Cylindrical Involute Gear Calculation Report')}</h1>
                </div>
                <div class="title-meta">
                    <div class="title-meta-lbl">Prepared By</div>
                    <div class="title-meta-val" id="rep-prepared-by">${escHtml(savedPreparedBy) || '—'}</div>
                    <div class="title-meta-lbl">Date / Time</div>
                    <div class="title-meta-val">${timestampStr}</div>
                    <div class="title-meta-lbl">Unit System</div>
                    <div class="title-meta-val">${isUS ? 'US Customary (in, lbf-ft, hp, ksi)' : 'Metric SI (mm, Nm, kW, MPa)'}</div>
                    <div class="title-meta-lbl">Configuration</div>
                    <div class="title-meta-val">${escHtml(configText)}</div>
                </div>
            </div>
            <div class="title-standards">
                <span><strong>Standards:</strong> ISO 21771:2007 (Geometry) &bull; ISO 6336:2019 (Load Capacity) &bull; ISO 1328-1:2013 (Accuracy)</span>
                <span>Cylindrical Gear Design</span>
            </div>
        </header>

        ${execSummaryHTML}
        ${tocHTML}
        ${sec1HTML}
        ${sec2HTML}
        ${sec3HTML}
        ${sec4HTML}
        ${sec5HTML}
        ${sec6HTML}
        ${sec7HTML}
        ${sec8HTML}
        ${sec9HTML}
        ${sec10HTML}
    </div>

    <script>
        (function() {
            const inp = document.getElementById('prepared-by-input');
            const out = document.getElementById('rep-prepared-by');
            if (inp && out) {
                inp.addEventListener('input', () => {
                    const v = inp.value.trim();
                    out.textContent = v || '—';
                    try { localStorage.setItem('gearReportPreparedBy', v); } catch (e) {}
                });
            }
        })();
    </script>
</body>
</html>`;

    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
        alert('Pop-up blocked! Please allow pop-ups for this page to view the report.');
        return;
    }
    reportWindow.document.write(reportContent);
    reportWindow.document.close();
}
