/**
 * Manufacturing Control Charts (Profile K-Chart & Helix/Lead Control Chart)
 * with CAD-ready ASCII DXF (R12, ~100mm x 100mm) and high-DPI PNG image export.
 *
 * Specifications:
 * - Profile Control Chart (Vertical, single flank, no mirroring):
 *   - Runs from Root Form Diameter (dFf) to Tip Diameter (da), with Active Root Diameter (dNf) marked.
 *   - Primary vertical scaling & labels in Diameter (mm); secondary labels in Roll Angle (deg).
 *   - Smoothly extrapolates Root Relief / Profile Crown past dNf down to dFf.
 *   - Max Material apex at 0 um (relief negative, minimum modification).
 *   - Min Material spaced by Total Profile Tolerance F_alphaT + maximum modification.
 * - Helix Control Chart (Horizontal, single flank, no mirroring):
 *   - Start/End of Measurement at 0% and 100% facewidth; Start/End of Evaluation at 5% and 95%.
 *   - Max Material apex at 0 um (minimum helix modification); Min Material spaced by F_betaT + max modification.
 *   - Bottom note: "Evaluate at the V-Circle: Ø XX.XXX mm".
 */

(function (globalScope) {
    'use strict';

    function diamToRollRad(diam, db) {
        if (!(diam > 0) || !(db > 0) || diam <= db) return 0;
        return Math.sqrt(diam * diam - db * db) / db;
    }

    function diamToRollDeg(diam, db) {
        return diamToRollRad(diam, db) * (180 / Math.PI);
    }

    // =========================================================================
    // 1. PROFILE CONTROL CHART DATA & CURVES (dFf -> da WITH dNf EXTRAPOLATION)
    // =========================================================================
    /**
     * Evaluates profile modification magnitude (>= 0 um) at diameter d,
     * smoothly extrapolating root relief / profile crown from dNf down to dFf.
     */
    function evalProfileModAtDiam(d, params, geom) {
        const db = geom.db;
        const xi = diamToRollRad(d, db);
        const xiTip = diamToRollRad(geom.da, db);
        const xiNf = diamToRollRad(geom.dNf, db);
        const t = params.type || 'none';

        if (t === 'none') return 0;

        if (t === 'tip-root-linear' || t === 'tip-root-parabolic') {
            const isParabolic = (t === 'tip-root-parabolic');
            let e = 0;

            if (params.tipEnabled !== false && params.Ca > 0) {
                const xiCa = diamToRollRad(params.dStartCa, db);
                const spanTip = xiTip - xiCa;
                if (Math.abs(spanTip) > 1e-9) {
                    const uTip = (xi - xiCa) / spanTip;
                    if (uTip > 0) {
                        e += isParabolic ? (params.Ca * uTip * uTip) : (params.Ca * uTip);
                    }
                }
            }

            if (params.rootEnabled !== false && params.Cf > 0) {
                const xiCf = diamToRollRad(params.dStartCf, db);
                const spanRoot = xiNf - xiCf;
                if (Math.abs(spanRoot) > 1e-9) {
                    // Do NOT clamp at 1.0 so relief smoothly extrapolates from dNf to dFf
                    const uRoot = (xi - xiCf) / spanRoot;
                    if (uRoot > 0) {
                        e += isParabolic ? (params.Cf * uRoot * uRoot) : (params.Cf * uRoot);
                    }
                }
            }
            return e;
        }

        if (t === 'crown-roll' || t === 'crown-diam') {
            if (!(params.crown > 0)) return 0;
            const xiApex = diamToRollRad(params.dCrownApex, db);
            // Determine whether xi is on the tip side or root side of apex (handles external & internal)
            const tipDir = xiTip - xiApex;
            const rootDir = xiNf - xiApex;
            const dXi = xi - xiApex;
            if (dXi * tipDir >= 0 && Math.abs(tipDir) > 1e-9) {
                const u = dXi / tipDir;
                return params.crown * u * u;
            } else if (Math.abs(rootDir) > 1e-9) {
                // Smoothly extrapolate parabola past u=1 from dNf to dFf
                const u = dXi / rootDir;
                return params.crown * u * u;
            }
        }
        return 0;
    }

    function computeProfileControlChartData(gearData) {
        const g = gearData;
        const nPts = 121;
        const dBot = g.dFf;
        const dTop = g.da;
        const F_alphaT = Math.max(0.5, Number(g.F_alphaT) || 10.0);
        const deltaC = Math.max(0, Number(g.deltaC) || 0);
        const mp = g.profileMod || { type: 'none' };

        const mpMin = Object.assign({}, mp, {
            Ca: Math.max(0, (mp.Ca || 0) - deltaC),
            Cf: Math.max(0, (mp.Cf || 0) - deltaC),
            crown: Math.max(0, (mp.crown || 0) - deltaC)
        });
        const mpMax = Object.assign({}, mp, {
            Ca: (mp.Ca || 0) + deltaC,
            Cf: (mp.Cf || 0) + deltaC,
            crown: (mp.crown || 0) + deltaC
        });

        const samples = [];
        let minX = -F_alphaT;
        for (let i = 0; i < nPts; i++) {
            const frac = i / (nPts - 1);
            const d = dBot + frac * (dTop - dBot);
            const rollDeg = diamToRollDeg(d, g.db);
            const cNom = evalProfileModAtDiam(d, mp, g);
            const cMin = evalProfileModAtDiam(d, mpMin, g);
            const cMax = evalProfileModAtDiam(d, mpMax, g);

            const xMaxMat = -cMin;
            const xNom = -(0.5 * F_alphaT + cNom);
            const xMinMat = -(F_alphaT + cMax);
            if (xMinMat < minX) minX = xMinMat;

            samples.push({ frac, d, rollDeg, xMaxMat, xNom, xMinMat });
        }

        // Key diameter markers (sorted cleanly by vertical position frac in [0, 1])
        const dSpan = dTop - dBot;
        const fracOfD = (dVal) => Math.abs(dSpan) > 1e-9 ? (dVal - dBot) / dSpan : 0;
        const markers = [
            { name: 'Tip Diameter', abbr: 'da', d: g.da, rollDeg: diamToRollDeg(g.da, g.db), color: '#dc2626', primary: true },
            { name: 'Root Form Diameter', abbr: 'dFf', d: g.dFf, rollDeg: diamToRollDeg(g.dFf, g.db), color: '#9333ea', primary: true }
        ];
        if (Math.abs(g.dNf - g.dFf) > 0.01) {
            markers.push({ name: 'Active Root Diameter', abbr: 'dNf', d: g.dNf, rollDeg: diamToRollDeg(g.dNf, g.db), color: '#0284c7', primary: true });
        }
        const refFrac = fracOfD(g.d);
        if (refFrac > 0.03 && refFrac < 0.97) {
            markers.push({ name: 'Reference Diameter', abbr: 'd', d: g.d, rollDeg: diamToRollDeg(g.d, g.db), color: '#334155', primary: false });
        }
        if ((mp.type === 'tip-root-linear' || mp.type === 'tip-root-parabolic') && mp.tipEnabled !== false && mp.Ca > 0 && mp.dStartCa) {
            const fCa = fracOfD(mp.dStartCa);
            if (fCa > 0.02 && fCa < 0.98) {
                markers.push({ name: 'Tip Relief Start', abbr: 'dCa', d: mp.dStartCa, rollDeg: diamToRollDeg(mp.dStartCa, g.db), color: '#0f766e', primary: false });
            }
        }
        if ((mp.type === 'tip-root-linear' || mp.type === 'tip-root-parabolic') && mp.rootEnabled !== false && mp.Cf > 0 && mp.dStartCf) {
            const fCf = fracOfD(mp.dStartCf);
            if (fCf > 0.02 && fCf < 0.98) {
                markers.push({ name: 'Root Relief Start', abbr: 'dCf', d: mp.dStartCf, rollDeg: diamToRollDeg(mp.dStartCf, g.db), color: '#0f766e', primary: false });
            }
        }
        if ((mp.type === 'crown-roll' || mp.type === 'crown-diam') && mp.crown > 0 && mp.dCrownApex) {
            const fCr = fracOfD(mp.dCrownApex);
            if (fCr > 0.02 && fCr < 0.98) {
                markers.push({ name: 'Crown Apex', abbr: 'dC\u03b1', d: mp.dCrownApex, rollDeg: diamToRollDeg(mp.dCrownApex, g.db), color: '#0f766e', primary: false });
            }
        }
        markers.forEach(m => {
            m.frac = Math.max(0, Math.min(1, fracOfD(m.d)));
            const cNomM = evalProfileModAtDiam(m.d, mp, g);
            const cMinM = evalProfileModAtDiam(m.d, mpMin, g);
            const cMaxM = evalProfileModAtDiam(m.d, mpMax, g);
            m.xMaxMat = -cMinM;
            m.xNom = -(0.5 * F_alphaT + cNomM);
            m.xMinMat = -(F_alphaT + cMaxM);
        });
        markers.sort((a, b) => b.frac - a.frac); // top to bottom

        const topPt = samples[samples.length - 1];
        const botPt = samples[0];
        const nfPt = samples.reduce((best, p) => Math.abs(p.d - g.dNf) < Math.abs(best.d - g.dNf) ? p : best, samples[0]);
        // Apex of Min Material line = highest (least negative) xMinMat point along the profile
        const minMatApexPt = samples.reduce((best, p) => p.xMinMat > best.xMinMat ? p : best, samples[0]);

        return {
            gearData: g,
            F_alphaT,
            deltaC,
            dBot,
            dTop,
            xMinLimit: Math.min(-F_alphaT * 1.15, minX * 1.12),
            xMaxLimit: 0,
            samples,
            markers,
            topPt,
            botPt,
            nfPt,
            minMatApexPt
        };
    }

    // =========================================================================
    // 2. HELIX / LEAD CONTROL CHART DATA & CURVES (0% -> 100%, EVAL 5% -> 95%)
    // =========================================================================
    function evalHelixCurveRaw(u, hm, b) {
        if (!hm || hm.type === 'none') return 0;
        const t = hm.type;
        let e = 0;
        if (t === 'crown' || t === 'crown-slope') {
            e += Math.max(0, Number(hm.crown) || 0) * (2 * u) * (2 * u);
        }
        if (t === 'slope' || t === 'crown-slope') {
            e -= (Number(hm.slope) || 0) * u;
        }
        if (t === 'end-relief') {
            const cEnd = Math.max(0, Number(hm.endRelief) || 0);
            const lEnd = (hm.endLength && hm.endLength > 0) ? Math.min(0.49 * b, Number(hm.endLength)) : (0.15 * b);
            const absY = Math.abs(u * b);
            const startY = 0.5 * b - lEnd;
            if (absY > startY && lEnd > 1e-6) {
                e += cEnd * Math.min(1, (absY - startY) / lEnd);
            }
        }
        return e;
    }

    function computeHelixControlChartData(gearData) {
        const g = gearData;
        const b = Math.max(1, Number(g.b) || 20);
        const F_betaT = Math.max(0.5, Number(g.F_betaT) || 10.0);
        const deltaH = Math.max(0, Number(g.deltaH) || 0);
        const hm = g.helixMod || { type: 'none' };
        const nPts = 121;

        // Option A (Standard K-Chart):
        // Slope/taper angle stays at the nominal angled datum line across Max Material, Design, and Min Material
        // (allowable slope error f_HbetaT is already within F_betaT); +/- deltaH applies to crown / end-relief.
        const hmMin = (hm.type !== 'none' && deltaH > 0) ? {
            type: hm.type,
            crown: Math.max(0, (hm.crown || 0) - deltaH),
            slope: hm.slope || 0,
            endRelief: Math.max(0, (hm.endRelief || 0) - deltaH),
            endLength: hm.endLength || 0
        } : hm;
        const hmMax = (hm.type !== 'none' && deltaH > 0) ? {
            type: hm.type,
            crown: (hm.crown || 0) + deltaH,
            slope: hm.slope || 0,
            endRelief: (hm.endRelief || 0) + deltaH,
            endLength: hm.endLength || 0
        } : hm;

        const rawMin = new Float64Array(nPts);
        const rawNom = new Float64Array(nPts);
        const rawMax = new Float64Array(nPts);
        let minMin = Infinity, minNom = Infinity, minMax = Infinity;
        for (let i = 0; i < nPts; i++) {
            const u = i / (nPts - 1) - 0.5;
            const vMin = evalHelixCurveRaw(u, hmMin, b);
            const vNom = evalHelixCurveRaw(u, hm, b);
            const vMax = evalHelixCurveRaw(u, hmMax, b);
            rawMin[i] = vMin;
            rawNom[i] = vNom;
            rawMax[i] = vMax;
            if (vMin < minMin) minMin = vMin;
            if (vNom < minNom) minNom = vNom;
            if (vMax < minMax) minMax = vMax;
        }

        const evalPointAtPct = (pctVal) => {
            const u = pctVal / 100 - 0.5;
            const minShifted = evalHelixCurveRaw(u, hmMin, b) - minMin;
            const nomShifted = evalHelixCurveRaw(u, hm, b) - minNom;
            const maxShifted = evalHelixCurveRaw(u, hmMax, b) - minMax;
            return {
                pct: pctVal,
                posMm: (pctVal / 100) * b,
                yMaxMat: -minShifted,
                yNom: -(0.5 * F_betaT + nomShifted),
                yMinMat: -(F_betaT + maxShifted)
            };
        };

        const samples = [];
        let minY = -F_betaT;
        for (let i = 0; i < nPts; i++) {
            const pct = (i / (nPts - 1)) * 100;
            const posMm = (i / (nPts - 1)) * b;
            const yMaxMat = -(rawMin[i] - minMin);
            const yNom = -(0.5 * F_betaT + (rawNom[i] - minNom));
            const yMinMat = -(F_betaT + (rawMax[i] - minMax));
            if (yMinMat < minY) minY = yMinMat;

            samples.push({ pct, posMm, yMaxMat, yNom, yMinMat });
        }

        const evalStartPt = evalPointAtPct(5);
        const evalEndPt = evalPointAtPct(95);
        const minMatApexPt = samples.reduce((best, p) => p.yMinMat > best.yMinMat ? p : best, samples[0]);

        // Optional end-relief start positions (l_end from each facewidth end)
        let endReliefStartLeftPt = null;
        let endReliefStartRightPt = null;
        if (hm.type === 'end-relief' && (Number(hm.endRelief) || 0) > 0) {
            const lEnd = (hm.endLength && hm.endLength > 0) ? Math.min(0.49 * b, Number(hm.endLength)) : (0.15 * b);
            const pctLeft = (lEnd / b) * 100;
            if (pctLeft > 1.0 && pctLeft < 49.0) {
                endReliefStartLeftPt = evalPointAtPct(pctLeft);
                endReliefStartRightPt = evalPointAtPct(100 - pctLeft);
            }
        }

        return {
            gearData: g,
            b,
            dV: g.dV || g.d,
            F_betaT,
            deltaH,
            yMinLimit: Math.min(-F_betaT * 1.15, minY * 1.15),
            yMaxLimit: 0,
            samples,
            leftPt: samples[0],
            midPt: samples[Math.floor(nPts / 2)],
            rightPt: samples[nPts - 1],
            evalStartPt,
            evalEndPt,
            endReliefStartLeftPt,
            endReliefStartRightPt,
            minMatApexPt
        };
    }

    // =========================================================================
    // 3. CAD-READY SVG BUILDERS (WHITE DRAWING STYLE, CRISP FOR PNG EXPORT)
    // =========================================================================
    function buildProfileChartSVG(chart) {
        const W = 550, H = 540;
        const pad = { top: 34, right: 245, bottom: 68, left: 66 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;

        const xMin = chart.xMinLimit;
        const xMax = 0;
        const xSpan = Math.max(1e-6, xMax - xMin);
        const sx = (x) => pad.left + ((x - xMin) / xSpan) * pw;
        const sy = (frac) => pad.top + ph - frac * ph;
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const lenUnit = isUS ? 'in' : 'mm';
        const microUnit = isUS ? 'mil' : '\u00b5m';
        const fmtLen = (v, decM = 3) => isUS ? (v / 25.4).toFixed(decM + 1) : v.toFixed(decM);
        const fmtUm = (v) => {
            const val = isUS ? (v / 25.4) : v;
            const eps = isUS ? 0.005 : 0.05;
            return Math.abs(val) < eps ? '0' : val.toFixed(isUS ? 2 : 1);
        };
        const dDec = Math.abs(chart.dTop - chart.dBot) < 4 ? 2 : 1;

        let gridSvg = '';
        for (let i = 0; i <= 4; i++) {
            const xv = xMin + (i / 4) * xSpan;
            const xx = sx(xv);
            gridSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${xx.toFixed(1)}" y="${(pad.top + ph + 28).toFixed(1)}" text-anchor="middle" font-size="8.6" fill="#64748b">${fmtUm(xv)}</text>`;
        }
        for (let i = 0; i <= 8; i++) {
            const frac = i / 8;
            const yy = sy(frac);
            const dVal = chart.dBot + frac * (chart.dTop - chart.dBot);
            gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${(pad.left - 7).toFixed(1)}" y="${(yy + 3.0).toFixed(1)}" text-anchor="end" font-size="8.6" fill="#64748b">${fmtLen(dVal, dDec)}</text>`;
        }

        // Diagonal hatch lines between Max Material and Min Material
        let hatchSvg = '';
        const nHatch = 28;
        for (let i = 1; i < nHatch; i++) {
            const idx1 = Math.round((i / nHatch) * (chart.samples.length - 1));
            const idx2 = Math.min(chart.samples.length - 1, idx1 + 4);
            const p1 = chart.samples[idx1];
            const p2 = chart.samples[idx2];
            hatchSvg += `<line x1="${sx(p1.xMinMat).toFixed(1)}" y1="${sy(p1.frac).toFixed(1)}" x2="${sx(p2.xMaxMat).toFixed(1)}" y2="${sy(p2.frac).toFixed(1)}" stroke="#94a3b8" stroke-width="0.9"/>`;
        }

        const pathOf = (key) => chart.samples.map((p, idx) =>
            `${idx === 0 ? 'M' : 'L'}${sx(p[key]).toFixed(1)},${sy(p.frac).toFixed(1)}`
        ).join(' ');

        // Key diameter horizontal lines & right-hand labels
        let markerSvg = '';
        let lastLabelY = -999;
        chart.markers.forEach(mk => {
            const yy = sy(mk.frac);
            let labelY = yy;
            if (labelY - lastLabelY < 16) labelY = lastLabelY + 16;
            lastLabelY = labelY;
            const dash = mk.primary ? 'none' : '4,3';
            markerSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw + 6}" y2="${yy.toFixed(1)}" stroke="${mk.color}" stroke-width="${mk.primary ? 1.1 : 0.9}" stroke-dasharray="${dash}" opacity="0.8"/>`;
            if (Math.abs(labelY - yy) > 2) {
                markerSvg += `<line x1="${pad.left + pw + 6}" y1="${yy.toFixed(1)}" x2="${pad.left + pw + 12}" y2="${labelY.toFixed(1)}" stroke="${mk.color}" stroke-width="0.7" opacity="0.7"/>`;
            }
            markerSvg += `<text x="${pad.left + pw + 14}" y="${(labelY + 3.5).toFixed(1)}" font-size="10.2" font-weight="${mk.primary ? 600 : 500}" fill="${mk.color}">${mk.name}, ${mk.abbr} = ${fmtLen(mk.d, 3)} ${lenUnit} (${mk.rollDeg.toFixed(1)}\u00b0)</text>`;
        });

        // Intersection witness lines for Min Material Apex, Active Root Diameter (dNf), and Design Profile at each key diameter
        let intersectSvg = '';
        const apexPt = chart.minMatApexPt;
        if (apexPt) {
            const ax = sx(apexPt.xMinMat);
            const ay = sy(apexPt.frac);
            intersectSvg += `<line x1="${ax.toFixed(1)}" y1="${pad.top}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#b91c1c" stroke-width="1.0" stroke-dasharray="3,2"/>`;
            intersectSvg += `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.6" fill="#b91c1c"/>`;
        }
        const nfPt = chart.nfPt;
        const showNfIntersect = nfPt && Math.abs(chart.gearData.dNf - chart.gearData.dFf) > 0.01;
        if (showNfIntersect) {
            const ny = sy(nfPt.frac);
            [nfPt.xMaxMat, nfPt.xMinMat].forEach(xv => {
                const nx = sx(xv);
                intersectSvg += `<line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${pad.top + ph}" stroke="#0284c7" stroke-width="1.0" stroke-dasharray="3,2"/>`;
                intersectSvg += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="2.6" fill="#0284c7"/>`;
            });
        }

        // Dashed intersection lines & relief callouts on the design (nominal) profile at each diameter of interest
        const placedDesignLabels = [];
        chart.markers.forEach(mk => {
            const nx = sx(mk.xNom);
            const ny = sy(mk.frac);
            intersectSvg += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="2.6" fill="#2563eb"/>`;
            if (mk.frac > 0.01 && mk.frac < 0.99) {
                const yTarget = mk.frac >= 0.5 ? pad.top : (pad.top + ph);
                intersectSvg += `<line x1="${nx.toFixed(1)}" y1="${ny.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${yTarget.toFixed(1)}" stroke="#2563eb" stroke-width="0.95" stroke-dasharray="3,2" opacity="0.75"/>`;
                const lx = nx + 5;
                const ly = ny - 3.5;
                if (!placedDesignLabels.some(p => Math.abs(p.y - ly) < 12 && Math.abs(p.x - lx) < 28)) {
                    placedDesignLabels.push({ x: lx, y: ly });
                    intersectSvg += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="start" font-size="8.8" font-weight="600" fill="#1d4ed8" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${fmtUm(mk.xNom)}</text>`;
                }
            }
        });

        // Top & bottom numeric callouts (including Min Material apex at top & dNf intersections at bottom)
        const drawCallouts = (items, yPos, anchorAbove) => {
            const kept = [];
            items.forEach(it => {
                if (!kept.some(k => Math.abs(k.x - it.x) < 18)) kept.push(it);
            });
            return kept.map(it => {
                const txt = fmtUm(it.val);
                const ty = anchorAbove ? (yPos - 7) : (yPos + 13);
                return `<text x="${it.x.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="9.3" font-weight="600" fill="${it.col}">${txt}</text>`;
            }).join('');
        };

        const topCallouts = [
            { val: 0, x: sx(0), col: '#334155' },
            { val: chart.topPt.xMaxMat, x: sx(chart.topPt.xMaxMat), col: '#b91c1c' },
            { val: chart.topPt.xNom, x: sx(chart.topPt.xNom), col: '#2563eb' },
            { val: chart.topPt.xMinMat, x: sx(chart.topPt.xMinMat), col: '#b91c1c' }
        ];
        if (apexPt) topCallouts.push({ val: apexPt.xMinMat, x: sx(apexPt.xMinMat), col: '#991b1b' });

        const botCallouts = [
            { val: 0, x: sx(0), col: '#334155' },
            { val: chart.botPt.xMaxMat, x: sx(chart.botPt.xMaxMat), col: '#b91c1c' },
            { val: chart.botPt.xNom, x: sx(chart.botPt.xNom), col: '#2563eb' },
            { val: chart.botPt.xMinMat, x: sx(chart.botPt.xMinMat), col: '#b91c1c' }
        ];
        if (showNfIntersect) {
            botCallouts.push({ val: nfPt.xMaxMat, x: sx(nfPt.xMaxMat), col: '#0284c7' });
            botCallouts.push({ val: nfPt.xNom, x: sx(nfPt.xNom), col: '#2563eb' });
            botCallouts.push({ val: nfPt.xMinMat, x: sx(nfPt.xMinMat), col: '#0284c7' });
        }

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
                ${gridSvg}
                ${hatchSvg}
                ${markerSvg}
                <path d="${pathOf('xNom')}" fill="none" stroke="#2563eb" stroke-width="1.6"/>
                <path d="${pathOf('xMaxMat')}" fill="none" stroke="#b91c1c" stroke-width="2.0"/>
                <path d="${pathOf('xMinMat')}" fill="none" stroke="#b91c1c" stroke-width="2.0"/>
                ${intersectSvg}
                ${drawCallouts(topCallouts, pad.top, true)}
                ${drawCallouts(botCallouts, pad.top + ph, false)}
                <text x="${pad.left + pw / 2}" y="${H - 10}" text-anchor="middle" font-size="10.3" font-weight="600" fill="#0f172a">Profile Deviation / Relief (${microUnit}) [Max Material = 0]</text>
                <text x="15" y="${pad.top + ph / 2}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#0f172a" transform="rotate(-90 15 ${pad.top + ph / 2})">Diameter (${lenUnit})</text>
                <line x1="${pad.left + pw + 14}" y1="${H - 29}" x2="${pad.left + pw + 32}" y2="${H - 29}" stroke="#2563eb" stroke-width="2.0"/>
                <text x="${pad.left + pw + 37}" y="${H - 25.5}" font-size="9.4" font-weight="600" fill="#1d4ed8">Design Profile</text>
                <line x1="${pad.left + pw + 14}" y1="${H - 14}" x2="${pad.left + pw + 32}" y2="${H - 14}" stroke="#b91c1c" stroke-width="2.0"/>
                <text x="${pad.left + pw + 37}" y="${H - 10.5}" font-size="9.4" font-weight="600" fill="#991b1b">Max / Min Material</text>
            </svg>
        `;
    }

    function buildHelixChartSVG(chart) {
        const W = 605, H = 382;
        const pad = { top: 62, right: 56, bottom: 84, left: 96 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;

        const yMin = chart.yMinLimit;
        const yMax = 0;
        const ySpan = Math.max(1e-6, yMax - yMin);
        const sx = (pct) => pad.left + (pct / 100) * pw;
        const sy = (val) => pad.top + ((yMax - val) / ySpan) * ph;
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const lenUnit = isUS ? 'in' : 'mm';
        const microUnit = isUS ? 'mil' : '\u00b5m';
        const fmtLen = (v, decM = 3) => isUS ? (v / 25.4).toFixed(decM + 1) : v.toFixed(decM);
        const fmtUm = (v) => {
            const val = isUS ? (v / 25.4) : v;
            const eps = isUS ? 0.005 : 0.05;
            return Math.abs(val) < eps ? '0' : val.toFixed(isUS ? 2 : 1);
        };

        let gridSvg = '';
        for (let i = 0; i <= 4; i++) {
            const yv = yMax - (i / 4) * ySpan;
            const yy = sy(yv);
            gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${(pad.left - 44).toFixed(1)}" y="${(yy + 3.2).toFixed(1)}" text-anchor="end" font-size="8.6" fill="#64748b">${fmtUm(yv)}</text>`;
        }
        [0, 25, 50, 75, 100].forEach(pct => {
            const xx = sx(pct);
            gridSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="#e2e8f0" stroke-width="1"/>`;
        });

        let hatchSvg = '';
        const nHatch = 30;
        for (let i = 1; i < nHatch; i++) {
            const idx1 = Math.round((i / nHatch) * (chart.samples.length - 1));
            const idx2 = Math.min(chart.samples.length - 1, idx1 + 4);
            const p1 = chart.samples[idx1];
            const p2 = chart.samples[idx2];
            hatchSvg += `<line x1="${sx(p1.pct).toFixed(1)}" y1="${sy(p1.yMinMat).toFixed(1)}" x2="${sx(p2.pct).toFixed(1)}" y2="${sy(p2.yMaxMat).toFixed(1)}" stroke="#94a3b8" stroke-width="0.9"/>`;
        }

        const pathOf = (key) => chart.samples.map((p, idx) =>
            `${idx === 0 ? 'M' : 'L'}${sx(p.pct).toFixed(1)},${sy(p[key]).toFixed(1)}`
        ).join(' ');

        const b = chart.b;
        const x0 = sx(0), x5 = sx(5), x25 = sx(25), x50 = sx(50), x75 = sx(75), x95 = sx(95), x100 = sx(100);
        let evalLines = `
            <line x1="${x5.toFixed(1)}" y1="${pad.top}" x2="${x5.toFixed(1)}" y2="${pad.top + ph}" stroke="#0284c7" stroke-width="1.3" stroke-dasharray="5,3"/>
            <line x1="${x95.toFixed(1)}" y1="${pad.top}" x2="${x95.toFixed(1)}" y2="${pad.top + ph}" stroke="#0284c7" stroke-width="1.3" stroke-dasharray="5,3"/>
            <line x1="${x50.toFixed(1)}" y1="${pad.top}" x2="${x50.toFixed(1)}" y2="${pad.top + ph}" stroke="#94a3b8" stroke-width="1.0" stroke-dasharray="3,3"/>
            <text x="${x0.toFixed(1)}" y="${pad.top + ph + 14}" text-anchor="start" font-size="8.8" font-weight="600" fill="#334155">${fmtLen(0, 2)} ${lenUnit} (0%)</text>
            <text x="${x0.toFixed(1)}" y="${pad.top + ph + 25}" text-anchor="start" font-size="8.2" fill="#64748b">Start Meas.</text>
            <text x="${x25.toFixed(1)}" y="${pad.top + ph + 14}" text-anchor="middle" font-size="8.4" fill="#64748b">${fmtLen(0.25 * b, 2)} ${lenUnit} (25%)</text>
            <text x="${x50.toFixed(1)}" y="${pad.top + ph + 14}" text-anchor="middle" font-size="8.8" fill="#475569">${fmtLen(0.5 * b, 2)} ${lenUnit} (50%)</text>
            <text x="${x75.toFixed(1)}" y="${pad.top + ph + 14}" text-anchor="middle" font-size="8.4" fill="#64748b">${fmtLen(0.75 * b, 2)} ${lenUnit} (75%)</text>
            <text x="${x100.toFixed(1)}" y="${pad.top + ph + 14}" text-anchor="end" font-size="8.8" font-weight="600" fill="#334155">${fmtLen(b, 2)} ${lenUnit} (100%)</text>
            <text x="${x100.toFixed(1)}" y="${pad.top + ph + 25}" text-anchor="end" font-size="8.2" fill="#64748b">End Meas.</text>
            <line x1="${x5.toFixed(1)}" y1="${pad.top}" x2="${x5.toFixed(1)}" y2="${(pad.top - 20).toFixed(1)}" stroke="#0284c7" stroke-width="1.0"/>
            <line x1="${x95.toFixed(1)}" y1="${pad.top}" x2="${x95.toFixed(1)}" y2="${(pad.top - 20).toFixed(1)}" stroke="#0284c7" stroke-width="1.0"/>
            <text x="${x5.toFixed(1)}" y="${(pad.top - 24).toFixed(1)}" text-anchor="start" font-size="8.8" font-weight="600" fill="#0284c7">Start Eval: ${fmtLen(0.05 * b, 2)} ${lenUnit} (5%)</text>
            <text x="${x95.toFixed(1)}" y="${(pad.top - 24).toFixed(1)}" text-anchor="end" font-size="8.8" font-weight="600" fill="#0284c7">End Eval: ${fmtLen(0.95 * b, 2)} ${lenUnit} (95%)</text>
        `;

        // Optional vertical markers & lower-tier top position labels for End-Relief start positions
        [chart.endReliefStartLeftPt, chart.endReliefStartRightPt].forEach((pt, idx) => {
            if (!pt) return;
            const xe = sx(pt.pct);
            const anchor = idx === 0 ? 'start' : 'end';
            evalLines += `<line x1="${xe.toFixed(1)}" y1="${(pad.top - 4).toFixed(1)}" x2="${xe.toFixed(1)}" y2="${pad.top + ph}" stroke="#0f766e" stroke-width="1.1" stroke-dasharray="4,3" opacity="0.85"/>`;
            evalLines += `<text x="${xe.toFixed(1)}" y="${(pad.top - 7).toFixed(1)}" text-anchor="${anchor}" font-size="8.5" font-weight="600" fill="#0f766e">Relief Start: ${fmtLen(pt.posMm, 2)} ${lenUnit} (${pt.pct.toFixed(1)}%)</text>`;
        });

        // Symmetric horizontal intersection witness lines & explicit callouts
        let intersectSvg = '';
        const drawInlineStack = (items, xTxt, anchor) => {
            const sorted = items.slice().sort((a, b) => a.yy - b.yy);
            const placed = [];
            sorted.forEach(it => {
                let yDraw = it.yy + 3.2;
                if (placed.length > 0 && yDraw - placed[placed.length - 1].yDraw < 11.5) {
                    yDraw = placed[placed.length - 1].yDraw + 11.5;
                }
                placed.push({ yDraw, val: it.val, col: it.col });
            });
            return placed.map(it =>
                `<text x="${xTxt.toFixed(1)}" y="${it.yDraw.toFixed(1)}" text-anchor="${anchor}" font-size="9.0" font-weight="600" fill="${it.col}" paint-order="stroke" stroke="#ffffff" stroke-width="3.2" stroke-linejoin="round">${fmtUm(it.val)}</text>`
            ).join('');
        };

        const p5 = chart.evalStartPt;
        const p95 = chart.evalEndPt;
        const pMid = chart.midPt;
        const pApex = chart.minMatApexPt;

        // 5% (Start Eval): witness lines to left border + explicit inline labels at x5 + 5
        if (p5) {
            const items5 = [
                { val: p5.yMaxMat, yy: sy(p5.yMaxMat), col: '#0284c7' },
                { val: p5.yNom, yy: sy(p5.yNom), col: '#2563eb' },
                { val: p5.yMinMat, yy: sy(p5.yMinMat), col: '#0284c7' }
            ];
            items5.forEach(it => {
                intersectSvg += `<line x1="${pad.left}" y1="${it.yy.toFixed(1)}" x2="${x5.toFixed(1)}" y2="${it.yy.toFixed(1)}" stroke="${it.col}" stroke-width="1.0" stroke-dasharray="3,2"/>`;
                intersectSvg += `<circle cx="${x5.toFixed(1)}" cy="${it.yy.toFixed(1)}" r="2.5" fill="${it.col}"/>`;
            });
            intersectSvg += drawInlineStack(items5, x5 + 5, 'start');
        }

        // 95% (End Eval): witness lines to right border + explicit inline labels at x95 - 5 (symmetric with 5%)
        if (p95) {
            const items95 = [
                { val: p95.yMaxMat, yy: sy(p95.yMaxMat), col: '#0284c7' },
                { val: p95.yNom, yy: sy(p95.yNom), col: '#2563eb' },
                { val: p95.yMinMat, yy: sy(p95.yMinMat), col: '#0284c7' }
            ];
            items95.forEach(it => {
                intersectSvg += `<line x1="${x95.toFixed(1)}" y1="${it.yy.toFixed(1)}" x2="${pad.left + pw}" y2="${it.yy.toFixed(1)}" stroke="${it.col}" stroke-width="1.0" stroke-dasharray="3,2"/>`;
                intersectSvg += `<circle cx="${x95.toFixed(1)}" cy="${it.yy.toFixed(1)}" r="2.5" fill="${it.col}"/>`;
            });
            intersectSvg += drawInlineStack(items95, x95 - 5, 'end');
        }

        // 0% (Start Meas.) & 100% (End Meas.) full edge callouts (Max Material, Design/Nominal, Min Material)
        if (chart.leftPt) {
            const p0 = chart.leftPt;
            const items0 = [
                { val: p0.yMaxMat, yy: sy(p0.yMaxMat), col: '#b91c1c' },
                { val: p0.yNom, yy: sy(p0.yNom), col: '#2563eb' },
                { val: p0.yMinMat, yy: sy(p0.yMinMat), col: '#b91c1c' }
            ];
            items0.forEach(it => {
                intersectSvg += `<line x1="${(x0 - 4).toFixed(1)}" y1="${it.yy.toFixed(1)}" x2="${x0.toFixed(1)}" y2="${it.yy.toFixed(1)}" stroke="${it.col}" stroke-width="1.0"/>`;
                intersectSvg += `<circle cx="${x0.toFixed(1)}" cy="${it.yy.toFixed(1)}" r="2.4" fill="${it.col}"/>`;
            });
            intersectSvg += drawInlineStack(items0, pad.left - 6, 'end');
        }
        if (chart.rightPt) {
            const p100 = chart.rightPt;
            const items100 = [
                { val: p100.yMaxMat, yy: sy(p100.yMaxMat), col: '#b91c1c' },
                { val: p100.yNom, yy: sy(p100.yNom), col: '#2563eb' },
                { val: p100.yMinMat, yy: sy(p100.yMinMat), col: '#b91c1c' }
            ];
            items100.forEach(it => {
                intersectSvg += `<line x1="${x100.toFixed(1)}" y1="${it.yy.toFixed(1)}" x2="${(x100 + 4).toFixed(1)}" y2="${it.yy.toFixed(1)}" stroke="${it.col}" stroke-width="1.0"/>`;
                intersectSvg += `<circle cx="${x100.toFixed(1)}" cy="${it.yy.toFixed(1)}" r="2.4" fill="${it.col}"/>`;
            });
            intersectSvg += drawInlineStack(items100, pad.left + pw + 6, 'start');
        }

        // 50% (Mid-facewidth) design helix intersection
        if (pMid) {
            const my = sy(pMid.yNom);
            intersectSvg += `<line x1="${pad.left}" y1="${my.toFixed(1)}" x2="${x50.toFixed(1)}" y2="${my.toFixed(1)}" stroke="#2563eb" stroke-width="0.95" stroke-dasharray="3,2" opacity="0.75"/>`;
            intersectSvg += `<circle cx="${x50.toFixed(1)}" cy="${my.toFixed(1)}" r="2.6" fill="#2563eb"/>`;
            intersectSvg += `<text x="${(x50 + 5).toFixed(1)}" y="${(my - 4).toFixed(1)}" text-anchor="start" font-size="8.8" font-weight="600" fill="#1d4ed8" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${fmtUm(pMid.yNom)}</text>`;
        }

        // End-Relief Start (left & right) design helix intersections with crisp white-backed badges
        [chart.endReliefStartLeftPt, chart.endReliefStartRightPt].forEach((pt, idx) => {
            if (!pt) return;
            const xe = sx(pt.pct), ye = sy(pt.yNom);
            const labelStr = fmtUm(pt.yNom);
            const bw = Math.max(24, labelStr.length * 5.6 + 8);
            const bh = 13;
            const bx = idx === 0 ? (xe + 4) : (xe - 4 - bw);
            const by = Math.max(pad.top + 3, ye - bh - 5);
            intersectSvg += `<circle cx="${xe.toFixed(1)}" cy="${ye.toFixed(1)}" r="2.8" fill="#0f766e" stroke="#ffffff" stroke-width="1.0"/>`;
            intersectSvg += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh}" rx="2.5" fill="#ffffff" stroke="#0f766e" stroke-width="0.9"/>`;
            intersectSvg += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by + 9.6).toFixed(1)}" text-anchor="middle" font-size="8.6" font-weight="700" fill="#0f766e">${labelStr}</text>`;
        });

        // Min Material Apex witness line + inline callout
        if (pApex) {
            const ax = sx(pApex.pct), ay = sy(pApex.yMinMat);
            intersectSvg += `<line x1="${pad.left}" y1="${ay.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#b91c1c" stroke-width="1.0" stroke-dasharray="3,2"/>`;
            intersectSvg += `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.6" fill="#b91c1c"/>`;
            intersectSvg += `<text x="${(ax + 5).toFixed(1)}" y="${(ay + 11.5).toFixed(1)}" text-anchor="start" font-size="8.8" font-weight="600" fill="#991b1b" paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">${fmtUm(pApex.yMinMat)}</text>`;
        }

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
                ${gridSvg}
                ${hatchSvg}
                ${evalLines}
                <path d="${pathOf('yNom')}" fill="none" stroke="#2563eb" stroke-width="1.6"/>
                <path d="${pathOf('yMaxMat')}" fill="none" stroke="#b91c1c" stroke-width="2.0"/>
                <path d="${pathOf('yMinMat')}" fill="none" stroke="#b91c1c" stroke-width="2.0"/>
                ${intersectSvg}
                <text x="${pad.left + pw / 2}" y="${H - 28}" text-anchor="middle" font-size="10.2" font-weight="600" fill="#334155">Facewidth Position (${lenUnit} / % of b = ${fmtLen(b, 2)} ${lenUnit})</text>
                <text x="${pad.left + pw / 2}" y="${H - 9}" text-anchor="middle" font-size="11.2" font-weight="700" fill="#0f172a">Evaluate at the V-Circle: \u00d8 ${fmtLen(chart.dV, 3)} ${lenUnit}</text>
                <text x="15" y="${pad.top + ph / 2}" text-anchor="middle" font-size="10.2" font-weight="600" fill="#0f172a" transform="rotate(-90 15 ${pad.top + ph / 2})">Helix Deviation (${microUnit})</text>
                <line x1="${(pad.left + pw / 2 - 106).toFixed(1)}" y1="12" x2="${(pad.left + pw / 2 - 88).toFixed(1)}" y2="12" stroke="#2563eb" stroke-width="2.0"/>
                <text x="${(pad.left + pw / 2 - 83).toFixed(1)}" y="15.2" font-size="9.4" font-weight="600" fill="#1d4ed8">Design Helix</text>
                <line x1="${(pad.left + pw / 2 + 8).toFixed(1)}" y1="12" x2="${(pad.left + pw / 2 + 26).toFixed(1)}" y2="12" stroke="#b91c1c" stroke-width="2.0"/>
                <text x="${(pad.left + pw / 2 + 31).toFixed(1)}" y="15.2" font-size="9.4" font-weight="600" fill="#991b1b">Max / Min Material</text>
            </svg>
        `;
    }

    // =========================================================================
    // 4. ASCII DXF (R12) EXPORTER (~100mm x 100mm, SOLIDWORKS-READY)
    // =========================================================================
    function createDxfWriter() {
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const dxfScale = isUS ? (1 / 25.4) : 1;
        const lines = [];
        const add = (code, val) => { lines.push(String(code), String(val)); };

        // Minimal, rock-solid R12 Header + Tables (Layers & Arial Text Style) + Entities
        add(0, 'SECTION'); add(2, 'HEADER');
        add(9, '$INSUNITS'); add(70, isUS ? 1 : 4); // 1 = inches, 4 = millimeters
        add(9, '$TEXTSTYLE'); add(7, 'ARIAL');
        add(0, 'ENDSEC');

        add(0, 'SECTION'); add(2, 'TABLES');
        const layers = [
            ['AXIS', 7],
            ['GRID', 8],
            ['TOL_BOUNDARY', 1],
            ['HATCH', 8],
            ['NOMINAL', 5],
            ['MARKERS', 3],
            ['TEXT', 7]
        ];
        add(0, 'TABLE'); add(2, 'LAYER'); add(70, layers.length);
        layers.forEach(([name, aci]) => {
            add(0, 'LAYER'); add(2, name); add(70, 0); add(62, aci); add(6, 'CONTINUOUS');
        });
        add(0, 'ENDTAB');

        // Text Style table specifying Arial TrueType font (arial.ttf)
        add(0, 'TABLE'); add(2, 'STYLE'); add(70, 1);
        add(0, 'STYLE');
        add(2, 'ARIAL');
        add(70, 0);
        add(40, '0.0');   // Variable height (set per TEXT entity)
        add(41, '1.0');   // Width factor
        add(50, '0.0');   // Oblique angle
        add(71, 0);       // Normal generation
        add(42, '2.0');   // Last height used
        add(3, 'arial.ttf');
        add(4, '');
        add(0, 'ENDTAB');
        add(0, 'ENDSEC');

        add(0, 'SECTION'); add(2, 'ENTITIES');

        const line = (layer, x1, y1, x2, y2) => {
            add(0, 'LINE'); add(8, layer);
            add(10, (x1 * dxfScale).toFixed(5)); add(20, (y1 * dxfScale).toFixed(5)); add(30, '0.0');
            add(11, (x2 * dxfScale).toFixed(5)); add(21, (y2 * dxfScale).toFixed(5)); add(31, '0.0');
        };

        const polyline = (layer, pts) => {
            if (!pts || pts.length < 2) return;
            add(0, 'POLYLINE'); add(8, layer); add(66, 1); add(70, 0);
            pts.forEach(p => {
                add(0, 'VERTEX'); add(8, layer);
                add(10, (p.x * dxfScale).toFixed(5)); add(20, (p.y * dxfScale).toFixed(5)); add(30, '0.0');
            });
            add(0, 'SEQEND');
        };

        const text = (layer, x, y, height, str, rotDeg = 0, hAlign = 0) => {
            // Strip non-ASCII chars gracefully for R12 compatibility
            const safeStr = String(str)
                .replace(/\u00b5/g, 'u')
                .replace(/\u00b0/g, '%%d')
                .replace(/\u00d8/g, '%%c')
                .replace(/\u00b1/g, '%%p')
                .replace(/\u2014/g, '-')
                .replace(/\u03b1/g, 'a')
                .replace(/\u03b2/g, 'b')
                .replace(/\u0394/g, 'd');
            const sxVal = (x * dxfScale).toFixed(5);
            const syVal = (y * dxfScale).toFixed(5);
            add(0, 'TEXT'); add(8, layer);
            add(7, 'ARIAL');
            add(10, sxVal); add(20, syVal); add(30, '0.0');
            add(40, (height * dxfScale).toFixed(4));
            add(1, safeStr);
            if (rotDeg !== 0) { add(50, rotDeg.toFixed(1)); }
            if (hAlign !== 0) {
                add(72, hAlign); // 1 = center, 2 = right
                add(11, sxVal); add(21, syVal); add(31, '0.0');
            }
        };

        const finish = () => {
            add(0, 'ENDSEC');
            add(0, 'EOF');
            return lines.join('\n');
        };

        return { line, polyline, text, finish };
    }

    function buildProfileChartDXF(chart) {
        const dxf = createDxfWriter();
        // ~100 mm wide x 100 mm tall CAD drawing block (no title or tolerance header)
        const boxX = 16, boxY = 14, boxW = 40, boxH = 78;
        const xMin = chart.xMinLimit, xMax = 0;
        const xSpan = Math.max(1e-6, xMax - xMin);
        const sx = (x) => boxX + ((x - xMin) / xSpan) * boxW;
        const sy = (frac) => boxY + frac * boxH;
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const lenUnit = isUS ? 'in' : 'mm';
        const microUnit = isUS ? 'mil' : '\u00b5m';
        const fmtLen = (v, decM = 3) => isUS ? (v / 25.4).toFixed(decM + 1) : v.toFixed(decM);
        const fmtUm = (v) => {
            const val = isUS ? (v / 25.4) : v;
            const eps = isUS ? 0.005 : 0.05;
            return Math.abs(val) < eps ? '0' : val.toFixed(isUS ? 2 : 1);
        };
        const dDec = Math.abs(chart.dTop - chart.dBot) < 4 ? 2 : 1;

        // Border & grid with scale numbers
        dxf.line('AXIS', boxX, boxY, boxX + boxW, boxY);
        dxf.line('AXIS', boxX + boxW, boxY, boxX + boxW, boxY + boxH);
        dxf.line('AXIS', boxX + boxW, boxY + boxH, boxX, boxY + boxH);
        dxf.line('AXIS', boxX, boxY + boxH, boxX, boxY);

        for (let i = 0; i <= 4; i++) {
            const xv = xMin + (i / 4) * xSpan;
            const gx = sx(xv);
            if (i > 0 && i < 4) dxf.line('GRID', gx, boxY, gx, boxY + boxH);
            dxf.text('TEXT', gx, boxY - 6.6, 1.5, fmtUm(xv), 0, 1);
        }
        for (let i = 0; i <= 8; i++) {
            const frac = i / 8;
            const gy = sy(frac);
            const dVal = chart.dBot + frac * (chart.dTop - chart.dBot);
            if (i > 0 && i < 8) dxf.line('GRID', boxX, gy, boxX + boxW, gy);
            dxf.text('TEXT', boxX - 1.6, gy - 0.7, 1.5, fmtLen(dVal, dDec), 0, 2);
        }

        // Curves
        dxf.polyline('TOL_BOUNDARY', chart.samples.map(p => ({ x: sx(p.xMaxMat), y: sy(p.frac) })));
        dxf.polyline('TOL_BOUNDARY', chart.samples.map(p => ({ x: sx(p.xMinMat), y: sy(p.frac) })));
        dxf.polyline('NOMINAL', chart.samples.map(p => ({ x: sx(p.xNom), y: sy(p.frac) })));

        // Hatch lines
        const nHatch = 26;
        for (let i = 1; i < nHatch; i++) {
            const idx1 = Math.round((i / nHatch) * (chart.samples.length - 1));
            const idx2 = Math.min(chart.samples.length - 1, idx1 + 4);
            const p1 = chart.samples[idx1];
            const p2 = chart.samples[idx2];
            dxf.line('HATCH', sx(p1.xMinMat), sy(p1.frac), sx(p2.xMaxMat), sy(p2.frac));
        }

        // Intersection witness lines (Min Material Apex, Active Root dNf, and Design Profile at each key diameter)
        const apexPt = chart.minMatApexPt;
        if (apexPt) {
            dxf.line('MARKERS', sx(apexPt.xMinMat), sy(apexPt.frac), sx(apexPt.xMinMat), boxY + boxH);
        }
        const nfPt = chart.nfPt;
        const showNf = nfPt && Math.abs(chart.gearData.dNf - chart.gearData.dFf) > 0.01;
        if (showNf) {
            dxf.line('MARKERS', sx(nfPt.xMaxMat), boxY, sx(nfPt.xMaxMat), sy(nfPt.frac));
            dxf.line('MARKERS', sx(nfPt.xMinMat), boxY, sx(nfPt.xMinMat), sy(nfPt.frac));
        }

        const placedNomTxt = [];
        chart.markers.forEach(mk => {
            if (mk.frac > 0.01 && mk.frac < 0.99) {
                const nx = sx(mk.xNom);
                const ny = sy(mk.frac);
                const yTarget = mk.frac >= 0.5 ? (boxY + boxH) : boxY;
                dxf.line('MARKERS', nx, ny, nx, yTarget);
                if (!placedNomTxt.some(p => Math.abs(p.y - ny) < 2.6 && Math.abs(p.x - nx) < 6.0)) {
                    placedNomTxt.push({ x: nx, y: ny });
                    dxf.text('TEXT', nx + 0.9, ny + 0.6, 1.5, fmtUm(mk.xNom));
                }
            }
        });

        // Diameter + Roll Angle markers (right side)
        let lastY = 999;
        chart.markers.forEach(mk => {
            const yy = sy(mk.frac);
            let ly = yy;
            if (lastY - ly < 3.5) ly = lastY - 3.5;
            lastY = ly;
            dxf.line('MARKERS', boxX, yy, boxX + boxW + 2.0, yy);
            dxf.text('TEXT', boxX + boxW + 3.0, ly - 0.8, 1.8, `${mk.name}, ${mk.abbr}=${fmtLen(mk.d, 3)} ${lenUnit} (${mk.rollDeg.toFixed(1)}\u00b0)`);
        });

        // Top & bottom deviation callouts
        const addCallouts = (pts, yTxt) => {
            const kept = [];
            pts.forEach(it => { if (!kept.some(k => Math.abs(k.x - it.x) < 4.5)) kept.push(it); });
            kept.forEach(it => {
                dxf.text('TEXT', it.x, yTxt, 1.7, fmtUm(it.val), 0, 1);
            });
        };
        const topPts = [
            { val: 0, x: sx(0) },
            { val: chart.topPt.xMaxMat, x: sx(chart.topPt.xMaxMat) },
            { val: chart.topPt.xNom, x: sx(chart.topPt.xNom) },
            { val: chart.topPt.xMinMat, x: sx(chart.topPt.xMinMat) }
        ];
        if (apexPt) topPts.push({ val: apexPt.xMinMat, x: sx(apexPt.xMinMat) });
        addCallouts(topPts, boxY + boxH + 1.8);

        const botPts = [
            { val: 0, x: sx(0) },
            { val: chart.botPt.xMaxMat, x: sx(chart.botPt.xMaxMat) },
            { val: chart.botPt.xNom, x: sx(chart.botPt.xNom) },
            { val: chart.botPt.xMinMat, x: sx(chart.botPt.xMinMat) }
        ];
        if (showNf) {
            botPts.push({ val: nfPt.xMaxMat, x: sx(nfPt.xMaxMat) });
            botPts.push({ val: nfPt.xNom, x: sx(nfPt.xNom) });
            botPts.push({ val: nfPt.xMinMat, x: sx(nfPt.xMinMat) });
        }
        addCallouts(botPts, boxY - 3.2);

        dxf.text('TEXT', boxX + boxW / 2, 2.5, 2.0, `Profile Deviation / Relief (${isUS ? 'mil' : 'um'}) [Max Mat = 0]`, 0, 1);
        dxf.text('TEXT', 4.0, boxY + boxH / 2, 2.0, `Diameter (${lenUnit})`, 90, 1);

        // Compact legend (bottom-right open area below diameter labels)
        dxf.line('NOMINAL', boxX + boxW + 3.0, 7.2, boxX + boxW + 7.5, 7.2);
        dxf.text('TEXT', boxX + boxW + 8.5, 6.4, 1.7, 'Design Profile');
        dxf.line('TOL_BOUNDARY', boxX + boxW + 3.0, 3.6, boxX + boxW + 7.5, 3.6);
        dxf.text('TEXT', boxX + boxW + 8.5, 2.8, 1.7, 'Max / Min Material');

        return dxf.finish();
    }

    function buildHelixChartDXF(chart) {
        const dxf = createDxfWriter();
        // ~100 mm wide x 82 mm tall CAD drawing block (no title or tolerance header)
        const boxX = 22, boxY = 22, boxW = 66, boxH = 52;
        const yMin = chart.yMinLimit, yMax = 0;
        const ySpan = Math.max(1e-6, yMax - yMin);
        const sx = (pct) => boxX + (pct / 100) * boxW;
        const sy = (val) => boxY + ((val - yMin) / ySpan) * boxH;
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const lenUnit = isUS ? 'in' : 'mm';
        const microUnit = isUS ? 'mil' : '\u00b5m';
        const fmtLen = (v, decM = 3) => isUS ? (v / 25.4).toFixed(decM + 1) : v.toFixed(decM);
        const fmtUm = (v) => {
            const val = isUS ? (v / 25.4) : v;
            const eps = isUS ? 0.005 : 0.05;
            return Math.abs(val) < eps ? '0' : val.toFixed(isUS ? 2 : 1);
        };

        const b = chart.b;

        // Border & grid with scale numbers (left column separated from 0% edge callouts)
        dxf.line('AXIS', boxX, boxY, boxX + boxW, boxY);
        dxf.line('AXIS', boxX + boxW, boxY, boxX + boxW, boxY + boxH);
        dxf.line('AXIS', boxX + boxW, boxY + boxH, boxX, boxY + boxH);
        dxf.line('AXIS', boxX, boxY + boxH, boxX, boxY);

        for (let i = 0; i <= 4; i++) {
            const yv = yMin + (i / 4) * ySpan;
            const gy = sy(yv);
            if (i > 0 && i < 4) dxf.line('GRID', boxX, gy, boxX + boxW, gy);
            dxf.text('TEXT', boxX - 9.5, gy - 0.7, 1.5, fmtUm(yv), 0, 2);
        }
        [25, 50, 75].forEach(pct => {
            dxf.line('GRID', sx(pct), boxY, sx(pct), boxY + boxH);
        });

        // Evaluation lines (5%, 95%) and optional End-Relief start lines
        dxf.line('MARKERS', sx(5), boxY, sx(5), boxY + boxH);
        dxf.line('MARKERS', sx(95), boxY, sx(95), boxY + boxH);
        [chart.endReliefStartLeftPt, chart.endReliefStartRightPt].forEach(pt => {
            if (pt) dxf.line('MARKERS', sx(pt.pct), boxY, sx(pt.pct), boxY + boxH);
        });

        // Symmetric horizontal intersection witness lines & callouts
        const addStack = (items, xTxt, hAlign) => {
            const sorted = items.slice().sort((a, b) => b.yy - a.yy); // top to bottom in DXF y-up
            const placed = [];
            sorted.forEach(it => {
                let yDraw = it.yy - 0.7;
                if (placed.length > 0 && placed[placed.length - 1].yDraw - yDraw < 2.6) {
                    yDraw = placed[placed.length - 1].yDraw - 2.6;
                }
                placed.push({ yDraw, val: it.val });
            });
            placed.forEach(it => dxf.text('TEXT', xTxt, it.yDraw, 1.5, fmtUm(it.val), 0, hAlign));
        };

        if (chart.evalStartPt) {
            const p5 = chart.evalStartPt;
            const items5 = [
                { val: p5.yMaxMat, yy: sy(p5.yMaxMat) },
                { val: p5.yNom, yy: sy(p5.yNom) },
                { val: p5.yMinMat, yy: sy(p5.yMinMat) }
            ];
            items5.forEach(it => dxf.line('MARKERS', boxX, it.yy, sx(5), it.yy));
            addStack(items5, sx(5) + 1.0, 0);
        }
        if (chart.evalEndPt) {
            const p95 = chart.evalEndPt;
            const items95 = [
                { val: p95.yMaxMat, yy: sy(p95.yMaxMat) },
                { val: p95.yNom, yy: sy(p95.yNom) },
                { val: p95.yMinMat, yy: sy(p95.yMinMat) }
            ];
            items95.forEach(it => dxf.line('MARKERS', sx(95), it.yy, boxX + boxW, it.yy));
            addStack(items95, sx(95) - 1.0, 2);
        }
        if (chart.midPt) {
            const my = sy(chart.midPt.yNom);
            dxf.line('MARKERS', boxX, my, sx(50), my);
            dxf.text('TEXT', sx(50) + 1.0, my + 0.6, 1.5, fmtUm(chart.midPt.yNom));
        }
        [chart.endReliefStartLeftPt, chart.endReliefStartRightPt].forEach((pt, idx) => {
            if (!pt) return;
            const xe = sx(pt.pct), ye = sy(pt.yNom);
            dxf.text('TEXT', idx === 0 ? (xe + 0.8) : (xe - 0.8), ye + 0.6, 1.4, fmtUm(pt.yNom), 0, idx === 0 ? 0 : 2);
        });

        // 0% (Start Meas.) & 100% (End Meas.) full edge callouts (Max Material, Design/Nominal, Min Material)
        if (chart.leftPt) {
            const p0 = chart.leftPt;
            const items0 = [
                { val: p0.yMaxMat, yy: sy(p0.yMaxMat) },
                { val: p0.yNom, yy: sy(p0.yNom) },
                { val: p0.yMinMat, yy: sy(p0.yMinMat) }
            ];
            items0.forEach(it => dxf.line('MARKERS', boxX - 1.0, it.yy, boxX, it.yy));
            addStack(items0, boxX - 1.4, 2);
        }
        if (chart.rightPt) {
            const p100 = chart.rightPt;
            const items100 = [
                { val: p100.yMaxMat, yy: sy(p100.yMaxMat) },
                { val: p100.yNom, yy: sy(p100.yNom) },
                { val: p100.yMinMat, yy: sy(p100.yMinMat) }
            ];
            items100.forEach(it => dxf.line('MARKERS', boxX + boxW, it.yy, boxX + boxW + 1.0, it.yy));
            addStack(items100, boxX + boxW + 1.4, 0);
        }
        if (chart.minMatApexPt) {
            const ay = sy(chart.minMatApexPt.yMinMat);
            dxf.line('MARKERS', boxX, ay, sx(chart.minMatApexPt.pct), ay);
            dxf.text('TEXT', sx(chart.minMatApexPt.pct) + 1.0, ay - 2.2, 1.5, fmtUm(chart.minMatApexPt.yMinMat));
        }

        // Curves
        dxf.polyline('TOL_BOUNDARY', chart.samples.map(p => ({ x: sx(p.pct), y: sy(p.yMaxMat) })));
        dxf.polyline('TOL_BOUNDARY', chart.samples.map(p => ({ x: sx(p.pct), y: sy(p.yMinMat) })));
        dxf.polyline('NOMINAL', chart.samples.map(p => ({ x: sx(p.pct), y: sy(p.yNom) })));

        // Hatch lines
        const nHatch = 28;
        for (let i = 1; i < nHatch; i++) {
            const idx1 = Math.round((i / nHatch) * (chart.samples.length - 1));
            const idx2 = Math.min(chart.samples.length - 1, idx1 + 4);
            const p1 = chart.samples[idx1];
            const p2 = chart.samples[idx2];
            dxf.line('HATCH', sx(p1.pct), sy(p1.yMinMat), sx(p2.pct), sy(p2.yMaxMat));
        }

        // Labels (formatted as mm (%), two-tier top header + centered compact legend above)
        const legY = boxY + boxH + 8.6;
        const midX = boxX + boxW / 2;
        dxf.line('NOMINAL', midX - 24.0, legY, midX - 19.5, legY);
        dxf.text('TEXT', midX - 18.5, legY - 0.7, 1.6, 'Design Helix');
        dxf.line('TOL_BOUNDARY', midX + 2.0, legY, midX + 6.5, legY);
        dxf.text('TEXT', midX + 7.5, legY - 0.7, 1.6, 'Max / Min Material');

        dxf.line('MARKERS', sx(5), boxY + boxH, sx(5), boxY + boxH + 4.4);
        dxf.line('MARKERS', sx(95), boxY + boxH, sx(95), boxY + boxH + 4.4);
        dxf.text('TEXT', sx(5), boxY + boxH + 4.8, 1.5, `Start Eval: ${fmtLen(0.05 * b, 2)} ${lenUnit} (5%)`);
        dxf.text('TEXT', sx(95), boxY + boxH + 4.8, 1.5, `End Eval: ${fmtLen(0.95 * b, 2)} ${lenUnit} (95%)`, 0, 2);
        [chart.endReliefStartLeftPt, chart.endReliefStartRightPt].forEach((pt, idx) => {
            if (!pt) return;
            dxf.text('TEXT', sx(pt.pct), boxY + boxH + 1.5, 1.4, `Relief Start: ${fmtLen(pt.posMm, 2)} ${lenUnit} (${pt.pct.toFixed(1)}%)`, 0, idx === 0 ? 0 : 2);
        });
        dxf.text('TEXT', sx(0), boxY - 3.0, 1.5, `${fmtLen(0, 2)} ${lenUnit} (0%)`);
        dxf.text('TEXT', sx(0), boxY - 5.4, 1.4, `Start Meas.`);
        dxf.text('TEXT', sx(25), boxY - 3.0, 1.4, `${fmtLen(0.25 * b, 2)} ${lenUnit} (25%)`, 0, 1);
        dxf.text('TEXT', sx(50), boxY - 3.0, 1.5, `${fmtLen(0.5 * b, 2)} ${lenUnit} (50%)`, 0, 1);
        dxf.text('TEXT', sx(75), boxY - 3.0, 1.4, `${fmtLen(0.75 * b, 2)} ${lenUnit} (75%)`, 0, 1);
        dxf.text('TEXT', sx(100), boxY - 3.0, 1.5, `${fmtLen(b, 2)} ${lenUnit} (100%)`, 0, 2);
        dxf.text('TEXT', sx(100), boxY - 5.4, 1.4, `End Meas.`, 0, 2);
        dxf.text('TEXT', boxX + boxW / 2, boxY - 9.8, 1.9, `Facewidth Position (${lenUnit} / % of b = ${fmtLen(b, 2)} ${lenUnit})`, 0, 1);
        dxf.text('TEXT', boxX + boxW / 2, 4.5, 2.3, `Evaluate at the V-Circle: \u00d8 ${fmtLen(chart.dV, 3)} ${lenUnit}`, 0, 1);
        dxf.text('TEXT', 4.0, boxY + boxH / 2, 2.0, `Helix Deviation (${isUS ? 'mil' : 'um'})`, 90, 1);

        return dxf.finish();
    }

    // =========================================================================
    // 5. GEAR MACROGEOMETRY & QUALITY DATA TABLE (SVG + 100mm DXF R12)
    // =========================================================================
    function buildGearDataTableRows(g) {
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const isInternal = (g.z < 0);
        const absZ = Math.abs(g.z || 0);
        const isHelical = Math.abs(g.beta || 0) > 1e-6;
        const fmt = (v, dec = 4) => (typeof v === 'number' && isFinite(v)) ? v.toFixed(dec) : '--';
        const fmtLen = (v, decM = 3) => (typeof v === 'number' && isFinite(v)) ? (isUS ? (v / 25.4).toFixed(decM + 1) : v.toFixed(decM)) : '--';
        const fmtMicro = (v, decM = 1) => (typeof v === 'number' && isFinite(v)) ? (isUS ? (v / 25.4).toFixed(decM + 1) : v.toFixed(decM)) : '--';
        const hasRange = (lo, hi) => (typeof lo === 'number' && typeof hi === 'number' && isFinite(lo) && isFinite(hi) && lo > 0 && hi > 0);

        const items = [];
        items.push({
            kind: 'header',
            text: `${isInternal ? 'INTERNAL' : 'EXTERNAL'} ${isHelical ? 'HELICAL' : 'SPUR'} GEAR TOOTH DATA`
        });
        items.push({ kind: 'subnote', text: isUS ? 'DIMENSIONS ARE IN INCHES' : 'DIMENSIONS ARE IN mm' });

        items.push({ kind: 'row', label: 'NUMBER OF TEETH (z)', values: [String(absZ)] });
        if (isUS) {
            const pnd = (typeof g.mn === 'number' && g.mn > 0) ? (25.4 / g.mn) : NaN;
            items.push({ kind: 'row', label: 'NORMAL DIAMETRAL PITCH (Pnd)', values: [fmt(pnd, 4)] });
        } else {
            items.push({ kind: 'row', label: 'NORMAL MODULE (mn)', values: [fmt(g.mn, 4)] });
        }
        items.push({ kind: 'row', label: 'NORMAL PRESSURE ANGLE (\u03b1n)', values: [`${fmt(g.alpha_n, 3)}\u00b0`] });
        if (isHelical) {
            items.push({ kind: 'row', label: 'HELIX ANGLE (\u03b2)', values: [`${fmt(Math.abs(g.beta), 3)}\u00b0`] });
            if (g.helixHand) {
                items.push({ kind: 'row', label: 'HAND OF HELIX', values: [String(g.helixHand).toUpperCase()] });
            }
        }
        items.push({ kind: 'row', label: 'BASE CIRCLE DIAMETER (db)', values: [fmtLen(g.db, 3)] });
        items.push({ kind: 'row', label: 'REFERENCE DIAMETER (d)', values: [fmtLen(g.d, 3)] });
        if (hasRange(g.daMin, g.daMax)) {
            items.push({ kind: 'row', label: 'TIP DIAMETER (da)', values: [fmtLen(g.daMax, 3), fmtLen(g.daMin, 3)] });
        } else {
            items.push({ kind: 'row', label: 'TIP DIAMETER (da)', values: [fmtLen(g.da, 3)] });
        }
        items.push({ kind: 'row', label: 'ACTIVE ROOT DIAMETER (dNf)', values: [fmtLen(g.dNf, 3)] });
        items.push({ kind: 'row', label: 'ROOT FORM DIAMETER (dFf)', values: [fmtLen(g.dFf, 3)] });
        if (hasRange(g.dfMin, g.dfMax)) {
            items.push({ kind: 'row', label: 'ROOT DIAMETER (df)', values: [fmtLen(g.dfMax, 3), fmtLen(g.dfMin, 3)] });
        } else if (typeof g.df === 'number' && isFinite(g.df) && g.df > 0) {
            items.push({ kind: 'row', label: 'ROOT DIAMETER (df)', values: [fmtLen(g.df, 3)] });
        }
        items.push({ kind: 'row', label: 'PROFILE SHIFT COEFF. (x) (REF)', values: [fmt(g.x, 4)] });
        if (hasRange(g.snMin, g.snMax)) {
            items.push({ kind: 'row', label: 'NORM. CIRC. TOOTH THICK. (sn)', values: [fmtLen(g.snMax, 3), fmtLen(g.snMin, 3)] });
        }
        if (hasRange(g.mdMin, g.mdMax)) {
            items.push({
                kind: 'row',
                label: isInternal ? 'MEAS. BETWEEN BALLS (MdR)' : 'MEAS. OVER BALLS (MdK)',
                values: [fmtLen(g.mdMax, 3), fmtLen(g.mdMin, 3)]
            });
            if (typeof g.dM === 'number' && isFinite(g.dM) && g.dM > 0) {
                items.push({ kind: 'row', label: 'MEASURING BALL DIA. (dM)', values: [fmtLen(g.dM, 3)] });
            }
        }
        if (!isInternal && g.spanPossible !== false && hasRange(g.wkMin, g.wkMax)) {
            const kTxt = (g.kSpanned && isFinite(g.kSpanned)) ? `, k=${g.kSpanned}` : '';
            items.push({ kind: 'row', label: `SPAN MEASUREMENT (Wk${kTxt})`, values: [fmtLen(g.wkMax, 3), fmtLen(g.wkMin, 3)] });
        }

        // Section 2: Gear Quality Data (ISO 1328-1:2013)
        items.push({ kind: 'header', text: 'GEAR QUALITY DATA' });
        items.push({ kind: 'subnote', text: isUS ? 'TOLERANCES ARE IN mil' : 'TOLERANCES ARE IN \u00b5m' });
        items.push({ kind: 'row', label: 'ISO 1328-1:2013 TOLERANCE CLASS', values: [String(g.qGrade || 6)] });
        if (typeof g.FrT === 'number' && isFinite(g.FrT)) {
            items.push({ kind: 'row', label: 'RUNOUT (FrT)', values: [fmtMicro(g.FrT, 1)] });
        }
        if (typeof g.FpT === 'number' && isFinite(g.FpT)) {
            items.push({ kind: 'row', label: 'CUMULATIVE PITCH, TOTAL (FpT)', values: [fmtMicro(g.FpT, 1)] });
        }
        if (typeof g.fptT === 'number' && isFinite(g.fptT)) {
            items.push({ kind: 'row', label: 'SINGLE PITCH DEVIATION (fptT)', values: [fmtMicro(g.fptT, 1)] });
        }
        items.push({ kind: 'row', label: 'PROFILE TOTAL (F\u03b1T)', values: [fmtMicro(g.F_alphaT, 1)] });
        items.push({ kind: 'row', label: 'PROFILE FORM (ff\u03b1T)', values: [fmtMicro(g.ffalphaT, 1)] });
        if (typeof g.fHalphaT === 'number' && isFinite(g.fHalphaT)) {
            items.push({ kind: 'row', label: 'PROFILE SLOPE (fH\u03b1T)', values: [`\u00b1 ${fmtMicro(g.fHalphaT, 1)}`] });
        }
        items.push({ kind: 'row', label: 'HELIX TOTAL (F\u03b2T)', values: [fmtMicro(g.F_betaT, 1)] });
        items.push({ kind: 'row', label: 'HELIX FORM (ff\u03b2T)', values: [fmtMicro(g.ffbetaT, 1)] });
        if (typeof g.fHbetaT === 'number' && isFinite(g.fHbetaT)) {
            items.push({ kind: 'row', label: 'HELIX SLOPE (fH\u03b2T)', values: [`\u00b1 ${fmtMicro(g.fHbetaT, 1)}`] });
        }

        return items;
    }

    function buildGearDataTableSVG(gearData) {
        const items = buildGearDataTableRows(gearData);
        const pad = 6;
        const col1W = 334;
        const col2W = 126;
        const tableW = col1W + col2W;
        const W = tableW + 2 * pad;

        const rowHeightOf = (it) => {
            if (it.kind === 'header') return 30;
            if (it.kind === 'subnote') return 20;
            return (it.values && it.values.length > 1) ? 36 : 23;
        };

        const tableH = items.reduce((sum, it) => sum + rowHeightOf(it), 0);
        const H = tableH + 2 * pad;
        const x0 = pad;
        const xSplit = pad + col1W;
        const xEnd = pad + tableW;

        let bodySvg = '';
        let y = pad;
        items.forEach((it, idx) => {
            const rh = rowHeightOf(it);
            if (idx > 0) {
                bodySvg += `<line x1="${x0}" y1="${y}" x2="${xEnd}" y2="${y}" stroke="#000000" stroke-width="0.9"/>`;
            }
            if (it.kind === 'header') {
                const ty = y + rh * 0.68;
                bodySvg += `<text x="${(x0 + tableW / 2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="13.2" font-weight="700" fill="#000000" text-decoration="underline">${it.text}</text>`;
            } else if (it.kind === 'subnote') {
                const ty = y + rh * 0.68;
                bodySvg += `<text x="${(x0 + tableW / 2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="10.0" font-weight="600" fill="#1e293b">${it.text}</text>`;
            } else {
                // Vertical column divider only on data rows
                bodySvg += `<line x1="${xSplit}" y1="${y}" x2="${xSplit}" y2="${y + rh}" stroke="#000000" stroke-width="0.9"/>`;
                const ly = y + rh / 2 + 4.2;
                bodySvg += `<text x="${x0 + 8}" y="${ly.toFixed(1)}" text-anchor="start" font-size="11.4" font-weight="500" fill="#000000">${it.label}</text>`;
                if (it.values.length === 1) {
                    bodySvg += `<text x="${(xSplit + col2W / 2).toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="11.4" font-weight="500" fill="#000000">${it.values[0]}</text>`;
                } else {
                    bodySvg += `<text x="${(xSplit + col2W / 2).toFixed(1)}" y="${(y + 14.5).toFixed(1)}" text-anchor="middle" font-size="11.2" font-weight="500" fill="#000000">${it.values[0]}</text>`;
                    bodySvg += `<text x="${(xSplit + col2W / 2).toFixed(1)}" y="${(y + 30.0).toFixed(1)}" text-anchor="middle" font-size="11.2" font-weight="500" fill="#000000">${it.values[1]}</text>`;
                }
            }
            y += rh;
        });

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <rect x="${x0}" y="${pad}" width="${tableW}" height="${tableH}" fill="#ffffff" stroke="#000000" stroke-width="1.4"/>
                ${bodySvg}
            </svg>
        `;
    }

    function buildGearDataTableDXF(gearData) {
        const dxf = createDxfWriter();
        const items = buildGearDataTableRows(gearData);
        // 100 mm wide CAD table block (mm units, Y-up)
        const totalW = 100.0;
        const col1W = 72.5;
        const col2W = totalW - col1W;

        const rowHeightOf = (it) => {
            if (it.kind === 'header') return 6.2;
            if (it.kind === 'subnote') return 4.2;
            return (it.values && it.values.length > 1) ? 7.6 : 4.8;
        };

        const totalH = items.reduce((sum, it) => sum + rowHeightOf(it), 0);

        // Outer border
        dxf.line('AXIS', 0, 0, totalW, 0);
        dxf.line('AXIS', totalW, 0, totalW, totalH);
        dxf.line('AXIS', totalW, totalH, 0, totalH);
        dxf.line('AXIS', 0, totalH, 0, 0);

        let yTop = totalH;
        items.forEach((it, idx) => {
            const rh = rowHeightOf(it);
            const yBot = yTop - rh;
            if (idx > 0) {
                dxf.line('GRID', 0, yTop, totalW, yTop);
            }
            if (it.kind === 'header') {
                dxf.text('TEXT', totalW / 2, yBot + 2.0, 2.5, it.text, 0, 1);
            } else if (it.kind === 'subnote') {
                dxf.text('TEXT', totalW / 2, yBot + 1.2, 1.8, it.text, 0, 1);
            } else {
                dxf.line('GRID', col1W, yBot, col1W, yTop);
                dxf.text('TEXT', 1.8, yBot + (rh - 2.1) / 2, 2.1, it.label, 0, 0);
                if (it.values.length === 1) {
                    dxf.text('TEXT', col1W + col2W / 2, yBot + (rh - 2.1) / 2, 2.1, it.values[0], 0, 1);
                } else {
                    dxf.text('TEXT', col1W + col2W / 2, yBot + 4.3, 2.0, it.values[0], 0, 1);
                    dxf.text('TEXT', col1W + col2W / 2, yBot + 1.2, 2.0, it.values[1], 0, 1);
                }
            }
            yTop = yBot;
        });

        return dxf.finish();
    }

    // =========================================================================
    // 6. DOWNLOAD HELPERS (DXF & HIGH-DPI PNG FROM SVG)
    // =========================================================================
    function downloadTextFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function exportSvgStringAsPNG(svgString, filename, scale = 3) {
        const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
            const w = img.width || 560;
            const h = img.height || 560;
            const canvas = document.createElement('canvas');
            canvas.width = w * scale;
            canvas.height = h * scale;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);
            canvas.toBlob((blob) => {
                if (!blob) return;
                const pngUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = pngUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(pngUrl);
            }, 'image/png');
        };
        img.src = url;
    }

    const api = {
        diamToRollDeg,
        evalProfileModAtDiam,
        computeProfileControlChartData,
        computeHelixControlChartData,
        buildProfileChartSVG,
        buildHelixChartSVG,
        buildProfileChartDXF,
        buildHelixChartDXF,
        buildGearDataTableRows,
        buildGearDataTableSVG,
        buildGearDataTableDXF,
        downloadTextFile,
        exportSvgStringAsPNG
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (globalScope) {
        globalScope.ManufacturingCharts = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
