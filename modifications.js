/**
 * Holistic Transmission Error Analysis:
 * - Potential Energy Method Tooth Compliance (External & Internal)
 * - 1D Iterative Multi-Slice Load-Sharing Solver (Spur & Helical)
 * - Per-Gear Profile Modification Types:
 *     'none' | 'tip' | 'root' | 'tip-root' | 'crown-roll' | 'crown-diam'
 * - Constrained Optimal Tip/Root/Crown Relief Optimizer
 * - Manufacturing Sensitivity Analysis (Min / Mean / Max STE) using ISO 1328 ff_alpha_T
 * - Dark (UI) & Light (HTML Report) inline SVG chart generation
 */

(function (globalScope) {
    'use strict';

    // =========================================================================
    // 1. MATERIAL ELASTIC PROPERTIES & ISO 1328 PROFILE FORM TOLERANCE
    // =========================================================================
    function getMaterialElasticProperties(matKey) {
        const key = String(matKey || 'Eh');
        if (key === 'GG') return { E: 118000, nu: 0.26 };
        if (key === 'GGG') return { E: 173000, nu: 0.29 };
        if (key === 'GTS_perl') return { E: 175000, nu: 0.28 };
        return { E: 206000, nu: 0.30 };
    }

    function calcIsoProfileFormToleranceUm(mn, qualityGrade) {
        const q = Math.min(11, Math.max(1, Number(qualityGrade) || 6));
        const m = Math.max(0.1, Number(mn) || 2.0);
        // ISO 1328-1:2013 Formula (8): f_falphaT = (0.55 * mn + 5) * (sqrt(2))^(A - 5)
        return (0.55 * m + 5.0) * Math.pow(Math.SQRT2, q - 5);
    }

    function calcIsoHelixFormToleranceUm(d, b, qualityGrade) {
        const q = Math.min(11, Math.max(1, Number(qualityGrade) || 6));
        const dAbs = Math.max(1.0, Math.abs(Number(d) || 50));
        const bAbs = Math.max(1.0, Math.abs(Number(b) || 20));
        // ISO 1328-1:2013 Formula (11): f_fbetaT = (0.07 * sqrt(d) + 0.45 * sqrt(b) + 4) * (sqrt(2))^(A - 5)
        return (0.07 * Math.sqrt(dAbs) + 0.45 * Math.sqrt(bAbs) + 4.0) * Math.pow(Math.SQRT2, q - 5);
    }

    const MOD_TYPE_LABELS = {
        'none': 'None',
        'tip-root-linear': 'Tip/Root Relief (Linear)',
        'tip-root-parabolic': 'Tip/Root Relief (Parabolic)',
        'crown-roll': 'Profile Crown (Roll-Angle Centered)',
        'crown-diam': 'Profile Crown (Diameter Centered)'
    };

    function isTipRootType(t) {
        return t === 'tip-root-linear' || t === 'tip-root-parabolic';
    }

    function isCrownType(t) {
        return t === 'crown-roll' || t === 'crown-diam';
    }

    function getReliefShapeForType(t) {
        return t === 'tip-root-parabolic' ? 'parabolic' : 'linear';
    }

    function normalizeModType(t, legacyShape) {
        if (t && MOD_TYPE_LABELS[t]) return t;
        if (t === 'tip' || t === 'root' || t === 'tip-root') {
            return legacyShape === 'parabolic' ? 'tip-root-parabolic' : 'tip-root-linear';
        }
        return 'tip-root-linear';
    }

    const HELIX_TYPE_LABELS = {
        'none': 'None',
        'crown': 'Helix Crown',
        'slope': 'Helix Slope / Taper',
        'crown-slope': 'Helix Crown + Slope',
        'end-relief': 'End Relief'
    };

    function normalizeHelixType(t) {
        return (t && HELIX_TYPE_LABELS[t]) ? t : 'none';
    }

    /**
     * Evaluates a single gear's lead/helix modification (um) at normalized facewidth
     * coordinate u in [-0.5, +0.5] (y = u * bEff).
     */
    function evalGearHelixModAtU(u, hm, bEff) {
        if (!hm || hm.type === 'none') return 0;
        const t = hm.type;
        let e = 0;
        if (t === 'crown' || t === 'crown-slope') {
            const cBeta = Math.max(0, Number(hm.crown) || 0);
            e += cBeta * (2 * u) * (2 * u);
        }
        if (t === 'slope' || t === 'crown-slope') {
            // Positive slope opposes positive misalignment (+misalign * u)
            const cSlope = Number(hm.slope) || 0;
            e -= cSlope * u;
        }
        if (t === 'end-relief') {
            const cEnd = Math.max(0, Number(hm.endRelief) || 0);
            const lEnd = (hm.endLength && hm.endLength > 0) ? Math.min(0.49 * bEff, Number(hm.endLength)) : (0.15 * bEff);
            const absY = Math.abs(u * bEff);
            const startY = 0.5 * bEff - lEnd;
            if (absY > startY && lEnd > 1e-6) {
                const frac = Math.min(1, (absY - startY) / lEnd);
                e += cEnd * frac;
            }
        }
        return e;
    }

    /**
     * Builds normalized non-negative axial gap array (um) per slice m = 0..numSlices-1
     * combining gear 1 helix mod, gear 2 helix mod, and mesh misalignment (um across bEff).
     */
    function buildAxialGapArray(numSlices, bEff, helix1, helix2, misalignUm) {
        const gaps = new Float64Array(numSlices);
        let minGap = Infinity;
        for (let m = 0; m < numSlices; m++) {
            const u = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
            const g1 = evalGearHelixModAtU(u, helix1, bEff);
            const g2 = evalGearHelixModAtU(u, helix2, bEff);
            const mis = (Number(misalignUm) || 0) * u;
            const total = g1 + g2 + mis;
            gaps[m] = total;
            if (total < minGap) minGap = total;
        }
        if (isFinite(minGap)) {
            for (let m = 0; m < numSlices; m++) {
                gaps[m] -= minGap;
            }
        }
        return gaps;
    }

    const OPT_OBJECTIVE_LABELS = {
        'rms': 'Minimize RMS P-P STE (All Meshes)',
        'worst': 'Minimize Worst-Case P-P STE',
        'psychoacoustic': 'Minimize Psychoacoustic Impact (A-Weighted)',
        'dynamic': 'Minimize Dynamic TE (Operating RPM)',
        'load-spectrum': 'Minimize Load-Spectrum STE (25–100% Torque)'
    };

    /**
     * IEC 61672-1 A-weighting filter.
     * Normalized so 1000 Hz -> 0 dB (weight = 1.0); peaks near 2.5 kHz (~+1.27 dB, weight ~1.16).
     */
    function calcAWeighting(freqHz) {
        const f = Number(freqHz) || 0;
        if (f <= 1 || f > 22000) return { dB: -80, weight: 1e-4 };
        const f2 = f * f;
        const num = 12194 * 12194 * f2 * f2;
        const den = (f2 + 20.6 * 20.6)
            * Math.sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9))
            * (f2 + 12194 * 12194);
        const Ra = num / Math.max(1e-30, den);
        const Ra1000 = 0.7943282347242815;
        const ratio = Math.max(1e-6, Ra / Ra1000);
        return { dB: 20 * Math.log10(ratio), weight: ratio };
    }

    /**
     * Computes DFT harmonics (k = 1..maxHarmonic) of periodic STE waveform and
     * IEC 61672-1 A-weighted harmonic RMS STE.
     */
    function computeSteHarmonics(phases, meshFreqHz, maxHarmonic = 6) {
        const N = phases ? phases.length : 0;
        const fm = Math.max(0, Number(meshFreqHz) || 0);
        if (N === 0) {
            return { meshFreqHz: fm, harmonics: [], aWeightedRmsUm: 0, dominantHarmonic: null };
        }
        const harmonics = [];
        let sumWeightedSq = 0;
        let dom = null;

        for (let k = 1; k <= maxHarmonic; k++) {
            let re = 0, im = 0;
            const factor = (2 * Math.PI * k) / N;
            for (let n = 0; n < N; n++) {
                const v = phases[n].steUm;
                const ang = factor * n;
                re += v * Math.cos(ang);
                im -= v * Math.sin(ang);
            }
            const ampUm = (2 / N) * Math.hypot(re, im);
            const freqHz = k * fm;
            const aw = fm > 0 ? calcAWeighting(freqHz) : { dB: 0, weight: 1.0 };
            const weightedUm = ampUm * aw.weight;
            sumWeightedSq += weightedUm * weightedUm;

            const h = { k, freqHz, ampUm, weight: aw.weight, dB: aw.dB, weightedUm };
            harmonics.push(h);
            if (!dom || h.weightedUm > dom.weightedUm) dom = h;
        }

        return {
            meshFreqHz: fm,
            harmonics,
            aWeightedRmsUm: Math.sqrt(sumWeightedSq),
            dominantHarmonic: dom
        };
    }

    /**
     * General N-dimensional bounded Nelder-Mead simplex optimizer for coupled multi-mesh relief.
     * Supports standard reflection, expansion, outside & inside contraction, shrink,
     * tighter convergence tolerance, and an optional restart pass to prevent simplex degeneracy
     * along flat symmetric valleys (e.g. x1 + x2 = const).
     */
    function minimizeND(evalFn, x0, loBounds, hiBounds, maxIters = 130, options = {}) {
        const D = x0.length;
        if (D === 0) return { x: [], f: evalFn([]) };
        if (D === 1) {
            const r1 = minimize1D((v) => evalFn([v]), loBounds[0], hiBounds[0], 32);
            return { x: [r1.x], f: r1.f };
        }

        const tol = (options && options.tol > 0) ? options.tol : 0.005;
        const baseStepScale = (options && options.stepScale > 0) ? options.stepScale : 1.0;
        const restarts = (options && options.restarts !== undefined) ? Math.max(0, options.restarts) : 1;

        const clampVec = (v) => v.map((val, i) => Math.min(hiBounds[i], Math.max(loBounds[i], val)));

        const runSimplexPass = (startVec, iterBudget, stepScale, isRestart) => {
            const simplex = [];
            const v0 = clampVec(startVec);
            simplex.push({ x: v0, f: evalFn(v0) });

            for (let i = 0; i < D; i++) {
                const vi = v0.slice();
                const baseStep = isRestart
                    ? Math.max(0.25, 0.08 * Math.max(Math.abs(vi[i]), 2.0))
                    : Math.max(1.5, 0.28 * Math.max(Math.abs(vi[i]), 6.0));
                const step = baseStep * stepScale;
                vi[i] = (vi[i] + step <= hiBounds[i]) ? (vi[i] + step) : Math.max(loBounds[i], vi[i] - step);
                const vc = clampVec(vi);
                simplex.push({ x: vc, f: evalFn(vc) });
            }

            for (let iter = 0; iter < iterBudget; iter++) {
                simplex.sort((a, b) => a.f - b.f);
                const best = simplex[0];
                const worst = simplex[D];
                const secondWorst = simplex[D - 1];

                let maxDist = 0;
                for (let i = 0; i < D; i++) {
                    maxDist = Math.max(maxDist, Math.abs(worst.x[i] - best.x[i]));
                }
                if (maxDist < tol) break;

                const centroid = new Array(D).fill(0);
                for (let j = 0; j < D; j++) {
                    for (let i = 0; i < D; i++) centroid[i] += simplex[j].x[i];
                }
                for (let i = 0; i < D; i++) centroid[i] /= D;

                const xr = clampVec(centroid.map((c, i) => c + (c - worst.x[i])));
                const fr = evalFn(xr);

                if (fr < best.f) {
                    const xe = clampVec(centroid.map((c, i) => c + 2.0 * (xr[i] - c)));
                    const fe = evalFn(xe);
                    simplex[D] = (fe < fr) ? { x: xe, f: fe } : { x: xr, f: fr };
                } else if (fr < secondWorst.f) {
                    simplex[D] = { x: xr, f: fr };
                } else if (fr < worst.f) {
                    // Outside contraction
                    const xoc = clampVec(centroid.map((c, i) => c + 0.5 * (xr[i] - c)));
                    const foc = evalFn(xoc);
                    if (foc <= fr) {
                        simplex[D] = { x: xoc, f: foc };
                    } else {
                        for (let j = 1; j <= D; j++) {
                            simplex[j].x = clampVec(best.x.map((b, i) => b + 0.5 * (simplex[j].x[i] - b)));
                            simplex[j].f = evalFn(simplex[j].x);
                        }
                    }
                } else {
                    // Inside contraction
                    const xic = clampVec(centroid.map((c, i) => c + 0.5 * (worst.x[i] - c)));
                    const fic = evalFn(xic);
                    if (fic < worst.f) {
                        simplex[D] = { x: xic, f: fic };
                    } else {
                        for (let j = 1; j <= D; j++) {
                            simplex[j].x = clampVec(best.x.map((b, i) => b + 0.5 * (simplex[j].x[i] - b)));
                            simplex[j].f = evalFn(simplex[j].x);
                        }
                    }
                }
            }
            simplex.sort((a, b) => a.f - b.f);
            return simplex[0];
        };

        let bestRes = runSimplexPass(x0, maxIters, baseStepScale, false);
        for (let r = 0; r < restarts; r++) {
            const restartBudget = Math.min(maxIters, Math.max(70, D * 40));
            const nextRes = runSimplexPass(bestRes.x, restartBudget, 1.0, true);
            if (nextRes.f <= bestRes.f) {
                bestRes = nextRes;
            } else {
                break;
            }
        }
        return bestRes;
    }

    // =========================================================================
    // 2. SAINSOT-VELEX-DUVERGER (2004) FILLET-FOUNDATION COEFFICIENTS
    // =========================================================================
    const SAINSOT_COEFFS = {
        L: { A: -5.574e-5, B: -1.9986e-3, C: -2.3015e-4, D: 4.7702e-3, E: 0.0271, F: 6.8045 },
        M: { A: 60.111e-5, B: 28.100e-3, C: -83.431e-4, D: -9.9256e-3, E: 0.1624, F: 0.9086 },
        P: { A: -50.952e-5, B: 185.50e-3, C: 0.0538e-4, D: 53.300e-3, E: 0.2895, F: 0.9236 },
        Q: { A: -6.2042e-5, B: 9.0889e-3, C: -4.0964e-4, D: 7.8297e-3, E: -0.1472, F: 0.6904 }
    };

    function evalSainsotPoly(c, hfi, thetaF) {
        const tf = Math.max(0.015, Math.min(0.6, thetaF));
        const h = Math.max(1.05, Math.min(5.0, hfi));
        return (c.A / (tf * tf)) + (c.B * h * h) + (c.C * h / tf) + (c.D / tf) + (c.E * h) + c.F;
    }

    const GL8_X = [
        -0.9602898564975363, -0.7966664774136267, -0.5255324099163290, -0.1834346424956498,
        0.1834346424956498, 0.5255324099163290, 0.7966664774136267, 0.9602898564975363
    ];
    const GL8_W = [
        0.1012285362903763, 0.2223810344533745, 0.3137066458778873, 0.3626837833783620,
        0.3626837833783620, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763
    ];

    function invRad(alphaRad) {
        return Math.tan(alphaRad) - alphaRad;
    }

    // =========================================================================
    // 3. POTENTIAL ENERGY METHOD: SINGLE-TOOTH COMPLIANCE (UNIT FACEWIDTH)
    // =========================================================================
    function computeSingleToothComplianceAtRadius(gear, rc) {
        const isInternal = gear.z < 0;
        const zAbs = Math.abs(gear.z);
        const mn = gear.mn;
        const r = gear.d / 2;
        const rb = gear.db / 2;
        const rf = gear.df / 2;
        const alphaTRad = gear.alpha_t * (Math.PI / 180);
        const E = gear.E || 206000;
        const nu = gear.nu !== undefined ? gear.nu : 0.30;
        const G = E / (2 * (1 + nu));
        const invAlphaT = invRad(alphaTRad);

        const psiR = (gear.st && gear.st > 0 && r > 0)
            ? (gear.st / (2 * r))
            : (Math.PI / (2 * zAbs) + (2 * (gear.x || 0) * Math.tan(gear.alpha_n * Math.PI / 180)) / zAbs);

        const rcSafe = Math.max(rb * 1.00001, rc);
        const alphaC = Math.acos(Math.min(1, rb / rcSafe));
        const invAlphaC = invRad(alphaC);

        const numPanels = 4;
        const minHalfWidth = 0.04 * mn;

        let cB = 0, cS = 0, cA = 0, cF = 0;

        if (!isInternal) {
            const alpha2 = psiR + invAlphaT;
            const thetaC = Math.max(0.001, alpha2 - invAlphaC);
            const alpha1 = Math.max(-0.5, alphaC - thetaC);

            const xc = rcSafe * Math.cos(thetaC);
            const hc = rcSafe * Math.sin(thetaC);

            let thetaF, xRoot;
            if (rf >= rb) {
                const alphaRf = Math.acos(Math.min(1, rb / rf));
                thetaF = Math.max(0.002, alpha2 - invRad(alphaRf));
                xRoot = rf * Math.cos(thetaF);
            } else {
                const hBase = rb * Math.sin(Math.max(0.002, alpha2));
                const hRootEst = hBase + 0.25 * (rb - rf);
                thetaF = Math.min(Math.PI / zAbs * 0.92, Math.asin(Math.min(0.95, hRootEst / Math.max(rf, 0.1))));
                xRoot = rf * Math.cos(thetaF);
            }

            if (xc > xRoot + 1e-6) {
                const cosA1 = Math.cos(alpha1);
                const sinA1 = Math.sin(alpha1);
                const hBase = rb * Math.sin(Math.max(0.002, alpha2));
                const xBase = rb * Math.cos(Math.max(0.002, alpha2));
                const hRoot = rf * Math.sin(thetaF);

                const halfWidthAtX = (x) => {
                    if (rf < rb && x <= xBase) {
                        const t = Math.max(0, Math.min(1, (x - xRoot) / Math.max(1e-6, xBase - xRoot)));
                        return Math.max(minHalfWidth, hBase + (hRoot - hBase) * (1 - t) * (1 - t));
                    }
                    let rEst = Math.max(rb * 1.000001, x / Math.cos(thetaC));
                    for (let it = 0; it < 2; it++) {
                        const a = Math.acos(Math.min(1, rb / Math.max(rb * 1.000001, rEst)));
                        const th = Math.max(0.001, alpha2 - invRad(a));
                        rEst = Math.max(rb * 1.000001, x / Math.cos(th));
                    }
                    const aFinal = Math.acos(Math.min(1, rb / rEst));
                    const thFinal = Math.max(0.001, alpha2 - invRad(aFinal));
                    return Math.max(minHalfWidth, rEst * Math.sin(thFinal));
                };

                const panelLen = (xc - xRoot) / numPanels;
                for (let p = 0; p < numPanels; p++) {
                    const a = xRoot + p * panelLen;
                    const b = a + panelLen;
                    const mid = 0.5 * (a + b);
                    const half = 0.5 * (b - a);
                    for (let q = 0; q < 8; q++) {
                        const x = mid + half * GL8_X[q];
                        const w = half * GL8_W[q];
                        const hx = halfWidthAtX(x);
                        const Ax = 2 * hx;
                        const Ix = (2 / 3) * hx * hx * hx;
                        const momentArm = (xc - x) * cosA1 - hc * sinA1;
                        cB += w * (momentArm * momentArm) / (E * Ix);
                        cS += w * (1.2 * cosA1 * cosA1) / (G * Ax);
                        cA += w * (sinA1 * sinA1) / (E * Ax);
                    }
                }
            }

            const sf = Math.max(minHalfWidth * 2, 2 * rf * thetaF);
            const uf = Math.max(0, (xc - xRoot) - hc * Math.tan(alpha1));
            const rBore = (gear.di && gear.di > 0 && gear.di < gear.df) ? (gear.di / 2) : (rf / 3.0);
            const hfi = rf / Math.max(1e-3, rBore);
            const L = evalSainsotPoly(SAINSOT_COEFFS.L, hfi, thetaF);
            const M = evalSainsotPoly(SAINSOT_COEFFS.M, hfi, thetaF);
            const P = evalSainsotPoly(SAINSOT_COEFFS.P, hfi, thetaF);
            const Q = evalSainsotPoly(SAINSOT_COEFFS.Q, hfi, thetaF);
            const tanA1 = Math.tan(alpha1);
            const cosA1 = Math.cos(alpha1);
            const uRatio = uf / sf;
            cF = (cosA1 * cosA1 / E) * (L * uRatio * uRatio + M * uRatio + P * (1 + Q * tanA1 * tanA1));
        } else {
            const thetaC = Math.max(0.002, psiR + (invAlphaC - invAlphaT));
            const alphaRf = Math.acos(Math.min(1, rb / Math.max(rb * 1.00001, rf)));
            const thetaF = Math.min(Math.PI / zAbs * 0.92, Math.max(thetaC, psiR + (invRad(alphaRf) - invAlphaT)));

            const alpha1 = Math.min(1.15, alphaC + thetaC);
            const cosA1 = Math.cos(alpha1);
            const sinA1 = Math.sin(alpha1);

            const xc = rcSafe * Math.cos(thetaC);
            const xRoot = rf * Math.cos(thetaF);
            const hc = rcSafe * Math.sin(thetaC);

            if (xRoot > xc + 1e-6) {
                const halfWidthAtX = (x) => {
                    let rEst = Math.max(rb * 1.000001, x / Math.cos(thetaC));
                    for (let it = 0; it < 2; it++) {
                        const a = Math.acos(Math.min(1, rb / Math.max(rb * 1.000001, rEst)));
                        const th = Math.max(0.002, psiR + (invRad(a) - invAlphaT));
                        rEst = Math.max(rb * 1.000001, x / Math.cos(th));
                    }
                    const aFinal = Math.acos(Math.min(1, rb / rEst));
                    const thFinal = Math.max(0.002, psiR + (invRad(aFinal) - invAlphaT));
                    return Math.max(minHalfWidth, rEst * Math.sin(thFinal));
                };

                const panelLen = (xRoot - xc) / numPanels;
                for (let p = 0; p < numPanels; p++) {
                    const a = xc + p * panelLen;
                    const b = a + panelLen;
                    const mid = 0.5 * (a + b);
                    const half = 0.5 * (b - a);
                    for (let q = 0; q < 8; q++) {
                        const x = mid + half * GL8_X[q];
                        const w = half * GL8_W[q];
                        const hx = halfWidthAtX(x);
                        const Ax = 2 * hx;
                        const Ix = (2 / 3) * hx * hx * hx;
                        const momentArm = (x - xc) * cosA1 - hc * sinA1;
                        cB += w * (momentArm * momentArm) / (E * Ix);
                        cS += w * (1.2 * cosA1 * cosA1) / (G * Ax);
                        cA += w * (sinA1 * sinA1) / (E * Ax);
                    }
                }
            }

            const sf = Math.max(minHalfWidth * 2, 2 * rf * thetaF);
            const uf = Math.max(0, (xRoot - xc) - hc * Math.tan(alpha1));
            const rOuter = (gear.di && gear.di > gear.df) ? (gear.di / 2) : (rf * 1.45);
            const hfi = rOuter / Math.max(1e-3, rf);
            const L = evalSainsotPoly(SAINSOT_COEFFS.L, hfi, thetaF);
            const M = evalSainsotPoly(SAINSOT_COEFFS.M, hfi, thetaF);
            const P = evalSainsotPoly(SAINSOT_COEFFS.P, hfi, thetaF);
            const Q = evalSainsotPoly(SAINSOT_COEFFS.Q, hfi, thetaF);
            const tanA1 = Math.tan(alpha1);
            const uRatio = uf / sf;
            cF = (cosA1 * cosA1 / E) * (L * uRatio * uRatio + M * uRatio + P * (1 + Q * tanA1 * tanA1));
        }

        const cTotal = Math.max(1e-12, cB + cS + cA + cF);
        return { cB, cS, cA, cF, cTotal };
    }

    // =========================================================================
    // 4. PROFILE MODIFICATIONS (TIP, ROOT, & ROLL/DIAMETER-CENTERED CROWN)
    // =========================================================================
    function diameterToLineOfActionS(diameter, gearIdx, geom) {
        if (diameter === undefined || diameter === null || diameter === '' || isNaN(Number(diameter))) return null;
        const dVal = Number(diameter);
        if (gearIdx === 1) {
            const rad = dVal * dVal - geom.db1 * geom.db1;
            if (rad < 0) return geom.sA;
            return 0.5 * Math.sqrt(rad);
        } else {
            const rad = dVal * dVal - geom.db2 * geom.db2;
            if (rad < 0) return geom.sE;
            const rho2 = 0.5 * geom.sign2 * Math.sqrt(rad);
            return geom.T1T2 - rho2;
        }
    }

    function evalReliefCurve(s, sStart, sEnd, amountUm, shape) {
        if (!amountUm || amountUm <= 0) return 0;
        const span = sEnd - sStart;
        if (Math.abs(span) < 1e-9) return 0;
        const u = (s - sStart) / span;
        if (u <= 0) return 0;
        const uClamped = Math.min(1, u);
        return shape === 'parabolic' ? (amountUm * uClamped * uClamped) : (amountUm * uClamped);
    }

    /**
     * Evaluates parabolic profile crowning centered at sApex (in roll-angle / roll-length space).
     * Reaches +crownUm at both sA (active root/tip) and sE (tip/active root), and 0 at sApex.
     */
    function evalCrownCurve(s, sApex, sA, sE, crownUm) {
        if (!crownUm || crownUm <= 0) return 0;
        const span = (s >= sApex) ? (sE - sApex) : (sApex - sA);
        if (span < 1e-9) return 0;
        const u = Math.min(1, Math.abs(s - sApex) / span);
        return crownUm * u * u;
    }

    function evalGear1ModAtS(s, mp, geom) {
        let e = 0;
        if (isTipRootType(mp.type1)) {
            const shape1 = getReliefShapeForType(mp.type1);
            if (mp.tipEnabled1 !== false) {
                e += evalReliefCurve(s, mp.sStartCa1, geom.sE, mp.Ca1, shape1);
            }
            if (mp.rootEnabled1 !== false) {
                e += evalReliefCurve(s, mp.sStartCf1, geom.sA, mp.Cf1, shape1);
            }
        } else if (isCrownType(mp.type1)) {
            e += evalCrownCurve(s, mp.sCrownApex1, geom.sA, geom.sE, mp.crown1);
        }
        return e;
    }

    function evalGear2ModAtS(s, mp, geom) {
        let e = 0;
        if (isTipRootType(mp.type2)) {
            const shape2 = getReliefShapeForType(mp.type2);
            if (mp.tipEnabled2 !== false) {
                e += evalReliefCurve(s, mp.sStartCa2, geom.sA, mp.Ca2, shape2);
            }
            if (mp.rootEnabled2 !== false) {
                e += evalReliefCurve(s, mp.sStartCf2, geom.sE, mp.Cf2, shape2);
            }
        } else if (isCrownType(mp.type2)) {
            e += evalCrownCurve(s, mp.sCrownApex2, geom.sA, geom.sE, mp.crown2);
        }
        return e;
    }

    function evalTotalReliefAtS(s, mp, geom) {
        return evalGear1ModAtS(s, mp, geom) + evalGear2ModAtS(s, mp, geom);
    }

    // =========================================================================
    // 5. COUPLED 2.5D LTCA LOAD-SHARING SOLVER (PLATE-BENDING + HERTZIAN)
    // =========================================================================

    /**
     * Builds a strictly symmetric, diagonally-dominant, band-limited axial plate-bending
     * coupling kernel W[m * M + n] for M facewidth slices (band |m-n| <= 5).
     * Blends local compliance (65%) with smooth exponential plate-bending coupling (35%)
     * so uniform line load reproduces exact 2D unit compliance while localized loads
     * spread smoothly without PGS checkerboard oscillation.
     */
    function buildAxialCouplingKernel(numSlices, bEff, hTooth) {
        if (numSlices <= 1) return null;
        const db = bEff / numSlices;
        const Lc = Math.max(0.5, 0.50 * (hTooth || 5.0));
        const rBand = 5;
        const alphaCouple = 0.35;
        const Wraw = new Float64Array(numSlices * numSlices);

        for (let m = 0; m < numSlices; m++) {
            let rowSum = 0;
            const nLo = Math.max(0, m - rBand);
            const nHi = Math.min(numSlices - 1, m + rBand);
            for (let n = nLo; n <= nHi; n++) {
                const dy = Math.abs(m - n) * db;
                const val = Math.exp(-dy / Lc);
                Wraw[m * numSlices + n] = val;
                rowSum += val;
            }
            const invSum = rowSum > 1e-12 ? (1.0 / rowSum) : 1.0;
            for (let n = nLo; n <= nHi; n++) {
                const wNorm = Wraw[m * numSlices + n] * invSum;
                Wraw[m * numSlices + n] = (n === m ? (1.0 - alphaCouple) : 0.0) + alphaCouple * wNorm;
            }
        }
        // Symmetrize W = 0.5 * (Wraw + Wraw^T) so C is strictly SPD and diagonally dominant
        const W = new Float64Array(numSlices * numSlices);
        for (let m = 0; m < numSlices; m++) {
            for (let n = Math.max(0, m - rBand); n <= Math.min(numSlices - 1, m + rBand); n++) {
                W[m * numSlices + n] = 0.5 * (Wraw[m * numSlices + n] + Wraw[n * numSlices + m]);
            }
        }
        return W;
    }

    /**
     * Fast uncoupled active-set solver (exact for 1-slice spur; also serves as
     * warm-start initializer for the coupled multi-slice PGS solver).
     */
    function solvePhaseEquilibrium(contacts, Fn) {
        const n = contacts.length;
        if (n === 0 || Fn <= 0) {
            return { delta: 0, totalStiffness: 0, activeCount: 0 };
        }

        const active = new Uint8Array(n);
        active.fill(1);
        let delta = 0;

        for (let iter = 0; iter < 20; iter++) {
            let sumK = 0;
            let sumKE = 0;
            for (let i = 0; i < n; i++) {
                if (active[i]) {
                    const ki = contacts[i].k;
                    sumK += ki;
                    sumKE += ki * contacts[i].e;
                }
            }
            if (sumK <= 1e-12) {
                let minIdx = 0;
                for (let i = 1; i < n; i++) {
                    if (contacts[i].e < contacts[minIdx].e) minIdx = i;
                }
                delta = contacts[minIdx].e + Fn / Math.max(1e-12, contacts[minIdx].k);
                active.fill(0);
                active[minIdx] = 1;
                break;
            }
            delta = (Fn + sumKE) / sumK;

            let changed = false;
            for (let i = 0; i < n; i++) {
                const shouldBeActive = delta > contacts[i].e ? 1 : 0;
                if (active[i] !== shouldBeActive) {
                    active[i] = shouldBeActive;
                    changed = true;
                }
            }
            if (!changed) break;
        }

        let totalK = 0;
        let activeCount = 0;
        for (let i = 0; i < n; i++) {
            const c = contacts[i];
            if (active[i] && delta > c.e) {
                c.F = c.k * (delta - c.e);
                totalK += c.k;
                activeCount++;
            } else {
                c.F = 0;
            }
        }
        return { delta, totalStiffness: totalK, activeCount };
    }

    /**
     * Coupled multi-slice LTCA contact equilibrium solver (Projected Gauss-Seidel
     * with rigid-body shift). Couples tooth bending/foundation compliance axially
     * within each tooth pair j via axialKernel W while keeping Hertzian contact
     * compliance local. Solves:
     *   C_h[i]*F[i] + sum_{k in pair j} W[m_i, m_k]*sqrt(C_t[i]*C_t[k])*F[k] + e[i] >= delta
     *   F[i] >= 0,  sum(F[i]) = Fn
     */
    function solveCoupledPhaseEquilibrium(contacts, Fn, axialKernel, numSlices) {
        const n = contacts.length;
        if (n === 0 || Fn <= 0) {
            return { delta: 0, totalStiffness: 0, activeCount: 0 };
        }
        // Warm-start with fast uncoupled active-set solution
        const warm = solvePhaseEquilibrium(contacts, Fn);
        if (!axialKernel || numSlices <= 1 || n <= 1) {
            return warm;
        }

        // Build per-contact diagonal & pair-grouped index list for fast sweeps
        const cDiag = new Float64Array(n);
        const sqrtCt = new Float64Array(n);
        const F = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            const ct = contacts[i];
            const sct = Math.sqrt(Math.max(0, ct.cTooth));
            sqrtCt[i] = sct;
            const wii = axialKernel[ct.m * numSlices + ct.m];
            cDiag[i] = Math.max(1e-12, ct.cHertz + wii * ct.cTooth);
            F[i] = ct.F;
        }

        // Group contacts by tooth pair j (contacts are already ordered by j)
        const pairStarts = [];
        const pairEnds = [];
        let curStart = 0;
        for (let i = 1; i <= n; i++) {
            if (i === n || contacts[i].j !== contacts[curStart].j) {
                pairStarts.push(curStart);
                pairEnds.push(i);
                curStart = i;
            }
        }

        let delta = warm.delta;
        const omega = 0.75; // Damped PGS on strictly diagonally-dominant SPD matrix (zero overshoot)

        for (let iter = 0; iter < 40; iter++) {
            let maxDiff = 0;
            let sumF = 0;
            let sumInvDiagActive = 0;

            for (let g = 0; g < pairStarts.length; g++) {
                const p0 = pairStarts[g];
                const p1 = pairEnds[g];
                for (let i = p0; i < p1; i++) {
                    const mi = contacts[i].m;
                    const miOffset = mi * numSlices;
                    const scti = sqrtCt[i];
                    let offDiag = 0;
                    for (let k = p0; k < p1; k++) {
                        if (k !== i && F[k] > 0) {
                            const mk = contacts[k].m;
                            if (Math.abs(mk - mi) <= 5) {
                                offDiag += axialKernel[miOffset + mk] * scti * sqrtCt[k] * F[k];
                            }
                        }
                    }
                    const rhs = delta - contacts[i].e - offDiag;
                    const fGS = rhs > 0 ? (rhs / cDiag[i]) : 0;
                    let fNew = F[i] + omega * (fGS - F[i]);
                    if (fNew < 0) fNew = 0;
                    const diff = Math.abs(fNew - F[i]);
                    if (diff > maxDiff) maxDiff = diff;
                    F[i] = fNew;
                    sumF += fNew;
                    if (fNew > 0) sumInvDiagActive += 1.0 / cDiag[i];
                }
            }

            // Update rigid-body approach delta to enforce sum(F) == Fn
            const forceErr = Fn - sumF;
            if (sumInvDiagActive > 1e-12) {
                delta += 0.85 * (forceErr / sumInvDiagActive);
            } else {
                // No active contacts: push delta past minimum gap
                let minE = Infinity;
                let minC = 1;
                for (let i = 0; i < n; i++) {
                    if (contacts[i].e < minE) {
                        minE = contacts[i].e;
                        minC = cDiag[i];
                    }
                }
                delta = minE + Fn * minC;
            }

            if (iter >= 4 && maxDiff < 1e-5 * (Fn / n) && Math.abs(forceErr) < 1e-5 * Fn) {
                break;
            }
        }

        // Final exact force conservation normalization
        let finalSumF = 0;
        let activeCount = 0;
        for (let i = 0; i < n; i++) {
            if (F[i] > 0) {
                finalSumF += F[i];
                activeCount++;
            }
        }
        const scale = finalSumF > 1e-12 ? (Fn / finalSumF) : 0;
        let totalK = 0;
        for (let i = 0; i < n; i++) {
            const fVal = F[i] * scale;
            contacts[i].F = fVal;
            if (fVal > 0) totalK += contacts[i].k;
        }
        // Re-evaluate consistent delta from active contacts
        if (activeCount > 0 && Math.abs(scale - 1) > 1e-5) {
            let dSum = 0;
            for (let g = 0; g < pairStarts.length; g++) {
                const p0 = pairStarts[g];
                const p1 = pairEnds[g];
                for (let i = p0; i < p1; i++) {
                    if (contacts[i].F <= 0) continue;
                    const miOffset = contacts[i].m * numSlices;
                    const scti = sqrtCt[i];
                    let defl = contacts[i].cHertz * contacts[i].F + contacts[i].e;
                    for (let k = p0; k < p1; k++) {
                        if (contacts[k].F > 0) {
                            defl += axialKernel[miOffset + contacts[k].m] * scti * sqrtCt[k] * contacts[k].F;
                        }
                    }
                    dSum += defl;
                }
            }
            delta = dSum / activeCount;
        }

        return { delta, totalStiffness: totalK, activeCount };
    }

    /**
     * Evaluates geometric tip-corner separation (um) outside theoretical path [sMin, sMax]
     * for extended / premature corner contact under load.
     */
    function evalCornerSeparationUm(s, geom) {
        if (s < geom.sA) {
            const ds = geom.sA - s;
            const rhoTip = Math.max(0.5, Math.abs(geom.T1T2 - geom.sA));
            const cosAlphaTip = Math.min(1, geom.db2 / Math.max(geom.db2, geom.da2));
            return 1000.0 * (ds * ds) / (2.0 * rhoTip) * Math.max(0.5, cosAlphaTip);
        }
        if (s > geom.sE) {
            const ds = s - geom.sE;
            const rhoTip = Math.max(0.5, Math.abs(geom.sE));
            const cosAlphaTip = Math.min(1, geom.db1 / Math.max(geom.db1, geom.da1));
            return 1000.0 * (ds * ds) / (2.0 * rhoTip) * Math.max(0.5, cosAlphaTip);
        }
        return 0;
    }

    function evaluateMeshCycle(precomp, modParams, numPhaseSteps, axialGapOverride, evalOptions) {
        const {
            geom, kPairTable, cToothTable, cHertzMm2PerN, axialKernel, EStarMpa,
            sMin, sMax, ds, nTable, numSlices, sliceShifts, sliceScale, Fn, bEff
        } = precomp;
        const opts = evalOptions || {};
        const computeContactMap = Boolean(opts.computeContactMap);
        const includeCornerContact = opts.includeCornerContact !== false;
        const axialGaps = axialGapOverride || precomp.axialGaps || null;
        const p_bt = geom.p_bt;
        const N = numPhaseSteps || 120;

        const interpTable = (tbl, s) => {
            const sc = Math.max(sMin, Math.min(sMax, s));
            const u = (sc - sMin) / ds;
            const idx = Math.floor(u);
            if (idx >= nTable - 1) return tbl[nTable - 1];
            if (idx < 0) return tbl[0];
            const f = u - idx;
            return tbl[idx] * (1 - f) + tbl[idx + 1] * f;
        };

        // Extended path margin for premature tip-corner contact (only when enabled)
        const sExtMargin = includeCornerContact ? Math.min(0.22 * p_bt, 0.45 * geom.mn) : 0;
        const sLo = sMin - sExtMargin;
        const sHi = sMax + sExtMargin;

        const maxShift = Math.abs(sliceShifts[sliceShifts.length - 1] || 0);
        const jMin = Math.floor((sLo - maxShift - p_bt) / p_bt) - 1;
        const jMax = Math.ceil((sHi + maxShift) / p_bt) + 1;

        // 2D Flank Contact Pressure Map grid (profile bins x facewidth slices)
        const nProfBins = computeContactMap ? 28 : 0;
        const sigmaGrid = computeContactMap ? new Float64Array(nProfBins * numSlices) : null;
        const loadGrid = computeContactMap ? new Float64Array(nProfBins * numSlices) : null;
        let sigmaHMax = 0;
        let sigmaHPitch = 0;
        let cornerContactCount = 0;
        let activePairsSum = 0;

        const useCoupled = !opts.fastUncoupled && Boolean(axialKernel && numSlices > 1 && cToothTable);
        const invSliceScale = sliceScale > 1e-12 ? (1.0 / sliceScale) : 0;
        const cHertzSliceUmPerN = useCoupled ? (cHertzMm2PerN * 1e3 * invSliceScale) : 0;

        const phases = new Array(N);
        const sliceForceSum = new Float64Array(numSlices);
        let steMin = Infinity, steMax = -Infinity, steSum = 0;
        let kEffMin = Infinity, kEffMax = -Infinity, kEffSum = 0;

        for (let idx = 0; idx < N; idx++) {
            const theta = (idx / N) * p_bt;
            const contacts = [];

            for (let j = jMin; j <= jMax; j++) {
                const sCenter = theta + j * p_bt;
                for (let m = 0; m < numSlices; m++) {
                    const sm = sCenter + sliceShifts[m];
                    if (sm >= sLo && sm <= sHi) {
                        const isCorner = (sm < sMin || sm > sMax);
                        const smClamped = isCorner ? (sm < sMin ? sMin : sMax) : sm;
                        const kUnit = interpTable(kPairTable, smClamped);
                        if (kUnit > 0) {
                            const cornerGap = isCorner ? evalCornerSeparationUm(sm, geom) : 0;
                            const eUm = evalTotalReliefAtS(smClamped, modParams, geom) + (axialGaps ? axialGaps[m] : 0) + cornerGap;
                            const ctObj = {
                                j, m, s: sm, isCorner,
                                k: kUnit * sliceScale,
                                e: eUm, F: 0
                            };
                            if (useCoupled) {
                                ctObj.cTooth = interpTable(cToothTable, smClamped) * 1e3 * invSliceScale;
                                ctObj.cHertz = cHertzSliceUmPerN;
                            }
                            contacts.push(ctObj);
                        }
                    }
                }
            }

            const sol = useCoupled
                ? solveCoupledPhaseEquilibrium(contacts, Fn, axialKernel, numSlices)
                : solvePhaseEquilibrium(contacts, Fn);
            const steUm = sol.delta;
            const kEffPerMm = (steUm > 1e-12 && bEff > 0) ? (Fn / (steUm * bEff)) : 0;

            if (steUm < steMin) steMin = steUm;
            if (steUm > steMax) steMax = steUm;
            steSum += steUm;
            if (kEffPerMm < kEffMin) kEffMin = kEffPerMm;
            if (kEffPerMm > kEffMax) kEffMax = kEffPerMm;
            kEffSum += kEffPerMm;

            const pairForces = {};
            let phaseActivePairs = 0;
            for (let c = 0; c < contacts.length; c++) {
                const ct = contacts[c];
                if (ct.F > 0) {
                    if (!pairForces[ct.j]) phaseActivePairs++;
                    pairForces[ct.j] = (pairForces[ct.j] || 0) + ct.F;
                    sliceForceSum[ct.m] += ct.F;
                    if (ct.isCorner) cornerContactCount++;

                    if (computeContactMap && EStarMpa > 0) {
                        const sClamped = Math.max(sMin, Math.min(sMax, ct.s));
                        const wLocal = ct.F * invSliceScale; // N/mm normal line load
                        const rho1 = Math.max(0.5, sClamped);
                        const rho2 = Math.max(0.5, Math.abs(geom.T1T2 - sClamped));
                        const denom = Math.max(0.2, rho2 + geom.sign2 * rho1);
                        const rhoEqN = Math.max(0.3, (rho1 * rho2 / denom) / Math.max(0.1, geom.cosBetaB));
                        const sigH = Math.sqrt((wLocal * EStarMpa) / (Math.PI * rhoEqN));
                        const pIdx = Math.min(nProfBins - 1, Math.max(0, Math.floor(((sClamped - sMin) / Math.max(1e-9, sMax - sMin)) * nProfBins)));
                        const cell = pIdx * numSlices + ct.m;
                        if (sigH > sigmaGrid[cell]) sigmaGrid[cell] = sigH;
                        if (wLocal > loadGrid[cell]) loadGrid[cell] = wLocal;
                        if (sigH > sigmaHMax) sigmaHMax = sigH;
                        if (Math.abs(sClamped - geom.sC) <= 0.06 * geom.g_alpha && sigH > sigmaHPitch) {
                            sigmaHPitch = sigH;
                        }
                    }
                }
            }
            activePairsSum += phaseActivePairs;

            phases[idx] = { theta, phaseFrac: idx / N, steUm, kEffPerMm, totalStiffness: sol.totalStiffness, pairForces };
        }

        // Compute face-width line load distribution w(y) in N/mm and KHbeta
        const sliceDb = bEff / numSlices;
        const wMeanTarget = bEff > 0 ? (Fn / bEff) : 0;
        const faceLoadSlices = new Array(numSlices);
        let wMax = 0;
        let activeSlices = 0;
        for (let m = 0; m < numSlices; m++) {
            const u = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
            const yMm = u * bEff;
            const wNPerMm = sliceDb > 0 ? (sliceForceSum[m] / N) / sliceDb : 0;
            if (wNPerMm > wMax) wMax = wNPerMm;
            if (wMeanTarget > 0 && wNPerMm > 0.02 * wMeanTarget) activeSlices++;
            faceLoadSlices[m] = { yMm, u, wNPerMm };
        }
        const khBetaCalc = (wMeanTarget > 1e-9) ? Math.max(1.0, wMax / wMeanTarget) : 1.0;
        const contactWidthPct = (activeSlices / numSlices) * 100;

        let contactMap = null;
        if (computeContactMap) {
            let sigSum = 0, sigCount = 0;
            let edgeMax = 0, midMax = 0;
            for (let p = 0; p < nProfBins; p++) {
                for (let m = 0; m < numSlices; m++) {
                    const v = sigmaGrid[p * numSlices + m];
                    if (v > 1e-3) {
                        sigSum += v;
                        sigCount++;
                    }
                    if (m === 0 || m === numSlices - 1) {
                        if (v > edgeMax) edgeMax = v;
                    } else if (m >= Math.floor(numSlices * 0.25) && m <= Math.floor(numSlices * 0.75)) {
                        if (v > midMax) midMax = v;
                    }
                }
            }
            contactMap = {
                grid: sigmaGrid,
                loadGrid,
                nProfBins,
                numSlices,
                sMin,
                sMax,
                bEff,
                sigmaHMax,
                sigmaHMean: sigCount > 0 ? (sigSum / sigCount) : 0,
                sigmaHPitch: sigmaHPitch > 0 ? sigmaHPitch : sigmaHMax,
                edgeRatio: (midMax > 1e-3 && numSlices > 2) ? (edgeMax / midMax) : 1.0,
                loadedContactRatio: activePairsSum / N,
                cornerContactDetected: cornerContactCount > 0
            };
        }

        return {
            phases,
            steMin,
            steMax,
            steMean: steSum / N,
            stePP: Math.max(0, steMax - steMin),
            kEffMin,
            kEffMax,
            kEffMean: kEffSum / N,
            loadedContactRatio: activePairsSum / N,
            cornerContactDetected: cornerContactCount > 0,
            contactMap,
            faceLoad: {
                slices: faceLoadSlices,
                wMean: wMeanTarget,
                wMax,
                khBetaCalc,
                contactWidthPct
            }
        };
    }

    function evaluateContinuousPath(precomp, modParams, numPathPoints, axialGapOverride) {
        const { geom, kPairTable, sMin, sMax, ds, nTable, numSlices, sliceShifts, sliceScale, Fn, bEff } = precomp;
        const axialGaps = axialGapOverride || precomp.axialGaps || null;
        const p_bt = geom.p_bt;
        const M = numPathPoints || 160;

        const interpK = (s) => {
            if (s < sMin || s > sMax) return 0;
            const u = (s - sMin) / ds;
            const idx = Math.floor(u);
            if (idx >= nTable - 1) return kPairTable[nTable - 1];
            if (idx < 0) return kPairTable[0];
            const f = u - idx;
            return kPairTable[idx] * (1 - f) + kPairTable[idx + 1] * f;
        };

        const maxShift = Math.abs(sliceShifts[sliceShifts.length - 1] || 0);
        const jSpan = Math.ceil((geom.g_alpha + 2 * maxShift) / p_bt) + 1;

        const path = new Array(M);
        let maxDefl = 0, meanDeflSum = 0;

        for (let i = 0; i < M; i++) {
            const s0 = sMin + (i / (M - 1)) * (sMax - sMin);
            const contacts = [];

            for (let j = -jSpan; j <= jSpan; j++) {
                const sCenter = s0 + j * p_bt;
                for (let m = 0; m < numSlices; m++) {
                    const sm = sCenter + sliceShifts[m];
                    if (sm >= sMin && sm <= sMax) {
                        const kUnit = interpK(sm);
                        if (kUnit > 0) {
                            const eUm = evalTotalReliefAtS(sm, modParams, geom) + (axialGaps ? axialGaps[m] : 0);
                            contacts.push({ j, m, s: sm, k: kUnit * sliceScale, e: eUm, F: 0 });
                        }
                    }
                }
            }

            const sol = solvePhaseEquilibrium(contacts, Fn);
            let fSelf = 0, fPrev = 0, fNext = 0, kSelfTotal = 0;
            for (let c = 0; c < contacts.length; c++) {
                const ct = contacts[c];
                if (ct.j === 0) { fSelf += ct.F; kSelfTotal += ct.k; }
                else if (ct.j === -1) fPrev += ct.F;
                else if (ct.j === 1) fNext += ct.F;
            }

            const toothDeflUm = (kSelfTotal > 1e-12) ? (fSelf / kSelfTotal) : 0;
            if (toothDeflUm > maxDefl) maxDefl = toothDeflUm;
            meanDeflSum += toothDeflUm;

            const d1 = Math.sqrt(geom.db1 * geom.db1 + 4 * s0 * s0);
            const rho2 = geom.T1T2 - s0;
            const d2 = Math.sqrt(geom.db2 * geom.db2 + 4 * rho2 * rho2);

            path[i] = {
                s: s0,
                sRel: s0 - sMin,
                d1, d2,
                steUm: sol.delta,
                toothDeflUm,
                fSelf,
                lsrSelf: Fn > 0 ? fSelf / Fn : 0,
                lsrPrev: Fn > 0 ? fPrev / Fn : 0,
                lsrNext: Fn > 0 ? fNext / Fn : 0,
                kPairUnit: interpK(s0),
                kTotalUnit: (sol.delta > 1e-12 && bEff > 0) ? (Fn / (sol.delta * bEff)) : 0
            };
        }

        return { path, maxToothDeflUm: maxDefl, meanToothDeflUm: meanDeflSum / M };
    }

    // =========================================================================
    // 5B. DYNAMIC TRANSMISSION ERROR (DTE) HARMONIC BALANCE & LOAD-SPECTRUM TE
    // =========================================================================

    /**
     * Estimates polar mass moment of inertia I (kg*m^2) of a cylindrical gear blank.
     */
    function computeGearInertiaKgM2(gear, bEff) {
        const isInternal = gear.z < 0;
        const matKey = String(gear.matKey || 'Eh');
        const rho = (matKey === 'GG' || matKey === 'GGG' || matKey === 'GTS_perl') ? 7200 : 7850;
        const bM = Math.max(1e-3, (Number(gear.b) || bEff || 20) * 1e-3);
        const dPitchM = Math.max(2e-3, Math.abs(Number(gear.d) || 50) * 1e-3);
        if (isInternal) {
            const dfM = Math.abs(Number(gear.df) || (Math.abs(gear.d) + 2.5 * (gear.mn || 2))) * 1e-3;
            const dOutM = (gear.di && gear.di > Math.abs(gear.df || 0))
                ? (gear.di * 1e-3)
                : (dfM + 4 * (gear.mn || 2) * 1e-3);
            const rOut = 0.5 * dOutM;
            const rIn = 0.5 * dPitchM;
            return Math.max(1e-6, 0.5 * Math.PI * rho * bM * Math.max(1e-12, Math.pow(rOut, 4) - Math.pow(rIn, 4)));
        }
        const rOut = 0.5 * dPitchM;
        const diM = (gear.di && gear.di > 0 && gear.di < Math.abs(gear.df || gear.d))
            ? (gear.di * 1e-3)
            : (0.28 * dPitchM);
        const rIn = Math.min(0.92 * rOut, 0.5 * diM);
        return Math.max(1e-7, 0.5 * Math.PI * rho * bM * Math.max(1e-12, Math.pow(rOut, 4) - Math.pow(rIn, 4)));
    }

    /**
     * Equivalent mesh mass along the line of action (kg):
     *   m_eff = 1 / (r_b1^2 / I1 + r_b2^2 / I2)
     */
    function computeEquivalentMeshMass(g1, g2, bEff) {
        const I1 = computeGearInertiaKgM2(g1, bEff);
        const I2 = computeGearInertiaKgM2(g2, bEff);
        const rb1M = Math.max(1e-3, 0.5 * Math.abs(Number(g1.db) || 40) * 1e-3);
        const rb2M = Math.max(1e-3, 0.5 * Math.abs(Number(g2.db) || 40) * 1e-3);
        const invMass = (rb1M * rb1M) / I1 + (rb2M * rb2M) / I2;
        return invMass > 1e-12 ? (1.0 / invMass) : 1.0;
    }

    /**
     * Small dense linear system solver A*x = b via Gaussian elimination with partial pivoting.
     */
    function solveLinearSystem(A, b) {
        const n = b.length;
        const M = new Float64Array(n * n);
        const rhs = new Float64Array(n);
        for (let i = 0; i < n * n; i++) M[i] = A[i];
        for (let i = 0; i < n; i++) rhs[i] = b[i];

        for (let col = 0; col < n; col++) {
            let piv = col;
            let maxVal = Math.abs(M[col * n + col]);
            for (let row = col + 1; row < n; row++) {
                const v = Math.abs(M[row * n + col]);
                if (v > maxVal) { maxVal = v; piv = row; }
            }
            if (maxVal < 1e-18) continue;
            if (piv !== col) {
                for (let j = col; j < n; j++) {
                    const tmp = M[col * n + j];
                    M[col * n + j] = M[piv * n + j];
                    M[piv * n + j] = tmp;
                }
                const tr = rhs[col];
                rhs[col] = rhs[piv];
                rhs[piv] = tr;
            }
            const diag = M[col * n + col];
            for (let row = col + 1; row < n; row++) {
                const factor = M[row * n + col] / diag;
                if (factor === 0) continue;
                for (let j = col; j < n; j++) {
                    M[row * n + j] -= factor * M[col * n + j];
                }
                rhs[row] -= factor * rhs[col];
            }
        }

        const x = new Float64Array(n);
        for (let i = n - 1; i >= 0; i--) {
            let s = rhs[i];
            for (let j = i + 1; j < n; j++) s -= M[i * n + j] * x[j];
            const d = M[i * n + i];
            x[i] = Math.abs(d) > 1e-18 ? (s / d) : 0;
        }
        return x;
    }

    /**
     * Harmonic Balance 1-DOF Dynamic Transmission Error (DTE) solver along the line of action:
     *   m_eff * x''(t) + c_m * x'(t) + k_m(t) * x(t) = k_m(t) * delta_static(t)
     * Captures BOTH parametric time-varying mesh stiffness k_m(t) AND profile/lead STE excitation.
     */
    function computeDynamicTE(cycle, mEffKg, meshFreqHz, Fn, zeta = 0.06, maxHarmonic = 6) {
        const phases = (cycle && cycle.phases) ? cycle.phases : [];
        const N = phases.length;
        if (N < 8 || !(mEffKg > 0)) {
            return {
                dtePP: cycle ? cycle.stePP : 0,
                dteMean: cycle ? cycle.steMean : 0,
                dteAWeightedUm: 0,
                kvDynamic: 1.0,
                fnHz: 0,
                freqRatio: 0,
                dtePhases: phases.map(p => p.steUm)
            };
        }

        const kArr = new Float64Array(N);
        const fExArr = new Float64Array(N);
        let kMean = 0;
        for (let i = 0; i < N; i++) {
            const km = (phases[i].totalStiffness && phases[i].totalStiffness > 1e-9)
                ? phases[i].totalStiffness
                : (Fn / Math.max(1e-6, phases[i].steUm));
            kArr[i] = km;
            fExArr[i] = km * phases[i].steUm;
            kMean += km;
        }
        kMean /= N;

        const kMeanNPerM = kMean * 1e6;
        const fnHz = (kMeanNPerM > 0 && mEffKg > 0) ? (Math.sqrt(kMeanNPerM / mEffKg) / (2 * Math.PI)) : 0;

        if (!(meshFreqHz > 0) || !(fnHz > 0)) {
            return {
                dtePP: cycle.stePP,
                dteMean: cycle.steMean,
                dteAWeightedUm: 0,
                kvDynamic: 1.0,
                fnHz,
                freqRatio: 0,
                dtePhases: phases.map(p => p.steUm)
            };
        }

        const H = Math.min(maxHarmonic, Math.floor(N / 4));
        const dim = 2 * H + 1;
        const omega = 2 * Math.PI * meshFreqHz;
        const cM_NsPerM = 2 * zeta * Math.sqrt(kMeanNPerM * mEffKg);
        const mUm = mEffKg * 1e-6;
        const cUm = cM_NsPerM * 1e-6;

        const cosTab = new Float64Array((H + 1) * N);
        const sinTab = new Float64Array((H + 1) * N);
        for (let h = 0; h <= H; h++) {
            for (let i = 0; i < N; i++) {
                const ang = 2 * Math.PI * h * (i / N);
                cosTab[h * N + i] = Math.cos(ang);
                sinTab[h * N + i] = Math.sin(ang);
            }
        }

        const A = new Float64Array(dim * dim);
        const bVec = new Float64Array(dim);
        const invN = 1.0 / N;

        const basisVal = (idx, i) => {
            if (idx === 0) return 1.0;
            const h = Math.ceil(idx / 2);
            return (idx % 2 === 1) ? cosTab[h * N + i] : sinTab[h * N + i];
        };

        for (let r = 0; r < dim; r++) {
            const scale = (r === 0) ? invN : (2.0 * invN);
            let rhsSum = 0;
            for (let i = 0; i < N; i++) {
                rhsSum += fExArr[i] * basisVal(r, i);
            }
            bVec[r] = scale * rhsSum;

            for (let c = 0; c < dim; c++) {
                let kProj = 0;
                for (let i = 0; i < N; i++) {
                    kProj += kArr[i] * basisVal(r, i) * basisVal(c, i);
                }
                A[r * dim + c] = scale * kProj;
            }
        }

        for (let h = 1; h <= H; h++) {
            const hw = h * omega;
            const ic = 2 * h - 1;
            const is = 2 * h;
            A[ic * dim + ic] -= mUm * hw * hw;
            A[is * dim + is] -= mUm * hw * hw;
            A[ic * dim + is] += cUm * hw;
            A[is * dim + ic] -= cUm * hw;
        }

        const coeffs = solveLinearSystem(A, bVec);

        const dtePhases = new Array(N);
        let xMin = Infinity, xMax = -Infinity, xSum = 0;
        let fdMax = 0;

        for (let i = 0; i < N; i++) {
            let xVal = coeffs[0];
            let xDot = 0;
            for (let h = 1; h <= H; h++) {
                const ah = coeffs[2 * h - 1];
                const bh = coeffs[2 * h];
                const ch = cosTab[h * N + i];
                const sh = sinTab[h * N + i];
                xVal += ah * ch + bh * sh;
                xDot += (h * omega) * (-ah * sh + bh * ch);
            }
            dtePhases[i] = xVal;
            if (xVal < xMin) xMin = xVal;
            if (xVal > xMax) xMax = xVal;
            xSum += xVal;

            const fd = Fn + kArr[i] * (xVal - phases[i].steUm) + cUm * xDot;
            if (fd > fdMax) fdMax = fd;
        }

        let aWeightedSq = 0;
        for (let h = 1; h <= H; h++) {
            const ah = coeffs[2 * h - 1];
            const bh = coeffs[2 * h];
            const amp = Math.sqrt(ah * ah + bh * bh);
            const rms = amp / Math.SQRT2;
            const wA = calcAWeighting(h * meshFreqHz);
            aWeightedSq += (rms * wA) * (rms * wA);
        }

        return {
            dtePP: Math.max(0, xMax - xMin),
            dteMean: xSum / N,
            dteAWeightedUm: Math.sqrt(aWeightedSq),
            kvDynamic: (Fn > 1e-9) ? Math.max(1.0, fdMax / Fn) : 1.0,
            fnHz,
            freqRatio: meshFreqHz / fnHz,
            dtePhases
        };
    }

    /**
     * Sweeps operating speed (RPM) to produce DTE & Dynamic Factor resonance curves
     * for both Unmodified and Current Modified gears.
     */
    function computeDynamicSpeedSweep(baseCycle, modCycle, mEffKg, opMeshFreqHz, opRpm, Fn, zeta = 0.06) {
        const refDte = computeDynamicTE(modCycle, mEffKg, Math.max(10, opMeshFreqHz), Fn, zeta, 6);
        const fnHz = refDte.fnHz;
        if (!(fnHz > 0)) return null;

        const hasOpRpm = opRpm > 0 && opMeshFreqHz > 0;
        const hzPerRpm = hasOpRpm ? (opMeshFreqHz / opRpm) : 1.0;

        const fMax = hasOpRpm
            ? Math.max(1.45 * opMeshFreqHz, 1.30 * fnHz)
            : (1.30 * fnHz);
        const fMin = Math.max(5, Math.min(0.05 * fMax, hasOpRpm ? 0.25 * opMeshFreqHz : 0.05 * fMax));

        const fSet = [];
        const nPts = 52;
        for (let i = 0; i <= nPts; i++) {
            fSet.push(fMin + (fMax - fMin) * (i / nPts));
        }
        // Dense sampling around primary (fn) and superharmonic (fn/2, fn/3) resonances
        [0.31, 0.333, 0.355, 0.47, 0.49, 0.50, 0.51, 0.53, 0.92, 0.96, 0.985, 1.0, 1.015, 1.04, 1.08].forEach(r => {
            const fr = r * fnHz;
            if (fr > fMin && fr < fMax) fSet.push(fr);
        });
        if (hasOpRpm && opMeshFreqHz >= fMin && opMeshFreqHz <= fMax) {
            fSet.push(opMeshFreqHz);
        }
        fSet.sort((a, b) => a - b);

        const freqs = [];
        for (let i = 0; i < fSet.length; i++) {
            if (freqs.length === 0 || (fSet[i] - freqs[freqs.length - 1]) > 0.002 * fMax) {
                freqs.push(fSet[i]);
            }
        }

        const points = freqs.map(fm => {
            const bRes = computeDynamicTE(baseCycle, mEffKg, fm, Fn, zeta, 6);
            const mRes = computeDynamicTE(modCycle, mEffKg, fm, Fn, zeta, 6);
            return {
                fmHz: fm,
                rpm: hasOpRpm ? (fm / hzPerRpm) : fm,
                baseDtePP: bRes.dtePP,
                modDtePP: mRes.dtePP,
                baseKv: bRes.kvDynamic,
                modKv: mRes.kvDynamic
            };
        });

        return {
            points,
            fnHz,
            fnRpm: hasOpRpm ? (fnHz / hzPerRpm) : fnHz,
            opFmHz: hasOpRpm ? opMeshFreqHz : 0,
            opRpm: hasOpRpm ? opRpm : 0,
            hasOpRpm,
            zeta
        };
    }

    /**
     * Evaluates STE across real-life partial-to-overload torque levels (25%..125% nominal),
     * scaling both Fn and shaft-deflection misalignment fsh proportionally with torque.
     */
    function computeLoadSpectrumTE(precomp, zeroModParams, userModParams, optModParams, helix1, helix2, misalignMeta) {
        const levelsPct = [25, 50, 75, 100, 125];
        const baseFn100 = precomp.Fn100 || precomp.Fn;
        const levels = [];
        let baseSq = 0, modSq = 0, optSq = 0;

        for (let i = 0; i < levelsPct.length; i++) {
            const pct = levelsPct[i];
            const ratio = pct / 100;
            const fnLvl = baseFn100 * ratio;
            const fshLvl = (misalignMeta.fshNom || 0) * ratio;
            const misLvl = misalignMeta.misalignManual
                ? misalignMeta.misalignUm
                : Math.max(0, 1.33 * fshLvl + (misalignMeta.fmaNom || 0) - (misalignMeta.ybetaNom || 0));

            const bGaps = buildAxialGapArray(precomp.numSlices, precomp.bEff, { type: 'none' }, { type: 'none' }, misLvl);
            const mGaps = buildAxialGapArray(precomp.numSlices, precomp.bEff, helix1, helix2, misLvl);
            const subPre = Object.assign({}, precomp, { Fn: fnLvl, axialGaps: mGaps, baseAxialGaps: bGaps });

            const bCyc = evaluateMeshCycle(subPre, zeroModParams, 48, bGaps);
            const mCyc = evaluateMeshCycle(subPre, userModParams, 48, mGaps);
            const oCyc = evaluateMeshCycle(subPre, optModParams, 48, mGaps);

            levels.push({
                loadPct: pct,
                baseStePP: bCyc.stePP,
                modStePP: mCyc.stePP,
                optStePP: oCyc.stePP,
                modKHbeta: mCyc.faceLoad.khBetaCalc
            });

            if (pct <= 100) {
                baseSq += bCyc.stePP * bCyc.stePP;
                modSq += mCyc.stePP * mCyc.stePP;
                optSq += oCyc.stePP * oCyc.stePP;
            }
        }

        return {
            levels,
            rmsBaseStePP: Math.sqrt(baseSq / 4),
            rmsModStePP: Math.sqrt(modSq / 4),
            rmsOptStePP: Math.sqrt(optSq / 4)
        };
    }

    // =========================================================================
    // 6. OPTIMIZERS (1D GOLDEN-SECTION & 2D NELDER-MEAD)
    // =========================================================================
    function minimize1D(fn, lo, hi, iters = 26) {
        const phi = 0.6180339887498949;
        let a = lo, b = hi;
        let c = b - phi * (b - a);
        let d = a + phi * (b - a);
        let fc = fn(c), fd = fn(d);
        for (let i = 0; i < iters; i++) {
            if (fc < fd) {
                b = d; d = c; fd = fc;
                c = b - phi * (b - a);
                fc = fn(c);
            } else {
                a = c; c = d; fc = fd;
                d = a + phi * (b - a);
                fd = fn(d);
            }
        }
        const bestX = fc < fd ? c : d;
        const f0 = fn(lo);
        return f0 < Math.min(fc, fd) ? { x: lo, f: f0 } : { x: bestX, f: Math.min(fc, fd) };
    }

    function minimize2D(evalObj, xEst, yEst, maxX, maxY) {
        const stepA = Math.max(1.0, 0.25 * xEst);
        const stepR = Math.max(1.0, 0.25 * yEst);
        const seeds = [
            [0, 0],
            [0.6 * xEst, 0.6 * yEst],
            [0.9 * xEst, 0.9 * yEst],
            [xEst, yEst],
            [1.15 * xEst, 1.15 * yEst]
        ];
        let bestSeed = { x: xEst, y: yEst, f: evalObj(xEst, yEst) };
        for (const [sx, sy] of seeds) {
            const sf = evalObj(sx, sy);
            if (sf < bestSeed.f) bestSeed = { x: sx, y: sy, f: sf };
        }
        const simplex = [
            bestSeed,
            { x: Math.min(maxX, Math.max(0, bestSeed.x + stepA * 0.6)), y: bestSeed.y, f: 0 },
            { x: bestSeed.x, y: Math.min(maxY, Math.max(0, bestSeed.y + stepR * 0.6)), f: 0 }
        ];
        simplex[1].f = evalObj(simplex[1].x, simplex[1].y);
        simplex[2].f = evalObj(simplex[2].x, simplex[2].y);

        for (let iter = 0; iter < 55; iter++) {
            simplex.sort((a, b) => a.f - b.f);
            const best = simplex[0], second = simplex[1], worst = simplex[2];
            if (Math.hypot(worst.x - best.x, worst.y - best.y) < 0.05) break;

            const cx = 0.5 * (best.x + second.x);
            const cy = 0.5 * (best.y + second.y);

            const rx = Math.min(maxX, Math.max(0, cx + (cx - worst.x)));
            const ry = Math.min(maxY, Math.max(0, cy + (cy - worst.y)));
            const rf = evalObj(rx, ry);

            if (rf < best.f) {
                const ex = Math.min(maxX, Math.max(0, cx + 2 * (rx - cx)));
                const ey = Math.min(maxY, Math.max(0, cy + 2 * (ry - cy)));
                const ef = evalObj(ex, ey);
                simplex[2] = (ef < rf) ? { x: ex, y: ey, f: ef } : { x: rx, y: ry, f: rf };
            } else if (rf < second.f) {
                simplex[2] = { x: rx, y: ry, f: rf };
            } else {
                const kx = Math.min(maxX, Math.max(0, cx + 0.5 * (worst.x - cx)));
                const ky = Math.min(maxY, Math.max(0, cy + 0.5 * (worst.y - cy)));
                const kf = evalObj(kx, ky);
                if (kf < worst.f) {
                    simplex[2] = { x: kx, y: ky, f: kf };
                } else {
                    simplex[1].x = best.x + 0.5 * (simplex[1].x - best.x);
                    simplex[1].y = best.y + 0.5 * (simplex[1].y - best.y);
                    simplex[1].f = evalObj(simplex[1].x, simplex[1].y);
                    simplex[2].x = best.x + 0.5 * (simplex[2].x - best.x);
                    simplex[2].y = best.y + 0.5 * (simplex[2].y - best.y);
                    simplex[2].f = evalObj(simplex[2].x, simplex[2].y);
                }
            }
        }
        simplex.sort((a, b) => a.f - b.f);
        return simplex[0];
    }

    /**
     * Computes both:
     * 1) Unconstrained theoretical optimal Approach (A->B) and Recess (D->E) relief
     * 2) Constrained optimal modification respecting type1 and type2 (including single-gear & crown modes)
     */
    function optimizeModifications(precomp, userModParams, tipSplit, axialGapOverride) {
        const { geom, kPairTable, sMin, sMax, ds, nTable, Fn, bEff } = precomp;
        const optAxialGaps = axialGapOverride || precomp.baseAxialGaps || precomp.axialGaps;
        const interpK = (s) => {
            const clamped = Math.max(sMin, Math.min(sMax, s));
            const u = (clamped - sMin) / ds;
            const idx = Math.min(nTable - 2, Math.max(0, Math.floor(u)));
            const f = u - idx;
            return kPairTable[idx] * (1 - f) + kPairTable[idx + 1] * f;
        };

        const sB = Math.max(sMin, Math.min(sMax, geom.sB));
        const sD = Math.max(sMin, Math.min(sMax, geom.sD));
        const estApproach = Fn / Math.max(1e-6, interpK(sB) * bEff);
        const estRecess = Fn / Math.max(1e-6, interpK(sD) * bEff);
        const maxApp = Math.max(25, estApproach * 3.5);
        const maxRec = Math.max(25, estRecess * 3.5);

        // 1) Theoretical unconstrained optimal (Tip+Root starting at active start points)
        const theoType1 = isTipRootType(userModParams.type1) ? userModParams.type1 : 'tip-root-linear';
        const theoType2 = isTipRootType(userModParams.type2) ? userModParams.type2 : 'tip-root-linear';
        const evalUnconstrained = (cApp, cRec) => {
            const trial = Object.assign({}, userModParams, {
                type1: theoType1, type2: theoType2,
                tipEnabled1: true, rootEnabled1: true,
                tipEnabled2: true, rootEnabled2: true,
                Ca1: 0.5 * cRec, Cf2: 0.5 * cRec,
                Ca2: 0.5 * cApp, Cf1: 0.5 * cApp,
                crown1: 0, crown2: 0
            });
            return evaluateMeshCycle(precomp, trial, 48, optAxialGaps, { fastUncoupled: true }).stePP + 1e-4 * (cApp + cRec);
        };
        const theoBest = minimize2D(evalUnconstrained, estApproach, estRecess, maxApp, maxRec);

        // 2) Constrained optimal respecting type1, type2, and Tip/Root enable checkboxes
        const t1 = userModParams.type1;
        const t2 = userModParams.type2;
        const canTip1 = isTipRootType(t1) && userModParams.tipEnabled1 !== false;
        const canRoot1 = isTipRootType(t1) && userModParams.rootEnabled1 !== false;
        const canCrown1 = isCrownType(t1);
        const canTip2 = isTipRootType(t2) && userModParams.tipEnabled2 !== false;
        const canRoot2 = isTipRootType(t2) && userModParams.rootEnabled2 !== false;
        const canCrown2 = isCrownType(t2);

        const canApproach = canTip2 || canRoot1 || canCrown1 || canCrown2;
        const canRecess = canTip1 || canRoot2 || canCrown1 || canCrown2;
        const anyModifiable = canApproach || canRecess;

        let optMod = Object.assign({}, userModParams, { Ca1: 0, Cf1: 0, Ca2: 0, Cf2: 0, crown1: 0, crown2: 0 });
        const rootSplit = 1 - tipSplit;

        if (!anyModifiable) {
            // Both gears set to 'none'
            return {
                theoreticalApproachUm: theoBest.x,
                theoreticalRecessUm: theoBest.y,
                analyticalApproachUm: estApproach,
                analyticalRecessUm: estRecess,
                canApproach,
                canRecess,
                anyModifiable,
                optModParams: optMod
            };
        }

        if (!canCrown1 && !canCrown2) {
            // Pure Tip/Root constrained allocation
            const mapPairToMod = (cApp, cRec) => {
                const m = Object.assign({}, optMod);
                if (canTip2 && canRoot1) { m.Ca2 = cApp * tipSplit; m.Cf1 = cApp * rootSplit; }
                else if (canTip2) { m.Ca2 = cApp; }
                else if (canRoot1) { m.Cf1 = cApp; }

                if (canTip1 && canRoot2) { m.Ca1 = cRec * tipSplit; m.Cf2 = cRec * rootSplit; }
                else if (canTip1) { m.Ca1 = cRec; }
                else if (canRoot2) { m.Cf2 = cRec; }
                return m;
            };

            if (canApproach && canRecess) {
                const bestC = minimize2D(
                    (cApp, cRec) => evaluateMeshCycle(precomp, mapPairToMod(cApp, cRec), 64, optAxialGaps).stePP + 1e-4 * (cApp + cRec),
                    theoBest.x, theoBest.y, maxApp, maxRec
                );
                optMod = mapPairToMod(bestC.x, bestC.y);
            } else if (canApproach) {
                const best1 = minimize1D(
                    (cApp) => evaluateMeshCycle(precomp, mapPairToMod(cApp, 0), 64, optAxialGaps).stePP + 1e-4 * cApp,
                    0, maxApp
                );
                optMod = mapPairToMod(best1.x, 0);
            } else if (canRecess) {
                const best1 = minimize1D(
                    (cRec) => evaluateMeshCycle(precomp, mapPairToMod(0, cRec), 64, optAxialGaps).stePP + 1e-4 * cRec,
                    0, maxRec
                );
                optMod = mapPairToMod(0, best1.x);
            }
        } else {
            // At least one gear uses Profile Crown
            const maxCrown = Math.max(maxApp, maxRec);
            if (canCrown1 && canCrown2) {
                // Both crowned: optimize total crown split 50/50 (or tipSplit/rootSplit)
                const bestC = minimize1D((cTot) => {
                    const trial = Object.assign({}, optMod, { crown1: 0.5 * cTot, crown2: 0.5 * cTot });
                    return evaluateMeshCycle(precomp, trial, 64, optAxialGaps).stePP + 1e-4 * cTot;
                }, 0, maxCrown);
                optMod.crown1 = 0.5 * bestC.x;
                optMod.crown2 = 0.5 * bestC.x;
            } else {
                // One gear is crowned, other gear is none / tip / root / tip-root
                const crownOn1 = canCrown1;
                const otherHasTip = crownOn1 ? canTip2 : canTip1;
                const otherHasRoot = crownOn1 ? canRoot2 : canRoot1;

                if (!otherHasTip && !otherHasRoot) {
                    // Single crowned gear, mate is 'none'
                    const bestC = minimize1D((cVal) => {
                        const trial = Object.assign({}, optMod, crownOn1 ? { crown1: cVal } : { crown2: cVal });
                        return evaluateMeshCycle(precomp, trial, 64, optAxialGaps).stePP + 1e-4 * cVal;
                    }, 0, maxCrown);
                    if (crownOn1) optMod.crown1 = bestC.x;
                    else optMod.crown2 = bestC.x;
                } else {
                    // Crown on one gear + relief on mate: 2D optimize (crown, mateRelief)
                    const mapHybrid = (cCrown, cMate) => {
                        const trial = Object.assign({}, optMod);
                        if (crownOn1) {
                            trial.crown1 = cCrown;
                            if (canTip2) trial.Ca2 = cMate;
                            if (canRoot2) trial.Cf2 = cMate;
                        } else {
                            trial.crown2 = cCrown;
                            if (canTip1) trial.Ca1 = cMate;
                            if (canRoot1) trial.Cf1 = cMate;
                        }
                        return trial;
                    };
                    const bestH = minimize2D(
                        (cCrown, cMate) => evaluateMeshCycle(precomp, mapHybrid(cCrown, cMate), 64, optAxialGaps).stePP + 1e-4 * (cCrown + cMate),
                        0.6 * Math.min(estApproach, estRecess),
                        0.5 * Math.max(estApproach, estRecess),
                        maxCrown, maxCrown
                    );
                    optMod = mapHybrid(bestH.x, bestH.y);
                }
            }
        }

        return {
            theoreticalApproachUm: theoBest.x,
            theoreticalRecessUm: theoBest.y,
            analyticalApproachUm: estApproach,
            analyticalRecessUm: estRecess,
            canApproach,
            canRecess,
            anyModifiable,
            optModParams: optMod
        };
    }

    // =========================================================================
    // 7. SENSITIVITY ANALYSIS (MIN / MEAN / MAX STE)
    // =========================================================================
    function runSensitivityAnalysis(precomp, userModParams, baseModCycle, sensConfig, umToArcsec) {
        const t1 = userModParams.type1;
        const t2 = userModParams.type2;
        const tipEn1 = isTipRootType(t1) && userModParams.tipEnabled1 !== false;
        const rootEn1 = isTipRootType(t1) && userModParams.rootEnabled1 !== false;
        const crownEn1 = isCrownType(t1);
        const tipEn2 = isTipRootType(t2) && userModParams.tipEnabled2 !== false;
        const rootEn2 = isTipRootType(t2) && userModParams.rootEnabled2 !== false;
        const crownEn2 = isCrownType(t2);

        const isMod1 = tipEn1 || rootEn1 || crownEn1;
        const isMod2 = tipEn2 || rootEn2 || crownEn2;

        const helix1 = sensConfig.helix1 || { type: 'none' };
        const helix2 = sensConfig.helix2 || { type: 'none' };
        const isHelixMod1 = helix1.type !== 'none';
        const isHelixMod2 = helix2.type !== 'none';
        const misalignUm = Number(sensConfig.misalignUm) || 0;

        const ffAlphaT1 = sensConfig.ffAlphaT1;
        const ffAlphaT2 = sensConfig.ffAlphaT2;
        const ffBetaT1 = sensConfig.ffBetaT1 || 0;
        const ffBetaT2 = sensConfig.ffBetaT2 || 0;
        const manualEnabled = Boolean(sensConfig.manualEnabled);
        const manualTolUm = Math.max(0, Number(sensConfig.manualTolUm) || 0);
        const helixManualEnabled = (sensConfig.helixManualEnabled !== undefined)
            ? Boolean(sensConfig.helixManualEnabled)
            : manualEnabled;
        const helixManualTolUm = (sensConfig.helixManualTolUm !== undefined)
            ? Math.max(0, Number(sensConfig.helixManualTolUm) || 0)
            : manualTolUm;

        // Delta_C = 0 for unmodified gears; default is max(0.4 * ff_alpha_T, 2.5 um) for profile
        // and max(0.4 * ff_beta_T, 2.5 um) for helix modifications
        const deltaC1 = !isMod1 ? 0 : (manualEnabled ? manualTolUm : Math.max(0.4 * ffAlphaT1, 2.5));
        const deltaC2 = !isMod2 ? 0 : (manualEnabled ? manualTolUm : Math.max(0.4 * ffAlphaT2, 2.5));
        const deltaH1 = !isHelixMod1 ? 0 : (helixManualEnabled ? helixManualTolUm : Math.max(0.4 * ffBetaT1, 2.5));
        const deltaH2 = !isHelixMod2 ? 0 : (helixManualEnabled ? helixManualTolUm : Math.max(0.4 * ffBetaT2, 2.5));

        const N = baseModCycle.phases.length;
        const envMin = new Float64Array(N);
        const envMax = new Float64Array(N);
        for (let i = 0; i < N; i++) {
            envMin[i] = baseModCycle.phases[i].steUm;
            envMax[i] = baseModCycle.phases[i].steUm;
        }

        const nSlices = precomp.numSlices;
        const flEnvMin = new Float64Array(nSlices);
        const flEnvMax = new Float64Array(nSlices);
        for (let m = 0; m < nSlices; m++) {
            const w0 = baseModCycle.faceLoad.slices[m] ? baseModCycle.faceLoad.slices[m].wNPerMm : 0;
            flEnvMin[m] = w0;
            flEnvMax[m] = w0;
        }

        const nominalPP = baseModCycle.stePP;
        const nominalKH = baseModCycle.faceLoad ? baseModCycle.faceLoad.khBetaCalc : 1.0;
        const profileActive = (deltaC1 > 1e-9 || deltaC2 > 1e-9);
        const helixActive = (deltaH1 > 1e-9 || deltaH2 > 1e-9);

        if (!profileActive && !helixActive) {
            return {
                active: false,
                profileActive: false,
                helixActive: false,
                manualEnabled,
                manualTolUm,
                helixManualEnabled,
                helixManualTolUm,
                ffAlphaT1, ffAlphaT2, ffBetaT1, ffBetaT2,
                deltaC1: 0, deltaC2: 0, deltaH1: 0, deltaH2: 0,
                stePPMin: nominalPP, stePPMinArcsec: umToArcsec(nominalPP), minCaseLabel: 'Nominal (No active modification tolerance)',
                stePPMean: nominalPP, stePPMeanArcsec: umToArcsec(nominalPP),
                stePPMax: nominalPP, stePPMaxArcsec: umToArcsec(nominalPP), maxCaseLabel: 'Nominal (No active modification tolerance)',
                khBetaMin: nominalKH, khBetaMean: nominalKH, khBetaMax: nominalKH, khBetaMaxCaseLabel: 'Nominal',
                envelopeMin: envMin,
                envelopeMax: envMax,
                faceLoadEnvMin: flEnvMin,
                faceLoadEnvMax: flEnvMax,
                casesEvaluated: 1
            };
        }

        const shiftProfile = (sApp1, sRec1, sApp2, sRec2) => {
            const p = Object.assign({}, userModParams);
            if (tipEn1) p.Ca1 = Math.max(0, userModParams.Ca1 + sRec1 * deltaC1);
            if (rootEn1) p.Cf1 = Math.max(0, userModParams.Cf1 + sApp1 * deltaC1);
            if (crownEn1) p.crown1 = Math.max(0, userModParams.crown1 + sApp1 * deltaC1);

            if (tipEn2) p.Ca2 = Math.max(0, userModParams.Ca2 + sApp2 * deltaC2);
            if (rootEn2) p.Cf2 = Math.max(0, userModParams.Cf2 + sRec2 * deltaC2);
            if (crownEn2) p.crown2 = Math.max(0, userModParams.crown2 + sApp2 * deltaC2);
            return p;
        };

        const shiftHelix = (sH1, sH2) => {
            const h1 = Object.assign({}, helix1);
            const h2 = Object.assign({}, helix2);
            if (isHelixMod1 && sH1 !== 0) {
                if (h1.type === 'crown' || h1.type === 'crown-slope') h1.crown = Math.max(0, (h1.crown || 0) + sH1 * deltaH1);
                if (h1.type === 'slope' || h1.type === 'crown-slope') h1.slope = (h1.slope || 0) + sH1 * deltaH1;
                if (h1.type === 'end-relief') h1.endRelief = Math.max(0, (h1.endRelief || 0) + sH1 * deltaH1);
            }
            if (isHelixMod2 && sH2 !== 0) {
                if (h2.type === 'crown' || h2.type === 'crown-slope') h2.crown = Math.max(0, (h2.crown || 0) + sH2 * deltaH2);
                if (h2.type === 'slope' || h2.type === 'crown-slope') h2.slope = (h2.slope || 0) + sH2 * deltaH2;
                if (h2.type === 'end-relief') h2.endRelief = Math.max(0, (h2.endRelief || 0) + sH2 * deltaH2);
            }
            return { h1, h2 };
        };

        const rawScenarios = [];
        if (profileActive) {
            rawScenarios.push(
                { label: 'Profile Min (-\u0394C)', p: shiftProfile(-1, -1, -1, -1), h: shiftHelix(0, 0) },
                { label: 'Profile Max (+\u0394C)', p: shiftProfile(1, 1, 1, 1), h: shiftHelix(0, 0) },
                { label: 'Approach Min / Recess Max', p: shiftProfile(-1, 1, -1, 1), h: shiftHelix(0, 0) },
                { label: 'Approach Max / Recess Min', p: shiftProfile(1, -1, 1, -1), h: shiftHelix(0, 0) },
                { label: 'Gear 1 Min / Gear 2 Max', p: shiftProfile(-1, -1, 1, 1), h: shiftHelix(0, 0) },
                { label: 'Gear 1 Max / Gear 2 Min', p: shiftProfile(1, 1, -1, -1), h: shiftHelix(0, 0) },
                { label: 'Profile Mid-Low (-0.5\u0394C)', p: shiftProfile(-0.5, -0.5, -0.5, -0.5), h: shiftHelix(0, 0) },
                { label: 'Profile Mid-High (+0.5\u0394C)', p: shiftProfile(0.5, 0.5, 0.5, 0.5), h: shiftHelix(0, 0) }
            );
        }
        if (helixActive) {
            rawScenarios.push(
                { label: 'Helix Min (-\u0394C\u03b2)', p: userModParams, h: shiftHelix(-1, -1) },
                { label: 'Helix Max (+\u0394C\u03b2)', p: userModParams, h: shiftHelix(1, 1) },
                { label: 'Helix G1 Min / G2 Max', p: userModParams, h: shiftHelix(-1, 1) },
                { label: 'Helix G1 Max / G2 Min', p: userModParams, h: shiftHelix(1, -1) }
            );
            if (profileActive) {
                rawScenarios.push(
                    { label: 'All Profile & Helix Min', p: shiftProfile(-1, -1, -1, -1), h: shiftHelix(-1, -1) },
                    { label: 'All Profile & Helix Max', p: shiftProfile(1, 1, 1, 1), h: shiftHelix(1, 1) }
                );
            }
        }

        const scenKey = (p, h) => [
            p.Ca1, p.Cf1, p.crown1, p.Ca2, p.Cf2, p.crown2,
            h.h1.crown, h.h1.slope, h.h1.endRelief, h.h2.crown, h.h2.slope, h.h2.endRelief
        ].map(v => Number(v || 0).toFixed(4)).join('|');
        const seen = new Set([scenKey(userModParams, { h1: helix1, h2: helix2 })]);

        let bestMinPP = nominalPP, minCaseLabel = 'Nominal';
        let worstMaxPP = nominalPP, maxCaseLabel = 'Nominal';
        let bestMinKH = nominalKH, worstMaxKH = nominalKH, khBetaMaxCaseLabel = 'Nominal';
        let casesEvaluated = 1;

        for (const sc of rawScenarios) {
            const key = scenKey(sc.p, sc.h);
            if (seen.has(key)) continue;
            seen.add(key);

            const trialAxial = buildAxialGapArray(nSlices, precomp.bEff, sc.h.h1, sc.h.h2, misalignUm);
            const cyc = evaluateMeshCycle(precomp, sc.p, N, trialAxial);
            casesEvaluated++;

            for (let i = 0; i < N; i++) {
                const v = cyc.phases[i].steUm;
                if (v < envMin[i]) envMin[i] = v;
                if (v > envMax[i]) envMax[i] = v;
            }
            if (cyc.faceLoad && cyc.faceLoad.slices) {
                for (let m = 0; m < nSlices; m++) {
                    const w = cyc.faceLoad.slices[m].wNPerMm;
                    if (w < flEnvMin[m]) flEnvMin[m] = w;
                    if (w > flEnvMax[m]) flEnvMax[m] = w;
                }
                const kh = cyc.faceLoad.khBetaCalc;
                if (kh < bestMinKH) bestMinKH = kh;
                if (kh > worstMaxKH) { worstMaxKH = kh; khBetaMaxCaseLabel = sc.label; }
            }
            if (cyc.stePP < bestMinPP) { bestMinPP = cyc.stePP; minCaseLabel = sc.label; }
            if (cyc.stePP > worstMaxPP) { worstMaxPP = cyc.stePP; maxCaseLabel = sc.label; }
        }

        return {
            active: true,
            profileActive,
            helixActive,
            manualEnabled,
            manualTolUm,
            ffAlphaT1, ffAlphaT2, ffBetaT1, ffBetaT2,
            deltaC1, deltaC2, deltaH1, deltaH2,
            stePPMin: bestMinPP, stePPMinArcsec: umToArcsec(bestMinPP), minCaseLabel,
            stePPMean: nominalPP, stePPMeanArcsec: umToArcsec(nominalPP),
            stePPMax: worstMaxPP, stePPMaxArcsec: umToArcsec(worstMaxPP), maxCaseLabel,
            khBetaMin: bestMinKH, khBetaMean: nominalKH, khBetaMax: worstMaxKH, khBetaMaxCaseLabel,
            envelopeMin: envMin,
            envelopeMax: envMax,
            faceLoadEnvMin: flEnvMin,
            faceLoadEnvMax: flEnvMax,
            casesEvaluated
        };
    }

    // =========================================================================
    // 8. MAIN ENTRY POINT: RUN HOLISTIC TRANSMISSION ERROR ANALYSIS
    // =========================================================================
    function runModificationsAnalysis(input) {
        if (!input || !input.gear1 || !input.gear2) {
            return { success: false, error: 'Missing gear geometry. Run "Calculate All" first.' };
        }

        const g1 = input.gear1;
        const g2 = input.gear2;
        const mn = Number(input.mn);
        const alpha_n = Number(input.alpha_n) || 20;
        const alpha_t = Number(input.alpha_t) || alpha_n;
        const beta = Math.abs(Number(input.beta) || 0);
        const aw = Number(input.aw);
        const alpha_wt = Number(input.alpha_wt) || alpha_t;
        const bEff = Math.min(Number(g1.b) || 20, Number(g2.b) || 20);
        const FtNominal = Math.max(0, Number(input.FtNominal) || 0);
        const loadPercent = Math.max(1, Math.min(300, Number(input.loadPercent) || 100));

        if (!(mn > 0) || !(aw > 0) || !(bEff > 0) || !(g1.db > 0) || !(g2.db > 0)) {
            return { success: false, error: 'Invalid mesh geometry parameters.' };
        }
        if (!(FtNominal > 0)) {
            return { success: false, error: 'Nominal tangential load Ft must be greater than 0. Check Operating Parameters in the Rating tab.' };
        }

        const betaRad = beta * (Math.PI / 180);
        const alphaTRad = alpha_t * (Math.PI / 180);
        const alphaWtRad = alpha_wt * (Math.PI / 180);
        const cosBeta = Math.cos(betaRad);
        const tanBetaB = Math.tan(betaRad) * Math.cos(alphaTRad);
        const cosBetaB = 1 / Math.sqrt(1 + tanBetaB * tanBetaB);
        const p_bt = Math.PI * (mn / cosBeta) * Math.cos(alphaTRad);

        const sign2 = g2.z < 0 ? -1 : 1;
        const rad1 = g1.da * g1.da - g1.db * g1.db;
        const rad2 = g2.da * g2.da - g2.db * g2.db;
        if (rad1 <= 0 || rad2 <= 0) {
            return { success: false, error: 'Tip diameter must exceed base diameter.' };
        }

        const rho_C1 = 0.5 * g1.db * Math.tan(alphaWtRad);
        const rho_E1 = 0.5 * Math.sqrt(rad1);
        const rho_A2 = 0.5 * sign2 * Math.sqrt(rad2);
        const T1T2 = sign2 * aw * Math.sin(alphaWtRad);
        const rho_A1 = T1T2 - rho_A2;
        const rho_B1 = rho_E1 - p_bt;
        const rho_D2 = rho_A2 - p_bt;
        const rho_D1 = T1T2 - rho_D2;
        const rho_B2 = T1T2 - rho_B1;
        const rho_E2 = T1T2 - rho_E1;

        const g_alpha = rho_E1 - rho_A1;
        if (!(g_alpha > 0)) {
            return { success: false, error: 'Non-positive path of contact (g_alpha <= 0).' };
        }
        const eps_alpha = g_alpha / p_bt;
        const eps_beta = (beta > 0) ? (bEff * Math.sin(betaRad)) / (Math.PI * mn) : 0;

        const d_A1 = Math.sqrt(g1.db * g1.db + 4 * rho_A1 * rho_A1);
        const d_B1 = Math.sqrt(g1.db * g1.db + 4 * rho_B1 * rho_B1);
        const d_C1 = Math.sqrt(g1.db * g1.db + 4 * rho_C1 * rho_C1);
        const d_D1 = Math.sqrt(g1.db * g1.db + 4 * rho_D1 * rho_D1);
        const d_E1 = g1.da;

        const d_A2 = g2.da;
        const d_B2 = Math.sqrt(g2.db * g2.db + 4 * rho_B2 * rho_B2);
        const d_D2 = Math.sqrt(g2.db * g2.db + 4 * rho_D2 * rho_D2);
        const d_E2 = Math.sqrt(g2.db * g2.db + 4 * rho_E2 * rho_E2);

        const hpstc1 = Math.max(d_B1, d_D1);
        const lpstc1 = Math.min(d_B1, d_D1);
        const hpstc2 = sign2 > 0 ? Math.max(d_B2, d_D2) : Math.min(d_B2, d_D2);
        const lpstc2 = sign2 > 0 ? Math.min(d_B2, d_D2) : Math.max(d_B2, d_D2);

        // Roll angles (deg) and crown midpoints (both Roll-Angle centered and Diameter centered)
        const sMidRoll = 0.5 * (rho_A1 + rho_E1);
        const dMidRoll1 = Math.sqrt(g1.db * g1.db + 4 * sMidRoll * sMidRoll);
        const rho2MidRoll = T1T2 - sMidRoll;
        const dMidRoll2 = Math.sqrt(g2.db * g2.db + 4 * rho2MidRoll * rho2MidRoll);
        const rollAngleMid1Deg = (2 * sMidRoll / g1.db) * (180 / Math.PI);
        const rollAngleMid2Deg = (2 * Math.abs(rho2MidRoll) / g2.db) * (180 / Math.PI);

        const dMidDiam1 = 0.5 * (d_A1 + d_E1);
        const dMidDiam2 = 0.5 * (d_A2 + d_E2);
        const sMidDiam1 = 0.5 * Math.sqrt(Math.max(0, dMidDiam1 * dMidDiam1 - g1.db * g1.db));
        const rho2MidDiam = 0.5 * sign2 * Math.sqrt(Math.max(0, dMidDiam2 * dMidDiam2 - g2.db * g2.db));
        const sMidDiam2 = T1T2 - rho2MidDiam;

        const geom = {
            z1: g1.z, z2: g2.z, sign2, isInternal: sign2 < 0,
            mn, alpha_n, alpha_t, alpha_wt, beta, cosBetaB, tanBetaB,
            aw, bEff, p_bt, g_alpha, eps_alpha, eps_beta, eps_gamma: eps_alpha + eps_beta,
            db1: g1.db, db2: g2.db, da1: g1.da, da2: g2.da, df1: g1.df, df2: g2.df,
            T1T2,
            sA: rho_A1, sB: rho_B1, sC: rho_C1, sD: rho_D1, sE: rho_E1,
            d_A1, d_B1, d_C1, d_D1, d_E1,
            d_A2, d_B2, d_D2, d_E2,
            hpstc1, lpstc1, hpstc2, lpstc2,
            sMidRoll, dMidRoll1, dMidRoll2, rollAngleMid1Deg, rollAngleMid2Deg,
            dMidDiam1, dMidDiam2, sMidDiam1, sMidDiam2
        };

        const FtEff = FtNominal * (loadPercent / 100);
        const Fbt = FtEff / Math.cos(alphaTRad);
        const Fn = Fbt / cosBetaB;

        const mat1 = getMaterialElasticProperties(g1.matKey);
        const mat2 = getMaterialElasticProperties(g2.matKey);
        const g1Obj = Object.assign({}, g1, { mn, alpha_n, alpha_t, E: g1.E || mat1.E, nu: g1.nu !== undefined ? g1.nu : mat1.nu });
        const g2Obj = Object.assign({}, g2, { mn, alpha_n, alpha_t, E: g2.E || mat2.E, nu: g2.nu !== undefined ? g2.nu : mat2.nu });

        const cHertz = (2 / Math.PI) * ((1 - g1Obj.nu * g1Obj.nu) / g1Obj.E + (1 - g2Obj.nu * g2Obj.nu) / g2Obj.E);
        const invEStar = (1 - g1Obj.nu * g1Obj.nu) / g1Obj.E + (1 - g2Obj.nu * g2Obj.nu) / g2Obj.E;
        const EStarMpa = invEStar > 1e-12 ? (1.0 / invEStar) : 113000;

        const nTable = 161;
        const sMin = rho_A1;
        const sMax = rho_E1;
        const ds = (sMax - sMin) / (nTable - 1);
        const kPairTable = new Float64Array(nTable);
        const cToothTable = new Float64Array(nTable);

        // Optional M2 2D FEA tooth+rim compliance curves (interpolated by radius r [mm] -> cTotal [mm^2/N])
        const interpFeaCompliance = (curve, rTarget) => {
            if (!Array.isArray(curve) || curve.length < 2) return null;
            if (rTarget <= curve[0].r) return curve[0].cTotal;
            const last = curve[curve.length - 1];
            if (rTarget >= last.r) return last.cTotal;
            for (let k = 0; k < curve.length - 1; k++) {
                const a = curve[k], b = curve[k + 1];
                if (rTarget >= a.r && rTarget <= b.r) {
                    const f = (b.r - a.r) > 1e-9 ? ((rTarget - a.r) / (b.r - a.r)) : 0;
                    return a.cTotal * (1 - f) + b.cTotal * f;
                }
            }
            return last.cTotal;
        };
        const feaCurve1 = (Array.isArray(input.feaCompliance1) && input.feaCompliance1.length >= 2) ? input.feaCompliance1 : null;
        const feaCurve2 = (Array.isArray(input.feaCompliance2) && input.feaCompliance2.length >= 2) ? input.feaCompliance2 : null;

        for (let i = 0; i < nTable; i++) {
            const s = sMin + i * ds;
            const r1 = Math.sqrt((g1.db * g1.db) / 4 + s * s);
            const rho2 = T1T2 - s;
            const r2 = Math.sqrt((g2.db * g2.db) / 4 + rho2 * rho2);

            const c1 = feaCurve1 ? interpFeaCompliance(feaCurve1, r1) : computeSingleToothComplianceAtRadius(g1Obj, r1).cTotal;
            const c2 = feaCurve2 ? interpFeaCompliance(feaCurve2, r2) : computeSingleToothComplianceAtRadius(g2Obj, r2).cTotal;
            const cToothMm2PerN = c1 + c2;
            const cTotalMm2PerN = cHertz + cToothMm2PerN;
            cToothTable[i] = cToothMm2PerN;
            kPairTable[i] = 1e-3 / Math.max(1e-12, cTotalMm2PerN);
        }

        // Resolve Helix / Lead modifications & Mesh Misalignment
        const helixIn = input.helixMods || {};
        const helix1 = {
            type: normalizeHelixType(helixIn.h1?.type),
            crown: Math.max(0, Number(helixIn.h1?.crown) || 0),
            slope: Number(helixIn.h1?.slope) || 0,
            endRelief: Math.max(0, Number(helixIn.h1?.endRelief) || 0),
            endLength: Math.max(0, Number(helixIn.h1?.endLength) || 0)
        };
        const helix2 = {
            type: normalizeHelixType(helixIn.h2?.type),
            crown: Math.max(0, Number(helixIn.h2?.crown) || 0),
            slope: Number(helixIn.h2?.slope) || 0,
            endRelief: Math.max(0, Number(helixIn.h2?.endRelief) || 0),
            endLength: Math.max(0, Number(helixIn.h2?.endLength) || 0)
        };
        const misIn = input.misalignment || {};
        const fshNom = Math.max(0, Number(misIn.fshNom) || 0);
        const fmaNom = Math.max(0, Number(misIn.fmaNom) || 0);
        const ybetaNom = Math.max(0, Number(misIn.ybetaNom) || 0);
        const fshEff = fshNom * (loadPercent / 100);
        const autoMisalignUm = Math.max(0, 1.33 * fshEff + fmaNom - ybetaNom);
        const misalignManual = Boolean(misIn.manualEnabled);
        const misalignUm = misalignManual ? Math.max(0, Number(misIn.manualUm) || 0) : autoMisalignUm;

        const hasAxialEffects = (helix1.type !== 'none') || (helix2.type !== 'none') || (misalignUm > 1e-6);
        const isHelical = beta > 0.01 && eps_beta > 1e-4;
        const numSlices = isHelical
            ? Math.min(35, Math.max(21, Math.ceil(eps_beta * 20)))
            : (hasAxialEffects ? 25 : 1);
        const sliceShifts = new Float64Array(numSlices);
        for (let m = 0; m < numSlices; m++) {
            const yNorm = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
            sliceShifts[m] = yNorm * bEff * tanBetaB;
        }
        const sliceScale = (bEff / numSlices) / cosBetaB;
        const hTooth = Math.max(1.5 * mn, 0.5 * Math.abs((g1.da || 0) - (g1.df || 0)) || (2.25 * mn));
        const axialKernel = buildAxialCouplingKernel(numSlices, bEff, hTooth);
        const mEffKg = computeEquivalentMeshMass(g1Obj, g2Obj, bEff);
        const Fn100 = (FtNominal / Math.cos(alphaTRad)) / cosBetaB;

        const baseAxialGaps = buildAxialGapArray(numSlices, bEff, { type: 'none' }, { type: 'none' }, misalignUm);
        const modAxialGaps = buildAxialGapArray(numSlices, bEff, helix1, helix2, misalignUm);

        const precomp = {
            geom, kPairTable, cToothTable, cHertzMm2PerN: cHertz, axialKernel, EStarMpa, mEffKg,
            sMin, sMax, ds, nTable,
            numSlices, sliceShifts, sliceScale, Fn, Fn100, bEff,
            axialGaps: modAxialGaps,
            baseAxialGaps,
            misalignMeta: { fshNom, fmaNom, ybetaNom, misalignManual, misalignUm },
            helix1, helix2
        };

        // Resolve user modification parameters, types, enable flags, start points, and crown apexes
        const modIn = input.modifications || {};
        const legacyShape = modIn.shape === 'parabolic' ? 'parabolic' : 'linear';
        const rawT1 = modIn.type1;
        const rawT2 = modIn.type2;
        const type1 = normalizeModType(rawT1, legacyShape);
        const type2 = normalizeModType(rawT2, legacyShape);

        const tipEnabled1 = (modIn.tipEnabled1 !== undefined) ? Boolean(modIn.tipEnabled1) : (rawT1 !== 'root');
        const rootEnabled1 = (modIn.rootEnabled1 !== undefined) ? Boolean(modIn.rootEnabled1) : (rawT1 !== 'tip');
        const tipEnabled2 = (modIn.tipEnabled2 !== undefined) ? Boolean(modIn.tipEnabled2) : (rawT2 !== 'root');
        const rootEnabled2 = (modIn.rootEnabled2 !== undefined) ? Boolean(modIn.rootEnabled2) : (rawT2 !== 'tip');

        const defaultSCa1 = Math.max(rho_B1, rho_D1);
        const defaultSCf1 = Math.min(rho_B1, rho_D1);
        const defaultSCa2 = Math.min(rho_B1, rho_D1);
        const defaultSCf2 = Math.max(rho_B1, rho_D1);

        const parseCustomS = (diamVal, gearIdx, fallbackS) => {
            const sMapped = diameterToLineOfActionS(diamVal, gearIdx, geom);
            if (sMapped === null || !isFinite(sMapped)) return fallbackS;
            return Math.max(sMin + 1e-4, Math.min(sMax - 1e-4, sMapped));
        };

        const sStartCa1 = parseCustomS(modIn.dStartCa1, 1, defaultSCa1);
        const sStartCf1 = parseCustomS(modIn.dStartCf1, 1, defaultSCf1);
        const sStartCa2 = parseCustomS(modIn.dStartCa2, 2, defaultSCa2);
        const sStartCf2 = parseCustomS(modIn.dStartCf2, 2, defaultSCf2);

        const defaultApex1 = (type1 === 'crown-diam') ? sMidDiam1 : sMidRoll;
        const defaultApex2 = (type2 === 'crown-diam') ? sMidDiam2 : sMidRoll;
        const sCrownApex1 = parseCustomS(modIn.dCrown1, 1, defaultApex1);
        const sCrownApex2 = parseCustomS(modIn.dCrown2, 2, defaultApex2);

        const userModParams = {
            type1,
            type2,
            tipEnabled1,
            rootEnabled1,
            tipEnabled2,
            rootEnabled2,
            Ca1: (isTipRootType(type1) && tipEnabled1) ? Math.max(0, Number(modIn.Ca1) || 0) : 0,
            Cf1: (isTipRootType(type1) && rootEnabled1) ? Math.max(0, Number(modIn.Cf1) || 0) : 0,
            crown1: isCrownType(type1) ? Math.max(0, Number(modIn.crown1) || 0) : 0,
            Ca2: (isTipRootType(type2) && tipEnabled2) ? Math.max(0, Number(modIn.Ca2) || 0) : 0,
            Cf2: (isTipRootType(type2) && rootEnabled2) ? Math.max(0, Number(modIn.Cf2) || 0) : 0,
            crown2: isCrownType(type2) ? Math.max(0, Number(modIn.crown2) || 0) : 0,
            sStartCa1, sStartCf1, sStartCa2, sStartCf2,
            sCrownApex1, sCrownApex2
        };

        const zeroModParams = Object.assign({}, userModParams, {
            type1: 'none', type2: 'none',
            tipEnabled1: false, rootEnabled1: false, tipEnabled2: false, rootEnabled2: false,
            Ca1: 0, Cf1: 0, crown1: 0, Ca2: 0, Cf2: 0, crown2: 0
        });

        const tipSplit = 0.5;

        // 1) Baseline (Unmodified profile & unmodified helix, with mesh misalignment)
        const baseCycle = evaluateMeshCycle(precomp, zeroModParams, 120, baseAxialGaps, { computeContactMap: true, includeCornerContact: false });
        const basePath = evaluateContinuousPath(precomp, zeroModParams, 160, baseAxialGaps);

        // 2) User-Modified (profile + helix + misalignment, full LTCA contact map + corner contact)
        const modCycle = evaluateMeshCycle(precomp, userModParams, 120, modAxialGaps, { computeContactMap: true, includeCornerContact: true });
        const modPath = evaluateContinuousPath(precomp, userModParams, 160, modAxialGaps);

        // 3) Constrained Optimal Relief / Crown (evaluated against unmodified baseline axial gaps so it is independent of user helix inputs)
        const optRes = optimizeModifications(precomp, userModParams, tipSplit, baseAxialGaps);
        const optCycle = evaluateMeshCycle(precomp, optRes.optModParams, 120, baseAxialGaps, { computeContactMap: true, includeCornerContact: true });

        const rb1Mm = g1.db / 2;
        const umToArcsec = (um) => (rb1Mm > 0) ? ((um * 1e-3) / rb1Mm) * (180 / Math.PI) * 3600 : 0;

        // 4) Sensitivity Analysis (Profile + Helix Min / Mean / Max STE & KHbeta)
        const sensIn = input.sensitivity || {};
        const ffAlphaT1 = (sensIn.ffAlphaT1 && sensIn.ffAlphaT1 > 0)
            ? Number(sensIn.ffAlphaT1)
            : calcIsoProfileFormToleranceUm(mn, g1.qualityGrade || 6);
        const ffAlphaT2 = (sensIn.ffAlphaT2 && sensIn.ffAlphaT2 > 0)
            ? Number(sensIn.ffAlphaT2)
            : calcIsoProfileFormToleranceUm(mn, g2.qualityGrade || 6);
        const ffBetaT1 = (sensIn.ffBetaT1 && sensIn.ffBetaT1 > 0)
            ? Number(sensIn.ffBetaT1)
            : calcIsoHelixFormToleranceUm(g1.d, g1.b || bEff, g1.qualityGrade || 6);
        const ffBetaT2 = (sensIn.ffBetaT2 && sensIn.ffBetaT2 > 0)
            ? Number(sensIn.ffBetaT2)
            : calcIsoHelixFormToleranceUm(g2.d, g2.b || bEff, g2.qualityGrade || 6);

        const sensitivity = runSensitivityAnalysis(precomp, userModParams, modCycle, {
            ffAlphaT1,
            ffAlphaT2,
            ffBetaT1,
            ffBetaT2,
            helix1,
            helix2,
            misalignUm,
            manualEnabled: Boolean(sensIn.manualEnabled),
            manualTolUm: Number(sensIn.manualTolUm) || 0,
            helixManualEnabled: (sensIn.helixManualEnabled !== undefined) ? Boolean(sensIn.helixManualEnabled) : Boolean(sensIn.manualEnabled),
            helixManualTolUm: (sensIn.helixManualTolUm !== undefined) ? (Number(sensIn.helixManualTolUm) || 0) : (Number(sensIn.manualTolUm) || 0)
        }, umToArcsec);

        // 5) Adequacy Feedback for Approach (at sA) and Recess (at sE)
        const g1Label = input.gear1Label || 'Gear 1';
        const g2Label = input.gear2Label || 'Gear 2';

        const appG1 = evalGear1ModAtS(geom.sA, userModParams, geom);
        const appG2 = evalGear2ModAtS(geom.sA, userModParams, geom);
        const recG1 = evalGear1ModAtS(geom.sE, userModParams, geom);
        const recG2 = evalGear2ModAtS(geom.sE, userModParams, geom);

        const buildZoneFeedback = (recommended, appliedG1, appliedG2, canCover, zoneLabel, g1Role, g2Role) => {
            const applied = appliedG1 + appliedG2;
            const delta = applied - recommended;
            const tol = Math.max(1.0, 0.08 * recommended);
            let status = 'optimal';
            let statusText = 'Ideal / Optimal';
            const fmtDelta = (valUm) => (typeof Units !== 'undefined' && typeof Units.format === 'function')
                ? Units.format(valUm, 'micro', 1)
                : `${valUm.toFixed(1)} \u00b5m`;
            if (!canCover) {
                status = 'under';
                statusText = 'No active relief type in this zone';
            } else if (recommended < 0.25 && applied < 0.5) {
                status = 'optimal';
                statusText = 'Minimal relief needed';
            } else if (delta < -tol) {
                status = 'under';
                statusText = `Under-relieved by ${fmtDelta(Math.abs(delta))}`;
            } else if (delta > tol) {
                status = 'over';
                statusText = `Over-relieved by ${fmtDelta(delta)}`;
            }
            return {
                zoneLabel,
                g1Role,
                g2Role,
                canCover,
                recommendedUm: recommended,
                appliedUm: applied,
                appliedG1Um: appliedG1,
                appliedG2Um: appliedG2,
                deltaUm: delta,
                status,
                statusText
            };
        };

        const g1AppRole = (type1 === 'crown-roll' || type1 === 'crown-diam') ? `${g1Label} Crown` : `${g1Label} Root`;
        const g2AppRole = (type2 === 'crown-roll' || type2 === 'crown-diam') ? `${g2Label} Crown` : `${g2Label} Tip`;
        const g1RecRole = (type1 === 'crown-roll' || type1 === 'crown-diam') ? `${g1Label} Crown` : `${g1Label} Tip`;
        const g2RecRole = (type2 === 'crown-roll' || type2 === 'crown-diam') ? `${g2Label} Crown` : `${g2Label} Root`;

        const optAppRecommended = optRes.anyModifiable
            ? (evalGear1ModAtS(geom.sA, optRes.optModParams, geom) + evalGear2ModAtS(geom.sA, optRes.optModParams, geom))
            : optRes.theoreticalApproachUm;
        const optRecRecommended = optRes.anyModifiable
            ? (evalGear1ModAtS(geom.sE, optRes.optModParams, geom) + evalGear2ModAtS(geom.sE, optRes.optModParams, geom))
            : optRes.theoreticalRecessUm;

        const approachFeedback = buildZoneFeedback(
            optAppRecommended, appG1, appG2, optRes.canApproach,
            'Approach (A \u2192 B)', g1AppRole, g2AppRole
        );
        const recessFeedback = buildZoneFeedback(
            optRecRecommended, recG1, recG2, optRes.canRecess,
            'Recess (D \u2192 E)', g1RecRole, g2RecRole
        );

        const steReductionPct = baseCycle.stePP > 1e-9
            ? ((baseCycle.stePP - modCycle.stePP) / baseCycle.stePP) * 100
            : 0;
        const optReductionPct = baseCycle.stePP > 1e-9
            ? ((baseCycle.stePP - optCycle.stePP) / baseCycle.stePP) * 100
            : 0;

        const meshFreqHz = Math.max(0, Number(input.meshFreqHz) || 0);
        const inputSpeedRpm = Math.max(0, Number(input.inputSpeedRpm) || 0);
        const baseHarmonics = computeSteHarmonics(baseCycle.phases, meshFreqHz, 6);
        const modHarmonics = computeSteHarmonics(modCycle.phases, meshFreqHz, 6);
        const optHarmonics = computeSteHarmonics(optCycle.phases, meshFreqHz, 6);
        const calcDbChange = (cur, base) => {
            if (!(base > 1e-12)) return 0;
            if (!(cur > 1e-12)) return -60;
            return Math.max(-60, Math.min(60, 20 * Math.log10(cur / base)));
        };

        // Dynamic Transmission Error (DTE) at operating speed + speed sweep
        const baseDte = computeDynamicTE(baseCycle, mEffKg, meshFreqHz, Fn, 0.06, 6);
        const modDte = computeDynamicTE(modCycle, mEffKg, meshFreqHz, Fn, 0.06, 6);
        const optDte = computeDynamicTE(optCycle, mEffKg, meshFreqHz, Fn, 0.06, 6);
        const speedSweep = computeDynamicSpeedSweep(baseCycle, modCycle, mEffKg, meshFreqHz, inputSpeedRpm, Fn, 0.06);

        // Real-Life Load-Spectrum TE Sweep (25% .. 125% nominal torque) — skipped in multi-mesh pre-pass (computed once on final coupled optimum)
        const loadSpectrum = input._skipPrePassSweeps
            ? null
            : computeLoadSpectrumTE(
                precomp, zeroModParams, userModParams, optRes.optModParams,
                helix1, helix2, precomp.misalignMeta
            );

        const recHelixSlopeUm = misalignManual ? misalignUm : (1.33 * fshEff);
        const recHelixCrownUm = Math.max(0, 0.5 * fmaNom);
        const flSlices = modCycle.faceLoad.slices || [];
        let maxSliceU = 0;
        let maxSliceW = -1;
        for (let m = 0; m < flSlices.length; m++) {
            if (flSlices[m].wNPerMm > maxSliceW) {
                maxSliceW = flSlices[m].wNPerMm;
                maxSliceU = flSlices[m].u;
            }
        }
        const wLeftEdge = flSlices.length ? flSlices[0].wNPerMm : 0;
        const wRightEdge = flSlices.length ? flSlices[flSlices.length - 1].wNPerMm : 0;
        const wMidFace = flSlices.length ? flSlices[Math.floor(flSlices.length / 2)].wNPerMm : 0;
        const isCenterConcentrated = (modCycle.faceLoad.khBetaCalc > 1.35) && (Math.abs(maxSliceU) < 0.5) && (wMidFace > Math.max(wLeftEdge, wRightEdge));
        const isAsymmetricEdge = (maxSliceW > 1e-6) && (Math.abs(wLeftEdge - wRightEdge) > 0.35 * maxSliceW);

        let faceLoadStatus = 'Well-Distributed';
        let faceLoadStatusCode = 'optimal';
        if (modCycle.faceLoad.contactWidthPct < 75 || isCenterConcentrated) {
            faceLoadStatus = 'Over-Crowned (Reduce Crown)';
            faceLoadStatusCode = 'over';
        } else if (modCycle.faceLoad.khBetaCalc > 1.35) {
            faceLoadStatus = isAsymmetricEdge
                ? 'Edge-Loaded (Add Slope for Misalignment)'
                : 'Edge-Loaded (Add Crown/Slope)';
            faceLoadStatusCode = 'under';
        }

        return {
            success: true,
            meshId: input.id || 1,
            gA: input.gA || 1,
            gB: input.gB || 2,
            meshTitle: input.meshTitle || 'Mesh 1-2',
            gear1Label: g1Label,
            gear2Label: g2Label,
            load: { FtNominal, loadPercent, FtEff, Fbt, Fn, specificLoad: FtEff / bEff },
            faceLoad: {
                misalignUm,
                misalignManual,
                fshEff,
                fmaNom,
                isoKHbeta: input.isoKHbeta || null,
                helix1,
                helix2,
                helix1Label: HELIX_TYPE_LABELS[helix1.type],
                helix2Label: HELIX_TYPE_LABELS[helix2.type],
                baseKHbeta: baseCycle.faceLoad.khBetaCalc,
                modKHbeta: modCycle.faceLoad.khBetaCalc,
                baseContactPct: baseCycle.faceLoad.contactWidthPct,
                modContactPct: modCycle.faceLoad.contactWidthPct,
                wMean: modCycle.faceLoad.wMean,
                wMax: modCycle.faceLoad.wMax,
                baseSlices: baseCycle.faceLoad.slices,
                modSlices: modCycle.faceLoad.slices,
                recHelixSlopeUm,
                recHelixCrownUm,
                statusText: faceLoadStatus,
                statusCode: faceLoadStatusCode
            },
            acoustics: {
                meshFreqHz,
                baseAWeightedUm: baseHarmonics.aWeightedRmsUm,
                modAWeightedUm: modHarmonics.aWeightedRmsUm,
                optAWeightedUm: optHarmonics.aWeightedRmsUm,
                nvhChangeDb: calcDbChange(modHarmonics.aWeightedRmsUm, baseHarmonics.aWeightedRmsUm),
                optNvhChangeDb: calcDbChange(optHarmonics.aWeightedRmsUm, baseHarmonics.aWeightedRmsUm),
                dominantHarmonic: modHarmonics.dominantHarmonic,
                harmonics: modHarmonics.harmonics
            },
            dynamics: {
                mEffKg,
                fnHz: modDte.fnHz,
                freqRatio: modDte.freqRatio,
                zeta: 0.06,
                baseDtePP: baseDte.dtePP,
                baseDtePPArcsec: umToArcsec(baseDte.dtePP),
                modDtePP: modDte.dtePP,
                modDtePPArcsec: umToArcsec(modDte.dtePP),
                optDtePP: optDte.dtePP,
                baseKv: baseDte.kvDynamic,
                modKv: modDte.kvDynamic,
                optKv: optDte.kvDynamic,
                modDtePhases: modDte.dtePhases,
                baseDtePhases: baseDte.dtePhases,
                dteReductionPct: baseDte.dtePP > 1e-9 ? ((baseDte.dtePP - modDte.dtePP) / baseDte.dtePP) * 100 : 0,
                speedSweep
            },
            ltca: {
                coupledSlices: Boolean(axialKernel && numSlices > 1),
                baseContactMap: baseCycle.contactMap,
                modContactMap: modCycle.contactMap,
                optContactMap: optCycle.contactMap,
                sigmaHMaxMpa: modCycle.contactMap ? modCycle.contactMap.sigmaHMax : 0,
                baseSigmaHMaxMpa: baseCycle.contactMap ? baseCycle.contactMap.sigmaHMax : 0,
                sigmaHPitchMpa: modCycle.contactMap ? modCycle.contactMap.sigmaHPitch : 0,
                edgeRatio: modCycle.contactMap ? modCycle.contactMap.edgeRatio : 1.0,
                loadedContactRatio: modCycle.loadedContactRatio || geom.eps_gamma,
                cornerContactDetected: Boolean(modCycle.cornerContactDetected)
            },
            loadSpectrum,
            modelInfo: {
                isHelical,
                isInternal: geom.isInternal,
                numSlices,
                usedFeaCompliance1: Boolean(feaCurve1),
                usedFeaCompliance2: Boolean(feaCurve2),
                type1,
                type2,
                type1Label: MOD_TYPE_LABELS[type1],
                type2Label: MOD_TYPE_LABELS[type2],
                tipEnabled1,
                rootEnabled1,
                tipEnabled2,
                rootEnabled2,
                isoCPrime: input.isoCPrime || null,
                isoCGammaAlpha: input.isoCGammaAlpha || null
            },
            geom,
            userModParams,
            optModParams: optRes.optModParams,
            optimal: {
                approachTotalUm: optRes.theoreticalApproachUm,
                recessTotalUm: optRes.theoreticalRecessUm,
                analyticalApproachUm: optRes.analyticalApproachUm,
                analyticalRecessUm: optRes.analyticalRecessUm,
                canApproach: optRes.canApproach,
                canRecess: optRes.canRecess,
                anyModifiable: optRes.anyModifiable,
                suggestedCa1: optRes.optModParams.Ca1,
                suggestedCf1: optRes.optModParams.Cf1,
                suggestedCrown1: optRes.optModParams.crown1,
                suggestedCa2: optRes.optModParams.Ca2,
                suggestedCf2: optRes.optModParams.Cf2,
                suggestedCrown2: optRes.optModParams.crown2
            },
            feedback: { approach: approachFeedback, recess: recessFeedback },
            sensitivity,
            summary: {
                baseStePP: baseCycle.stePP,
                baseStePPArcsec: umToArcsec(baseCycle.stePP),
                baseSteMean: baseCycle.steMean,
                modStePP: modCycle.stePP,
                modStePPArcsec: umToArcsec(modCycle.stePP),
                modSteMean: modCycle.steMean,
                optStePP: optCycle.stePP,
                optStePPArcsec: umToArcsec(optCycle.stePP),
                steReductionPct,
                optReductionPct,
                maxToothDeflUm: modPath.maxToothDeflUm,
                meanToothDeflUm: modPath.meanToothDeflUm,
                baseMaxToothDeflUm: basePath.maxToothDeflUm,
                kEffMean: modCycle.kEffMean,
                kEffMin: modCycle.kEffMin,
                kEffMax: modCycle.kEffMax,
                baseKEffMean: baseCycle.kEffMean
            },
            baseCycle,
            modCycle,
            optCycle,
            basePath: basePath.path,
            modPath: modPath.path,
            _precomp: precomp
        };
    }

    // =========================================================================
    // 8B. COUPLED MULTI-MESH SYSTEM ANALYSIS & OPTIMIZER
    // =========================================================================
    let _lastSysOptCache = null;

    function cloneModMap(mapObj) {
        const out = {};
        Object.keys(mapObj || {}).forEach(k => {
            out[k] = Object.assign({}, mapObj[k]);
        });
        return out;
    }

    /**
     * Evaluates all active meshes simultaneously with shared gear profiles, and
     * optimizes all modifiable gears jointly across all meshes under the selected
     * objective: 'rms' | 'worst' | 'psychoacoustic'.
     */
    function runSystemModificationsAnalysis(sysInput) {
        if (!sysInput || !Array.isArray(sysInput.meshes) || sysInput.meshes.length === 0) {
            return { success: false, error: 'No active meshes found. Click "Calculate All" first.' };
        }

        const objective = OPT_OBJECTIVE_LABELS[sysInput.objective] ? sysInput.objective : 'rms';
        const shape = sysInput.shape === 'parabolic' ? 'parabolic' : 'linear';
        const loadPercent = Math.max(1, Math.min(300, Number(sysInput.loadPercent) || 100));
        const tipSplitRatio = (sysInput.tipSplitRatio !== undefined && !isNaN(Number(sysInput.tipSplitRatio)))
            ? Math.max(0, Math.min(1, Number(sysInput.tipSplitRatio)))
            : 0.5;
        const inputSpeedRpm = Math.max(0, Number(sysInput.inputSpeedRpm) || 0);
        const gearMods = sysInput.gearMods || {};
        const helixMods = sysInput.helixMods || {};
        const misalignGlobal = sysInput.misalignment || {};
        const sensGlobal = sysInput.sensitivity || {};

        const getGMod = (gIdx) => {
            const raw = gearMods[gIdx] || {};
            const normType = normalizeModType(raw.type, shape);
            const tipEnabled = (raw.tipEnabled !== undefined) ? Boolean(raw.tipEnabled) : (raw.type !== 'root');
            const rootEnabled = (raw.rootEnabled !== undefined) ? Boolean(raw.rootEnabled) : (raw.type !== 'tip');
            return {
                type: normType,
                tipEnabled,
                rootEnabled,
                Ca: (isTipRootType(normType) && tipEnabled) ? Math.max(0, Number(raw.Ca) || 0) : 0,
                Cf: (isTipRootType(normType) && rootEnabled) ? Math.max(0, Number(raw.Cf) || 0) : 0,
                crown: isCrownType(normType) ? Math.max(0, Number(raw.crown) || 0) : 0,
                dStartCa: raw.dStartCa || '',
                dStartCf: raw.dStartCf || '',
                dCrown: raw.dCrown || ''
            };
        };

        // 1) Run baseline / user-modified / isolated-optimal analysis on every active mesh
        const meshResultsById = {};
        const meshList = [];
        const activeGearSet = new Set();

        for (const m of sysInput.meshes) {
            const gA = m.gA || 1;
            const gB = m.gB || 2;
            activeGearSet.add(gA);
            activeGearSet.add(gB);
            const gmA = getGMod(gA);
            const gmB = getGMod(gB);

            const singleIn = Object.assign({}, m, {
                loadPercent,
                inputSpeedRpm,
                meshFreqHz: m.meshFreqHz || 0,
                _skipPrePassSweeps: true,
                modifications: {
                    type1: gmA.type, type2: gmB.type,
                    tipEnabled1: gmA.tipEnabled, rootEnabled1: gmA.rootEnabled,
                    tipEnabled2: gmB.tipEnabled, rootEnabled2: gmB.rootEnabled,
                    Ca1: gmA.Ca, Cf1: gmA.Cf, crown1: gmA.crown,
                    Ca2: gmB.Ca, Cf2: gmB.Cf, crown2: gmB.crown,
                    dStartCa1: gmA.dStartCa, dStartCf1: gmA.dStartCf, dCrown1: gmA.dCrown,
                    dStartCa2: gmB.dStartCa, dStartCf2: gmB.dStartCf, dCrown2: gmB.dCrown
                },
                helixMods: {
                    h1: helixMods[gA] || { type: 'none' },
                    h2: helixMods[gB] || { type: 'none' }
                },
                misalignment: {
                    fshNom: m.fsh || 0,
                    fmaNom: m.fma || 0,
                    ybetaNom: m.ybeta || 0,
                    manualEnabled: Boolean(misalignGlobal.manualEnabled),
                    manualUm: Number(misalignGlobal.manualUm) || 0
                },
                sensitivity: {
                    ffAlphaT1: m.ffAlphaT1 || 0,
                    ffAlphaT2: m.ffAlphaT2 || 0,
                    ffBetaT1: m.ffBetaT1 || 0,
                    ffBetaT2: m.ffBetaT2 || 0,
                    manualEnabled: Boolean(sensGlobal.manualEnabled),
                    manualTolUm: Number(sensGlobal.manualTolUm) || 0,
                    helixManualEnabled: (sensGlobal.helixManualEnabled !== undefined) ? Boolean(sensGlobal.helixManualEnabled) : Boolean(sensGlobal.manualEnabled),
                    helixManualTolUm: (sensGlobal.helixManualTolUm !== undefined) ? (Number(sensGlobal.helixManualTolUm) || 0) : (Number(sensGlobal.manualTolUm) || 0)
                }
            });

            const res = runModificationsAnalysis(singleIn);
            if (!res.success) return res;
            res.isolatedOptStePP = res.summary.optStePP;
            meshResultsById[m.id] = res;
            meshList.push(res);
        }

        // 2) Build shared free-variable vector across all active gears
        const activeGears = Array.from(activeGearSet).sort((a, b) => a - b);
        const freeVars = []; // { gearIdx, field: 'Ca'|'Cf'|'crown', init, hi }

        // Accumulate smart initial guesses from isolated optima
        const initAccum = {};
        activeGears.forEach(g => { initAccum[g] = { Ca: [], Cf: [], crown: [], maxLim: 30 }; });
        meshList.forEach(r => {
            const maxRef = Math.max(30, r.optimal.analyticalApproachUm * 3.2, r.optimal.analyticalRecessUm * 3.2);
            initAccum[r.gA].Ca.push(r.optimal.suggestedCa1);
            initAccum[r.gA].Cf.push(r.optimal.suggestedCf1);
            initAccum[r.gA].crown.push(r.optimal.suggestedCrown1);
            initAccum[r.gA].maxLim = Math.max(initAccum[r.gA].maxLim, maxRef);

            initAccum[r.gB].Ca.push(r.optimal.suggestedCa2);
            initAccum[r.gB].Cf.push(r.optimal.suggestedCf2);
            initAccum[r.gB].crown.push(r.optimal.suggestedCrown2);
            initAccum[r.gB].maxLim = Math.max(initAccum[r.gB].maxLim, maxRef);
        });

        const avgArr = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

        activeGears.forEach(gIdx => {
            const gm = getGMod(gIdx);
            const t = gm.type;
            const hi = initAccum[gIdx].maxLim;
            if (isTipRootType(t) && gm.tipEnabled) {
                freeVars.push({ gearIdx: gIdx, field: 'Ca', init: avgArr(initAccum[gIdx].Ca), hi });
            }
            if (isTipRootType(t) && gm.rootEnabled) {
                freeVars.push({ gearIdx: gIdx, field: 'Cf', init: avgArr(initAccum[gIdx].Cf), hi });
            }
            if (isCrownType(t)) {
                freeVars.push({ gearIdx: gIdx, field: 'crown', init: avgArr(initAccum[gIdx].crown), hi });
            }
        });

        // Helper: map vector x -> gear-level mod map -> per-mesh trial params
        const vecToGearMods = (xVec) => {
            const gm = {};
            activeGears.forEach(g => {
                gm[g] = { type: getGMod(g).type, Ca: 0, Cf: 0, crown: 0 };
            });
            for (let i = 0; i < freeVars.length; i++) {
                const fv = freeVars[i];
                gm[fv.gearIdx][fv.field] = Math.max(0, xVec[i]);
            }
            return gm;
        };

        const buildMeshModFromGearMap = (meshRes, gmMap) => {
            const mA = gmMap[meshRes.gA];
            const mB = gmMap[meshRes.gB];
            return Object.assign({}, meshRes.userModParams, {
                Ca1: mA.Ca, Cf1: mA.Cf, crown1: mA.crown,
                Ca2: mB.Ca, Cf2: mB.Cf, crown2: mB.crown
            });
        };

        const getHMod = (gIdx) => {
            const raw = helixMods[gIdx] || {};
            const t = normalizeHelixType(raw.type);
            return {
                type: t,
                crown: (t === 'crown' || t === 'crown-slope') ? Math.max(0, Number(raw.crown) || 0) : 0,
                slope: (t === 'slope' || t === 'crown-slope') ? (Number(raw.slope) || 0) : 0,
                endRelief: (t === 'end-relief') ? Math.max(0, Number(raw.endRelief) || 0) : 0,
                endLength: (t === 'end-relief') ? Math.max(0, Number(raw.endLength) || 0) : 0
            };
        };

        const helixVars = [];
        const maxMis = Math.max(15, ...meshList.map(r => r.faceLoad ? r.faceLoad.misalignUm : 0));
        const maxHelixLim = Math.max(40, maxMis * 2.5);
        const avgBEff = meshList.reduce((a, r) => a + r.geom.bEff, 0) / meshList.length;

        activeGears.forEach(gIdx => {
            const hm = getHMod(gIdx);
            const t = hm.type;
            // Find meshes this gear participates in for smart seeding
            const relMeshes = meshList.filter(r => r.gA === gIdx || r.gB === gIdx);
            const avgRecSlope = relMeshes.length
                ? relMeshes.reduce((a, r) => a + (r.faceLoad ? r.faceLoad.recHelixSlopeUm : 0), 0) / relMeshes.length
                : 0;
            const avgRecCrown = relMeshes.length
                ? relMeshes.reduce((a, r) => a + (r.faceLoad ? r.faceLoad.recHelixCrownUm : 0), 0) / relMeshes.length
                : 0;
            if (t === 'crown' || t === 'crown-slope') {
                helixVars.push({ gearIdx: gIdx, field: 'crown', init: Math.min(maxHelixLim, Math.max(2, avgRecCrown)), lo: 0, hi: maxHelixLim });
            }
            if (t === 'slope' || t === 'crown-slope') {
                helixVars.push({ gearIdx: gIdx, field: 'slope', init: Math.min(maxHelixLim, avgRecSlope), lo: -maxHelixLim, hi: maxHelixLim });
            }
            if (t === 'end-relief') {
                helixVars.push({ gearIdx: gIdx, field: 'endRelief', init: Math.min(maxHelixLim, Math.max(2, 0.5 * maxMis)), lo: 0, hi: maxHelixLim });
            }
        });

        const vecToHelixMods = (xVec) => {
            const hmMap = {};
            activeGears.forEach(g => {
                const baseH = getHMod(g);
                hmMap[g] = {
                    type: baseH.type,
                    crown: 0,
                    slope: 0,
                    endRelief: 0,
                    endLength: baseH.type === 'end-relief' ? (baseH.endLength > 0 ? baseH.endLength : (0.15 * avgBEff)) : 0
                };
            });
            for (let i = 0; i < helixVars.length; i++) {
                const hv = helixVars[i];
                hmMap[hv.gearIdx][hv.field] = xVec[i];
            }
            return hmMap;
        };

        // Build cache key strictly from geometry, load, misalignment, objective, and modification
        // types/start extents — excluding user numeric relief/crown/slope amounts so the optimizer
        // is 100% independent of current user inputs and cached across repeated applies/edits.
        const optCacheKey = JSON.stringify({
            objective,
            shape,
            loadPercent,
            tipSplitRatio,
            inputSpeedRpm,
            misalignManual: Boolean(misalignGlobal.manualEnabled),
            misalignUm: Number(misalignGlobal.manualUm) || 0,
            meshes: meshList.map(r => {
                const kt = r._precomp.kPairTable;
                const midIdx = Math.floor(kt.length / 2);
                return {
                    id: r.meshId, gA: r.gA, gB: r.gB,
                    mn: r.geom.mn, alpha_n: r.geom.alpha_n, beta: r.geom.beta,
                    aw: r.geom.aw, bEff: r.geom.bEff, Fn: r.load.Fn,
                    mis: r.faceLoad ? r.faceLoad.misalignUm : 0,
                    fm: r.acoustics.meshFreqHz,
                    z1: r.geom.z1, z2: r.geom.z2,
                    db1: r.geom.db1, db2: r.geom.db2,
                    da1: r.geom.da1, da2: r.geom.da2,
                    sA: r.geom.sA, sE: r.geom.sE,
                    k0: kt[0], kMid: kt[midIdx], kEnd: kt[kt.length - 1]
                };
            }),
            gearConfigs: activeGears.map(g => {
                const gm = getGMod(g);
                const hm = getHMod(g);
                return {
                    g,
                    pType: gm.type, tip: gm.tipEnabled, root: gm.rootEnabled,
                    dCa: gm.dStartCa, dCf: gm.dStartCf, dCr: gm.dCrown,
                    hType: hm.type, endLen: hm.type === 'end-relief' ? hm.endLength : 0
                };
            })
        });

        let optHelixMods;
        let optGearMods;

        if (_lastSysOptCache && _lastSysOptCache.key === optCacheKey) {
            optHelixMods = cloneModMap(_lastSysOptCache.optHelixMods);
            optGearMods = cloneModMap(_lastSysOptCache.optGearMods);
            meshList.forEach(r => {
                const mis = r.faceLoad ? r.faceLoad.misalignUm : 0;
                r._optAxialGaps = buildAxialGapArray(
                    r._precomp.numSlices, r.geom.bEff,
                    optHelixMods[r.gA], optHelixMods[r.gB], mis
                );
            });
        } else {
            // Unmodified (zero-amount) profile templates so Stage 1 Pass 0 is independent of user inputs
            const zeroProfileModsByMesh = meshList.map(r => Object.assign({}, r.userModParams, {
                Ca1: 0, Cf1: 0, crown1: 0, Ca2: 0, Cf2: 0, crown2: 0
            }));

            let curHelixVec = helixVars.map(v => v.init);
            let curProfileVec = freeVars.map(v => v.init);
            optHelixMods = vecToHelixMods(curHelixVec);
            optGearMods = vecToGearMods(curProfileVec);

            const evalSystemObjective = (xVec) => {
                const gmMap = vecToGearMods(xVec);
                let sumSq = 0;
                let worstVal = 0;
                let sumAcousticSq = 0;
                let sumDynamicSq = 0;
                let sumSpectrumSq = 0;
                let anyFreq = false;

                for (let i = 0; i < meshList.length; i++) {
                    const r = meshList[i];
                    const mp = buildMeshModFromGearMap(r, gmMap);
                    const cyc = evaluateMeshCycle(r._precomp, mp, 40, r._optAxialGaps, { fastUncoupled: true });
                    const pp = cyc.stePP;
                    sumSq += pp * pp;
                    if (pp > worstVal) worstVal = pp;

                    if (objective === 'psychoacoustic') {
                        const fm = r.acoustics.meshFreqHz;
                        if (fm > 0) {
                            anyFreq = true;
                            const h = computeSteHarmonics(cyc.phases, fm, 6);
                            sumAcousticSq += h.aWeightedRmsUm * h.aWeightedRmsUm;
                        } else {
                            sumAcousticSq += pp * pp;
                        }
                    } else if (objective === 'dynamic') {
                        const fm = r.acoustics.meshFreqHz;
                        if (fm > 0 && r._precomp.mEffKg > 0) {
                            anyFreq = true;
                            const dte = computeDynamicTE(cyc, r._precomp.mEffKg, fm, r._precomp.Fn, 0.06, 6);
                            sumDynamicSq += dte.dtePP * dte.dtePP;
                        } else {
                            sumDynamicSq += pp * pp;
                        }
                    } else if (objective === 'load-spectrum') {
                        // Weighted RMS across 25%, 50%, 75%, 100% nominal torque
                        const lvls = [0.25, 0.50, 0.75, 1.00];
                        const wts = [0.20, 0.30, 0.25, 0.25];
                        const fn100 = r._precomp.Fn100 || r._precomp.Fn;
                        const mm = r._precomp.misalignMeta || {};
                        const hA = optHelixMods[r.gA] || r._precomp.helix1;
                        const hB = optHelixMods[r.gB] || r._precomp.helix2;
                        let meshSpecSq = 0;
                        for (let l = 0; l < lvls.length; l++) {
                            const ratio = lvls[l];
                            const misL = mm.misalignManual
                                ? mm.misalignUm
                                : Math.max(0, 1.33 * (mm.fshNom || 0) * ratio + (mm.fmaNom || 0) - (mm.ybetaNom || 0));
                            const gapsL = buildAxialGapArray(r._precomp.numSlices, r._precomp.bEff, hA, hB, misL);
                            const subPre = Object.assign({}, r._precomp, { Fn: fn100 * ratio });
                            const cL = evaluateMeshCycle(subPre, mp, 28, gapsL, { fastUncoupled: true });
                            meshSpecSq += wts[l] * cL.stePP * cL.stePP;
                        }
                        sumSpectrumSq += meshSpecSq;
                    }
                }

                const rms = Math.sqrt(sumSq / meshList.length);
                // Gentle L2 (sum-of-squares) tie-breaker balances relief evenly across mating gears instead of piling onto one gear
                const tinyReg = 5e-5 * xVec.reduce((a, b) => a + b * b, 0);

                if (objective === 'worst') {
                    return worstVal + 0.05 * rms + tinyReg;
                }
                if (objective === 'psychoacoustic' && anyFreq) {
                    return Math.sqrt(sumAcousticSq / meshList.length) + tinyReg;
                }
                if (objective === 'dynamic' && anyFreq) {
                    return Math.sqrt(sumDynamicSq / meshList.length) + tinyReg;
                }
                if (objective === 'load-spectrum') {
                    return Math.sqrt(sumSpectrumSq / meshList.length) + tinyReg;
                }
                return rms + tinyReg;
            };

            // Stage 1 (Helix) <-> Stage 2 (Profile) alternating optimization starting from
            // unmodified profile mods. Runs up to 3 internal passes when both helix and profile
            // modifications are active, converging to a deterministic fixed point in a single run.
            const maxAltPasses = (helixVars.length > 0 && freeVars.length > 0) ? 3 : 1;
            const helixLo = helixVars.map(v => v.lo);
            const helixHi = helixVars.map(v => v.hi);
            const helixMaxIters = Math.min(260, Math.max(140, helixVars.length * 60));
            const profLo = freeVars.map(() => 0);
            const profHi = freeVars.map(v => v.hi);
            const profMaxIters = Math.min(360, Math.max(180, freeVars.length * 65));

            for (let pass = 0; pass < maxAltPasses; pass++) {
                const prevHelixVec = curHelixVec.slice();
                const prevProfileVec = curProfileVec.slice();
                const stage1Profiles = (pass === 0)
                    ? zeroProfileModsByMesh
                    : meshList.map(r => buildMeshModFromGearMap(r, optGearMods));

                // Stage 1: Optimize Helix / Lead modifications across all active meshes
                if (helixVars.length > 0) {
                    const evalHelixObj = (xVec) => {
                        const hmMap = vecToHelixMods(xVec);
                        let cost = 0;
                        for (let i = 0; i < meshList.length; i++) {
                            const r = meshList[i];
                            const mis = r.faceLoad ? r.faceLoad.misalignUm : 0;
                            const gaps = buildAxialGapArray(r._precomp.numSlices, r.geom.bEff, hmMap[r.gA], hmMap[r.gB], mis);
                            const cyc = evaluateMeshCycle(r._precomp, stage1Profiles[i], 24, gaps, { fastUncoupled: true });
                            const kh = cyc.faceLoad.khBetaCalc;
                            const pct = cyc.faceLoad.contactWidthPct;
                            const khPen = (kh - 1.0) * (kh - 1.0);
                            const contactPen = pct < 82 ? 0.002 * (82 - pct) * (82 - pct) : 0;
                            cost += khPen + contactPen;
                        }
                        // Gentle L2 (sum-of-squares) tie-breaker balances lead modifications evenly across mating gears
                        const reg = 2e-5 * xVec.reduce((a, v) => a + v * v, 0);
                        return cost / meshList.length + reg;
                    };
                    const hBest = minimizeND(
                        evalHelixObj,
                        curHelixVec,
                        helixLo,
                        helixHi,
                        pass === 0 ? helixMaxIters : Math.min(140, helixMaxIters),
                        { tol: 0.005, stepScale: pass === 0 ? 1.0 : 0.35, restarts: pass === 0 ? 1 : 0 }
                    );
                    curHelixVec = hBest.x;
                    optHelixMods = vecToHelixMods(curHelixVec);
                }

                // Build Stage-1 optimal axial gaps for every mesh so Stage-2 profile optimization uses them
                meshList.forEach(r => {
                    const mis = r.faceLoad ? r.faceLoad.misalignUm : 0;
                    r._optAxialGaps = buildAxialGapArray(
                        r._precomp.numSlices, r.geom.bEff,
                        optHelixMods[r.gA], optHelixMods[r.gB], mis
                    );
                });

                // Stage 2: Run coupled profile optimization using Stage-1 optimal axial gaps
                if (freeVars.length > 0 && (meshList.length > 1 || objective === 'psychoacoustic' || helixVars.length > 0)) {
                    const best = minimizeND(
                        evalSystemObjective,
                        curProfileVec,
                        profLo,
                        profHi,
                        pass === 0 ? profMaxIters : Math.min(160, profMaxIters),
                        { tol: 0.005, stepScale: pass === 0 ? 1.0 : 0.35, restarts: pass === 0 ? 1 : 0 }
                    );
                    curProfileVec = best.x;
                    optGearMods = vecToGearMods(curProfileVec);
                } else if (meshList.length === 1) {
                    const r0 = meshList[0];
                    optGearMods[r0.gA] = {
                        type: r0.modelInfo.type1,
                        Ca: r0.optimal.suggestedCa1,
                        Cf: r0.optimal.suggestedCf1,
                        crown: r0.optimal.suggestedCrown1
                    };
                    optGearMods[r0.gB] = {
                        type: r0.modelInfo.type2,
                        Ca: r0.optimal.suggestedCa2,
                        Cf: r0.optimal.suggestedCf2,
                        crown: r0.optimal.suggestedCrown2
                    };
                }

                if (pass > 0) {
                    let maxDelta = 0;
                    for (let i = 0; i < curHelixVec.length; i++) {
                        maxDelta = Math.max(maxDelta, Math.abs(curHelixVec[i] - prevHelixVec[i]));
                    }
                    for (let i = 0; i < curProfileVec.length; i++) {
                        maxDelta = Math.max(maxDelta, Math.abs(curProfileVec[i] - prevProfileVec[i]));
                    }
                    if (maxDelta < 0.01) break;
                }
            }

            _lastSysOptCache = {
                key: optCacheKey,
                optHelixMods: cloneModMap(optHelixMods),
                optGearMods: cloneModMap(optGearMods)
            };
        }

        // 4) Re-evaluate every mesh at the coupled optimal solution (full 120 phases) & build trade-off notes
        const couplingNotes = [];
        let sysBaseSq = 0, sysModSq = 0, sysOptSq = 0;
        let sysBaseMax = 0, sysModMax = 0, sysOptMax = 0;
        let sysModAcousticSq = 0, sysOptAcousticSq = 0;

        meshList.forEach(r => {
            const coupledMp = buildMeshModFromGearMap(r, optGearMods);
            const coupledOptCycle = evaluateMeshCycle(r._precomp, coupledMp, 120, r._optAxialGaps, { computeContactMap: true, includeCornerContact: true });
            const coupledOptHarm = computeSteHarmonics(coupledOptCycle.phases, r.acoustics.meshFreqHz, 6);
            const rb1Mm = r.geom.db1 / 2;
            const umToArcsec = (um) => (rb1Mm > 0) ? ((um * 1e-3) / rb1Mm) * (180 / Math.PI) * 3600 : 0;

            r.optCycle = coupledOptCycle;
            r.optModParams = coupledMp;
            if (r.dynamics && r._precomp.mEffKg > 0) {
                const cOptDte = computeDynamicTE(coupledOptCycle, r._precomp.mEffKg, r.acoustics.meshFreqHz, r._precomp.Fn, 0.06, 6);
                r.dynamics.optDtePP = cOptDte.dtePP;
                r.dynamics.optKv = cOptDte.kvDynamic;
            }
            if (r.ltca) {
                r.ltca.optContactMap = coupledOptCycle.contactMap;
            }
            if (r._precomp) {
                const zeroMp = Object.assign({}, r.userModParams, {
                    type1: 'none', type2: 'none',
                    tipEnabled1: false, rootEnabled1: false, tipEnabled2: false, rootEnabled2: false,
                    Ca1: 0, Cf1: 0, crown1: 0, Ca2: 0, Cf2: 0, crown2: 0
                });
                r.loadSpectrum = computeLoadSpectrumTE(
                    r._precomp, zeroMp, r.userModParams, coupledMp,
                    r._precomp.helix1, r._precomp.helix2, r._precomp.misalignMeta
                );
            }
            if (r.faceLoad) {
                r.faceLoad.optKHbeta = coupledOptCycle.faceLoad.khBetaCalc;
                r.faceLoad.optContactPct = coupledOptCycle.faceLoad.contactWidthPct;
                r.faceLoad.optHelix1 = optHelixMods[r.gA];
                r.faceLoad.optHelix2 = optHelixMods[r.gB];
            }
            r.summary.optStePP = coupledOptCycle.stePP;
            r.summary.optStePPArcsec = umToArcsec(coupledOptCycle.stePP);
            r.summary.optReductionPct = r.summary.baseStePP > 1e-9
                ? ((r.summary.baseStePP - coupledOptCycle.stePP) / r.summary.baseStePP) * 100
                : 0;
            r.acoustics.optAWeightedUm = coupledOptHarm.aWeightedRmsUm;
            r.acoustics.optNvhChangeDb = (r.acoustics.baseAWeightedUm > 1e-12)
                ? Math.max(-60, Math.min(60, 20 * Math.log10(Math.max(1e-12, coupledOptHarm.aWeightedRmsUm) / r.acoustics.baseAWeightedUm)))
                : 0;
            r.optimal.suggestedCa1 = coupledMp.Ca1;
            r.optimal.suggestedCf1 = coupledMp.Cf1;
            r.optimal.suggestedCrown1 = coupledMp.crown1;
            r.optimal.suggestedCa2 = coupledMp.Ca2;
            r.optimal.suggestedCf2 = coupledMp.Cf2;
            r.optimal.suggestedCrown2 = coupledMp.crown2;

            // Update Approach/Recess recommended totals & feedback status to match the coupled optimal solution
            if (r.optimal.anyModifiable && r.feedback) {
                const refreshFb = (fb, recUm) => {
                    if (!fb) return;
                    const delta = fb.appliedUm - recUm;
                    const tol = Math.max(1.0, 0.08 * recUm);
                    const fmtDelta = (valUm) => (typeof Units !== 'undefined' && typeof Units.format === 'function')
                        ? Units.format(valUm, 'micro', 1)
                        : `${valUm.toFixed(1)} \u00b5m`;
                    let status = 'optimal';
                    let statusText = 'Ideal / Optimal';
                    if (!fb.canCover) {
                        status = 'under';
                        statusText = 'No active relief type in this zone';
                    } else if (recUm < 0.25 && fb.appliedUm < 0.5) {
                        status = 'optimal';
                        statusText = 'Minimal relief needed';
                    } else if (delta < -tol) {
                        status = 'under';
                        statusText = `Under-relieved by ${fmtDelta(Math.abs(delta))}`;
                    } else if (delta > tol) {
                        status = 'over';
                        statusText = `Over-relieved by ${fmtDelta(delta)}`;
                    }
                    fb.recommendedUm = recUm;
                    fb.deltaUm = delta;
                    fb.status = status;
                    fb.statusText = statusText;
                };
                const coupledAppUm = evalGear1ModAtS(r.geom.sA, coupledMp, r.geom) + evalGear2ModAtS(r.geom.sA, coupledMp, r.geom);
                const coupledRecUm = evalGear1ModAtS(r.geom.sE, coupledMp, r.geom) + evalGear2ModAtS(r.geom.sE, coupledMp, r.geom);
                r.optimal.approachTotalUm = coupledAppUm;
                r.optimal.recessTotalUm = coupledRecUm;
                refreshFb(r.feedback.approach, coupledAppUm);
                refreshFb(r.feedback.recess, coupledRecUm);
            }

            sysBaseSq += r.summary.baseStePP * r.summary.baseStePP;
            sysModSq += r.summary.modStePP * r.summary.modStePP;
            sysOptSq += r.summary.optStePP * r.summary.optStePP;
            sysBaseMax = Math.max(sysBaseMax, r.summary.baseStePP);
            sysModMax = Math.max(sysModMax, r.summary.modStePP);
            sysOptMax = Math.max(sysOptMax, r.summary.optStePP);
            sysModAcousticSq += r.acoustics.modAWeightedUm * r.acoustics.modAWeightedUm;
            sysOptAcousticSq += r.acoustics.optAWeightedUm * r.acoustics.optAWeightedUm;

            // Detect cross-mesh coupling trade-off
            if (meshList.length > 1 && (coupledOptCycle.stePP - r.isolatedOptStePP) > 0.35) {
                const fmtSte = (valUm) => (typeof Units !== 'undefined' && typeof Units.format === 'function')
                    ? Units.format(valUm, 'micro', 1)
                    : `${valUm.toFixed(1)} \u00b5m`;
                couplingNotes.push(
                    `${r.meshTitle}: Coupled optimal STE (${fmtSte(coupledOptCycle.stePP)}) is higher than isolated optimum (${fmtSte(r.isolatedOptStePP)}) due to shared-gear stiffness/constraint coupling.`
                );
            }
            // Strip internal precomp before returning
            delete r._precomp;
            delete r._optAxialGaps;
        });

        if (meshList.length > 1) {
            const noneGears = activeGears.filter(g => getGMod(g).type === 'none');
            if (noneGears.length > 0) {
                couplingNotes.unshift(
                    `Coupled optimization accounted for unmodified Gear ${noneGears.join(', ')} (None) by rebalancing relief across the remaining modifiable gears in the train.`
                );
            }
        }

        const M = meshList.length;
        return {
            success: true,
            objective,
            objectiveLabel: OPT_OBJECTIVE_LABELS[objective],
            inputSpeedRpm,
            isMultiMesh: M > 1,
            anyModifiable: freeVars.length > 0,
            anyHelixModifiable: helixVars.length > 0,
            meshResultsById,
            meshList,
            optGearMods,
            optHelixMods,
            couplingNotes,
            systemSummary: {
                meshCount: M,
                rmsBaseStePP: Math.sqrt(sysBaseSq / M),
                rmsModStePP: Math.sqrt(sysModSq / M),
                rmsOptStePP: Math.sqrt(sysOptSq / M),
                worstBaseStePP: sysBaseMax,
                worstModStePP: sysModMax,
                worstOptStePP: sysOptMax,
                rmsModAcousticUm: Math.sqrt(sysModAcousticSq / M),
                rmsOptAcousticUm: Math.sqrt(sysOptAcousticSq / M)
            }
        };
    }

    // =========================================================================
    // 9. INLINE SVG PLOT BUILDERS (DARK UI THEME & LIGHT REPORT THEME)
    // =========================================================================
    function buildModificationsPlotsHTML(res, options = {}) {
        if (!res || !res.success) {
            return '<div style="padding: 12px; color: #8b949e; font-style: italic;">Run Transmission Error Analysis to generate plots.</div>';
        }

        const isLight = options.theme !== 'dark';
        const isReport = options.theme === 'light';
        const W = options.width || 560;
        const H = options.height || 235;

        const c = isLight ? {
            bg: isReport ? '#ffffff' : '#edf0f3', plotBg: isReport ? '#f8fafc' : '#e5e8ec', border: '#aab2bd', grid: '#cfd6df',
            axisText: '#334155', titleText: '#1b1f26', mutedText: '#4b5563',
            baseLine: '#64748b', modLine: '#e87000', optLine: '#15803d',
            bandFill: 'rgba(255, 128, 13, 0.20)', bandStroke: 'rgba(217, 101, 0, 0.55)',
            lsrSelf: '#e87000', lsrAdj: '#64748b',
            g1Line: '#e87000', g2Line: '#334155',
            markerLine: '#8b95a5', markerC: '#15803d'
        } : {
            bg: '#2c313a', plotBg: '#232830', border: '#4b5563', grid: '#373e47',
            axisText: '#cbd5e1', titleText: '#f1f5f9', mutedText: '#94a3b8',
            baseLine: '#94a3b8', modLine: '#ff800d', optLine: '#3fb950',
            bandFill: 'rgba(255, 128, 13, 0.20)', bandStroke: 'rgba(255, 128, 13, 0.55)',
            lsrSelf: '#ff800d', lsrAdj: '#6e7681',
            g1Line: '#ff800d', g2Line: '#cbd5e1',
            markerLine: '#4b5563', markerC: '#3fb950'
        };

        const pad = { top: 34, right: 20, bottom: 38, left: 54 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;

        const makeSvgShell = (title, legendItems, xLabel, yLabel, xMin, xMax, yMin, yMax, bodySvg, markers = [], yDecOverride = null) => {
            const xSpan = Math.max(1e-9, xMax - xMin);
            const ySpan = Math.max(1e-9, yMax - yMin);
            const sx = (x) => pad.left + ((x - xMin) / xSpan) * pw;
            const sy = (y) => pad.top + ph - ((y - yMin) / ySpan) * ph;

            let gridSvg = '';
            for (let i = 0; i <= 4; i++) {
                const yv = yMin + (i / 4) * ySpan;
                const yy = sy(yv);
                const yText = (yDecOverride !== null) ? yv.toFixed(yDecOverride) : yv.toFixed(yv >= 100 ? 0 : (yv >= 10 ? 1 : 2));
                gridSvg += `<line x1="${pad.left}" y1="${yy.toFixed(1)}" x2="${pad.left + pw}" y2="${yy.toFixed(1)}" stroke="${c.grid}" stroke-width="1"/>`;
                gridSvg += `<text x="${pad.left - 6}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="${c.axisText}">${yText}</text>`;
            }
            for (let i = 0; i <= 5; i++) {
                const xv = xMin + (i / 5) * xSpan;
                const xx = sx(xv);
                gridSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="${c.grid}" stroke-width="1"/>`;
                gridSvg += `<text x="${xx.toFixed(1)}" y="${pad.top + ph + 14}" text-anchor="middle" font-size="10" fill="${c.axisText}">${xv.toFixed(xSpan <= 3 ? 2 : 1)}</text>`;
            }

            let markerSvg = '';
            markers.forEach(mk => {
                if (mk.x >= xMin && mk.x <= xMax) {
                    const xx = sx(mk.x);
                    markerSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.top}" x2="${xx.toFixed(1)}" y2="${pad.top + ph}" stroke="${mk.color || c.markerLine}" stroke-width="1" stroke-dasharray="3,3"/>`;
                    markerSvg += `<text x="${xx.toFixed(1)}" y="${pad.top + 11}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${mk.color || c.mutedText}">${mk.label}</text>`;
                }
            });

            const legendHTML = legendItems.map(it =>
                `<span style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:${c.axisText};">` +
                (it.swatch
                    ? `<span style="display:inline-block;width:12px;height:8px;background:${it.color};border:1px solid ${c.bandStroke};border-radius:2px;"></span>`
                    : `<span style="display:inline-block;width:14px;height:0;border-top:2px ${it.dash ? 'dashed' : 'solid'} ${it.color};"></span>`) +
                `${it.label}</span>`
            ).join('');

            return `
                <div style="background:${c.bg};border:1px solid ${c.border};border-radius:8px;padding:12px 12px 8px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                        <span style="font-size:${isReport ? '12px' : '13.5px'};font-weight:600;color:${c.titleText};">${title}</span>
                        <div style="display:flex;gap:10px;flex-wrap:wrap;">${legendHTML}</div>
                    </div>
                    <div class="mfg-chart-wrap mod-plot-svg-wrap" style="min-height:0;">
                        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
                            <rect x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="${c.plotBg}" stroke="${c.border}" stroke-width="1"/>
                            ${gridSvg}
                            ${markerSvg}
                            ${bodySvg(sx, sy)}
                            <text x="${pad.left + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="11.2" fill="${c.axisText}">${xLabel}</text>
                            <text x="14" y="${pad.top + ph / 2}" text-anchor="middle" font-size="11.2" fill="${c.axisText}" transform="rotate(-90 14 ${pad.top + ph / 2})">${yLabel}</text>
                        </svg>
                    </div>
                </div>
            `;
        };

        const polyPath = (pts, sx, sy) => pts.map((p, idx) =>
            `${idx === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`
        ).join(' ');

        const U = (typeof Units !== 'undefined' && Units) ? Units : null;
        const isUS = U ? U.isUS() : false;
        const lenScale = isUS ? (1 / 25.4) : 1;
        const microScale = isUS ? (1 / 25.4) : 1;
        const loadScale = isUS ? U.LBFIN_PER_NMM : 1;
        const lenUnit = isUS ? 'in' : 'mm';
        const microUnit = isUS ? 'mil' : '\u00b5m';
        const loadUnit = isUS ? 'lbf/in' : 'N/mm';
        const microDec = isUS ? 2 : 1;

        // ----- PLOT 1: Static Transmission Error (STE) + Sensitivity Band -----
        const steBasePts = [], steModPts = [], steOptPts = [];
        const envTopPts = [], envBotPts = [];
        const sens = res.sensitivity;
        let steMaxY = 0, steMinY = Infinity;

        for (let rep = 0; rep < 2; rep++) {
            res.baseCycle.phases.forEach((p, idx) => {
                const x = rep + p.phaseFrac;
                const yB = p.steUm * microScale;
                const yM = res.modCycle.phases[idx].steUm * microScale;
                const yO = res.optCycle.phases[idx].steUm * microScale;
                steBasePts.push({ x, y: yB });
                steModPts.push({ x, y: yM });
                steOptPts.push({ x, y: yO });
                steMaxY = Math.max(steMaxY, yB, yM, yO);
                steMinY = Math.min(steMinY, yB, yM, yO);
                if (sens && sens.active) {
                    const yLo = sens.envelopeMin[idx] * microScale;
                    const yHi = sens.envelopeMax[idx] * microScale;
                    envTopPts.push({ x, y: yHi });
                    envBotPts.push({ x, y: yLo });
                    steMaxY = Math.max(steMaxY, yHi);
                    steMinY = Math.min(steMinY, yLo);
                }
            });
        }
        const stePadY = Math.max(0.5 * microScale, (steMaxY - steMinY) * 0.18);
        const plot1Legend = [
            { label: `Unmod (\u0394=${(res.summary.baseStePP * microScale).toFixed(microDec)} ${microUnit})`, color: c.baseLine, dash: true },
            { label: `Mod (\u0394=${(res.summary.modStePP * microScale).toFixed(microDec)} ${microUnit})`, color: c.modLine },
            { label: `Opt (\u0394=${(res.summary.optStePP * microScale).toFixed(microDec)} ${microUnit})`, color: c.optLine, dash: true }
        ];
        if (sens && sens.active) {
            plot1Legend.push({ label: `Tol. Band (\u0394=${(sens.stePPMin * microScale).toFixed(microDec)}\u2013${(sens.stePPMax * microScale).toFixed(microDec)} ${microUnit})`, color: c.bandFill, swatch: true });
        }

        const plot1 = makeSvgShell(
            '1. Static Transmission Error (STE) & Sensitivity Band',
            plot1Legend,
            'Mesh Cycle (Base Pitches)',
            `STE (${microUnit})`,
            0, 2,
            Math.max(0, steMinY - stePadY),
            steMaxY + stePadY,
            (sx, sy) => {
                let bandSvg = '';
                if (sens && sens.active && envTopPts.length > 0) {
                    const topStr = envTopPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
                    const botStr = envBotPts.slice().reverse().map(p => `L${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
                    bandSvg = `<path d="${topStr} ${botStr} Z" fill="${c.bandFill}" stroke="${c.bandStroke}" stroke-width="0.8"/>`;
                }
                return `
                    ${bandSvg}
                    <path d="${polyPath(steBasePts, sx, sy)}" fill="none" stroke="${c.baseLine}" stroke-width="1.5" stroke-dasharray="4,3"/>
                    <path d="${polyPath(steOptPts, sx, sy)}" fill="none" stroke="${c.optLine}" stroke-width="1.5" stroke-dasharray="5,3"/>
                    <path d="${polyPath(steModPts, sx, sy)}" fill="none" stroke="${c.modLine}" stroke-width="2.2"/>
                `;
            },
            [{ x: 1.0, label: '1 Pitch', color: c.markerLine }],
            microDec
        );

        // ----- PLOT 2: Continuous Single-Tooth Deflection -----
        const g = res.geom;
        const sMarkers = [
            { x: 0, label: 'A' },
            { x: (g.sB - g.sA) * lenScale, label: 'B' },
            { x: (g.sC - g.sA) * lenScale, label: 'C', color: c.markerC },
            { x: (g.sD - g.sA) * lenScale, label: 'D' },
            { x: g.g_alpha * lenScale, label: 'E' }
        ];
        const deflModPts = res.modPath.map(p => ({ x: p.sRel * lenScale, y: p.toothDeflUm * microScale }));
        const deflBasePts = res.basePath.map(p => ({ x: p.sRel * lenScale, y: p.toothDeflUm * microScale }));
        const maxDeflY = Math.max(1, res.summary.maxToothDeflUm, res.summary.baseMaxToothDeflUm) * 1.15 * microScale;

        const plot2 = makeSvgShell(
            '2. Continuous Single-Tooth Deflection Along Line of Action',
            [
                { label: 'Unmodified', color: c.baseLine, dash: true },
                { label: 'Modified', color: c.modLine }
            ],
            `Position Along Path of Contact, s - sA (${lenUnit})`,
            `Tooth Deflection (${microUnit})`,
            0, g.g_alpha * lenScale, 0, maxDeflY,
            (sx, sy) => `
                <path d="${polyPath(deflBasePts, sx, sy)}" fill="none" stroke="${c.baseLine}" stroke-width="1.6" stroke-dasharray="4,3"/>
                <path d="${polyPath(deflModPts, sx, sy)}" fill="none" stroke="${c.modLine}" stroke-width="2.2"/>
            `,
            sMarkers,
            microDec
        );

        // ----- PLOT 3: Load Sharing Ratio (LSR) -----
        const lsrSelfMod = res.modPath.map(p => ({ x: p.sRel * lenScale, y: p.lsrSelf }));
        const lsrSelfBase = res.basePath.map(p => ({ x: p.sRel * lenScale, y: p.lsrSelf }));
        const lsrPrevMod = res.modPath.map(p => ({ x: p.sRel * lenScale, y: p.lsrPrev }));
        const lsrNextMod = res.modPath.map(p => ({ x: p.sRel * lenScale, y: p.lsrNext }));

        const plot3 = makeSvgShell(
            '3. Tooth Load-Sharing Ratio (LSR)',
            [
                { label: 'Unmodified Pair', color: c.baseLine, dash: true },
                { label: 'Modified Pair', color: c.lsrSelf },
                { label: 'Adjacent Pairs', color: c.lsrAdj, dash: true }
            ],
            `Position Along Path of Contact, s - sA (${lenUnit})`,
            'Load Share (Fj / Fn)',
            0, g.g_alpha * lenScale, 0, 1.1,
            (sx, sy) => `
                <path d="${polyPath(lsrPrevMod, sx, sy)}" fill="none" stroke="${c.lsrAdj}" stroke-width="1.2" stroke-dasharray="2,3"/>
                <path d="${polyPath(lsrNextMod, sx, sy)}" fill="none" stroke="${c.lsrAdj}" stroke-width="1.2" stroke-dasharray="2,3"/>
                <path d="${polyPath(lsrSelfBase, sx, sy)}" fill="none" stroke="${c.baseLine}" stroke-width="1.6" stroke-dasharray="4,3"/>
                <path d="${polyPath(lsrSelfMod, sx, sy)}" fill="none" stroke="${c.lsrSelf}" stroke-width="2.2"/>
            `,
            sMarkers
        );

        // ----- PLOT 4: Profile Modification (K-Chart) vs. Roll Angle / Path -----
        const mp = res.userModParams;
        const nK = 120;
        const g1Pts = [], g2Pts = [], totPts = [], tolHiPts = [], tolLoPts = [];
        let maxReliefY = 5;

        const mpHi = Object.assign({}, mp, {
            Ca1: mp.Ca1 + (sens ? sens.deltaC1 : 0),
            Cf1: mp.Cf1 + (sens ? sens.deltaC1 : 0),
            crown1: mp.crown1 + (sens ? sens.deltaC1 : 0),
            Ca2: mp.Ca2 + (sens ? sens.deltaC2 : 0),
            Cf2: mp.Cf2 + (sens ? sens.deltaC2 : 0),
            crown2: mp.crown2 + (sens ? sens.deltaC2 : 0)
        });
        const mpLo = Object.assign({}, mp, {
            Ca1: Math.max(0, mp.Ca1 - (sens ? sens.deltaC1 : 0)),
            Cf1: Math.max(0, mp.Cf1 - (sens ? sens.deltaC1 : 0)),
            crown1: Math.max(0, mp.crown1 - (sens ? sens.deltaC1 : 0)),
            Ca2: Math.max(0, mp.Ca2 - (sens ? sens.deltaC2 : 0)),
            Cf2: Math.max(0, mp.Cf2 - (sens ? sens.deltaC2 : 0)),
            crown2: Math.max(0, mp.crown2 - (sens ? sens.deltaC2 : 0))
        });

        for (let i = 0; i <= nK; i++) {
            const s = g.sA + (i / nK) * g.g_alpha;
            const rollDeg1 = (2 * s / g.db1) * (180 / Math.PI);
            const r1 = evalGear1ModAtS(s, mp, g);
            const r2 = evalGear2ModAtS(s, mp, g);
            const rTot = r1 + r2;
            const rHi = evalTotalReliefAtS(s, mpHi, g);
            const rLo = evalTotalReliefAtS(s, mpLo, g);
            g1Pts.push({ x: rollDeg1, y: r1 * microScale });
            g2Pts.push({ x: rollDeg1, y: r2 * microScale });
            totPts.push({ x: rollDeg1, y: rTot * microScale });
            tolHiPts.push({ x: rollDeg1, y: rHi * microScale });
            tolLoPts.push({ x: rollDeg1, y: rLo * microScale });
            maxReliefY = Math.max(maxReliefY, rTot, rHi);
        }
        maxReliefY = Math.max(maxReliefY, res.optimal.approachTotalUm, res.optimal.recessTotalUm) * 1.15 * microScale;

        const rDeg = (s) => (2 * s / g.db1) * (180 / Math.PI);
        const rollMarkers = [
            { x: rDeg(g.sA), label: 'A' },
            { x: rDeg(g.sB), label: 'B' },
            { x: rDeg(g.sC), label: 'C', color: c.markerC },
            { x: rDeg(g.sD), label: 'D' },
            { x: rDeg(g.sE), label: 'E' }
        ];

        const plot4Legend = [
            { label: `${res.gear1Label} (${MOD_TYPE_LABELS[mp.type1]})`, color: c.g1Line },
            { label: `${res.gear2Label} (${MOD_TYPE_LABELS[mp.type2]})`, color: c.g2Line },
            { label: 'Combined', color: c.optLine, dash: true }
        ];
        if (sens && sens.active) {
            plot4Legend.push({ label: '\u00b1\u0394C Band', color: c.bandFill, swatch: true });
        }

        const plot4 = makeSvgShell(
            '4. Profile Modification Diagram (K-Chart vs. Gear 1 Roll Angle)',
            plot4Legend,
            `${res.gear1Label} Roll Angle (\u00b0)`,
            `Profile Modification (${microUnit})`,
            rDeg(g.sA), rDeg(g.sE), 0, maxReliefY,
            (sx, sy) => {
                let tolSvg = '';
                if (sens && sens.active) {
                    const topS = tolHiPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
                    const botS = tolLoPts.slice().reverse().map(p => `L${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
                    tolSvg = `<path d="${topS} ${botS} Z" fill="${c.bandFill}" stroke="${c.bandStroke}" stroke-width="0.7"/>`;
                }
                return `
                    ${tolSvg}
                    <path d="${polyPath(g1Pts, sx, sy)}" fill="none" stroke="${c.g1Line}" stroke-width="2.0"/>
                    <path d="${polyPath(g2Pts, sx, sy)}" fill="none" stroke="${c.g2Line}" stroke-width="2.0"/>
                    <path d="${polyPath(totPts, sx, sy)}" fill="none" stroke="${c.optLine}" stroke-width="1.8" stroke-dasharray="5,3"/>
                `;
            },
            rollMarkers,
            microDec
        );

        // ----- PLOT 5: Face Load Distribution Across Facewidth -----
        let plot5 = '';
        if (res.faceLoad && res.faceLoad.modSlices && res.faceLoad.modSlices.length > 0) {
            const fl = res.faceLoad;
            const halfB = (res.geom.bEff / 2) * lenScale;
            const flBasePts = fl.baseSlices.map(sl => ({ x: sl.yMm * lenScale, y: sl.wNPerMm * loadScale }));
            const flModPts = fl.modSlices.map(sl => ({ x: sl.yMm * lenScale, y: sl.wNPerMm * loadScale }));
            // For 1-slice spur with no misalignment, expand to horizontal bar across [-b/2, +b/2]
            const expandSingle = (pts) => pts.length === 1
                ? [{ x: -halfB, y: pts[0].y }, { x: halfB, y: pts[0].y }]
                : pts;
            const bPts = expandSingle(flBasePts);
            const mPts = expandSingle(flModPts);
            const flHiPts = (sens && sens.helixActive && sens.faceLoadEnvMax && sens.faceLoadEnvMax.length === fl.modSlices.length)
                ? expandSingle(fl.modSlices.map((sl, idx) => ({ x: sl.yMm * lenScale, y: sens.faceLoadEnvMax[idx] * loadScale })))
                : [];
            const flLoPts = (sens && sens.helixActive && sens.faceLoadEnvMin && sens.faceLoadEnvMin.length === fl.modSlices.length)
                ? expandSingle(fl.modSlices.map((sl, idx) => ({ x: sl.yMm * lenScale, y: sens.faceLoadEnvMin[idx] * loadScale })))
                : [];
            const wMeanDisp = fl.wMean * loadScale;
            const maxW = Math.max(wMeanDisp * 1.35, fl.wMax * loadScale * 1.15, ...bPts.map(p => p.y * 1.15), ...flHiPts.map(p => p.y * 1.15), 1);

            const plot5Legend = [
                { label: `Unmod (KH\u03b2=${fl.baseKHbeta.toFixed(2)})`, color: c.baseLine, dash: true },
                { label: `Modified (KH\u03b2=${fl.modKHbeta.toFixed(2)})`, color: c.modLine },
                { label: `Mean (${wMeanDisp.toFixed(1)} ${loadUnit})`, color: c.optLine, dash: true }
            ];
            if (flHiPts.length > 0) {
                plot5Legend.push({ label: `Helix Tol. (KH\u03b2=${sens.khBetaMin.toFixed(2)}\u2013${sens.khBetaMax.toFixed(2)})`, color: c.bandFill, swatch: true });
            }

            plot5 = makeSvgShell(
                '5. Face Load Distribution Across Facewidth',
                plot5Legend,
                `Facewidth Position, y (${lenUnit})`,
                `Line Load (${loadUnit})`,
                -halfB, halfB, 0, maxW,
                (sx, sy) => {
                    let flBand = '';
                    if (flHiPts.length > 0) {
                        const topS = flHiPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
                        const botS = flLoPts.slice().reverse().map(p => `L${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
                        flBand = `<path d="${topS} ${botS} Z" fill="${c.bandFill}" stroke="${c.bandStroke}" stroke-width="0.8"/>`;
                    }
                    return `
                        ${flBand}
                        <line x1="${sx(-halfB).toFixed(1)}" y1="${sy(wMeanDisp).toFixed(1)}" x2="${sx(halfB).toFixed(1)}" y2="${sy(wMeanDisp).toFixed(1)}" stroke="${c.optLine}" stroke-width="1.3" stroke-dasharray="5,3"/>
                        <path d="${polyPath(bPts, sx, sy)}" fill="none" stroke="${c.baseLine}" stroke-width="1.6" stroke-dasharray="4,3"/>
                        <path d="${polyPath(mPts, sx, sy)}" fill="none" stroke="${c.modLine}" stroke-width="2.2"/>
                    `;
                },
                [{ x: 0, label: 'Mid-Face', color: c.markerLine }]
            );
        }

        // ----- PLOT 6: 2D Flank Contact Pressure Map (LTCA Contact Pattern) -----
        let plot6 = '';
        if (res.ltca && res.ltca.modContactMap && res.ltca.modContactMap.sigmaHMax > 0) {
            const cm = res.ltca.modContactMap;
            const stressScale = isUS ? (1 / 6.894757) : 1; // MPa -> ksi if US
            const stressUnit = isUS ? 'ksi' : 'MPa';
            const sigMaxDisp = cm.sigmaHMax * stressScale;
            const halfB = (cm.bEff / 2) * lenScale;
            const nP = cm.nProfBins;
            const nM = cm.numSlices;
            const sMinDisp = cm.sMin * lenScale;
            const sMaxDisp = cm.sMax * lenScale;

            const heatColor = (t) => {
                if (t <= 0.01) return isLight ? '#e2e8f0' : '#1e242c';
                const u = Math.max(0, Math.min(1, t));
                // Blue -> Cyan -> Green -> Yellow -> Orange -> Red
                const stops = [
                    [30, 64, 175],
                    [14, 165, 233],
                    [34, 197, 94],
                    [250, 204, 21],
                    [249, 115, 22],
                    [220, 38, 38]
                ];
                const scaled = u * (stops.length - 1);
                const idx = Math.min(stops.length - 2, Math.floor(scaled));
                const frac = scaled - idx;
                const r = Math.round(stops[idx][0] + (stops[idx + 1][0] - stops[idx][0]) * frac);
                const g = Math.round(stops[idx][1] + (stops[idx + 1][1] - stops[idx][1]) * frac);
                const b = Math.round(stops[idx][2] + (stops[idx + 1][2] - stops[idx][2]) * frac);
                return `rgb(${r},${g},${b})`;
            };

            const cornerBadge = cm.cornerContactDetected ? ' | Corner Contact Active' : '';
            plot6 = makeSvgShell(
                '6. LTCA 2D Flank Contact Pressure Map (\u03c3H)',
                [
                    { label: `Peak: ${sigMaxDisp.toFixed(0)} ${stressUnit}`, color: '#dc2626', swatch: true },
                    { label: `\u03b5_eff=${cm.loadedContactRatio.toFixed(2)}${cornerBadge}`, color: '#0ea5e9', swatch: true }
                ],
                `Facewidth Position, y (${lenUnit})`,
                `Path of Contact, s (${lenUnit})`,
                -halfB, halfB, sMinDisp, sMaxDisp,
                (sx, sy) => {
                    let cells = '';
                    const cellW = (sx(halfB) - sx(-halfB)) / nM;
                    const cellH = (sy(sMinDisp) - sy(sMaxDisp)) / nP;
                    for (let p = 0; p < nP; p++) {
                        const yTop = sy(sMinDisp + ((p + 1) / nP) * (sMaxDisp - sMinDisp));
                        for (let m = 0; m < nM; m++) {
                            const val = cm.grid[p * nM + m];
                            const xLeft = sx(-halfB) + m * cellW;
                            const col = heatColor(val / Math.max(1e-6, cm.sigmaHMax));
                            cells += `<rect x="${xLeft.toFixed(1)}" y="${yTop.toFixed(1)}" width="${(cellW + 0.4).toFixed(1)}" height="${(cellH + 0.4).toFixed(1)}" fill="${col}"/>`;
                        }
                    }
                    // Pitch point horizontal reference line
                    const yC = sy(res.geom.sC * lenScale);
                    cells += `<line x1="${sx(-halfB).toFixed(1)}" y1="${yC.toFixed(1)}" x2="${sx(halfB).toFixed(1)}" y2="${yC.toFixed(1)}" stroke="#ffffff" stroke-width="1.2" stroke-dasharray="4,3" opacity="0.85"/>`;
                    cells += `<text x="${(sx(halfB) - 4).toFixed(1)}" y="${(yC - 3).toFixed(1)}" text-anchor="end" font-size="9" font-weight="600" fill="#ffffff">Pitch C</text>`;
                    return cells;
                },
                [{ x: 0, label: 'Mid-Face', color: '#ffffff' }]
            );
        }

        // ----- PLOT 7: Dynamic Transmission Error (DTE) vs. Operating Speed -----
        let plot7 = '';
        if (res.dynamics && res.dynamics.speedSweep && res.dynamics.speedSweep.points.length > 1) {
            const sw = res.dynamics.speedSweep;
            const xIsRpm = sw.hasOpRpm;
            const dteBasePts = sw.points.map(pt => ({ x: xIsRpm ? pt.rpm : pt.fmHz, y: pt.baseDtePP * microScale }));
            const dteModPts = sw.points.map(pt => ({ x: xIsRpm ? pt.rpm : pt.fmHz, y: pt.modDtePP * microScale }));
            const xMinSw = dteBasePts[0].x;
            const xMaxSw = dteBasePts[dteBasePts.length - 1].x;
            let yMaxSw = 0;
            dteBasePts.forEach(p => { if (p.y > yMaxSw) yMaxSw = p.y; });
            dteModPts.forEach(p => { if (p.y > yMaxSw) yMaxSw = p.y; });
            // Cap extreme undamped resonance spike so curve stays readable
            const medVal = Math.max(0.5, res.summary.baseStePP * microScale * 6);
            yMaxSw = Math.min(yMaxSw * 1.12, Math.max(medVal, res.dynamics.modDtePP * microScale * 2.2));
            if (!(yMaxSw > 0)) yMaxSw = 1;

            const swMarkers = [];
            if (xIsRpm && sw.opRpm >= xMinSw && sw.opRpm <= xMaxSw) {
                swMarkers.push({ x: sw.opRpm, label: `Op: ${sw.opRpm.toFixed(0)} RPM`, color: c.optLine });
            }
            const fnX = xIsRpm ? sw.fnRpm : sw.fnHz;
            if (fnX >= xMinSw && fnX <= xMaxSw) {
                swMarkers.push({ x: fnX, label: '1st Res (fn)', color: '#dc2626' });
            }
            if (0.5 * fnX >= xMinSw && 0.5 * fnX <= xMaxSw) {
                swMarkers.push({ x: 0.5 * fnX, label: 'fn/2', color: c.markerLine });
            }

            plot7 = makeSvgShell(
                '7. Dynamic Transmission Error (DTE) Speed Sweep',
                [
                    { label: 'Unmodified DTE', color: c.baseLine, dash: true },
                    { label: `Modified DTE (Kv=${res.dynamics.modKv.toFixed(2)})`, color: c.modLine }
                ],
                xIsRpm ? 'Input Speed (RPM)' : 'Mesh Frequency, fm (Hz)',
                `P-P DTE (${microUnit})`,
                xMinSw, xMaxSw, 0, yMaxSw,
                (sx, sy) => {
                    const clampY = (y) => Math.min(yMaxSw, Math.max(0, y));
                    const bClamped = dteBasePts.map(p => ({ x: p.x, y: clampY(p.y) }));
                    const mClamped = dteModPts.map(p => ({ x: p.x, y: clampY(p.y) }));
                    return `
                        <path d="${polyPath(bClamped, sx, sy)}" fill="none" stroke="${c.baseLine}" stroke-width="1.6" stroke-dasharray="4,3"/>
                        <path d="${polyPath(mClamped, sx, sy)}" fill="none" stroke="${c.modLine}" stroke-width="2.2"/>
                    `;
                },
                swMarkers,
                microDec
            );
        }

        // ----- PLOT 8: Real-Life Load-Spectrum TE (25% - 125% Nominal Torque) -----
        let plot8 = '';
        if (res.loadSpectrum && res.loadSpectrum.levels && res.loadSpectrum.levels.length > 1) {
            const lvls = res.loadSpectrum.levels;
            const lsBasePts = lvls.map(l => ({ x: l.loadPct, y: l.baseStePP * microScale }));
            const lsModPts = lvls.map(l => ({ x: l.loadPct, y: l.modStePP * microScale }));
            const lsOptPts = lvls.map(l => ({ x: l.loadPct, y: l.optStePP * microScale }));
            let yMaxLs = 0;
            lsBasePts.forEach(p => { if (p.y > yMaxLs) yMaxLs = p.y; });
            lsModPts.forEach(p => { if (p.y > yMaxLs) yMaxLs = p.y; });
            lsOptPts.forEach(p => { if (p.y > yMaxLs) yMaxLs = p.y; });
            yMaxLs = Math.max(0.5, yMaxLs * 1.15);

            plot8 = makeSvgShell(
                '8. Load-Spectrum TE Envelope (25%–125% Torque)',
                [
                    { label: 'Unmodified', color: c.baseLine, dash: true },
                    { label: 'Current Modified', color: c.modLine },
                    { label: 'Optimal', color: c.optLine, dash: true }
                ],
                'Operating Torque (% of Nominal Ft)',
                `P-P STE (${microUnit})`,
                25, 125, 0, yMaxLs,
                (sx, sy) => {
                    const dots = lsModPts.map(p =>
                        `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="3.2" fill="${c.modLine}"/>`
                    ).join('');
                    return `
                        <path d="${polyPath(lsBasePts, sx, sy)}" fill="none" stroke="${c.baseLine}" stroke-width="1.6" stroke-dasharray="4,3"/>
                        <path d="${polyPath(lsOptPts, sx, sy)}" fill="none" stroke="${c.optLine}" stroke-width="1.6" stroke-dasharray="5,3"/>
                        <path d="${polyPath(lsModPts, sx, sy)}" fill="none" stroke="${c.modLine}" stroke-width="2.2"/>
                        ${dots}
                    `;
                },
                [{ x: res.load.loadPercent, label: `Design (${res.load.loadPercent}%)`, color: c.markerC }],
                microDec
            );
        }

        const gridClassOrStyle = isReport
            ? 'style="display:grid;grid-template-columns:repeat(auto-fit, minmax(420px, 1fr));gap:14px;"'
            : 'class="mod-plots-grid"';

        return `
            <div ${gridClassOrStyle}>
                ${plot1}
                ${plot2}
                ${plot3}
                ${plot4}
                ${plot5}
                ${plot6}
                ${plot7}
                ${plot8}
            </div>
        `;
    }

    // =========================================================================
    // 11. AS-INSPECTED HUNTING-CYCLE TE ENGINE (LOADED & UNLOADED, ASYNC)
    // =========================================================================
    function gcdInt(a, b) {
        let x = Math.abs(Math.round(a)) || 1;
        let y = Math.abs(Math.round(b)) || 1;
        while (y !== 0) {
            const t = x % y;
            x = y;
            y = t;
        }
        return x;
    }

    function lcmInt(a, b) {
        const x = Math.abs(Math.round(a)) || 1;
        const y = Math.abs(Math.round(b)) || 1;
        return Math.round((x / gcdInt(x, y)) * y);
    }

    /**
     * Prepares all geometry, stiffness, design mods, and tooth-indexed inspection tables
     * for a single mesh's as-inspected TE analysis.
     */
    function prepareInspectionTEMesh(input) {
        if (!input || !input.gear1 || !input.gear2) {
            return { success: false, error: 'Missing gear geometry. Run "Calculate All" first.' };
        }

        const g1 = input.gear1;
        const g2 = input.gear2;
        const mn = Number(input.mn);
        const alpha_n = Number(input.alpha_n) || 20;
        const alpha_t = Number(input.alpha_t) || alpha_n;
        const beta = Math.abs(Number(input.beta) || 0);
        const aw = Number(input.aw);
        const alpha_wt = Number(input.alpha_wt) || alpha_t;
        const bEff = Math.min(Number(g1.b) || 20, Number(g2.b) || 20);
        const FtNominal = Math.max(0, Number(input.FtNominal) || 0);
        const loadPercent = Math.max(1, Math.min(300, Number(input.loadPercent) || 100));

        if (!(mn > 0) || !(aw > 0) || !(bEff > 0) || !(g1.db > 0) || !(g2.db > 0)) {
            return { success: false, error: 'Invalid mesh geometry parameters.' };
        }

        const betaRad = beta * (Math.PI / 180);
        const alphaTRad = alpha_t * (Math.PI / 180);
        const alphaWtRad = alpha_wt * (Math.PI / 180);
        const cosBeta = Math.cos(betaRad);
        const tanBetaB = Math.tan(betaRad) * Math.cos(alphaTRad);
        const cosBetaB = 1 / Math.sqrt(1 + tanBetaB * tanBetaB);
        const p_bt = Math.PI * (mn / cosBeta) * Math.cos(alphaTRad);

        const sign2 = g2.z < 0 ? -1 : 1;
        const rad1 = g1.da * g1.da - g1.db * g1.db;
        const rad2 = g2.da * g2.da - g2.db * g2.db;
        if (rad1 <= 0 || rad2 <= 0) {
            return { success: false, error: 'Tip diameter must exceed base diameter.' };
        }

        const rho_C1 = 0.5 * g1.db * Math.tan(alphaWtRad);
        const rho_E1 = 0.5 * Math.sqrt(rad1);
        const rho_A2 = 0.5 * sign2 * Math.sqrt(rad2);
        const T1T2 = sign2 * aw * Math.sin(alphaWtRad);
        const rho_A1 = T1T2 - rho_A2;
        const rho_B1 = rho_E1 - p_bt;
        const rho_D2 = rho_A2 - p_bt;
        const rho_D1 = T1T2 - rho_D2;
        const g_alpha = rho_E1 - rho_A1;
        if (!(g_alpha > 0)) {
            return { success: false, error: 'Non-positive path of contact (g_alpha <= 0).' };
        }
        const eps_alpha = g_alpha / p_bt;
        const eps_beta = (beta > 0) ? (bEff * Math.sin(betaRad)) / (Math.PI * mn) : 0;

        const d_A1 = Math.sqrt(g1.db * g1.db + 4 * rho_A1 * rho_A1);
        const d_E1 = g1.da;
        const d_A2 = g2.da;
        const rho_E2 = T1T2 - rho_E1;
        const d_E2 = Math.sqrt(g2.db * g2.db + 4 * rho_E2 * rho_E2);
        const sMidRoll = 0.5 * (rho_A1 + rho_E1);
        const dMidDiam1 = 0.5 * (d_A1 + d_E1);
        const dMidDiam2 = 0.5 * (d_A2 + d_E2);
        const sMidDiam1 = 0.5 * Math.sqrt(Math.max(0, dMidDiam1 * dMidDiam1 - g1.db * g1.db));
        const rho2MidDiam = 0.5 * sign2 * Math.sqrt(Math.max(0, dMidDiam2 * dMidDiam2 - g2.db * g2.db));
        const sMidDiam2 = T1T2 - rho2MidDiam;

        const geom = {
            z1: g1.z, z2: g2.z, sign2, isInternal: sign2 < 0,
            mn, alpha_n, alpha_t, alpha_wt, beta, cosBetaB, tanBetaB,
            aw, bEff, p_bt, g_alpha, eps_alpha, eps_beta, eps_gamma: eps_alpha + eps_beta,
            db1: g1.db, db2: g2.db, da1: g1.da, da2: g2.da, df1: g1.df, df2: g2.df,
            T1T2, sA: rho_A1, sB: rho_B1, sC: rho_C1, sD: rho_D1, sE: rho_E1
        };

        const FtEff = FtNominal * (loadPercent / 100);
        const Fbt = FtEff / Math.cos(alphaTRad);
        const Fn = Fbt / cosBetaB;

        const mat1 = getMaterialElasticProperties(g1.matKey);
        const mat2 = getMaterialElasticProperties(g2.matKey);
        const g1Obj = Object.assign({}, g1, { mn, alpha_n, alpha_t, E: g1.E || mat1.E, nu: g1.nu !== undefined ? g1.nu : mat1.nu });
        const g2Obj = Object.assign({}, g2, { mn, alpha_n, alpha_t, E: g2.E || mat2.E, nu: g2.nu !== undefined ? g2.nu : mat2.nu });
        const cHertz = (2 / Math.PI) * ((1 - g1Obj.nu * g1Obj.nu) / g1Obj.E + (1 - g2Obj.nu * g2Obj.nu) / g2Obj.E);

        const nTable = 161;
        const sMin = rho_A1;
        const sMax = rho_E1;
        const ds = (sMax - sMin) / (nTable - 1);
        const kPairTable = new Float64Array(nTable);
        for (let i = 0; i < nTable; i++) {
            const s = sMin + i * ds;
            const r1 = Math.sqrt((g1.db * g1.db) / 4 + s * s);
            const rho2 = T1T2 - s;
            const r2 = Math.sqrt((g2.db * g2.db) / 4 + rho2 * rho2);
            const comp1 = computeSingleToothComplianceAtRadius(g1Obj, r1);
            const comp2 = computeSingleToothComplianceAtRadius(g2Obj, r2);
            kPairTable[i] = 1e-3 / Math.max(1e-12, cHertz + comp1.cTotal + comp2.cTotal);
        }

        // Design profile modifications
        const modIn = input.modifications || {};
        const legacyShape = modIn.shape === 'parabolic' ? 'parabolic' : 'linear';
        const type1 = normalizeModType(modIn.type1, legacyShape);
        const type2 = normalizeModType(modIn.type2, legacyShape);
        const tipEnabled1 = (modIn.tipEnabled1 !== undefined) ? Boolean(modIn.tipEnabled1) : (modIn.type1 !== 'root');
        const rootEnabled1 = (modIn.rootEnabled1 !== undefined) ? Boolean(modIn.rootEnabled1) : (modIn.type1 !== 'tip');
        const tipEnabled2 = (modIn.tipEnabled2 !== undefined) ? Boolean(modIn.tipEnabled2) : (modIn.type2 !== 'root');
        const rootEnabled2 = (modIn.rootEnabled2 !== undefined) ? Boolean(modIn.rootEnabled2) : (modIn.type2 !== 'tip');
        const parseCustomS = (diamVal, gearIdx, fallbackS) => {
            const sMapped = diameterToLineOfActionS(diamVal, gearIdx, geom);
            if (sMapped === null || !isFinite(sMapped)) return fallbackS;
            return Math.max(sMin + 1e-4, Math.min(sMax - 1e-4, sMapped));
        };
        const userModParams = {
            type1, type2, tipEnabled1, rootEnabled1, tipEnabled2, rootEnabled2,
            Ca1: (isTipRootType(type1) && tipEnabled1) ? Math.max(0, Number(modIn.Ca1) || 0) : 0,
            Cf1: (isTipRootType(type1) && rootEnabled1) ? Math.max(0, Number(modIn.Cf1) || 0) : 0,
            crown1: isCrownType(type1) ? Math.max(0, Number(modIn.crown1) || 0) : 0,
            Ca2: (isTipRootType(type2) && tipEnabled2) ? Math.max(0, Number(modIn.Ca2) || 0) : 0,
            Cf2: (isTipRootType(type2) && rootEnabled2) ? Math.max(0, Number(modIn.Cf2) || 0) : 0,
            crown2: isCrownType(type2) ? Math.max(0, Number(modIn.crown2) || 0) : 0,
            sStartCa1: parseCustomS(modIn.dStartCa1, 1, Math.max(rho_B1, rho_D1)),
            sStartCf1: parseCustomS(modIn.dStartCf1, 1, Math.min(rho_B1, rho_D1)),
            sStartCa2: parseCustomS(modIn.dStartCa2, 2, Math.min(rho_B1, rho_D1)),
            sStartCf2: parseCustomS(modIn.dStartCf2, 2, Math.max(rho_B1, rho_D1)),
            sCrownApex1: parseCustomS(modIn.dCrown1, 1, type1 === 'crown-diam' ? sMidDiam1 : sMidRoll),
            sCrownApex2: parseCustomS(modIn.dCrown2, 2, type2 === 'crown-diam' ? sMidDiam2 : sMidRoll)
        };

        // Design helix mods & misalignment
        const helixIn = input.helixMods || {};
        const helix1 = {
            type: normalizeHelixType(helixIn.h1?.type),
            crown: Math.max(0, Number(helixIn.h1?.crown) || 0),
            slope: Number(helixIn.h1?.slope) || 0,
            endRelief: Math.max(0, Number(helixIn.h1?.endRelief) || 0),
            endLength: Math.max(0, Number(helixIn.h1?.endLength) || 0)
        };
        const helix2 = {
            type: normalizeHelixType(helixIn.h2?.type),
            crown: Math.max(0, Number(helixIn.h2?.crown) || 0),
            slope: Number(helixIn.h2?.slope) || 0,
            endRelief: Math.max(0, Number(helixIn.h2?.endRelief) || 0),
            endLength: Math.max(0, Number(helixIn.h2?.endLength) || 0)
        };

        const misIn = input.misalignment || {};
        const fshNom = Math.max(0, Number(misIn.fshNom) || 0);
        const fmaNom = Math.max(0, Number(misIn.fmaNom) || 0);
        const ybetaNom = Math.max(0, Number(misIn.ybetaNom) || 0);
        const fshEff = fshNom * (loadPercent / 100);
        const misalignManual = Boolean(misIn.manualEnabled);
        const designMisalignUm = misalignManual
            ? Math.max(0, Number(misIn.manualUm) || 0)
            : Math.max(0, 1.33 * fshEff + fmaNom - ybetaNom);

        const insp = input.inspection || {};
        const replaceFma = (insp.replaceFma !== false);
        const inspG1 = insp.g1 || null;
        const inspG2 = insp.g2 || null;

        const hasInspHelix = Boolean(
            (inspG1 && inspG1.helixRes) || (inspG2 && inspG2.helixRes)
        );
        // When replaceFma is active and helix inspection data is present, drop ISO fmaNom to avoid double-counting
        const inspMisalignUm = misalignManual
            ? Math.max(0, Number(misIn.manualUm) || 0)
            : Math.max(0, 1.33 * fshEff + (replaceFma && hasInspHelix ? 0 : fmaNom) - ybetaNom);

        const hasAxialEffects = (helix1.type !== 'none') || (helix2.type !== 'none') ||
            (designMisalignUm > 1e-6) || (inspMisalignUm > 1e-6) || hasInspHelix;
        const isHelical = beta > 0.01 && eps_beta > 1e-4;
        const numSlices = isHelical
            ? Math.min(25, Math.max(15, Math.ceil(eps_beta * 16)))
            : (hasAxialEffects ? 15 : 1);
        const sliceShifts = new Float64Array(numSlices);
        for (let m = 0; m < numSlices; m++) {
            const yNorm = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
            sliceShifts[m] = yNorm * bEff * tanBetaB;
        }
        const sliceScale = (bEff / numSlices) / cosBetaB;

        const designAxialGaps = buildAxialGapArray(numSlices, bEff, helix1, helix2, designMisalignUm);

        // Precompute design profile relief table at each s grid point
        const designProfTable = new Float64Array(nTable);
        for (let i = 0; i < nTable; i++) {
            designProfTable[i] = evalTotalReliefAtS(sMin + i * ds, userModParams, geom);
        }

        // Build per-gear tooth-indexed inspection tables
        const buildGearInspTables = (inspGear, gObj, isGear1) => {
            const z = Math.max(4, Math.round(Math.abs(Number(gObj.z) || 20)));
            const profBase = new Float64Array(nTable);
            const profU = new Float64Array(nTable);
            const cosXi = new Float64Array(nTable);
            const sinXi = new Float64Array(nTable);
            const dfHalphaRem = new Float64Array(z);
            const pitchLoa = new Float64Array(z);
            const sinPhiEcc = new Float64Array(z);
            const cosPhiEcc = new Float64Array(z);
            const helixBaseGap = new Float64Array(numSlices);
            const helixU = new Float64Array(numSlices);
            const dfHbeta = new Float64Array(z);

            let e_ecc = 0;
            let hasHelixInsp = false;

            const flank = (inspGear && inspGear.flank) ? inspGear.flank : 'L';
            const signFlank = (flank === 'L') ? 1 : -1;

            if (inspGear && inspGear.profileRes) {
                const pr = inspGear.profileRes;
                const xiMid = (pr.rhoStart + pr.rhoEnd) / Math.max(1e-6, gObj.db);
                for (let k = 0; k < nTable; k++) {
                    const s = sMin + k * ds;
                    const rho = isGear1 ? s : Math.abs(T1T2 - s);
                    profBase[k] = pr.evalAtRho(rho) * cosBetaB;
                    const x = (rho - pr.rhoStart) * pr.rhoDir;
                    profU[k] = (x / Math.max(1e-6, pr.L_alpha) - 0.5) * cosBetaB;
                    const xi = (2 * rho) / Math.max(1e-6, gObj.db);
                    const xiPrime = (xi - xiMid) * pr.rhoDir;
                    cosXi[k] = Math.cos(signFlank * xiPrime);
                    sinXi[k] = Math.sin(signFlank * xiPrime);
                }
                if (inspGear.profileSlopeVar && inspGear.profileSlopeVar.fH_remOnly) {
                    const rem = inspGear.profileSlopeVar.fH_remOnly;
                    for (let i = 0; i < z; i++) {
                        dfHalphaRem[i] = (rem[i % rem.length] || 0) - (pr.fHalphaEval || 0);
                    }
                }
            } else {
                cosXi.fill(1);
            }

            if (inspGear && inspGear.pitchRes) {
                const pt = inspGear.pitchRes;
                const FnoEcc = (flank === 'L') ? pt.F_L_noEcc : pt.F_R_noEcc;
                const cosA = pt.cosAlpha || Math.cos(alphaTRad);
                e_ecc = (Number(pt.e_ecc) || 0) * cosBetaB;
                const psi = Number(pt.psi_ecc) || 0;
                const alphaR = pt.alphaRad || alphaTRad;
                for (let i = 0; i < z; i++) {
                    pitchLoa[i] = (FnoEcc[i % FnoEcc.length] || 0) * cosA * cosBetaB;
                    const th = (2 * Math.PI * i) / z;
                    const phi = th - psi - signFlank * alphaR;
                    sinPhiEcc[i] = Math.sin(phi);
                    cosPhiEcc[i] = Math.cos(phi);
                }
            }

            if (inspGear && inspGear.helixRes) {
                hasHelixInsp = true;
                const hr = inspGear.helixRes;
                const bGear = hr.b || Number(gObj.b) || bEff;
                for (let m = 0; m < numSlices; m++) {
                    const u = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
                    const yFromRef = (u + 0.5) * bGear;
                    // evalAtY returns plus-material coordinate (including measured Cbeta + H_other + slope + form)
                    // Gap contribution is -plusMat
                    helixBaseGap[m] = -hr.evalAtY(yFromRef) * cosBetaB;
                    const yTrace = hr.traceFromRefFace ? yFromRef : (bGear - yFromRef);
                    helixU[m] = -((yTrace - hr.yStart) / Math.max(1e-6, hr.L_beta) - 0.5) * cosBetaB;
                }
                if (inspGear.helixSlopeVar && inspGear.helixSlopeVar.fH_perTooth) {
                    const ht = inspGear.helixSlopeVar.fH_perTooth;
                    for (let i = 0; i < z; i++) {
                        dfHbeta[i] = (ht[i % ht.length] || 0) - (hr.fHbetaEvalPlusTop || 0);
                    }
                }
            } else {
                const hm = isGear1 ? helix1 : helix2;
                for (let m = 0; m < numSlices; m++) {
                    const u = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
                    helixBaseGap[m] = evalGearHelixModAtU(u, hm, bEff);
                }
            }

            return {
                z, flank, e_ecc, hasHelixInsp,
                profBase, profU, cosXi, sinXi,
                dfHalphaRem, pitchLoa, sinPhiEcc, cosPhiEcc,
                helixBaseGap, helixU, dfHbeta
            };
        };

        const t1 = buildGearInspTables(inspG1, g1, true);
        const t2 = buildGearInspTables(inspG2, g2, false);

        // Combine mean-tooth helix base gaps + misalignment and normalize min to 0 (matching buildAxialGapArray)
        const combinedHelixBase = new Float64Array(numSlices);
        let minHG = Infinity;
        for (let m = 0; m < numSlices; m++) {
            const u = numSlices === 1 ? 0 : ((m + 0.5) / numSlices - 0.5);
            const gVal = t1.helixBaseGap[m] + t2.helixBaseGap[m] + inspMisalignUm * u;
            combinedHelixBase[m] = gVal;
            if (gVal < minHG) minHG = gVal;
        }
        if (isFinite(minHG)) {
            for (let m = 0; m < numSlices; m++) combinedHelixBase[m] -= minHG;
        }

        const z1 = t1.z;
        const z2 = t2.z;
        const stepsPerMesh = Math.max(12, Math.min(120, Math.round(Number(insp.stepsPerMesh) || 32)));
        const maxTotalSteps = Math.max(stepsPerMesh * 2, Math.round(Number(insp.maxTotalSteps) || 500000));
        const fullHuntingMeshes = lcmInt(z1, z2);
        let numMeshes = fullHuntingMeshes;
        let truncated = false;
        if (fullHuntingMeshes * stepsPerMesh > maxTotalSteps) {
            numMeshes = Math.min(fullHuntingMeshes, Math.max(2 * Math.max(z1, z2), Math.floor(maxTotalSteps / stepsPerMesh)));
            truncated = true;
        }
        const totalSteps = numMeshes * stepsPerMesh;

        const maxShift = Math.abs(sliceShifts[sliceShifts.length - 1] || 0);
        const jMin = Math.floor((sMin - maxShift - p_bt) / p_bt) - 1;
        const jMax = Math.ceil((sMax + maxShift) / p_bt) + 1;

        return {
            success: true,
            meshId: input.meshId || 1,
            meshTitle: input.meshTitle || 'Mesh',
            gear1Label: input.gear1Label || 'Gear 1',
            gear2Label: input.gear2Label || 'Gear 2',
            geom, kPairTable, designProfTable, designAxialGaps,
            sMin, sMax, ds, nTable, numSlices, sliceShifts, sliceScale, Fn, bEff,
            userModParams, t1, t2, combinedHelixBase,
            z1, z2, stepsPerMesh, numMeshes, fullHuntingMeshes, truncated, totalSteps,
            jMin, jMax, replaceFma, inspMisalignUm, designMisalignUm,
            umToArcsec: (g1.db > 0) ? (1e-3 / (0.5 * g1.db)) * (180 / Math.PI) * 3600 : 0
        };
    }

    function finalizeInspectionTEResults(prep, loadedSteUm, unloadedTeUm, gear1Revs, kEffSum) {
        const { totalSteps, stepsPerMesh, numMeshes, z1, z2, truncated, umToArcsec,
            geom, kPairTable, designProfTable, designAxialGaps, sMin, sMax, ds, nTable,
            numSlices, sliceShifts, sliceScale, Fn, jMin, jMax } = prep;
        const p_bt = geom.p_bt;

        // 1-mesh moving average for long-wave (runout/pitch) separation
        const computeMovingAvg = (arr) => {
            const out = new Float64Array(totalSteps);
            const half = Math.floor(stepsPerMesh / 2);
            let sum = 0;
            const getAt = (idx) => {
                if (!truncated) return arr[((idx % totalSteps) + totalSteps) % totalSteps];
                return arr[Math.max(0, Math.min(totalSteps - 1, idx))];
            };
            for (let k = -half; k < -half + stepsPerMesh; k++) sum += getAt(k);
            for (let i = 0; i < totalSteps; i++) {
                out[i] = sum / stepsPerMesh;
                sum += getAt(i - half + stepsPerMesh) - getAt(i - half);
            }
            return out;
        };

        const loadedLongWaveUm = computeMovingAvg(loadedSteUm);
        const unloadedLongWaveUm = computeMovingAvg(unloadedTeUm);

        const summarizeSeries = (raw, lw) => {
            let mn = Infinity, mx = -Infinity, sum = 0;
            let lwMin = Infinity, lwMax = -Infinity;
            let maxMeshPP = 0;
            let worstMeshIdx = 0;
            for (let m = 0; m < numMeshes; m++) {
                let hfMin = Infinity, hfMax = -Infinity;
                const base = m * stepsPerMesh;
                for (let q = 0; q < stepsPerMesh; q++) {
                    const idx = base + q;
                    const v = raw[idx];
                    const l = lw[idx];
                    const hf = v - l;
                    if (v < mn) mn = v;
                    if (v > mx) mx = v;
                    sum += v;
                    if (l < lwMin) lwMin = l;
                    if (l > lwMax) lwMax = l;
                    if (hf < hfMin) hfMin = hf;
                    if (hf > hfMax) hfMax = hf;
                }
                const pp = hfMax - hfMin;
                if (pp > maxMeshPP) {
                    maxMeshPP = pp;
                    worstMeshIdx = m;
                }
            }
            return {
                min: mn,
                max: mx,
                mean: sum / totalSteps,
                totalPP: Math.max(0, mx - mn),
                toothToToothPP: Math.max(0, maxMeshPP),
                longWavePP: Math.max(0, lwMax - lwMin),
                worstMeshIdx
            };
        };

        const loadedSummary = summarizeSeries(loadedSteUm, loadedLongWaveUm);
        const unloadedSummary = summarizeSeries(unloadedTeUm, unloadedLongWaveUm);

        // Single-mesh average (as-inspected) vs Design (loaded & unloaded)
        const phaseFrac = new Array(stepsPerMesh);
        const inspLoadedAvgUm = new Float64Array(stepsPerMesh);
        const inspUnloadedAvgUm = new Float64Array(stepsPerMesh);
        const inspLoadedWorstUm = new Float64Array(stepsPerMesh);
        const inspUnloadedWorstUm = new Float64Array(stepsPerMesh);
        const designLoadedUm = new Float64Array(stepsPerMesh);
        const designUnloadedUm = new Float64Array(stepsPerMesh);

        for (let m = 0; m < numMeshes; m++) {
            const base = m * stepsPerMesh;
            for (let q = 0; q < stepsPerMesh; q++) {
                inspLoadedAvgUm[q] += loadedSteUm[base + q];
                inspUnloadedAvgUm[q] += unloadedTeUm[base + q];
            }
        }
        const worstLBase = (loadedSummary.worstMeshIdx || 0) * stepsPerMesh;
        const worstUBase = (unloadedSummary.worstMeshIdx || 0) * stepsPerMesh;
        for (let q = 0; q < stepsPerMesh; q++) {
            phaseFrac[q] = q / stepsPerMesh;
            inspLoadedAvgUm[q] /= numMeshes;
            inspUnloadedAvgUm[q] /= numMeshes;
            inspLoadedWorstUm[q] = (loadedSteUm[worstLBase + q] - loadedLongWaveUm[worstLBase + q]) + loadedSummary.mean;
            inspUnloadedWorstUm[q] = (unloadedTeUm[worstUBase + q] - unloadedLongWaveUm[worstUBase + q]) + unloadedSummary.mean;
        }

        const interpArr = (arr, s) => {
            if (s < sMin || s > sMax) return 0;
            const u = (s - sMin) / ds;
            const idx = Math.floor(u);
            if (idx >= nTable - 1) return arr[nTable - 1];
            if (idx < 0) return arr[0];
            const f = u - idx;
            return arr[idx] * (1 - f) + arr[idx + 1] * f;
        };

        let desLMin = Infinity, desLMax = -Infinity, desUMin = Infinity, desUMax = -Infinity;
        for (let q = 0; q < stepsPerMesh; q++) {
            const theta = (q / stepsPerMesh) * p_bt;
            const contacts = [];
            let minE = Infinity;
            for (let j = jMin; j <= jMax; j++) {
                const sCenter = theta + j * p_bt;
                for (let m = 0; m < numSlices; m++) {
                    const sm = sCenter + sliceShifts[m];
                    if (sm >= sMin && sm <= sMax) {
                        const kUnit = interpArr(kPairTable, sm);
                        if (kUnit > 0) {
                            const eUm = interpArr(designProfTable, sm) + designAxialGaps[m];
                            if (eUm < minE) minE = eUm;
                            contacts.push({ j, m, s: sm, k: kUnit * sliceScale, e: eUm, F: 0 });
                        }
                    }
                }
            }
            const sol = solvePhaseEquilibrium(contacts, Fn);
            designLoadedUm[q] = sol.delta;
            designUnloadedUm[q] = isFinite(minE) ? minE : 0;
            if (designLoadedUm[q] < desLMin) desLMin = designLoadedUm[q];
            if (designLoadedUm[q] > desLMax) desLMax = designLoadedUm[q];
            if (designUnloadedUm[q] < desUMin) desUMin = designUnloadedUm[q];
            if (designUnloadedUm[q] > desUMax) desUMax = designUnloadedUm[q];
        }

        // Targeted Order Spectrum (exact DFT at mesh harmonics, shaft orders, and sidebands)
        const dftAmpAtMeshOrder = (arr, meanVal, meshOrder) => {
            if (meshOrder <= 0) return 0;
            const wStep = (2 * Math.PI * meshOrder) / stepsPerMesh;
            let re = 0, im = 0;
            for (let i = 0; i < totalSteps; i++) {
                const v = arr[i] - meanVal;
                const ang = wStep * i;
                re += v * Math.cos(ang);
                im -= v * Math.sin(ang);
            }
            return (2 / totalSteps) * Math.hypot(re, im);
        };

        const orderSet = new Map();
        const addOrder = (ord, label) => {
            if (ord <= 1e-4 || ord > 6.1) return;
            const key = ord.toFixed(4);
            if (!orderSet.has(key)) orderSet.set(key, { meshOrder: ord, label });
        };
        // Shaft orders 1..4 of gear 1 and gear 2
        for (let k = 1; k <= 4; k++) {
            addOrder(k / z1, `${k}xS1`);
            addOrder(k / z2, `${k}xS2`);
        }
        // Mesh harmonics 1..6 and sidebands +/- 1..2x shaft1 and shaft2
        for (let h = 1; h <= 6; h++) {
            addOrder(h, `${h}xGMF`);
            for (let k = 1; k <= 2; k++) {
                addOrder(h - k / z1, `${h}GMF-${k}S1`);
                addOrder(h + k / z1, `${h}GMF+${k}S1`);
                addOrder(h - k / z2, `${h}GMF-${k}S2`);
                addOrder(h + k / z2, `${h}GMF+${k}S2`);
            }
        }

        const bins = [];
        const harmonicsLoaded = [];
        const harmonicsUnloaded = [];
        let maxSidebandLoaded = { label: '--', ampUm: 0 };
        let maxSidebandUnloaded = { label: '--', ampUm: 0 };

        for (const item of orderSet.values()) {
            const ampL = dftAmpAtMeshOrder(loadedSteUm, loadedSummary.mean, item.meshOrder);
            const ampU = dftAmpAtMeshOrder(unloadedTeUm, unloadedSummary.mean, item.meshOrder);
            bins.push({ meshOrder: item.meshOrder, label: item.label, loadedAmpUm: ampL, unloadedAmpUm: ampU });
            if (item.label.endsWith('xGMF')) {
                const hIdx = parseInt(item.label, 10);
                harmonicsLoaded.push({ h: hIdx, ampUm: ampL });
                harmonicsUnloaded.push({ h: hIdx, ampUm: ampU });
            } else if (item.label.includes('GMF')) {
                if (ampL > maxSidebandLoaded.ampUm) maxSidebandLoaded = { label: item.label, ampUm: ampL };
                if (ampU > maxSidebandUnloaded.ampUm) maxSidebandUnloaded = { label: item.label, ampUm: ampU };
            }
        }
        bins.sort((a, b) => a.meshOrder - b.meshOrder);
        harmonicsLoaded.sort((a, b) => a.h - b.h);
        harmonicsUnloaded.sort((a, b) => a.h - b.h);

        return {
            success: true,
            meshId: prep.meshId,
            meshTitle: prep.meshTitle,
            gear1Label: prep.gear1Label,
            gear2Label: prep.gear2Label,
            flank1: prep.t1.flank,
            flank2: prep.t2.flank,
            umToArcsec,
            replaceFma: prep.replaceFma,
            cycle: {
                z1, z2, stepsPerMesh, numMeshes,
                fullHuntingMeshes: prep.fullHuntingMeshes,
                truncated,
                gear1Revs,
                loadedSteUm,
                unloadedTeUm,
                loadedLongWaveUm,
                unloadedLongWaveUm
            },
            singleMesh: {
                phaseFrac,
                designLoadedUm,
                designUnloadedUm,
                inspLoadedAvgUm,
                inspUnloadedAvgUm,
                inspLoadedWorstUm,
                inspUnloadedWorstUm,
                worstLoadedMeshNum: (loadedSummary.worstMeshIdx || 0) + 1,
                worstUnloadedMeshNum: (unloadedSummary.worstMeshIdx || 0) + 1
            },
            summary: {
                designLoadedPP: Math.max(0, desLMax - desLMin),
                designUnloadedPP: Math.max(0, desUMax - desUMin),
                loaded: loadedSummary,
                unloaded: unloadedSummary,
                kEffMean: kEffSum / totalSteps,
                harmonicsLoaded,
                harmonicsUnloaded,
                maxSidebandLoaded,
                maxSidebandUnloaded
            },
            spectrum: {
                maxMeshOrder: 5,
                bins
            }
        };
    }

    function stepInspectionChunk(prep, state, startStep, endStep) {
        const { geom, kPairTable, designProfTable, sMin, sMax, ds, nTable,
            numSlices, sliceShifts, sliceScale, Fn, bEff,
            t1, t2, combinedHelixBase, z1, z2, stepsPerMesh, jMin, jMax } = prep;
        const p_bt = geom.p_bt;
        const invDs = 1 / ds;

        for (let step = startStep; step < endStep; step++) {
            const p = Math.floor(step / stepsPerMesh);
            const q = step - p * stepsPerMesh;
            const theta = (q / stepsPerMesh) * p_bt;
            state.gear1Revs[step] = step / (stepsPerMesh * z1);

            const contacts = [];
            let minE = Infinity;

            for (let j = jMin; j <= jMax; j++) {
                const sCenter = theta + j * p_bt;
                const i1 = ((p - j) % z1 + z1) % z1;
                const i2 = ((p - j) % z2 + z2) % z2;
                const pitchTot = t1.pitchLoa[i1] + t2.pitchLoa[i2];
                const df1 = t1.dfHalphaRem[i1];
                const df2 = t2.dfHalphaRem[i2];
                const db1 = t1.dfHbeta[i1];
                const db2 = t2.dfHbeta[i2];
                const e1 = t1.e_ecc;
                const e2 = t2.e_ecc;
                const sPhi1 = t1.sinPhiEcc[i1], cPhi1 = t1.cosPhiEcc[i1];
                const sPhi2 = t2.sinPhiEcc[i2], cPhi2 = t2.cosPhiEcc[i2];

                for (let m = 0; m < numSlices; m++) {
                    const sm = sCenter + sliceShifts[m];
                    if (sm >= sMin && sm <= sMax) {
                        const u = (sm - sMin) * invDs;
                        let idx = Math.floor(u);
                        let f = u - idx;
                        if (idx >= nTable - 1) { idx = nTable - 2; f = 1; }
                        else if (idx < 0) { idx = 0; f = 0; }
                        const f1 = 1 - f;

                        const kUnit = kPairTable[idx] * f1 + kPairTable[idx + 1] * f;
                        if (kUnit > 0) {
                            const eDes = designProfTable[idx] * f1 + designProfTable[idx + 1] * f;
                            const p1 = (t1.profBase[idx] * f1 + t1.profBase[idx + 1] * f) +
                                df1 * (t1.profU[idx] * f1 + t1.profU[idx + 1] * f);
                            const p2 = (t2.profBase[idx] * f1 + t2.profBase[idx + 1] * f) +
                                df2 * (t2.profU[idx] * f1 + t2.profU[idx + 1] * f);

                            let eccTot = 0;
                            if (e1 > 0) {
                                const cXi1 = t1.cosXi[idx] * f1 + t1.cosXi[idx + 1] * f;
                                const sXi1 = t1.sinXi[idx] * f1 + t1.sinXi[idx + 1] * f;
                                eccTot += -e1 * (sPhi1 * cXi1 - cPhi1 * sXi1);
                            }
                            if (e2 > 0) {
                                const cXi2 = t2.cosXi[idx] * f1 + t2.cosXi[idx + 1] * f;
                                const sXi2 = t2.sinXi[idx] * f1 + t2.sinXi[idx + 1] * f;
                                eccTot += -e2 * (sPhi2 * cXi2 - cPhi2 * sXi2);
                            }

                            const helixGap = combinedHelixBase[m] + db1 * t1.helixU[m] + db2 * t2.helixU[m];
                            const eUm = eDes + helixGap - (p1 + p2 + pitchTot + eccTot);
                            if (eUm < minE) minE = eUm;
                            contacts.push({ j, m, s: sm, k: kUnit * sliceScale, e: eUm, F: 0 });
                        }
                    }
                }
            }

            const sol = solvePhaseEquilibrium(contacts, Fn);
            state.loadedSteUm[step] = sol.delta;
            state.unloadedTeUm[step] = isFinite(minE) ? minE : 0;
            if (sol.delta > 1e-12 && bEff > 0) {
                state.kEffSum += Fn / (sol.delta * bEff);
            }
        }
    }

    function runInspectionTEAnalysis(input) {
        const prep = prepareInspectionTEMesh(input);
        if (!prep.success) return prep;
        const state = {
            loadedSteUm: new Float64Array(prep.totalSteps),
            unloadedTeUm: new Float64Array(prep.totalSteps),
            gear1Revs: new Float64Array(prep.totalSteps),
            kEffSum: 0
        };
        stepInspectionChunk(prep, state, 0, prep.totalSteps);
        return finalizeInspectionTEResults(prep, state.loadedSteUm, state.unloadedTeUm, state.gear1Revs, state.kEffSum);
    }

    function runInspectionTEAnalysisAsync(input, onProgress, cancelToken) {
        return new Promise((resolve) => {
            const prep = prepareInspectionTEMesh(input);
            if (!prep.success) {
                resolve(prep);
                return;
            }
            const state = {
                loadedSteUm: new Float64Array(prep.totalSteps),
                unloadedTeUm: new Float64Array(prep.totalSteps),
                gear1Revs: new Float64Array(prep.totalSteps),
                kEffSum: 0
            };
            const chunkSize = Math.max(200, Math.round(Number(input.inspection?.chunkSteps) || 1200));
            let cursor = 0;

            const tick = () => {
                if (cancelToken && cancelToken.cancelled) {
                    resolve({ success: false, cancelled: true, error: 'TE analysis cancelled.' });
                    return;
                }
                const end = Math.min(prep.totalSteps, cursor + chunkSize);
                stepInspectionChunk(prep, state, cursor, end);
                cursor = end;
                if (typeof onProgress === 'function') {
                    onProgress(cursor / prep.totalSteps, cursor, prep.totalSteps);
                }
                if (cursor < prep.totalSteps) {
                    setTimeout(tick, 0);
                } else {
                    resolve(finalizeInspectionTEResults(prep, state.loadedSteUm, state.unloadedTeUm, state.gear1Revs, state.kEffSum));
                }
            };
            setTimeout(tick, 0);
        });
    }

    /**
     * Async wrapper around runSystemModificationsAnalysis that yields to the UI
     * before executing so status/progress banners paint smoothly without freezing.
     */
    function runSystemModificationsAnalysisAsync(sysInput, onProgress) {
        return new Promise((resolve) => {
            if (onProgress) onProgress(0.15, 'Running coupled LTCA, DTE & optimal relief solver...');
            setTimeout(() => {
                try {
                    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                    const res = runSystemModificationsAnalysis(sysInput);
                    const dt = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
                    if (res && res.success) res.solveMs = dt;
                    if (onProgress) onProgress(1.0, `Done (${dt.toFixed(0)} ms)`);
                    resolve(res);
                } catch (err) {
                    resolve({ success: false, error: err && err.message ? err.message : String(err) });
                }
            }, 16);
        });
    }

    const api = {
        MOD_TYPE_LABELS,
        HELIX_TYPE_LABELS,
        OPT_OBJECTIVE_LABELS,
        calcAWeighting,
        computeSteHarmonics,
        getMaterialElasticProperties,
        calcIsoProfileFormToleranceUm,
        computeSingleToothComplianceAtRadius,
        runModificationsAnalysis,
        runSystemModificationsAnalysis,
        runSystemModificationsAnalysisAsync,
        buildModificationsPlotsHTML,
        runInspectionTEAnalysis,
        runInspectionTEAnalysisAsync
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (globalScope) {
        globalScope.MOD_TYPE_LABELS = MOD_TYPE_LABELS;
        globalScope.OPT_OBJECTIVE_LABELS = OPT_OBJECTIVE_LABELS;
        globalScope.calcAWeighting = calcAWeighting;
        globalScope.computeSteHarmonics = computeSteHarmonics;
        globalScope.getMaterialElasticProperties = getMaterialElasticProperties;
        globalScope.calcIsoProfileFormToleranceUm = calcIsoProfileFormToleranceUm;
        globalScope.computeSingleToothComplianceAtRadius = computeSingleToothComplianceAtRadius;
        globalScope.runModificationsAnalysis = runModificationsAnalysis;
        globalScope.runSystemModificationsAnalysis = runSystemModificationsAnalysis;
        globalScope.runSystemModificationsAnalysisAsync = runSystemModificationsAnalysisAsync;
        globalScope.buildModificationsPlotsHTML = buildModificationsPlotsHTML;
        globalScope.runInspectionTEAnalysis = runInspectionTEAnalysis;
        globalScope.runInspectionTEAnalysisAsync = runInspectionTEAnalysisAsync;
    }
})(typeof window !== 'undefined' ? window : globalThis);
