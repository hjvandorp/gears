/**
 * Inspection Tab Engine & Euro-Style Charts (inspection.js)
 *
 * Implements:
 * - Profile trace reconstruction from (fHalpha, ffalpha, lambda, phi) with closed-form (S, A) solve
 *   so evaluated fHalpha and ffalpha match user inputs exactly and Falpha varies with (lambda, phi).
 * - Helix trace reconstruction from (fHbeta, ffbeta, measured Cbeta, lambda, phi) with curved
 *   Fbeta and ffbeta bands following the crowned reference, and VDI/ISO vs Profile sign conventions.
 * - Slope variation (vHalpha with derived order-1 eccentricity coupling + consistency check; vHbeta).
 * - Pitch (fp, Fp per flank) and Runout (Fr) reconstruction via shaft-order harmonics (1-4:
 *   eccentric/rigid, distortion/radial, indexing/tangential) + seeded per-tooth scatter.
 * - Euro-style vertical SVG charts for Profile & Helix, plus Left/Right Pitch & Runout charts,
 *   and As-Inspected TE / Spectrum SVG builders.
 */
(function (globalScope) {
    'use strict';

    // =========================================================================
    // 1. UTILITY HELPERS & ISO 1328 GRADE INVERSION
    // =========================================================================
    function diamToRollRad(diam, db) {
        if (!(diam > 0) || !(db > 0) || diam <= db) return 0;
        return Math.sqrt(diam * diam - db * db) / db;
    }

    function diamToRollDeg(diam, db) {
        return diamToRollRad(diam, db) * (180 / Math.PI);
    }

    function diamToRollLen(diam, db) {
        if (!(diam > 0) || !(db > 0) || diam <= db) return 0;
        return 0.5 * Math.sqrt(diam * diam - db * db);
    }

    function mulberry32(seed) {
        let a = (Number(seed) >>> 0) || 1;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function computeIsoGrade(measuredVal, tolAtQ, qGrade) {
        const val = Math.abs(Number(measuredVal) || 0);
        const tol = Number(tolAtQ) || 0;
        const q = Number(qGrade) || 6;
        if (!(tol > 0)) {
            return { grade: null, gradeText: '--', pass: true };
        }
        if (val <= 1e-6) {
            return { grade: 1, gradeText: 'Q1', pass: true };
        }
        // T(A) = T(q) * (sqrt(2))^(A - q)  =>  A = q + 2 * log2(val / T(q))
        const rawA = q + 2 * Math.log2(val / tol);
        const grade = Math.ceil(rawA - 1e-9);
        const pass = val <= tol + 1e-6;
        let gradeText;
        if (grade < 1) gradeText = '<Q1';
        else if (grade > 12) gradeText = '>Q12';
        else gradeText = 'Q' + grade;
        return { grade: Math.max(1, Math.min(13, grade)), gradeText, pass };
    }

    function getUnitHelpers() {
        const isUS = (typeof Units !== 'undefined' && Units && typeof Units.isUS === 'function' && Units.isUS());
        return {
            isUS,
            lenUnit: isUS ? 'in' : 'mm',
            microUnit: isUS ? 'mil' : '\u00b5m',
            lenScale: isUS ? (1 / 25.4) : 1,
            microScale: isUS ? (1 / 25.4) : 1,
            fmtLen: (v, decM = 3) => isUS ? (v / 25.4).toFixed(decM + 1) : Number(v).toFixed(decM),
            fmtUm: (v, decM = 1) => {
                const val = isUS ? (v / 25.4) : Number(v);
                return val.toFixed(isUS ? Math.max(2, decM + 1) : decM);
            }
        };
    }

    // Shared design profile modification evaluator (returns relief >= 0 um)
    function evalProfileModAtDiam(d, params, geom) {
        if (!params || !geom) return 0;
        if (typeof globalScope !== 'undefined' && globalScope.ManufacturingCharts &&
            typeof globalScope.ManufacturingCharts.evalProfileModAtDiam === 'function') {
            return globalScope.ManufacturingCharts.evalProfileModAtDiam(d, params, geom);
        }
        const db = geom.db;
        const xi = diamToRollRad(d, db);
        const xiTip = diamToRollRad(geom.da, db);
        const xiNf = diamToRollRad(geom.dNf || geom.dFf, db);
        const t = params.type || 'none';
        if (t === 'none') return 0;
        if (t === 'tip-root-linear' || t === 'tip-root-parabolic') {
            const isPar = (t === 'tip-root-parabolic');
            let e = 0;
            if (params.tipEnabled !== false && params.Ca > 0) {
                const xiCa = diamToRollRad(params.dStartCa, db);
                const spanTip = xiTip - xiCa;
                if (Math.abs(spanTip) > 1e-9) {
                    const uTip = (xi - xiCa) / spanTip;
                    if (uTip > 0) e += isPar ? (params.Ca * uTip * uTip) : (params.Ca * uTip);
                }
            }
            if (params.rootEnabled !== false && params.Cf > 0) {
                const xiCf = diamToRollRad(params.dStartCf, db);
                const spanRoot = xiNf - xiCf;
                if (Math.abs(spanRoot) > 1e-9) {
                    const uRoot = (xi - xiCf) / spanRoot;
                    if (uRoot > 0) e += isPar ? (params.Cf * uRoot * uRoot) : (params.Cf * uRoot);
                }
            }
            return e;
        }
        if (t === 'crown-roll' || t === 'crown-diam') {
            if (!(params.crown > 0)) return 0;
            const xiApex = diamToRollRad(params.dCrownApex, db);
            const tipDir = xiTip - xiApex;
            const rootDir = xiNf - xiApex;
            const dXi = xi - xiApex;
            if (dXi * tipDir >= 0 && Math.abs(tipDir) > 1e-9) {
                const u = dXi / tipDir;
                return params.crown * u * u;
            } else if (Math.abs(rootDir) > 1e-9) {
                const u = dXi / rootDir;
                return params.crown * u * u;
            }
        }
        return 0;
    }

    // Design helix modifications OTHER than crown (slope modification + end relief), relief >= 0
    function evalHelixOtherRelief(u, hm, b) {
        if (!hm || hm.type === 'none') return 0;
        const t = hm.type;
        let e = 0;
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

    // =========================================================================
    // 2. CLOSED-FORM (S, A) SOLVER FOR SINUSOIDAL FORM + SLOPE TRACE
    // =========================================================================
    /**
     * Given evaluation length L > 0, target slope fH (signed, end - start),
     * target form ff (>= 0), wavelength lambda (> 0), and phaseDeg (deg from start),
     * solves for (S, A, offset) such that:
     *   r(x) = S * (x/L - 0.5) + A * sin(2*pi*x/lambda + phi) - offset
     * has exact least-squares slope fH and exact form band width ff over x in [0, L].
     */
    function solveSlopeFormSinusoid(L, fH, ff, lambda, phaseDeg, nEval = 241) {
        const safeL = Math.max(1e-4, Number(L) || 1);
        const targetSlope = Number(fH) || 0;
        const targetForm = Math.max(0, Number(ff) || 0);
        const safeLambda = Math.max(safeL / 50, Number(lambda) || (safeL * 0.5));
        const phiRad = (Number(phaseDeg) || 0) * (Math.PI / 180);

        const xs = new Float64Array(nEval);
        const xi = new Float64Array(nEval);
        const g = new Float64Array(nEval);

        let sumXi2 = 0;
        let sumG = 0;
        for (let i = 0; i < nEval; i++) {
            const frac = i / (nEval - 1);
            const x = frac * safeL;
            const u = frac - 0.5;
            xs[i] = x;
            xi[i] = u;
            sumXi2 += u * u;
            const gv = Math.sin((2 * Math.PI * x) / safeLambda + phiRad);
            g[i] = gv;
            sumG += gv;
        }
        const meanG = sumG / nEval;
        let sumXiG = 0;
        for (let i = 0; i < nEval; i++) {
            sumXiG += xi[i] * (g[i] - meanG);
        }
        const k = sumXi2 > 1e-12 ? (sumXiG / sumXi2) : 0;

        let uMin = Infinity, uMax = -Infinity;
        for (let i = 0; i < nEval; i++) {
            const uv = g[i] - (meanG + k * xi[i]);
            if (uv < uMin) uMin = uv;
            if (uv > uMax) uMax = uv;
        }
        const w = uMax - uMin;

        let A = 0;
        let S = targetSlope;
        let warning = null;

        if (targetForm > 1e-9) {
            if (w > 1e-4) {
                A = targetForm / w;
                S = targetSlope - A * k;
                if (w < 0.15) {
                    warning = 'Wavelength is large relative to evaluation length; sinusoid is nearly linear and requires large amplitude.';
                }
            } else {
                A = 0;
                S = targetSlope;
                warning = 'Wavelength is too large relative to evaluation length to separate form error from slope.';
            }
        }

        // Compute offset so mean(r) = 0 over [0, L]
        const offset = A * meanG;

        // Evaluate r(x), fitted mean line m(x), form band, and total band F
        let sumR = 0;
        const rArr = new Float64Array(nEval);
        for (let i = 0; i < nEval; i++) {
            const rv = S * xi[i] + A * g[i] - offset;
            rArr[i] = rv;
            sumR += rv;
        }
        const meanR = sumR / nEval;
        let sumXiR = 0;
        for (let i = 0; i < nEval; i++) {
            sumXiR += xi[i] * (rArr[i] - meanR);
        }
        const slopeEval = sumXi2 > 1e-12 ? (sumXiR / sumXi2) : 0;

        let resMin = Infinity, resMax = -Infinity;
        let rMin = Infinity, rMax = -Infinity;
        for (let i = 0; i < nEval; i++) {
            const rv = rArr[i];
            const mv = meanR + slopeEval * xi[i];
            const res = rv - mv;
            if (res < resMin) resMin = res;
            if (res > resMax) resMax = res;
            if (rv < rMin) rMin = rv;
            if (rv > rMax) rMax = rv;
        }

        return {
            L: safeL,
            lambda: safeLambda,
            phaseDeg: Number(phaseDeg) || 0,
            phiRad,
            S,
            A,
            offset,
            k,
            w,
            meanR,
            slopeEval,
            ffEval: resMax - resMin,
            FEval: rMax - rMin,
            resMin,
            resMax,
            rMin,
            rMax,
            warning,
            evalAtX: (x) => S * (x / safeL - 0.5) + A * Math.sin((2 * Math.PI * x) / safeLambda + phiRad) - offset,
            evalMeanAtX: (x) => meanR + slopeEval * (x / safeL - 0.5)
        };
    }

    /**
     * Sweeps phase in [0, 360) at the current wavelength to find the phase that best matches targetF.
     */
    function matchTargetTotalError(targetF, L, fH, ff, lambda) {
        const tgt = Math.max(0, Number(targetF) || 0);
        let bestPhase = 0;
        let bestErr = Infinity;
        let minF = Infinity, maxF = -Infinity;
        const nStep = 180;
        const vals = new Float64Array(nStep + 1);
        for (let i = 0; i <= nStep; i++) {
            const ph = (i / nStep) * 360;
            const sol = solveSlopeFormSinusoid(L, fH, ff, lambda, ph, 121);
            vals[i] = sol.FEval;
            if (sol.FEval < minF) minF = sol.FEval;
            if (sol.FEval > maxF) maxF = sol.FEval;
            const err = Math.abs(sol.FEval - tgt);
            if (err < bestErr) {
                bestErr = err;
                bestPhase = ph % 360;
            }
        }
        // Bisection refinement around first crossing if target is in [minF, maxF]
        for (let i = 0; i < nStep; i++) {
            const v0 = vals[i] - tgt;
            const v1 = vals[i + 1] - tgt;
            if (v0 === 0) {
                bestPhase = (i / nStep) * 360;
                bestErr = 0;
                break;
            }
            if ((v0 < 0 && v1 > 0) || (v0 > 0 && v1 < 0)) {
                let lo = (i / nStep) * 360;
                let hi = ((i + 1) / nStep) * 360;
                let fLo = v0;
                for (let iter = 0; iter < 22; iter++) {
                    const mid = 0.5 * (lo + hi);
                    const fMid = solveSlopeFormSinusoid(L, fH, ff, lambda, mid, 161).FEval - tgt;
                    if (Math.abs(fMid) < 1e-4) {
                        lo = hi = mid;
                        break;
                    }
                    if ((fLo < 0 && fMid < 0) || (fLo > 0 && fMid > 0)) {
                        lo = mid;
                        fLo = fMid;
                    } else {
                        hi = mid;
                    }
                }
                bestPhase = 0.5 * (lo + hi);
                bestErr = Math.abs(solveSlopeFormSinusoid(L, fH, ff, lambda, bestPhase, 241).FEval - tgt);
                break;
            }
        }
        return {
            phaseDeg: Number(bestPhase.toFixed(1)),
            achievedF: solveSlopeFormSinusoid(L, fH, ff, lambda, bestPhase, 241).FEval,
            minPossibleF: minF,
            maxPossibleF: maxF,
            exactMatch: bestErr < 0.05
        };
    }

    // =========================================================================
    // 3. PROFILE TRACE RECONSTRUCTION
    // =========================================================================
    function reconstructProfileTrace(params, gearData) {
        const g = gearData;
        const isInternal = (Number(g.z) || 1) < 0;
        const dFf = Number(g.dFf) || Number(g.dNf) || g.db;
        const da = Number(g.da) || g.d;
        const daMin = (Number(g.daMin) > 0) ? Number(g.daMin) : da;
        const defaultStart = Number(params.defaultDStart) || Number(g.dNf) || dFf;
        const defaultEnd = Number(params.defaultDEnd) || daMin;

        const dStart = (params.dStart !== undefined && params.dStart !== '' && isFinite(Number(params.dStart)))
            ? Number(params.dStart) : defaultStart;
        const dEnd = (params.dEnd !== undefined && params.dEnd !== '' && isFinite(Number(params.dEnd)))
            ? Number(params.dEnd) : defaultEnd;

        const rhoStart = diamToRollLen(dStart, g.db);
        const rhoEnd = diamToRollLen(dEnd, g.db);
        // For internal gears, da < dNf so rhoEnd < rhoStart; work with signed direction
        const rhoDir = (rhoEnd >= rhoStart) ? 1 : -1;
        const L_alpha = Math.max(1e-3, Math.abs(rhoEnd - rhoStart));
        const deltaXiRad = (2 * L_alpha) / Math.max(1e-6, g.db);

        const defaultLambda = Math.max(L_alpha / 25, L_alpha * 0.45);
        const lambda = (params.lambda !== undefined && params.lambda !== '' && Number(params.lambda) > 0)
            ? Number(params.lambda) : defaultLambda;
        const phaseDeg = Number(params.phaseDeg) || 0;
        const fHalpha = Number(params.fHalpha) || 0;
        const ffalpha = Math.max(0, Number(params.ffalpha) || 0);

        const sol = solveSlopeFormSinusoid(L_alpha, fHalpha, ffalpha, lambda, phaseDeg, 241);

        // Plot domain from dFf to da
        const dBot = dFf;
        const dTop = da;
        const nPlot = 161;
        const samples = new Array(nPlot);
        const mp = g.profileMod || { type: 'none' };

        let xMinVal = Infinity, xMaxVal = -Infinity;
        for (let i = 0; i < nPlot; i++) {
            const frac = i / (nPlot - 1);
            const d = dBot + frac * (dTop - dBot);
            const rho = diamToRollLen(d, g.db);
            const x = (rho - rhoStart) * rhoDir;
            const inEval = (x >= -1e-6 && x <= L_alpha + 1e-6);
            const designNeg = -evalProfileModAtDiam(d, mp, g); // plus-material coord
            const rVal = sol.evalAtX(x);
            const mVal = sol.evalMeanAtX(x);
            const trace = designNeg + rVal;
            const meanLine = designNeg + mVal;
            const ffLo = meanLine + sol.resMin;
            const ffHi = meanLine + sol.resMax;
            const FLo = designNeg + sol.rMin;
            const FHi = designNeg + sol.rMax;

            if (inEval) {
                xMinVal = Math.min(xMinVal, trace, ffLo, FLo, designNeg);
                xMaxVal = Math.max(xMaxVal, trace, ffHi, FHi, designNeg);
            } else {
                xMinVal = Math.min(xMinVal, trace, designNeg);
                xMaxVal = Math.max(xMaxVal, trace, designNeg);
            }
            samples[i] = { frac, d, rollDeg: diamToRollDeg(d, g.db), rho, x, inEval, designNeg, rVal, trace, meanLine, ffLo, ffHi, FLo, FHi };
        }

        const evalAtRho = (rho, slopeOverride) => {
            const x = (rho - rhoStart) * rhoDir;
            const u = x / L_alpha - 0.5;
            const deltaS = (slopeOverride !== undefined && isFinite(slopeOverride))
                ? (slopeOverride - sol.slopeEval) : 0;
            return sol.evalAtX(x) + deltaS * u;
        };

        return {
            gearIdx: g.gearIdx,
            flank: params.flank || 'L',
            isInternal,
            dBot, dTop, dStart, dEnd,
            rhoStart, rhoEnd, rhoDir,
            L_alpha,
            deltaXiRad,
            deltaXiDeg: deltaXiRad * (180 / Math.PI),
            lambdaMin: Math.max(0.1, L_alpha / 25),
            lambdaMax: Math.max(0.5, L_alpha * 2.0),
            lambda: sol.lambda,
            phaseDeg: sol.phaseDeg,
            fHalphaIn: fHalpha,
            ffalphaIn: ffalpha,
            fHalphaEval: sol.slopeEval,
            ffalphaEval: sol.ffEval,
            FalphaEval: sol.FEval,
            S: sol.S,
            A: sol.A,
            warning: sol.warning,
            xMinVal,
            xMaxVal,
            samples,
            grades: {
                fH: computeIsoGrade(sol.slopeEval, g.fHalphaT, g.qGrade),
                ff: computeIsoGrade(sol.ffEval, g.ffalphaT, g.qGrade),
                F: computeIsoGrade(sol.FEval, g.F_alphaT, g.qGrade)
            },
            evalAtRho
        };
    }

    // =========================================================================
    // 4. HELIX SIGN CONVENTION & HELIX TRACE RECONSTRUCTION
    // =========================================================================
    /**
     * Converts input helix slope fHbeta into internal "plus-material at top of trace" convention.
     * - 'profile': positive = plus material at top of trace (direct).
     * - 'vdi': VDI/ISO convention where positive = more right-handed helix.
     *   Looking from reference face (bottom) toward opposite face (top):
     *   Right flank (+1), Left flank (-1); flipped if trace starts from opposite face.
     */
    function mapHelixSlopeToPlusMatTop(fHbetaIn, signConvention, flank, traceFromRefFace = true) {
        const val = Number(fHbetaIn) || 0;
        if (signConvention === 'profile') return val;
        const flankSign = (flank === 'R') ? 1 : -1;
        const dirSign = traceFromRefFace ? 1 : -1;
        return val * flankSign * dirSign;
    }

    function reconstructHelixTrace(params, gearData) {
        const g = gearData;
        const b = Math.max(1, Number(g.b) || 20);
        const defaultStart = 0.05 * b;
        const defaultEnd = 0.95 * b;

        const yStart = (params.yStart !== undefined && params.yStart !== '' && isFinite(Number(params.yStart)))
            ? Math.max(0, Math.min(b, Number(params.yStart))) : defaultStart;
        const yEnd = (params.yEnd !== undefined && params.yEnd !== '' && isFinite(Number(params.yEnd)))
            ? Math.max(0, Math.min(b, Number(params.yEnd))) : defaultEnd;

        const yLo = Math.min(yStart, yEnd);
        const yHi = Math.max(yStart, yEnd);
        const L_beta = Math.max(1e-3, yHi - yLo);

        const flank = params.flank || 'L';
        const signConvention = (params.signConvention === 'profile') ? 'profile' : 'vdi';
        const traceFromRefFace = (params.traceFromRefFace !== false);

        const fHbetaIn = Number(params.fHbeta) || 0;
        const fHbetaPlusTop = mapHelixSlopeToPlusMatTop(fHbetaIn, signConvention, flank, traceFromRefFace);
        const ffbeta = Math.max(0, Number(params.ffbeta) || 0);
        const designCrown = (g.helixMod && (g.helixMod.type === 'crown' || g.helixMod.type === 'crown-slope'))
            ? Math.max(0, Number(g.helixMod.crown) || 0) : 0;
        const Cbeta = (params.Cbeta !== undefined && params.Cbeta !== '' && isFinite(Number(params.Cbeta)))
            ? Math.max(0, Number(params.Cbeta)) : designCrown;

        const defaultLambda = Math.max(L_beta / 25, L_beta * 0.45);
        const lambda = (params.lambda !== undefined && params.lambda !== '' && Number(params.lambda) > 0)
            ? Number(params.lambda) : defaultLambda;
        const phaseDeg = Number(params.phaseDeg) || 0;

        const sol = solveSlopeFormSinusoid(L_beta, fHbetaPlusTop, ffbeta, lambda, phaseDeg, 241);

        const hm = g.helixMod || { type: 'none' };
        const evalRefPlusMat = (y) => {
            const uB = y / b - 0.5;
            const otherRelief = evalHelixOtherRelief(uB, hm, b);
            const crownRelief = Cbeta * (2 * uB) * (2 * uB);
            return -(otherRelief + crownRelief);
        };

        const nPlot = 161;
        const samples = new Array(nPlot);
        let xMinVal = Infinity, xMaxVal = -Infinity;
        for (let i = 0; i < nPlot; i++) {
            const frac = i / (nPlot - 1);
            const y = frac * b;
            const x = y - yLo;
            const inEval = (y >= yLo - 1e-6 && y <= yHi + 1e-6);
            const refCurve = evalRefPlusMat(y);
            const rVal = sol.evalAtX(x);
            const mVal = sol.evalMeanAtX(x);
            const trace = refCurve + rVal;
            const meanCurve = refCurve + mVal;
            const ffLo = meanCurve + sol.resMin;
            const ffHi = meanCurve + sol.resMax;
            const FLo = refCurve + sol.rMin;
            const FHi = refCurve + sol.rMax;

            if (inEval) {
                xMinVal = Math.min(xMinVal, trace, ffLo, FLo, refCurve);
                xMaxVal = Math.max(xMaxVal, trace, ffHi, FHi, refCurve);
            } else {
                xMinVal = Math.min(xMinVal, trace, refCurve);
                xMaxVal = Math.max(xMaxVal, trace, refCurve);
            }
            samples[i] = { frac, y, x, inEval, refCurve, rVal, trace, meanCurve, ffLo, ffHi, FLo, FHi };
        }

        // Returns total helix plus-material coordinate (including measured Cbeta + H_other + slope + form)
        // at facewidth position y in [0, b] (measured from reference face).
        const evalAtY = (y, slopeOverridePlusTop) => {
            const yTrace = traceFromRefFace ? y : (b - y);
            const x = yTrace - yLo;
            const u = x / L_beta - 0.5;
            const deltaS = (slopeOverridePlusTop !== undefined && isFinite(slopeOverridePlusTop))
                ? (slopeOverridePlusTop - sol.slopeEval) : 0;
            return evalRefPlusMat(yTrace) + sol.evalAtX(x) + deltaS * u;
        };

        return {
            gearIdx: g.gearIdx,
            flank,
            signConvention,
            traceFromRefFace,
            b,
            yStart: yLo,
            yEnd: yHi,
            L_beta,
            Cbeta,
            designCrown,
            lambdaMin: Math.max(0.2, L_beta / 25),
            lambdaMax: Math.max(1.0, L_beta * 2.0),
            lambda: sol.lambda,
            phaseDeg: sol.phaseDeg,
            fHbetaIn,
            fHbetaPlusTop,
            ffbetaIn: ffbeta,
            fHbetaEvalPlusTop: sol.slopeEval,
            ffbetaEval: sol.ffEval,
            FbetaEval: sol.FEval,
            S: sol.S,
            A: sol.A,
            warning: sol.warning,
            xMinVal,
            xMaxVal,
            samples,
            grades: {
                fH: computeIsoGrade(sol.slopeEval, g.fHbetaT, g.qGrade),
                ff: computeIsoGrade(sol.ffEval, g.ffbetaT, g.qGrade),
                F: computeIsoGrade(sol.FEval, g.F_betaT, g.qGrade)
            },
            evalAtY
        };
    }

    // =========================================================================
    // 5. PITCH (fp, Fp) & RUNOUT (Fr) RECONSTRUCTION
    // =========================================================================
    function getDefaultHarmonics() {
        return [
            { order: 1, enabled: true,  type: 'eccentric', relAmp: 100, phaseDeg: 0 },
            { order: 2, enabled: false, type: 'radial',    relAmp: 30,  phaseDeg: 0 },
            { order: 3, enabled: false, type: 'radial',    relAmp: 15,  phaseDeg: 0 },
            { order: 4, enabled: false, type: 'radial',    relAmp: 10,  phaseDeg: 0 }
        ];
    }

    function computePitchMetrics(Farr) {
        const z = Farr.length;
        let fMin = Infinity, fMax = -Infinity;
        let fpMax = 0;
        const fp = new Float64Array(z);
        for (let i = 0; i < z; i++) {
            const v = Farr[i];
            if (v < fMin) fMin = v;
            if (v > fMax) fMax = v;
            const prev = Farr[(i - 1 + z) % z];
            const d = v - prev;
            fp[i] = d;
            if (Math.abs(d) > fpMax) fpMax = Math.abs(d);
        }
        return { Fp: fMax - fMin, fpMax, fp };
    }

    /**
     * Reconstructs Left/Right cumulative pitch (F_L, F_R), single pitch (fp_L, fp_R),
     * and radial runout (rho) for z teeth.
     * - Fr is matched exactly by scaling radial harmonics.
     * - FpL, FpR, fpL, fpR are matched by least-squares fit of tangential harmonic scale + per-flank scatter.
     * - Returns order-1 eccentricity (e_ecc, psi_ecc) for automatic vHalpha coupling.
     */
    function reconstructPitchAndRunout(params, gearData) {
        const z = Math.max(4, Math.round(Math.abs(Number(gearData.z) || 20)));
        const alphaDeg = Number(gearData.alpha_t) || Number(gearData.alpha_n) || 20;
        const alphaRad = alphaDeg * (Math.PI / 180);
        const tanAlpha = Math.tan(alphaRad);
        const cosAlpha = Math.cos(alphaRad);

        const FrTarget = Math.max(0, Number(params.Fr) || 0);
        const FpLTarget = Math.max(0, Number(params.FpL) || 0);
        const FpRTarget = Math.max(0, Number(params.FpR) || 0);
        const fpLTarget = Math.max(0, Number(params.fpL) || 0);
        const fpRTarget = Math.max(0, Number(params.fpR) || 0);
        const seed = Math.max(1, Math.round(Number(params.seed) || 101));
        const harmonics = Array.isArray(params.harmonics) && params.harmonics.length > 0
            ? params.harmonics : getDefaultHarmonics();

        const rhoRaw = new Float64Array(z);
        const tCoupledRaw = new Float64Array(z);
        const tIdxRaw = new Float64Array(z);

        let hasRadial = false;
        let hasIdx = false;
        let h1EccWeight = 0;
        let h1EccPhaseRad = 0;

        for (const h of harmonics) {
            if (!h || !h.enabled) continue;
            const n = Math.max(1, Math.round(Number(h.order) || 1));
            const w = Math.max(0, Math.min(100, Number(h.relAmp) || 0)) / 100;
            if (w <= 0) continue;
            const phiRad = (Number(h.phaseDeg) || 0) * (Math.PI / 180);
            const type = h.type || 'eccentric';

            if (type === 'eccentric') {
                hasRadial = true;
                if (n === 1) {
                    h1EccWeight += w;
                    h1EccPhaseRad = phiRad;
                }
                for (let i = 0; i < z; i++) {
                    const th = (2 * Math.PI * i) / z;
                    rhoRaw[i] += w * Math.cos(n * th - phiRad);
                    tCoupledRaw[i] += -w * Math.sin(n * th - phiRad);
                }
            } else if (type === 'radial') {
                hasRadial = true;
                for (let i = 0; i < z; i++) {
                    const th = (2 * Math.PI * i) / z;
                    rhoRaw[i] += w * Math.cos(n * th - phiRad);
                    tCoupledRaw[i] += -(w / n) * Math.sin(n * th - phiRad);
                }
            } else if (type === 'tangential') {
                hasIdx = true;
                for (let i = 0; i < z; i++) {
                    const th = (2 * Math.PI * i) / z;
                    tIdxRaw[i] += w * Math.sin(n * th - phiRad);
                }
            }
        }

        // Fallback if Fr > 0 but user disabled all radial harmonics: use order-1 eccentric internally
        if (FrTarget > 0 && !hasRadial) {
            hasRadial = true;
            h1EccWeight = 1;
            h1EccPhaseRad = 0;
            for (let i = 0; i < z; i++) {
                const th = (2 * Math.PI * i) / z;
                rhoRaw[i] = Math.cos(th);
                tCoupledRaw[i] = -Math.sin(th);
            }
        }

        // Step 1: Exact Fr scaling
        let rhoMin = Infinity, rhoMax = -Infinity;
        for (let i = 0; i < z; i++) {
            if (rhoRaw[i] < rhoMin) rhoMin = rhoRaw[i];
            if (rhoRaw[i] > rhoMax) rhoMax = rhoRaw[i];
        }
        const rhoPP = rhoMax - rhoMin;
        const sRad = (FrTarget > 0 && rhoPP > 1e-9) ? (FrTarget / rhoPP) : 0;

        const rho = new Float64Array(z);
        const F0_L = new Float64Array(z);
        const F0_R = new Float64Array(z);
        let rhoMean = 0;
        for (let i = 0; i < z; i++) {
            rho[i] = sRad * rhoRaw[i];
            rhoMean += rho[i];
            const tc = sRad * tCoupledRaw[i];
            F0_L[i] = tc + rho[i] * tanAlpha;
            F0_R[i] = tc - rho[i] * tanAlpha;
        }
        rhoMean /= z;
        for (let i = 0; i < z; i++) rho[i] -= rhoMean;

        const e_ecc = sRad * h1EccWeight;
        const psi_ecc = h1EccPhaseRad;

        // Deterministic unit scatter arrays per flank (normalized to max |diff| = 1)
        const makeUnitScatter = (sVal) => {
            const rng = mulberry32(sVal);
            const arr = new Float64Array(z);
            let mean = 0;
            for (let i = 0; i < z; i++) {
                const u1 = Math.max(1e-7, rng());
                const u2 = rng();
                const gVal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
                arr[i] = gVal;
                mean += gVal;
            }
            mean /= z;
            for (let i = 0; i < z; i++) arr[i] -= mean;
            const m = computePitchMetrics(arr);
            const norm = m.fpMax > 1e-9 ? (1 / m.fpMax) : 1;
            for (let i = 0; i < z; i++) arr[i] *= norm;
            return arr;
        };

        const scL = makeUnitScatter(seed);
        const scR = params.sameAsOtherFlank ? scL : makeUnitScatter(seed + 7919);

        // Step 2: Best-fit (sIdx, sScL, sScR) >= 0 to match FpL, FpR, fpL, fpR
        const evalCandidate = (sIdx, sScL, sScR) => {
            const FL = new Float64Array(z);
            const FR = new Float64Array(z);
            for (let i = 0; i < z; i++) {
                const idxTerm = hasIdx ? (sIdx * tIdxRaw[i]) : 0;
                FL[i] = F0_L[i] + idxTerm + sScL * scL[i];
                FR[i] = F0_R[i] + idxTerm + sScR * scR[i];
            }
            const mL = computePitchMetrics(FL);
            const mR = computePitchMetrics(FR);
            const wFpL = Math.max(1, FpLTarget);
            const wFpR = Math.max(1, FpRTarget);
            const wfpL = Math.max(1, fpLTarget);
            const wfpR = Math.max(1, fpRTarget);
            const cost =
                Math.pow((mL.Fp - FpLTarget) / wFpL, 2) +
                Math.pow((mR.Fp - FpRTarget) / wFpR, 2) +
                Math.pow((mL.fpMax - fpLTarget) / wfpL, 2) +
                Math.pow((mR.fpMax - fpRTarget) / wfpR, 2);
            return { cost, FL, FR, mL, mR };
        };

        // Fast coordinate descent with shrinking steps
        let sIdx = 0;
        let sScL = Math.max(0, fpLTarget * 0.7);
        let sScR = Math.max(0, fpRTarget * 0.7);
        if (hasIdx) {
            const m0L = computePitchMetrics(F0_L);
            const m0R = computePitchMetrics(F0_R);
            const remFp = Math.max(0, 0.5 * ((FpLTarget - m0L.Fp) + (FpRTarget - m0R.Fp)));
            sIdx = remFp * 0.5;
        }

        const anyPitchTarget = (FpLTarget > 0 || FpRTarget > 0 || fpLTarget > 0 || fpRTarget > 0);
        if (anyPitchTarget) {
            let best = evalCandidate(sIdx, sScL, sScR);
            let stepIdx = hasIdx ? Math.max(2, Math.max(FpLTarget, FpRTarget) * 0.4) : 0;
            let stepL = Math.max(1, Math.max(fpLTarget, FpLTarget) * 0.35);
            let stepR = Math.max(1, Math.max(fpRTarget, FpRTarget) * 0.35);

            for (let iter = 0; iter < 28; iter++) {
                let improved = false;
                if (hasIdx && stepIdx > 1e-4) {
                    for (const dir of [-1, 1]) {
                        const candVal = Math.max(0, sIdx + dir * stepIdx);
                        const c = evalCandidate(candVal, sScL, sScR);
                        if (c.cost < best.cost - 1e-10) {
                            sIdx = candVal; best = c; improved = true;
                        }
                    }
                }
                if (stepL > 1e-4) {
                    for (const dir of [-1, 1]) {
                        const candVal = Math.max(0, sScL + dir * stepL);
                        const c = evalCandidate(sIdx, candVal, sScR);
                        if (c.cost < best.cost - 1e-10) {
                            sScL = candVal; best = c; improved = true;
                        }
                    }
                }
                if (stepR > 1e-4) {
                    for (const dir of [-1, 1]) {
                        const candVal = Math.max(0, sScR + dir * stepR);
                        const c = evalCandidate(sIdx, sScL, candVal);
                        if (c.cost < best.cost - 1e-10) {
                            sScR = candVal; best = c; improved = true;
                        }
                    }
                }
                if (!improved) {
                    stepIdx *= 0.5;
                    stepL *= 0.5;
                    stepR *= 0.5;
                    if (stepIdx < 1e-3 && stepL < 1e-3 && stepR < 1e-3) break;
                }
            }
        } else {
            sIdx = 0; sScL = 0; sScR = 0;
        }

        const finalEval = evalCandidate(sIdx, sScL, sScR);
        // Center F_L and F_R around 0 mean
        let meanFL = 0, meanFR = 0;
        for (let i = 0; i < z; i++) {
            meanFL += finalEval.FL[i];
            meanFR += finalEval.FR[i];
        }
        meanFL /= z; meanFR /= z;
        for (let i = 0; i < z; i++) {
            finalEval.FL[i] -= meanFL;
            finalEval.FR[i] -= meanFR;
        }

        // Also compute non-eccentric part of F_L and F_R for TE engine (so order-1 eccentricity isn't double-counted)
        const F_L_noEcc = new Float64Array(z);
        const F_R_noEcc = new Float64Array(z);
        for (let i = 0; i < z; i++) {
            const th = (2 * Math.PI * i) / z;
            const eccL_tan = e_ecc > 0 ? (-(e_ecc / cosAlpha) * Math.sin(th - psi_ecc - alphaRad)) : 0;
            const eccR_tan = e_ecc > 0 ? (-(e_ecc / cosAlpha) * Math.sin(th - psi_ecc + alphaRad)) : 0;
            F_L_noEcc[i] = finalEval.FL[i] - eccL_tan;
            F_R_noEcc[i] = finalEval.FR[i] - eccR_tan;
        }

        let rMinF = Infinity, rMaxF = -Infinity;
        for (let i = 0; i < z; i++) {
            if (rho[i] < rMinF) rMinF = rho[i];
            if (rho[i] > rMaxF) rMaxF = rho[i];
        }
        const FrRec = rMaxF - rMinF;

        return {
            z,
            alphaDeg,
            alphaRad,
            cosAlpha,
            seed,
            FrTarget, FpLTarget, FpRTarget, fpLTarget, fpRTarget,
            FrRec,
            FpLRec: finalEval.mL.Fp,
            FpRRec: finalEval.mR.Fp,
            fpLRec: finalEval.mL.fpMax,
            fpRRec: finalEval.mR.fpMax,
            rho,
            F_L: finalEval.FL,
            F_R: finalEval.FR,
            F_L_noEcc,
            F_R_noEcc,
            fp_L: finalEval.mL.fp,
            fp_R: finalEval.mR.fp,
            e_ecc,
            psi_ecc,
            sRad, sIdx, sScL, sScR,
            grades: {
                Fr: computeIsoGrade(FrRec, gearData.FrT, gearData.qGrade),
                FpL: computeIsoGrade(finalEval.mL.Fp, gearData.FpT, gearData.qGrade),
                FpR: computeIsoGrade(finalEval.mR.Fp, gearData.FpT, gearData.qGrade),
                fpL: computeIsoGrade(finalEval.mL.fpMax, gearData.fptT, gearData.qGrade),
                fpR: computeIsoGrade(finalEval.mR.fpMax, gearData.fptT, gearData.qGrade)
            }
        };
    }

    // =========================================================================
    // 6. SLOPE VARIATION (vHalpha with eccentricity coupling, vHbeta)
    // =========================================================================
    function computeProfileSlopeVariation(params, profileRes, pitchRes) {
        const z = Math.max(4, Math.round(Math.abs(Number(pitchRes?.z || params.z || 20))));
        const vHalpha = Math.max(0, Number(params.vHalpha) || 0);
        const fHmean = Number(profileRes.fHalphaEval) || 0;
        const flank = profileRes.flank || 'L';
        const deltaXi = Number(profileRes.deltaXiRad) || 0;
        const e_ecc = Number(pitchRes?.e_ecc) || 0;
        const psi_ecc = Number(pitchRes?.psi_ecc) || 0;
        const alphaRad = Number(pitchRes?.alphaRad) || (20 * Math.PI / 180);

        const signFlank = (flank === 'L') ? 1 : -1;
        const dfH_ecc = new Float64Array(z);
        let eccMin = Infinity, eccMax = -Infinity;
        for (let i = 0; i < z; i++) {
            const th = (2 * Math.PI * i) / z;
            const val = signFlank * e_ecc * deltaXi * Math.cos(th - psi_ecc - signFlank * alphaRad);
            dfH_ecc[i] = val;
            if (val < eccMin) eccMin = val;
            if (val > eccMax) eccMax = val;
        }
        const eccPP = eccMax - eccMin;

        const mode = params.vMode || 'harmonic';
        const order = Math.max(1, Math.round(Number(params.vOrder) || 1));
        const phaseRad = (Number(params.vPhaseDeg) || 0) * (Math.PI / 180);
        const seed = Math.max(1, Math.round(Number(params.vSeed) || 303));

        const remUnit = new Float64Array(z);
        if (mode === 'random') {
            const rng = mulberry32(seed);
            let m = 0;
            for (let i = 0; i < z; i++) {
                remUnit[i] = rng() - 0.5;
                m += remUnit[i];
            }
            m /= z;
            for (let i = 0; i < z; i++) remUnit[i] -= m;
        } else {
            for (let i = 0; i < z; i++) {
                const th = (2 * Math.PI * i) / z;
                remUnit[i] = Math.sin(order * th + phaseRad);
            }
        }
        let uMin = Infinity, uMax = -Infinity;
        for (let i = 0; i < z; i++) {
            if (remUnit[i] < uMin) uMin = remUnit[i];
            if (remUnit[i] > uMax) uMax = remUnit[i];
        }
        const uPP = uMax - uMin;
        if (uPP > 1e-9) {
            for (let i = 0; i < z; i++) remUnit[i] /= uPP;
        }

        const evalPP = (a) => {
            let mn = Infinity, mx = -Infinity;
            for (let i = 0; i < z; i++) {
                const v = dfH_ecc[i] + a * remUnit[i];
                if (v < mn) mn = v;
                if (v > mx) mx = v;
            }
            return mx - mn;
        };

        let aFit = 0;
        let eccExceedsWarning = false;
        if (vHalpha > 1e-6) {
            if (eccPP > vHalpha + 0.05) {
                eccExceedsWarning = true;
                aFit = 0;
            } else if (uPP > 1e-9 && vHalpha > eccPP + 1e-6) {
                let lo = 0;
                let hi = Math.max(vHalpha * 2, 1);
                while (evalPP(hi) < vHalpha && hi < vHalpha * 20) hi *= 2;
                for (let iter = 0; iter < 30; iter++) {
                    const mid = 0.5 * (lo + hi);
                    if (evalPP(mid) < vHalpha) lo = mid;
                    else hi = mid;
                }
                aFit = 0.5 * (lo + hi);
            }
        }

        const dfH_rem = new Float64Array(z);
        const fH_perTooth = new Float64Array(z);
        const fH_remOnly = new Float64Array(z);
        let meanTot = 0, meanRem = 0;
        for (let i = 0; i < z; i++) {
            dfH_rem[i] = aFit * remUnit[i];
            meanTot += dfH_ecc[i] + dfH_rem[i];
            meanRem += dfH_rem[i];
        }
        meanTot /= z; meanRem /= z;
        let tMin = Infinity, tMax = -Infinity;
        for (let i = 0; i < z; i++) {
            const dev = (dfH_ecc[i] + dfH_rem[i]) - meanTot;
            fH_perTooth[i] = fHmean + dev;
            fH_remOnly[i] = fHmean + (dfH_rem[i] - meanRem);
            if (dev < tMin) tMin = dev;
            if (dev > tMax) tMax = dev;
        }

        return {
            z,
            vHalphaIn: vHalpha,
            eccPP,
            totalPP: tMax - tMin,
            eccExceedsWarning,
            dfH_ecc,
            dfH_rem,
            fH_perTooth,
            fH_remOnly // used by TE engine when order-1 eccentricity is applied rigidly
        };
    }

    function computeHelixSlopeVariation(params, helixRes, zCount) {
        const z = Math.max(4, Math.round(Math.abs(Number(zCount) || 20)));
        const vHbeta = Math.max(0, Number(params.vHbeta) || 0);
        const fHmean = Number(helixRes.fHbetaEvalPlusTop) || 0;
        const mode = params.vMode || 'harmonic';
        const order = Math.max(1, Math.round(Number(params.vOrder) || 1));
        const phaseRad = (Number(params.vPhaseDeg) || 0) * (Math.PI / 180);
        const seed = Math.max(1, Math.round(Number(params.vSeed) || 404));

        const arr = new Float64Array(z);
        if (mode === 'random') {
            const rng = mulberry32(seed);
            for (let i = 0; i < z; i++) arr[i] = rng() - 0.5;
        } else {
            for (let i = 0; i < z; i++) {
                arr[i] = Math.sin((2 * Math.PI * order * i) / z + phaseRad);
            }
        }
        let mn = Infinity, mx = -Infinity, mean = 0;
        for (let i = 0; i < z; i++) {
            if (arr[i] < mn) mn = arr[i];
            if (arr[i] > mx) mx = arr[i];
            mean += arr[i];
        }
        mean /= z;
        const pp = mx - mn;
        const scale = (vHbeta > 0 && pp > 1e-9) ? (vHbeta / pp) : 0;

        const fH_perTooth = new Float64Array(z);
        for (let i = 0; i < z; i++) {
            fH_perTooth[i] = fHmean + (arr[i] - mean) * scale;
        }
        return { z, vHbetaIn: vHbeta, totalPP: scale * pp, fH_perTooth };
    }

    // =========================================================================
    // 7. EURO-STYLE SVG CHART BUILDERS (PROFILE, HELIX, PITCH, RUNOUT)
    // =========================================================================
    function buildInspectionProfileSVG(res, gearData, slopeVar) {
        const W = 540, H = 480;
        const pad = { top: 36, right: 205, bottom: 56, left: 64 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;
        const u = getUnitHelpers();

        const xSpanRaw = Math.max(4, res.xMaxVal - res.xMinVal);
        const xPad = Math.max(2, xSpanRaw * 0.16);
        const xMin = res.xMinVal - xPad;
        const xMax = res.xMaxVal + xPad;
        const xSpan = Math.max(1e-6, xMax - xMin);

        const sx = (x) => pad.left + ((x - xMin) / xSpan) * pw;
        const sy = (frac) => pad.top + ph - frac * ph;
        const fracOfD = (dVal) => Math.abs(res.dTop - res.dBot) > 1e-9 ? (dVal - res.dBot) / (res.dTop - res.dBot) : 0;
        const dDec = Math.abs(res.dTop - res.dBot) < 4 ? 2 : 1;

        // Grid
        let gridSvg = '';
        for (let i = 0; i <= 4; i++) {
            const xv = xMin + (i / 4) * xSpan;
            const xx = sx(xv);
            gridSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${xx.toFixed(1)}" y="${(pad.top + ph + 15).toFixed(1)}" text-anchor="middle" font-size="8.6" fill="#64748b">${u.fmtUm(xv, 1)}</text>`;
        }
        if (xMin < 0 && xMax > 0) {
            const x0 = sx(0);
            gridSvg += `<line x1="${x0.toFixed(1)}" y1="${pad.top}" x2="${x0.toFixed(1)}" y2="${pad.top + ph}" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3,3"/>`;
        }
        for (let i = 0; i <= 6; i++) {
            const frac = i / 6;
            const yy = sy(frac);
            const dVal = res.dBot + frac * (res.dTop - res.dBot);
            gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${(pad.left - 6).toFixed(1)}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-size="8.6" fill="#64748b">${u.fmtLen(dVal, dDec)}</text>`;
        }

        // Evaluation window highlight
        const fStart = Math.max(0, Math.min(1, fracOfD(res.dStart)));
        const fEnd = Math.max(0, Math.min(1, fracOfD(res.dEnd)));
        const yEvTop = sy(Math.max(fStart, fEnd));
        const yEvBot = sy(Math.min(fStart, fEnd));
        const evalRectSvg = `<rect x="${pad.left}" y="${yEvTop.toFixed(1)}" width="${pw}" height="${Math.max(0, yEvBot - yEvTop).toFixed(1)}" fill="#f8fafc"/>`;

        const evalSamples = res.samples.filter(p => p.inEval);
        const pathOf = (arr, key) => arr.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${sx(p[key]).toFixed(1)},${sy(p.frac).toFixed(1)}`).join(' ');

        // Shaded ff parallelogram (following design + mean line) within eval range
        let ffPolySvg = '';
        let fBandSvg = '';
        let meanSvg = '';
        if (evalSamples.length >= 2) {
            const loPts = evalSamples.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.ffLo).toFixed(1)},${sy(p.frac).toFixed(1)}`).join(' ');
            const hiPts = evalSamples.slice().reverse().map(p => `L${sx(p.ffHi).toFixed(1)},${sy(p.frac).toFixed(1)}`).join(' ');
            ffPolySvg = `<path d="${loPts} ${hiPts} Z" fill="rgba(37, 99, 235, 0.14)" stroke="#2563eb" stroke-width="1.1"/>`;
            fBandSvg = `
                <path d="${pathOf(evalSamples, 'FLo')}" fill="none" stroke="#d97706" stroke-width="1.3" stroke-dasharray="5,3"/>
                <path d="${pathOf(evalSamples, 'FHi')}" fill="none" stroke="#d97706" stroke-width="1.3" stroke-dasharray="5,3"/>
            `;
            meanSvg = `<path d="${pathOf(evalSamples, 'meanLine')}" fill="none" stroke="#1d4ed8" stroke-width="1.3" stroke-dasharray="4,2"/>`;
        }

        // Evaluation limit markers (labels placed inside right edge of plot to stay clear of summary card & legend)
        const yEndLbl = Math.max(pad.top + 11, yEvTop - 4);
        const yStartLbl = Math.min(pad.top + ph - 4, yEvBot + 11);
        const evalLinesSvg = `
            <line x1="${pad.left}" y1="${yEvTop.toFixed(1)}" x2="${pad.left + pw}" y2="${yEvTop.toFixed(1)}" stroke="#dc2626" stroke-width="1.1" stroke-dasharray="4,2"/>
            <line x1="${pad.left}" y1="${yEvBot.toFixed(1)}" x2="${pad.left + pw}" y2="${yEvBot.toFixed(1)}" stroke="#0284c7" stroke-width="1.1" stroke-dasharray="4,2"/>
            <text x="${(pad.left + pw - 5).toFixed(1)}" y="${yEndLbl.toFixed(1)}" text-anchor="end" font-size="8.6" font-weight="600" fill="#dc2626" paint-order="stroke" stroke="#ffffff" stroke-width="3">End ${u.fmtLen(res.dEnd, 2)} (${diamToRollDeg(res.dEnd, gearData.db).toFixed(1)}\u00b0)</text>
            <text x="${(pad.left + pw - 5).toFixed(1)}" y="${yStartLbl.toFixed(1)}" text-anchor="end" font-size="8.6" font-weight="600" fill="#0284c7" paint-order="stroke" stroke="#ffffff" stroke-width="3">Start ${u.fmtLen(res.dStart, 2)} (${diamToRollDeg(res.dStart, gearData.db).toFixed(1)}\u00b0)</text>
        `;

        // Scale bar at top
        const niceBarUm = xSpan > 40 ? 20 : (xSpan > 15 ? 10 : (xSpan > 6 ? 5 : 2));
        const barPx = (niceBarUm / xSpan) * pw;
        const scaleBarSvg = `
            <line x1="${pad.left}" y1="20" x2="${(pad.left + barPx).toFixed(1)}" y2="20" stroke="#0f172a" stroke-width="2.0"/>
            <line x1="${pad.left}" y1="16" x2="${pad.left}" y2="24" stroke="#0f172a" stroke-width="1.4"/>
            <line x1="${(pad.left + barPx).toFixed(1)}" y1="16" x2="${(pad.left + barPx).toFixed(1)}" y2="24" stroke="#0f172a" stroke-width="1.4"/>
            <text x="${(pad.left + barPx + 6).toFixed(1)}" y="23.5" font-size="9.0" font-weight="600" fill="#0f172a">${u.fmtUm(niceBarUm, 1)} ${u.microUnit}</text>
        `;

        // Right-hand summary card
        const rx = pad.left + pw + 12;
        const badgeCol = (pass) => pass ? '#15803d' : '#b91c1c';
        const gF = res.grades.F, gff = res.grades.ff, gfH = res.grades.fH;
        const vText = slopeVar ? `${u.fmtUm(slopeVar.totalPP, 1)} ${u.microUnit}` : '--';
        const eccNote = (slopeVar && slopeVar.eccPP > 0.05)
            ? `<text x="${rx + 8}" y="294" font-size="8.4" fill="${slopeVar.eccExceedsWarning ? '#b91c1c' : '#475569'}">Ecc. part: ${u.fmtUm(slopeVar.eccPP, 1)} ${u.microUnit}${slopeVar.eccExceedsWarning ? ' (> vH\u03b1!)' : ''}</text>`
            : '';

        const summarySvg = `
            <rect x="${rx}" y="78" width="184" height="232" rx="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
            <text x="${rx + 8}" y="96" font-size="10.2" font-weight="700" fill="#0f172a">Profile Evaluation (${res.flank === 'L' ? 'Left' : 'Right'})</text>
            <text x="${rx + 8}" y="112" font-size="8.6" fill="#475569">L\u03b1 = ${u.fmtLen(res.L_alpha, 2)} ${u.lenUnit} (\u0394\u03be = ${res.deltaXiDeg.toFixed(1)}\u00b0)</text>
            <line x1="${rx + 8}" y1="120" x2="${rx + 176}" y2="120" stroke="#e2e8f0" stroke-width="1"/>

            <text x="${rx + 8}" y="138" font-size="9.6" font-weight="700" fill="#b45309">F\u03b1 (Total):</text>
            <text x="${rx + 125}" y="138" font-size="10.0" font-weight="700" fill="#0f172a" text-anchor="end">${u.fmtUm(res.FalphaEval, 1)} ${u.microUnit}</text>
            <text x="${rx + 174}" y="138" font-size="9.2" font-weight="700" fill="${badgeCol(gF.pass)}" text-anchor="end">${gF.gradeText}</text>
            <text x="${rx + 8}" y="151" font-size="8.2" fill="#64748b">Tol (Q${gearData.qGrade}): ${u.fmtUm(gearData.F_alphaT, 1)} ${u.microUnit}</text>

            <text x="${rx + 8}" y="172" font-size="9.6" font-weight="700" fill="#1d4ed8">ff\u03b1 (Form):</text>
            <text x="${rx + 125}" y="172" font-size="9.6" font-weight="600" fill="#0f172a" text-anchor="end">${u.fmtUm(res.ffalphaEval, 1)} ${u.microUnit}</text>
            <text x="${rx + 174}" y="172" font-size="9.2" font-weight="700" fill="${badgeCol(gff.pass)}" text-anchor="end">${gff.gradeText}</text>
            <text x="${rx + 8}" y="185" font-size="8.2" fill="#64748b">Tol (Q${gearData.qGrade}): ${u.fmtUm(gearData.ffalphaT, 1)} ${u.microUnit}</text>

            <text x="${rx + 8}" y="206" font-size="9.6" font-weight="700" fill="#0f172a">fH\u03b1 (Slope):</text>
            <text x="${rx + 125}" y="206" font-size="9.6" font-weight="600" fill="#0f172a" text-anchor="end">${u.fmtUm(res.fHalphaEval, 1)} ${u.microUnit}</text>
            <text x="${rx + 174}" y="206" font-size="9.2" font-weight="700" fill="${badgeCol(gfH.pass)}" text-anchor="end">${gfH.gradeText}</text>
            <text x="${rx + 8}" y="219" font-size="8.2" fill="#64748b">Tol (Q${gearData.qGrade}): \u00b1${u.fmtUm(gearData.fHalphaT, 1)} ${u.microUnit}</text>

            <line x1="${rx + 8}" y1="230" x2="${rx + 176}" y2="230" stroke="#e2e8f0" stroke-width="1"/>
            <text x="${rx + 8}" y="246" font-size="8.8" fill="#334155">\u03bb\u03b1 = ${u.fmtLen(res.lambda, 2)} ${u.lenUnit}, \u03c6\u03b1 = ${res.phaseDeg.toFixed(0)}\u00b0</text>
            <text x="${rx + 8}" y="262" font-size="8.8" fill="#334155">vH\u03b1 (spread): ${vText}</text>
            <text x="${rx + 8}" y="278" font-size="8.4" fill="#64748b">+ Material to right</text>
            ${eccNote}
        `;

        // Legend at bottom right
        const legendSvg = `
            <line x1="${rx}" y1="334" x2="${rx + 18}" y2="334" stroke="#0f172a" stroke-width="2.0"/>
            <text x="${rx + 24}" y="337.5" font-size="8.8" fill="#0f172a">Reconstructed Trace</text>
            <line x1="${rx}" y1="350" x2="${rx + 18}" y2="350" stroke="#1d4ed8" stroke-width="1.4" stroke-dasharray="4,2"/>
            <text x="${rx + 24}" y="353.5" font-size="8.8" fill="#1d4ed8">Mean Slope Line (fH\u03b1)</text>
            <rect x="${rx}" y="361" width="18" height="9" fill="rgba(37, 99, 235, 0.16)" stroke="#2563eb" stroke-width="1"/>
            <text x="${rx + 24}" y="369" font-size="8.8" fill="#2563eb">Form Band (ff\u03b1)</text>
            <line x1="${rx}" y1="382" x2="${rx + 18}" y2="382" stroke="#d97706" stroke-width="1.4" stroke-dasharray="5,3"/>
            <text x="${rx + 24}" y="385.5" font-size="8.8" fill="#b45309">Total Band (F\u03b1)</text>
            <line x1="${rx}" y1="398" x2="${rx + 18}" y2="398" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="3,2"/>
            <text x="${rx + 24}" y="401.5" font-size="8.8" fill="#64748b">Design Profile</text>
        `;

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                ${evalRectSvg}
                <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="none" stroke="#334155" stroke-width="1.2"/>
                ${gridSvg}
                ${scaleBarSvg}
                ${ffPolySvg}
                ${fBandSvg}
                <path d="${pathOf(res.samples, 'designNeg')}" fill="none" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3,2"/>
                ${meanSvg}
                <path d="${pathOf(res.samples, 'trace')}" fill="none" stroke="#0f172a" stroke-width="1.9"/>
                ${evalLinesSvg}
                ${summarySvg}
                ${legendSvg}
                <text x="${pad.left + pw / 2}" y="${H - 12}" text-anchor="middle" font-size="10.0" font-weight="600" fill="#0f172a">Profile Deviation (${u.microUnit}) [+ Material Right]</text>
                <text x="15" y="${pad.top + ph / 2}" text-anchor="middle" font-size="10.0" font-weight="600" fill="#0f172a" transform="rotate(-90 15 ${pad.top + ph / 2})">Diameter (${u.lenUnit})</text>
            </svg>
        `;
    }

    function buildInspectionHelixSVG(res, gearData, slopeVar) {
        const W = 540, H = 450;
        const pad = { top: 36, right: 205, bottom: 56, left: 64 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;
        const u = getUnitHelpers();

        const xSpanRaw = Math.max(4, res.xMaxVal - res.xMinVal);
        const xPad = Math.max(2, xSpanRaw * 0.16);
        const xMin = res.xMinVal - xPad;
        const xMax = res.xMaxVal + xPad;
        const xSpan = Math.max(1e-6, xMax - xMin);

        const sx = (x) => pad.left + ((x - xMin) / xSpan) * pw;
        const sy = (frac) => pad.top + ph - frac * ph;

        let gridSvg = '';
        for (let i = 0; i <= 4; i++) {
            const xv = xMin + (i / 4) * xSpan;
            const xx = sx(xv);
            gridSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${xx.toFixed(1)}" y="${(pad.top + ph + 15).toFixed(1)}" text-anchor="middle" font-size="8.6" fill="#64748b">${u.fmtUm(xv, 1)}</text>`;
        }
        if (xMin < 0 && xMax > 0) {
            const x0 = sx(0);
            gridSvg += `<line x1="${x0.toFixed(1)}" y1="${pad.top}" x2="${x0.toFixed(1)}" y2="${pad.top + ph}" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3,3"/>`;
        }
        for (let i = 0; i <= 5; i++) {
            const frac = i / 5;
            const yy = sy(frac);
            const yVal = frac * res.b;
            gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
            gridSvg += `<text x="${(pad.left - 6).toFixed(1)}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-size="8.6" fill="#64748b">${u.fmtLen(yVal, 1)}</text>`;
        }

        const fStart = res.yStart / res.b;
        const fEnd = res.yEnd / res.b;
        const yEvTop = sy(fEnd);
        const yEvBot = sy(fStart);
        const evalRectSvg = `<rect x="${pad.left}" y="${yEvTop.toFixed(1)}" width="${pw}" height="${Math.max(0, yEvBot - yEvTop).toFixed(1)}" fill="#f8fafc"/>`;

        const evalSamples = res.samples.filter(p => p.inEval);
        const pathOf = (arr, key) => arr.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${sx(p[key]).toFixed(1)},${sy(p.frac).toFixed(1)}`).join(' ');

        let ffPolySvg = '', fBandSvg = '', meanSvg = '';
        if (evalSamples.length >= 2) {
            const loPts = evalSamples.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.ffLo).toFixed(1)},${sy(p.frac).toFixed(1)}`).join(' ');
            const hiPts = evalSamples.slice().reverse().map(p => `L${sx(p.ffHi).toFixed(1)},${sy(p.frac).toFixed(1)}`).join(' ');
            ffPolySvg = `<path d="${loPts} ${hiPts} Z" fill="rgba(13, 148, 136, 0.14)" stroke="#0f766e" stroke-width="1.1"/>`;
            fBandSvg = `
                <path d="${pathOf(evalSamples, 'FLo')}" fill="none" stroke="#d97706" stroke-width="1.3" stroke-dasharray="5,3"/>
                <path d="${pathOf(evalSamples, 'FHi')}" fill="none" stroke="#d97706" stroke-width="1.3" stroke-dasharray="5,3"/>
            `;
            meanSvg = `<path d="${pathOf(evalSamples, 'meanCurve')}" fill="none" stroke="#0f766e" stroke-width="1.3" stroke-dasharray="4,2"/>`;
        }

        const yEndLbl = Math.max(pad.top + 11, yEvTop - 4);
        const yStartLbl = Math.min(pad.top + ph - 4, yEvBot + 11);
        const evalLinesSvg = `
            <line x1="${pad.left}" y1="${yEvTop.toFixed(1)}" x2="${pad.left + pw}" y2="${yEvTop.toFixed(1)}" stroke="#dc2626" stroke-width="1.1" stroke-dasharray="4,2"/>
            <line x1="${pad.left}" y1="${yEvBot.toFixed(1)}" x2="${pad.left + pw}" y2="${yEvBot.toFixed(1)}" stroke="#0284c7" stroke-width="1.1" stroke-dasharray="4,2"/>
            <text x="${(pad.left + pw - 5).toFixed(1)}" y="${yEndLbl.toFixed(1)}" text-anchor="end" font-size="8.6" font-weight="600" fill="#dc2626" paint-order="stroke" stroke="#ffffff" stroke-width="3">End ${u.fmtLen(res.yEnd, 1)} (${((res.yEnd / res.b) * 100).toFixed(0)}%)</text>
            <text x="${(pad.left + pw - 5).toFixed(1)}" y="${yStartLbl.toFixed(1)}" text-anchor="end" font-size="8.6" font-weight="600" fill="#0284c7" paint-order="stroke" stroke="#ffffff" stroke-width="3">Start ${u.fmtLen(res.yStart, 1)} (${((res.yStart / res.b) * 100).toFixed(0)}%)</text>
        `;

        const niceBarUm = xSpan > 40 ? 20 : (xSpan > 15 ? 10 : (xSpan > 6 ? 5 : 2));
        const barPx = (niceBarUm / xSpan) * pw;
        const scaleBarSvg = `
            <line x1="${pad.left}" y1="20" x2="${(pad.left + barPx).toFixed(1)}" y2="20" stroke="#0f172a" stroke-width="2.0"/>
            <line x1="${pad.left}" y1="16" x2="${pad.left}" y2="24" stroke="#0f172a" stroke-width="1.4"/>
            <line x1="${(pad.left + barPx).toFixed(1)}" y1="16" x2="${(pad.left + barPx).toFixed(1)}" y2="24" stroke="#0f172a" stroke-width="1.4"/>
            <text x="${(pad.left + barPx + 6).toFixed(1)}" y="23.5" font-size="9.0" font-weight="600" fill="#0f172a">${u.fmtUm(niceBarUm, 1)} ${u.microUnit}</text>
        `;

        const rx = pad.left + pw + 12;
        const badgeCol = (pass) => pass ? '#15803d' : '#b91c1c';
        const gF = res.grades.F, gff = res.grades.ff, gfH = res.grades.fH;
        const convLabel = res.signConvention === 'vdi' ? 'VDI/ISO (+RH)' : 'Profile (+Top)';
        const vText = slopeVar ? `${u.fmtUm(slopeVar.totalPP, 1)} ${u.microUnit}` : '--';

        const summarySvg = `
            <rect x="${rx}" y="72" width="184" height="232" rx="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
            <text x="${rx + 8}" y="90" font-size="10.2" font-weight="700" fill="#0f172a">Helix Evaluation (${res.flank === 'L' ? 'Left' : 'Right'})</text>
            <text x="${rx + 8}" y="106" font-size="8.4" fill="#475569">L\u03b2 = ${u.fmtLen(res.L_beta, 2)} ${u.lenUnit} | ${convLabel}</text>
            <line x1="${rx + 8}" y1="114" x2="${rx + 176}" y2="114" stroke="#e2e8f0" stroke-width="1"/>

            <text x="${rx + 8}" y="132" font-size="9.6" font-weight="700" fill="#b45309">F\u03b2 (Total):</text>
            <text x="${rx + 125}" y="132" font-size="10.0" font-weight="700" fill="#0f172a" text-anchor="end">${u.fmtUm(res.FbetaEval, 1)} ${u.microUnit}</text>
            <text x="${rx + 174}" y="132" font-size="9.2" font-weight="700" fill="${badgeCol(gF.pass)}" text-anchor="end">${gF.gradeText}</text>
            <text x="${rx + 8}" y="145" font-size="8.2" fill="#64748b">Tol (Q${gearData.qGrade}): ${u.fmtUm(gearData.F_betaT, 1)} ${u.microUnit}</text>

            <text x="${rx + 8}" y="166" font-size="9.6" font-weight="700" fill="#0f766e">ff\u03b2 (Form):</text>
            <text x="${rx + 125}" y="166" font-size="9.6" font-weight="600" fill="#0f172a" text-anchor="end">${u.fmtUm(res.ffbetaEval, 1)} ${u.microUnit}</text>
            <text x="${rx + 174}" y="166" font-size="9.2" font-weight="700" fill="${badgeCol(gff.pass)}" text-anchor="end">${gff.gradeText}</text>
            <text x="${rx + 8}" y="179" font-size="8.2" fill="#64748b">Tol (Q${gearData.qGrade}): ${u.fmtUm(gearData.ffbetaT, 1)} ${u.microUnit}</text>

            <text x="${rx + 8}" y="200" font-size="9.6" font-weight="700" fill="#0f172a">fH\u03b2 (Slope):</text>
            <text x="${rx + 125}" y="200" font-size="9.6" font-weight="600" fill="#0f172a" text-anchor="end">${u.fmtUm(res.fHbetaIn, 1)} ${u.microUnit}</text>
            <text x="${rx + 174}" y="200" font-size="9.2" font-weight="700" fill="${badgeCol(gfH.pass)}" text-anchor="end">${gfH.gradeText}</text>
            <text x="${rx + 8}" y="213" font-size="8.2" fill="#64748b">Tol (Q${gearData.qGrade}): \u00b1${u.fmtUm(gearData.fHbetaT, 1)} ${u.microUnit}</text>

            <line x1="${rx + 8}" y1="224" x2="${rx + 176}" y2="224" stroke="#e2e8f0" stroke-width="1"/>
            <text x="${rx + 8}" y="240" font-size="8.8" fill="#334155">Crown C\u03b2 = ${u.fmtUm(res.Cbeta, 1)} ${u.microUnit}</text>
            <text x="${rx + 8}" y="256" font-size="8.8" fill="#334155">\u03bb\u03b2 = ${u.fmtLen(res.lambda, 2)} ${u.lenUnit}, \u03c6\u03b2 = ${res.phaseDeg.toFixed(0)}\u00b0</text>
            <text x="${rx + 8}" y="272" font-size="8.8" fill="#334155">vH\u03b2 (spread): ${vText}</text>
            <text x="${rx + 8}" y="288" font-size="8.2" fill="#64748b">Bottom = ${res.traceFromRefFace ? 'Ref. Face (0)' : 'Opp. Face (b)'}</text>
        `;

        const legendSvg = `
            <line x1="${rx}" y1="322" x2="${rx + 18}" y2="322" stroke="#0f172a" stroke-width="2.0"/>
            <text x="${rx + 24}" y="325.5" font-size="8.8" fill="#0f172a">Reconstructed Trace</text>
            <line x1="${rx}" y1="338" x2="${rx + 18}" y2="338" stroke="#0f766e" stroke-width="1.4" stroke-dasharray="4,2"/>
            <text x="${rx + 24}" y="341.5" font-size="8.8" fill="#0f766e">Crowned Mean Curve</text>
            <rect x="${rx}" y="349" width="18" height="9" fill="rgba(13, 148, 136, 0.16)" stroke="#0f766e" stroke-width="1"/>
            <text x="${rx + 24}" y="357" font-size="8.8" fill="#0f766e">Form Band (ff\u03b2)</text>
            <line x1="${rx}" y1="370" x2="${rx + 18}" y2="370" stroke="#d97706" stroke-width="1.4" stroke-dasharray="5,3"/>
            <text x="${rx + 24}" y="373.5" font-size="8.8" fill="#b45309">Total Band (F\u03b2)</text>
            <line x1="${rx}" y1="386" x2="${rx + 18}" y2="386" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="3,2"/>
            <text x="${rx + 24}" y="389.5" font-size="8.8" fill="#64748b">Crowned Reference</text>
        `;

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                ${evalRectSvg}
                <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="none" stroke="#334155" stroke-width="1.2"/>
                ${gridSvg}
                ${scaleBarSvg}
                ${ffPolySvg}
                ${fBandSvg}
                <path d="${pathOf(res.samples, 'refCurve')}" fill="none" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="3,2"/>
                ${meanSvg}
                <path d="${pathOf(res.samples, 'trace')}" fill="none" stroke="#0f172a" stroke-width="1.9"/>
                ${evalLinesSvg}
                ${summarySvg}
                ${legendSvg}
                <text x="${pad.left + pw / 2}" y="${H - 12}" text-anchor="middle" font-size="10.0" font-weight="600" fill="#0f172a">Helix Deviation (${u.microUnit}) [+ Material Right]</text>
                <text x="15" y="${pad.top + ph / 2}" text-anchor="middle" font-size="10.0" font-weight="600" fill="#0f172a" transform="rotate(-90 15 ${pad.top + ph / 2})">Facewidth Position (${u.lenUnit})</text>
            </svg>
        `;
    }

    function buildPitchChartSVG(pitchRes, flank, gearData) {
        const W = 540, H = 225;
        const pad = { top: 30, right: 20, bottom: 38, left: 54 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;
        const u = getUnitHelpers();

        const isL = (flank === 'L');
        const F_arr = isL ? pitchRes.F_L : pitchRes.F_R;
        const fp_arr = isL ? pitchRes.fp_L : pitchRes.fp_R;
        const FpRec = isL ? pitchRes.FpLRec : pitchRes.FpRRec;
        const fpRec = isL ? pitchRes.fpLRec : pitchRes.fpRRec;
        const gFp = isL ? pitchRes.grades.FpL : pitchRes.grades.FpR;
        const gfp = isL ? pitchRes.grades.fpL : pitchRes.grades.fpR;
        const z = pitchRes.z;

        let maxAbs = Math.max(2, gearData.fptT || 0);
        for (let i = 0; i < z; i++) {
            maxAbs = Math.max(maxAbs, Math.abs(F_arr[i]), Math.abs(fp_arr[i]));
        }
        const yLim = maxAbs * 1.22;
        const sy = (v) => pad.top + ph * 0.5 - (v / yLim) * (ph * 0.5);
        const sx = (i) => pad.left + ((i + 0.5) / z) * pw;
        const barW = Math.max(1.5, Math.min(12, (pw / z) * 0.62));

        let gridSvg = '';
        for (const frac of [-1, -0.5, 0, 0.5, 1]) {
            const v = frac * yLim;
            const yy = sy(v);
            gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="${frac === 0 ? '#64748b' : '#e2e8f0'}" stroke-width="${frac === 0 ? 1.1 : 0.9}"/>`;
            gridSvg += `<text x="${(pad.left - 6).toFixed(1)}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-size="8.4" fill="#64748b">${u.fmtUm(v, 1)}</text>`;
        }

        // ISO +/- fpT dashed lines
        let tolSvg = '';
        if (gearData.fptT > 0 && gearData.fptT < yLim) {
            const yP = sy(gearData.fptT), yN = sy(-gearData.fptT);
            tolSvg = `
                <line x1="${pad.left}" y1="${yP.toFixed(1)}" x2="${pad.left + pw}" y2="${yP.toFixed(1)}" stroke="#dc2626" stroke-width="0.9" stroke-dasharray="4,3" opacity="0.7"/>
                <line x1="${pad.left}" y1="${yN.toFixed(1)}" x2="${pad.left + pw}" y2="${yN.toFixed(1)}" stroke="#dc2626" stroke-width="0.9" stroke-dasharray="4,3" opacity="0.7"/>
            `;
        }

        // Single pitch bars
        let barsSvg = '';
        const y0 = sy(0);
        for (let i = 0; i < z; i++) {
            const xx = sx(i) - barW / 2;
            const yy = sy(fp_arr[i]);
            const h = Math.abs(yy - y0);
            const topY = Math.min(yy, y0);
            const col = (gearData.fptT > 0 && Math.abs(fp_arr[i]) > gearData.fptT) ? 'rgba(220,38,38,0.55)' : 'rgba(59,130,246,0.45)';
            barsSvg += `<rect x="${xx.toFixed(1)}" y="${topY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0.6, h).toFixed(1)}" fill="${col}"/>`;
        }

        // Cumulative pitch polyline
        let fPath = '';
        for (let i = 0; i < z; i++) {
            fPath += `${i === 0 ? 'M' : 'L'}${sx(i).toFixed(1)},${sy(F_arr[i]).toFixed(1)} `;
        }

        // X-axis tooth ticks
        const tickStep = Math.max(1, Math.ceil(z / 12));
        let xTicksSvg = '';
        for (let i = 0; i < z; i += tickStep) {
            xTicksSvg += `<text x="${sx(i).toFixed(1)}" y="${(pad.top + ph + 13).toFixed(1)}" text-anchor="middle" font-size="8.2" fill="#64748b">${i + 1}</text>`;
        }

        const cFp = gFp.pass ? '#15803d' : '#b91c1c';
        const cfp = gfp.pass ? '#15803d' : '#b91c1c';
        const title = `${isL ? 'Left' : 'Right'} Flank Pitch (fp bars & Fp curve)`;

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <text x="${pad.left}" y="18" font-size="10.0" font-weight="700" fill="#0f172a">${title}</text>
                <text x="${W - pad.right}" y="18" text-anchor="end" font-size="9.0" font-weight="600" fill="#334155">
                    fp: ${u.fmtUm(fpRec, 1)} <tspan fill="${cfp}">(${gfp.gradeText})</tspan>  |  Fp: ${u.fmtUm(FpRec, 1)} ${u.microUnit} <tspan fill="${cFp}">(${gFp.gradeText})</tspan>
                </text>
                <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="#ffffff" stroke="#334155" stroke-width="1.1"/>
                ${gridSvg}
                ${tolSvg}
                ${barsSvg}
                <path d="${fPath}" fill="none" stroke="#0f172a" stroke-width="1.8"/>
                ${xTicksSvg}
                <text x="${pad.left + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="9.0" font-weight="600" fill="#0f172a">Tooth Index (1 .. ${z})</text>
                <text x="14" y="${pad.top + ph / 2}" text-anchor="middle" font-size="9.0" font-weight="600" fill="#0f172a" transform="rotate(-90 14 ${pad.top + ph / 2})">Deviation (${u.microUnit})</text>
            </svg>
        `;
    }

    function buildRunoutChartSVG(pitchRes, gearData) {
        const W = 540, H = 205;
        const pad = { top: 30, right: 20, bottom: 38, left: 54 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;
        const u = getUnitHelpers();

        const rho = pitchRes.rho;
        const z = pitchRes.z;
        let maxAbs = 2;
        for (let i = 0; i < z; i++) maxAbs = Math.max(maxAbs, Math.abs(rho[i]));
        const yLim = maxAbs * 1.25;
        const sy = (v) => pad.top + ph * 0.5 - (v / yLim) * (ph * 0.5);
        const sx = (i) => pad.left + ((i + 0.5) / z) * pw;
        const barW = Math.max(1.5, Math.min(12, (pw / z) * 0.58));

        let gridSvg = '';
        for (const frac of [-1, -0.5, 0, 0.5, 1]) {
            const v = frac * yLim;
            const yy = sy(v);
            gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="${frac === 0 ? '#64748b' : '#e2e8f0'}" stroke-width="${frac === 0 ? 1.1 : 0.9}"/>`;
            gridSvg += `<text x="${(pad.left - 6).toFixed(1)}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-size="8.4" fill="#64748b">${u.fmtUm(v, 1)}</text>`;
        }

        let barsSvg = '';
        let pathD = '';
        const y0 = sy(0);
        for (let i = 0; i < z; i++) {
            const xx = sx(i);
            const yy = sy(rho[i]);
            barsSvg += `<rect x="${(xx - barW / 2).toFixed(1)}" y="${Math.min(yy, y0).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0.6, Math.abs(yy - y0)).toFixed(1)}" fill="rgba(16, 185, 129, 0.42)"/>`;
            pathD += `${i === 0 ? 'M' : 'L'}${xx.toFixed(1)},${yy.toFixed(1)} `;
        }

        const tickStep = Math.max(1, Math.ceil(z / 12));
        let xTicksSvg = '';
        for (let i = 0; i < z; i += tickStep) {
            xTicksSvg += `<text x="${sx(i).toFixed(1)}" y="${(pad.top + ph + 13).toFixed(1)}" text-anchor="middle" font-size="8.2" fill="#64748b">${i + 1}</text>`;
        }

        const gFr = pitchRes.grades.Fr;
        const cFr = gFr.pass ? '#15803d' : '#b91c1c';

        return `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;font-family:Arial,Helvetica,sans-serif;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <text x="${pad.left}" y="18" font-size="10.0" font-weight="700" fill="#0f172a">Radial Runout (Fr)</text>
                <text x="${W - pad.right}" y="18" text-anchor="end" font-size="9.0" font-weight="600" fill="#334155">
                    Fr: ${u.fmtUm(pitchRes.FrRec, 1)} ${u.microUnit} (Tol: ${u.fmtUm(gearData.FrT, 1)}) <tspan fill="${cFr}">(${gFr.gradeText})</tspan>
                </text>
                <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="#ffffff" stroke="#334155" stroke-width="1.1"/>
                ${gridSvg}
                ${barsSvg}
                <path d="${pathD}" fill="none" stroke="#047857" stroke-width="1.8"/>
                ${xTicksSvg}
                <text x="${pad.left + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="9.0" font-weight="600" fill="#0f172a">Tooth Space (1 .. ${z})</text>
                <text x="14" y="${pad.top + ph / 2}" text-anchor="middle" font-size="9.0" font-weight="600" fill="#0f172a" transform="rotate(-90 14 ${pad.top + ph / 2})">Radial (${u.microUnit})</text>
            </svg>
        `;
    }

    // =========================================================================
    // 8. AS-INSPECTED TE PLOTS & SPECTRUM BUILDER (PHASE 4)
    // =========================================================================
    function buildInspectionTEPlotsHTML(teRes) {
        if (!teRes || !teRes.success) return '';
        const u = getUnitHelpers();

        const makePlot = (title, legend, xLabel, yLabel, xMin, xMax, yMin, yMax, drawBody, xTicksOpt) => {
            const W = 640, H = 320;
            const wrapLegend = legend.length > 4;
            const pad = { top: wrapLegend ? 56 : 44, right: 20, bottom: 48, left: 64 };
            const pw = W - pad.left - pad.right;
            const ph = H - pad.top - pad.bottom;
            const dx = Math.max(1e-9, xMax - xMin);
            const dy = Math.max(1e-9, yMax - yMin);
            const sx = (x) => pad.left + ((x - xMin) / dx) * pw;
            const sy = (y) => pad.top + ph - ((y - yMin) / dy) * ph;

            let grid = '';
            for (let i = 0; i <= 4; i++) {
                const yv = yMin + (i / 4) * dy;
                const yy = sy(yv);
                grid += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="#d2d7df" stroke-width="1"/>`;
                grid += `<text x="${(pad.left - 8).toFixed(1)}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10.2" fill="#4b5563">${yv.toFixed(1)}</text>`;
            }
            if (Array.isArray(xTicksOpt) && xTicksOpt.length > 0) {
                xTicksOpt.forEach(t => {
                    const xv = (typeof t === 'object') ? t.val : t;
                    const lbl = (typeof t === 'object') ? t.label : String(t);
                    const xx = sx(xv);
                    grid += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="#d2d7df" stroke-width="1"/>`;
                    grid += `<text x="${xx.toFixed(1)}" y="${(pad.top + ph + 16).toFixed(1)}" text-anchor="middle" font-size="10.2" fill="#4b5563">${lbl}</text>`;
                });
            } else {
                for (let i = 0; i <= 5; i++) {
                    const xv = xMin + (i / 5) * dx;
                    const xx = sx(xv);
                    grid += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="#d2d7df" stroke-width="1"/>`;
                    grid += `<text x="${xx.toFixed(1)}" y="${(pad.top + ph + 16).toFixed(1)}" text-anchor="middle" font-size="10.2" fill="#4b5563">${xv.toFixed(1)}</text>`;
                }
            }

            let legSvg = '';
            let lx = pad.left;
            let ly = 30;
            legend.forEach(it => {
                const itemW = 28 + it.label.length * 5.7;
                if (lx + itemW > W - pad.right && lx > pad.left) {
                    lx = pad.left;
                    ly += 14;
                }
                legSvg += `<line x1="${lx}" y1="${ly}" x2="${lx + 15}" y2="${ly}" stroke="${it.color}" stroke-width="2.2" ${it.dash ? 'stroke-dasharray="4,2"' : ''}/>`;
                legSvg += `<text x="${lx + 20}" y="${ly + 3.5}" font-size="9.8" fill="#1b1f26">${it.label}</text>`;
                lx += itemW;
            });

            return `
                <div class="mfg-chart-wrap insp-te-plot-card">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;display:block;font-family:system-ui,-apple-system,sans-serif;background:#d7dce2;">
                        <text x="${pad.left}" y="16" font-size="12.2" font-weight="700" fill="#e6edf3">${title}</text>
                        ${legSvg}
                        <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="#010409" stroke="#aab2bd" stroke-width="1"/>
                        ${grid}
                        ${drawBody(sx, sy)}
                        <text x="${pad.left + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="10.8" fill="#4b5563">${xLabel}</text>
                        <text x="16" y="${pad.top + ph / 2}" text-anchor="middle" font-size="10.8" fill="#4b5563" transform="rotate(-90 16 ${pad.top + ph / 2})">${yLabel}</text>
                    </svg>
                </div>
            `;
        };

        const poly = (pts, sx, sy) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');

        // Downsample hunting cycle arrays for fast SVG rendering (max 900 points, preserving min/max envelope)
        const downsample = (xs, ys, maxPts = 800) => {
            const n = ys.length;
            if (n <= maxPts) {
                const out = new Array(n);
                for (let i = 0; i < n; i++) out[i] = { x: xs[i], y: ys[i] * u.microScale };
                return out;
            }
            const step = n / (maxPts / 2);
            const out = [];
            for (let b = 0; b < maxPts / 2; b++) {
                const i0 = Math.floor(b * step);
                const i1 = Math.min(n, Math.floor((b + 1) * step));
                let mn = Infinity, mx = -Infinity, iMn = i0, iMx = i0;
                for (let i = i0; i < i1; i++) {
                    if (ys[i] < mn) { mn = ys[i]; iMn = i; }
                    if (ys[i] > mx) { mx = ys[i]; iMx = i; }
                }
                if (iMn <= iMx) {
                    out.push({ x: xs[iMn], y: mn * u.microScale });
                    if (iMx !== iMn) out.push({ x: xs[iMx], y: mx * u.microScale });
                } else {
                    out.push({ x: xs[iMx], y: mx * u.microScale });
                    out.push({ x: xs[iMn], y: mn * u.microScale });
                }
            }
            return out;
        };

        const revX = teRes.cycle.gear1Revs;
        const maxRev = revX[revX.length - 1] || 1;

        // Plot 1: Loaded TE over Hunting Cycle
        const loadedPts = downsample(revX, teRes.cycle.loadedSteUm);
        const loadedLP = downsample(revX, teRes.cycle.loadedLongWaveUm);
        let lMin = Infinity, lMax = -Infinity;
        for (const p of loadedPts) { if (p.y < lMin) lMin = p.y; if (p.y > lMax) lMax = p.y; }
        const lPad = Math.max(0.5, (lMax - lMin) * 0.12);
        const plot1 = makePlot(
            `1. Loaded TE Over ${teRes.cycle.numMeshes} Meshes (${maxRev.toFixed(1)} Gear 1 Revs)`,
            [{ label: 'As-Inspected Loaded TE', color: '#58a6ff' }, { label: 'Long-Wave (Runout/Pitch)', color: '#f0883e', dash: true }],
            'Gear 1 Revolutions', `Loaded STE (${u.microUnit})`,
            0, maxRev, lMin - lPad, lMax + lPad,
            (sx, sy) => `
                <path d="${poly(loadedPts, sx, sy)}" fill="none" stroke="#58a6ff" stroke-width="1.2"/>
                <path d="${poly(loadedLP, sx, sy)}" fill="none" stroke="#f0883e" stroke-width="1.6" stroke-dasharray="4,2"/>
            `
        );

        // Plot 2: Unloaded (Kinematic) TE over Hunting Cycle
        const unlPts = downsample(revX, teRes.cycle.unloadedTeUm);
        const unlLP = downsample(revX, teRes.cycle.unloadedLongWaveUm);
        let uMin = Infinity, uMax = -Infinity;
        for (const p of unlPts) { if (p.y < uMin) uMin = p.y; if (p.y > uMax) uMax = p.y; }
        const uPad = Math.max(0.5, (uMax - uMin) * 0.12);
        const plot2 = makePlot(
            `2. Unloaded (Kinematic) TE Over ${teRes.cycle.numMeshes} Meshes`,
            [{ label: 'As-Inspected Unloaded TE', color: '#3fb950' }, { label: 'Long-Wave (Runout/Pitch)', color: '#e3b341', dash: true }],
            'Gear 1 Revolutions', `Unloaded TE (${u.microUnit})`,
            0, maxRev, uMin - uPad, uMax + uPad,
            (sx, sy) => `
                <path d="${poly(unlPts, sx, sy)}" fill="none" stroke="#3fb950" stroke-width="1.2"/>
                <path d="${poly(unlLP, sx, sy)}" fill="none" stroke="#e3b341" stroke-width="1.6" stroke-dasharray="4,2"/>
            `
        );

        // Plot 3: Single Mesh Cycle (Design vs. Mean & Worst As-Inspected, Loaded & Unloaded)
        const sm = teRes.singleMesh;
        const smDesL = sm.phaseFrac.map((x, i) => ({ x, y: sm.designLoadedUm[i] * u.microScale }));
        const smInsL = sm.phaseFrac.map((x, i) => ({ x, y: sm.inspLoadedAvgUm[i] * u.microScale }));
        const smWstL = sm.inspLoadedWorstUm ? sm.phaseFrac.map((x, i) => ({ x, y: sm.inspLoadedWorstUm[i] * u.microScale })) : [];
        const smDesU = sm.phaseFrac.map((x, i) => ({ x, y: sm.designUnloadedUm[i] * u.microScale }));
        const smInsU = sm.phaseFrac.map((x, i) => ({ x, y: sm.inspUnloadedAvgUm[i] * u.microScale }));
        const smWstU = sm.inspUnloadedWorstUm ? sm.phaseFrac.map((x, i) => ({ x, y: sm.inspUnloadedWorstUm[i] * u.microScale })) : [];
        let sMin = Infinity, sMax = -Infinity;
        [smDesL, smInsL, smWstL, smDesU, smInsU, smWstU].forEach(arr => arr.forEach(p => {
            if (p.y < sMin) sMin = p.y;
            if (p.y > sMax) sMax = p.y;
        }));
        const sPad = Math.max(0.5, (sMax - sMin) * 0.12);
        const plot3 = makePlot(
            '3. Single Mesh Cycle (Design vs. Mean & Worst Mesh)',
            [
                { label: 'Design Loaded', color: '#4b5563', dash: true },
                { label: 'Loaded Mean', color: '#58a6ff' },
                { label: `Loaded Worst (#${sm.worstLoadedMeshNum || 1})`, color: '#f85149' },
                { label: 'Design Unloaded', color: '#a371f7', dash: true },
                { label: 'Unloaded Mean', color: '#3fb950' },
                { label: `Unloaded Worst (#${sm.worstUnloadedMeshNum || 1})`, color: '#e3b341' }
            ],
            'Mesh Phase (fraction of base pitch)', `TE (${u.microUnit})`,
            0, 1, sMin - sPad, sMax + sPad,
            (sx, sy) => `
                <path d="${poly(smDesL, sx, sy)}" fill="none" stroke="#4b5563" stroke-width="1.4" stroke-dasharray="4,3"/>
                <path d="${poly(smInsL, sx, sy)}" fill="none" stroke="#58a6ff" stroke-width="2.0"/>
                ${smWstL.length ? `<path d="${poly(smWstL, sx, sy)}" fill="none" stroke="#f85149" stroke-width="1.6" opacity="0.9"/>` : ''}
                <path d="${poly(smDesU, sx, sy)}" fill="none" stroke="#a371f7" stroke-width="1.3" stroke-dasharray="3,2"/>
                <path d="${poly(smInsU, sx, sy)}" fill="none" stroke="#3fb950" stroke-width="1.8"/>
                ${smWstU.length ? `<path d="${poly(smWstU, sx, sy)}" fill="none" stroke="#e3b341" stroke-width="1.5" opacity="0.9"/>` : ''}
            `
        );

        // Plot 4: Spectrum (Mesh Harmonics + Shaft-Order Sidebands)
        const spec = teRes.spectrum;
        const maxOrder = Math.max(5, Math.ceil(spec.maxMeshOrder || 5));
        const specXTicks = [];
        for (let h = 0; h <= maxOrder; h++) specXTicks.push({ val: h, label: String(h) });
        let maxAmp = 0.5;
        spec.bins.forEach(b => {
            if (b.meshOrder <= maxOrder) {
                maxAmp = Math.max(maxAmp, b.loadedAmpUm * u.microScale, b.unloadedAmpUm * u.microScale);
            }
        });
        const plot4 = makePlot(
            '4. TE Order Spectrum (Mesh Harmonics & Shaft Sidebands)',
            [{ label: 'Loaded Amp', color: '#58a6ff' }, { label: 'Unloaded Amp', color: '#3fb950' }],
            'Order (multiples of Gear Mesh Frequency)', `Amplitude (${u.microUnit})`,
            0, maxOrder, 0, maxAmp * 1.18,
            (sx, sy) => {
                let s = '';
                for (let h = 1; h <= maxOrder; h++) {
                    const xh = sx(h);
                    s += `<line x1="${xh.toFixed(1)}" y1="${sy(0).toFixed(1)}" x2="${xh.toFixed(1)}" y2="${sy(maxAmp * 1.15).toFixed(1)}" stroke="#aab2bd" stroke-width="1" stroke-dasharray="3,2"/>`;
                    if (h < maxOrder) {
                        s += `<text x="${xh.toFixed(1)}" y="${(sy(maxAmp * 1.15) + 10).toFixed(1)}" text-anchor="middle" font-size="8.4" fill="#4b5563">${h}xGMF</text>`;
                    }
                }
                const y0 = sy(0);
                spec.bins.forEach(b => {
                    if (b.meshOrder > maxOrder) return;
                    const xx = sx(b.meshOrder);
                    const yL = sy(b.loadedAmpUm * u.microScale);
                    const yU = sy(b.unloadedAmpUm * u.microScale);
                    if (b.loadedAmpUm * u.microScale > maxAmp * 0.005) {
                        s += `<line x1="${(xx - 0.8).toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(xx - 0.8).toFixed(1)}" y2="${yL.toFixed(1)}" stroke="#58a6ff" stroke-width="1.6"/>`;
                    }
                    if (b.unloadedAmpUm * u.microScale > maxAmp * 0.005) {
                        s += `<line x1="${(xx + 0.8).toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(xx + 0.8).toFixed(1)}" y2="${yU.toFixed(1)}" stroke="#3fb950" stroke-width="1.4" opacity="0.85"/>`;
                    }
                });
                return s;
            },
            specXTicks
        );

        return `
            <div class="insp-te-plots-grid">
                ${plot1}
                ${plot2}
                ${plot3}
                ${plot4}
            </div>
        `;
    }

    // =========================================================================
    // 8b. FLANK ASSIGNMENT RESOLVER (PAIR, PLANETARY, 3-TRAIN, 4-TRAIN CHAIN)
    // =========================================================================
    /**
     * Resolves which flank ('L' or 'R') of each gear is loaded in each mesh.
     * - Pair: Mesh 1 (G1 -> G2)
     * - Planetary: Mesh 1 (Sun 1 -> Planet 2), Mesh 2 (Planet 2 -> Ring 3); Planet loads opposite flanks
     * - 3-train: Mesh 1 (G1 -> G2), Mesh 2 (G2 -> G3); Idler G2 loads opposite flanks
     * - 4-train (simple chain 1->2->3->4): Mesh 1 (1->2), Mesh 2 (2->3), Mesh 3 (3->4); Idlers G2 & G3 load opposite flanks
     * In reverse (coast), every flank swaps.
     */
    function resolveSystemFlankAssignments(config, g1DriveFlank = 'R', reverse = false) {
        const flip = (f) => (f === 'L' ? 'R' : 'L');
        const f1 = reverse ? flip(g1DriveFlank === 'L' ? 'L' : 'R') : (g1DriveFlank === 'L' ? 'L' : 'R');
        const meshes = [];

        if (config === 'planetary') {
            // Mesh 1: Sun (1) drives Planet (2) [external: f1 -> f1]
            // Mesh 2: Planet (2) reacts on Ring (3) [Planet uses opposite flank flip(f1); internal ring flank is f1]
            meshes.push({ meshId: 1, gA: 1, gB: 2, flankA: f1, flankB: f1, labelA: 'Sun', labelB: 'Planet' });
            meshes.push({ meshId: 2, gA: 2, gB: 3, flankA: flip(f1), flankB: f1, labelA: 'Planet', labelB: 'Ring' });
        } else if (config === '3-train') {
            // Mesh 1: G1(f1) -> G2(f1); Mesh 2: G2(flip(f1)) -> G3(flip(f1))
            meshes.push({ meshId: 1, gA: 1, gB: 2, flankA: f1, flankB: f1, labelA: 'Gear 1', labelB: 'Gear 2' });
            meshes.push({ meshId: 2, gA: 2, gB: 3, flankA: flip(f1), flankB: flip(f1), labelA: 'Gear 2', labelB: 'Gear 3' });
        } else if (config === '4-train') {
            // Simple chain 1->2->3->4
            meshes.push({ meshId: 1, gA: 1, gB: 2, flankA: f1, flankB: f1, labelA: 'Gear 1', labelB: 'Gear 2' });
            meshes.push({ meshId: 2, gA: 2, gB: 3, flankA: flip(f1), flankB: flip(f1), labelA: 'Gear 2', labelB: 'Gear 3' });
            meshes.push({ meshId: 3, gA: 3, gB: 4, flankA: f1, flankB: f1, labelA: 'Gear 3', labelB: 'Gear 4' });
        } else {
            // Pair
            meshes.push({ meshId: 1, gA: 1, gB: 2, flankA: f1, flankB: f1, labelA: 'Gear 1', labelB: 'Gear 2' });
        }

        // Build per-gear flank -> mesh description map
        const gearFlankMap = {};
        for (let g = 1; g <= 4; g++) gearFlankMap[g] = { L: null, R: null };
        meshes.forEach(m => {
            gearFlankMap[m.gA][m.flankA] = { meshId: m.meshId, mateIdx: m.gB, mateLabel: m.labelB, role: 'Driving' };
            gearFlankMap[m.gB][m.flankB] = { meshId: m.meshId, mateIdx: m.gA, mateLabel: m.labelA, role: 'Driven' };
        });

        return { meshes, gearFlankMap };
    }

    // =========================================================================
    // 8c. INSPECTION TAB DOM BUILDER (GEARS 1..4)
    // =========================================================================
    function buildFlankSubpanelsHTML(i, F) {
        const flankName = (F === 'R') ? 'Right' : 'Left';
        return `
            <div class="insp-flank-pane ${F === 'L' ? 'hidden' : ''}" id="insp-flank-pane-${F}-${i}" data-gear="${i}" data-flank="${F}">
                <!-- Profile Subpanel -->
                <div class="insp-subpanel">
                    <div class="insp-subpanel-title">
                        <span>Profile Trace (${flankName} Flank)</span>
                        <button type="button" class="insp-mini-btn" id="insp-prof-reset-eval-${F}-${i}" title="Reset start/end to active root dNf and min tip da,min">Reset Eval Range</button>
                    </div>
                    <div class="insp-input-grid">
                        <div class="input-group">
                            <label for="insp-prof-fh-${F}-${i}">f<sub>H&alpha;m</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-prof-fh-${F}-${i}" step="0.5" value="0">
                        </div>
                        <div class="input-group">
                            <label for="insp-prof-ff-${F}-${i}">f<sub>f&alpha;</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-prof-ff-${F}-${i}" step="0.5" min="0" value="0">
                        </div>
                        <div class="input-group">
                            <label for="insp-prof-vh-${F}-${i}">v<sub>H&alpha;</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-prof-vh-${F}-${i}" step="0.5" min="0" value="0">
                        </div>
                        <div class="input-group">
                            <label for="insp-prof-dstart-${F}-${i}">Eval Start d (<span class="unit-label" data-unit="length">mm</span>)</label>
                            <input type="number" id="insp-prof-dstart-${F}-${i}" step="0.01" placeholder="dNf">
                        </div>
                        <div class="input-group">
                            <label for="insp-prof-dend-${F}-${i}">Eval End d (<span class="unit-label" data-unit="length">mm</span>)</label>
                            <input type="number" id="insp-prof-dend-${F}-${i}" step="0.01" placeholder="da,min">
                        </div>
                    </div>
                    <div class="insp-slider-row">
                        <span>&lambda;<sub>&alpha;</sub> (<span class="unit-label" data-unit="length">mm</span>)</span>
                        <input type="range" id="insp-prof-lam-slider-${F}-${i}" min="0.5" max="20" step="0.05" value="4">
                        <input type="number" id="insp-prof-lam-${F}-${i}" step="0.1" min="0.1" value="4">
                    </div>
                    <div class="insp-slider-row">
                        <span>&phi;<sub>&alpha;</sub> (&deg;)</span>
                        <input type="range" id="insp-prof-phi-slider-${F}-${i}" min="0" max="360" step="1" value="0">
                        <input type="number" id="insp-prof-phi-${F}-${i}" step="1" min="0" max="360" value="0">
                    </div>
                    <div class="insp-match-row">
                        <span>Match printout F<sub>&alpha;</sub>:</span>
                        <input type="number" id="insp-prof-match-target-${F}-${i}" step="0.5" min="0" placeholder="F&alpha;">
                        <button type="button" class="insp-mini-btn" id="insp-prof-match-btn-${F}-${i}">Match &phi;</button>
                        <span style="margin-left:auto;">v<sub>H&alpha;</sub> pattern:</span>
                        <select id="insp-prof-vmode-${F}-${i}" style="width:88px;padding:3px 5px;font-size:0.76rem;">
                            <option value="harmonic">Harmonic</option>
                            <option value="random">Random</option>
                        </select>
                        <input type="number" id="insp-prof-vord-${F}-${i}" min="1" max="8" step="1" value="1" title="vHalpha remaining order" style="width:46px;">
                        <input type="number" id="insp-prof-vph-${F}-${i}" min="0" max="360" step="5" value="0" title="vHalpha remaining phase (deg)" style="width:54px;">
                    </div>
                    <div id="insp-prof-warn-${F}-${i}" class="insp-warn-box hidden"></div>
                    <div id="insp-prof-svg-${F}-${i}" class="mfg-chart-wrap" style="min-height:200px;">
                        <span style="color:#4b5563;font-style:italic;">Run Calculate All to initialize chart.</span>
                    </div>
                    <div class="mfg-chart-actions" style="justify-content:flex-end;">
                        <button type="button" class="action-btn" id="insp-prof-png-${F}-${i}">Export PNG</button>
                    </div>
                </div>

                <!-- Helix Subpanel -->
                <div class="insp-subpanel" style="margin-top:10px;">
                    <div class="insp-subpanel-title">
                        <span>Helix / Lead Trace (${flankName} Flank)</span>
                        <button type="button" class="insp-mini-btn" id="insp-hel-reset-eval-${F}-${i}" title="Reset start/end to 5% and 95% of facewidth">Reset Eval Range</button>
                    </div>
                    <div class="insp-input-grid">
                        <div class="input-group">
                            <label for="insp-hel-fh-${F}-${i}">f<sub>H&beta;m</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-hel-fh-${F}-${i}" step="0.5" value="0">
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-ff-${F}-${i}">f<sub>f&beta;</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-hel-ff-${F}-${i}" step="0.5" min="0" value="0">
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-cb-${F}-${i}">Crown C<sub>&beta;</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-hel-cb-${F}-${i}" step="0.5" min="0" placeholder="Design">
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-vh-${F}-${i}">v<sub>H&beta;</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                            <input type="number" id="insp-hel-vh-${F}-${i}" step="0.5" min="0" value="0">
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-conv-${F}-${i}">Sign Convention</label>
                            <select id="insp-hel-conv-${F}-${i}">
                                <option value="vdi" selected>VDI/ISO (+RH)</option>
                                <option value="profile">Profile (+Top)</option>
                            </select>
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-dir-${F}-${i}">Trace Starts At</label>
                            <select id="insp-hel-dir-${F}-${i}">
                                <option value="ref" selected>Ref. Face (0)</option>
                                <option value="opp">Opp. Face (b)</option>
                            </select>
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-ystart-${F}-${i}">Eval Start y (<span class="unit-label" data-unit="length">mm</span>)</label>
                            <input type="number" id="insp-hel-ystart-${F}-${i}" step="0.1" placeholder="5% b">
                        </div>
                        <div class="input-group">
                            <label for="insp-hel-yend-${F}-${i}">Eval End y (<span class="unit-label" data-unit="length">mm</span>)</label>
                            <input type="number" id="insp-hel-yend-${F}-${i}" step="0.1" placeholder="95% b">
                        </div>
                    </div>
                    <div class="insp-slider-row">
                        <span>&lambda;<sub>&beta;</sub> (<span class="unit-label" data-unit="length">mm</span>)</span>
                        <input type="range" id="insp-hel-lam-slider-${F}-${i}" min="1" max="60" step="0.1" value="10">
                        <input type="number" id="insp-hel-lam-${F}-${i}" step="0.2" min="0.2" value="10">
                    </div>
                    <div class="insp-slider-row">
                        <span>&phi;<sub>&beta;</sub> (&deg;)</span>
                        <input type="range" id="insp-hel-phi-slider-${F}-${i}" min="0" max="360" step="1" value="0">
                        <input type="number" id="insp-hel-phi-${F}-${i}" step="1" min="0" max="360" value="0">
                    </div>
                    <div class="insp-match-row">
                        <span>Match printout F<sub>&beta;</sub>:</span>
                        <input type="number" id="insp-hel-match-target-${F}-${i}" step="0.5" min="0" placeholder="F&beta;">
                        <button type="button" class="insp-mini-btn" id="insp-hel-match-btn-${F}-${i}">Match &phi;</button>
                        <span style="margin-left:auto;">v<sub>H&beta;</sub> pattern:</span>
                        <select id="insp-hel-vmode-${F}-${i}" style="width:88px;padding:3px 5px;font-size:0.76rem;">
                            <option value="harmonic">Harmonic</option>
                            <option value="random">Random</option>
                        </select>
                        <input type="number" id="insp-hel-vord-${F}-${i}" min="1" max="8" step="1" value="1" title="vHbeta order" style="width:46px;">
                        <input type="number" id="insp-hel-vph-${F}-${i}" min="0" max="360" step="5" value="0" title="vHbeta phase (deg)" style="width:54px;">
                    </div>
                    <div id="insp-hel-warn-${F}-${i}" class="insp-warn-box hidden"></div>
                    <div id="insp-hel-svg-${F}-${i}" class="mfg-chart-wrap" style="min-height:200px;">
                        <span style="color:#4b5563;font-style:italic;">Run Calculate All to initialize chart.</span>
                    </div>
                    <div class="mfg-chart-actions" style="justify-content:flex-end;">
                        <button type="button" class="action-btn" id="insp-hel-png-${F}-${i}">Export PNG</button>
                    </div>
                </div>
            </div>
        `;
    }

    function buildInspectionDOM() {
        const container = (typeof document !== 'undefined') ? document.getElementById('insp-gears-container') : null;
        if (!container || container.childElementCount > 0) return;

        let html = '';
        for (let i = 1; i <= 4; i++) {
            let harmRows = '';
            const defs = getDefaultHarmonics();
            const orderNames = ['1 (Eccentricity)', '2 (Ovality)', '3 (Tri-lobing)', '4 (Quad-lobing)'];
            defs.forEach((h, idx) => {
                const n = h.order;
                harmRows += `
                    <tr>
                        <td><input type="checkbox" id="insp-pr-hEn-${n}-${i}" ${h.enabled ? 'checked' : ''}></td>
                        <td>${orderNames[idx]}</td>
                        <td>
                            <select id="insp-pr-hType-${n}-${i}">
                                <option value="eccentric" ${h.type === 'eccentric' ? 'selected' : ''}>Eccentric (rigid)</option>
                                <option value="radial" ${h.type === 'radial' ? 'selected' : ''}>Distortion (radial)</option>
                                <option value="tangential" ${h.type === 'tangential' ? 'selected' : ''}>Indexing (tangential)</option>
                            </select>
                        </td>
                        <td><input type="number" id="insp-pr-hAmp-${n}-${i}" min="0" max="100" step="5" value="${h.relAmp}"></td>
                        <td><input type="number" id="insp-pr-hPhi-${n}-${i}" min="0" max="360" step="5" value="${h.phaseDeg}"></td>
                        <td id="insp-pr-hInfo-${n}-${i}" style="color:#4b5563;font-size:0.73rem;">--</td>
                    </tr>
                `;
            });

            html += `
                <div class="insp-gear-card ${i > 2 ? 'hidden' : ''}" id="insp-gear-col-${i}">
                    <div class="insp-gear-header">
                        <h4 class="gear-title" id="insp-gear-title-${i}" style="margin:0;">Gear ${i}</h4>
                        <div class="insp-flank-tabs">
                            <button type="button" class="insp-flank-btn active" id="insp-flank-tab-R-${i}" data-gear="${i}" data-flank="R">Right Flank</button>
                            <button type="button" class="insp-flank-btn" id="insp-flank-tab-L-${i}" data-gear="${i}" data-flank="L">Left Flank</button>
                            <label class="insp-check-label" style="padding-bottom:0;margin-left:4px;font-size:0.78rem;">
                                <input type="checkbox" id="insp-same-flank-${i}" checked>
                                <span>Same as other flank</span>
                            </label>
                        </div>
                    </div>

                    ${buildFlankSubpanelsHTML(i, 'R')}
                    ${buildFlankSubpanelsHTML(i, 'L')}

                    <!-- Pitch & Runout Subpanel (shared L/R per gear) -->
                    <div class="insp-subpanel">
                        <div class="insp-subpanel-title">
                            <span>Pitch (f<sub>p</sub>, F<sub>p</sub>) &amp; Runout (F<sub>r</sub>)</span>
                            <div style="display:flex;gap:6px;align-items:center;">
                                <span style="font-size:0.74rem;color:#4b5563;">Seed:</span>
                                <input type="number" id="insp-pr-seed-${i}" min="1" step="1" value="${100 + i}" style="width:62px;padding:3px 5px;font-size:0.76rem;">
                                <button type="button" class="insp-mini-btn" id="insp-pr-reroll-${i}">Re-roll</button>
                            </div>
                        </div>
                        <div class="insp-input-grid">
                            <div class="input-group">
                                <label for="insp-pr-fr-${i}">Runout F<sub>r</sub> (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                                <input type="number" id="insp-pr-fr-${i}" step="0.5" min="0" value="0">
                            </div>
                            <div class="input-group">
                                <label for="insp-pr-fpl-${i}">F<sub>p</sub> Left (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                                <input type="number" id="insp-pr-fpl-${i}" step="0.5" min="0" value="0">
                            </div>
                            <div class="input-group">
                                <label for="insp-pr-fpr-${i}">F<sub>p</sub> Right (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                                <input type="number" id="insp-pr-fpr-${i}" step="0.5" min="0" value="0">
                            </div>
                            <div class="input-group">
                                <label for="insp-pr-sfpl-${i}">|f<sub>p</sub>| Left (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                                <input type="number" id="insp-pr-sfpl-${i}" step="0.5" min="0" value="0">
                            </div>
                            <div class="input-group">
                                <label for="insp-pr-sfpr-${i}">|f<sub>p</sub>| Right (<span class="unit-label" data-unit="micro">&mu;m</span>)</label>
                                <input type="number" id="insp-pr-sfpr-${i}" step="0.5" min="0" value="0">
                            </div>
                        </div>
                        <table class="insp-harm-table">
                            <thead>
                                <tr>
                                    <th style="width:24px;">On</th>
                                    <th>Order</th>
                                    <th>
                                        Type
                                        <span class="insp-infotip-trigger" tabindex="0">&#8505;
                                            <span class="insp-infotip-box">
                                                <div style="font-weight:700;font-size:0.81rem;color: #b34d00;margin-bottom:7px;border-bottom:1px solid #aab2bd;padding-bottom:4px;">
                                                    Harmonic Error Types
                                                </div>
                                                <div style="margin-bottom:6px;">
                                                    <strong style="color:#1b1f26;">Eccentric (rigid):</strong> Rigid sideways shift of the gear axis (normally Order 1). Produces both radial runout and a 90&deg;-shifted tangential pitch wave (F<sub>p</sub> &approx; F<sub>r</sub> / cos&alpha;, L/R shifted by 2&alpha;). Order-1 eccentricity also automatically drives the eccentricity part of profile slope variation v<sub>H&alpha;</sub>.
                                                </div>
                                                <div style="margin-bottom:6px;">
                                                    <strong style="color:#1b1f26;">Distortion (radial):</strong> Heat-treatment or chucking lobing (Orders 2&ndash;4). Mostly radial out-of-roundness with a small coupled tangential component (1/n). Contributes to F<sub>r</sub> and shifts Left/Right pitch curves in opposite directions without Order-1 v<sub>H&alpha;</sub> coupling.
                                                </div>
                                                <div>
                                                    <strong style="color:#1b1f26;">Indexing (tangential):</strong> Pure tooth-spacing error (e.g. index plate error). Moves both flanks in the same tangential direction, increasing F<sub>p</sub> while producing zero runout (F<sub>r</sub> = 0). Use when F<sub>p</sub> is larger than F<sub>r</sub> / cos&alpha;.
                                                </div>
                                            </span>
                                        </span>
                                    </th>
                                    <th style="width:74px;">Rel. Weight</th>
                                    <th style="width:62px;">Phase &deg;</th>
                                    <th>&lambda; equiv.</th>
                                </tr>
                            </thead>
                            <tbody>${harmRows}</tbody>
                        </table>
                        <div id="insp-pr-residuals-${i}" class="insp-residual-bar"></div>
                        <div id="insp-pr-svg-L-${i}" class="mfg-chart-wrap" style="min-height:140px;"></div>
                        <div class="mfg-chart-actions" style="justify-content:flex-end;">
                            <button type="button" class="action-btn" id="insp-pr-png-L-${i}">Export Left Pitch PNG</button>
                        </div>
                        <div id="insp-pr-svg-R-${i}" class="mfg-chart-wrap" style="min-height:140px;"></div>
                        <div class="mfg-chart-actions" style="justify-content:flex-end;">
                            <button type="button" class="action-btn" id="insp-pr-png-R-${i}">Export Right Pitch PNG</button>
                        </div>
                        <div id="insp-pr-svg-Fr-${i}" class="mfg-chart-wrap" style="min-height:130px;"></div>
                        <div class="mfg-chart-actions" style="justify-content:flex-end;">
                            <button type="button" class="action-btn" id="insp-pr-png-Fr-${i}">Export Runout PNG</button>
                        </div>
                    </div>
                </div>
            `;
        }
        container.innerHTML = html;
    }

    // Build DOM immediately if document is ready (script is at end of body)
    if (typeof document !== 'undefined') {
        buildInspectionDOM();
    }

    // =========================================================================
    // 9. EXPORT API
    // =========================================================================
    const api = {
        diamToRollRad,
        diamToRollDeg,
        diamToRollLen,
        computeIsoGrade,
        solveSlopeFormSinusoid,
        matchTargetTotalError,
        reconstructProfileTrace,
        mapHelixSlopeToPlusMatTop,
        reconstructHelixTrace,
        getDefaultHarmonics,
        reconstructPitchAndRunout,
        computeProfileSlopeVariation,
        computeHelixSlopeVariation,
        buildInspectionProfileSVG,
        buildInspectionHelixSVG,
        buildPitchChartSVG,
        buildRunoutChartSVG,
        buildInspectionTEPlotsHTML,
        resolveSystemFlankAssignments,
        buildInspectionDOM
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (globalScope) {
        globalScope.InspectionCharts = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
