/**
 * ISO-6336-20.js — Scuffing Load Capacity of Cylindrical Gears:
 * Flash Temperature Method (ISO/TS 6336-20:2022)
 */
(function (root) {
    'use strict';

    function getLubeLib() {
        return root.ISO6336Lube || (typeof require === 'function' ? require('./ISO-6336-lube.js') : null);
    }

    /**
     * Load sharing factor X_Gamma(Gamma_y) per ISO/TS 6336-20:2022 Clause 9 (Formulae 38–71).
     * modMode: 'unmodified' | 'both' | 'wheel_addendum' | 'pinion_addendum'
     */
    function evalXGammaSpur(gY, gA, gB, gD, gE, epsAlpha, A_qual, modMode) {
        const gAB = 0.5 * (gA + gB);
        const gDE = 0.5 * (gD + gE);
        const base = (A_qual - 3) / 12; // 1/3 for Q <= 7

        // HCR spur (epsAlpha >= 2.0): no single-pair contact zone (gD <= gB)
        if (epsAlpha >= 2.0 || gB >= gD) {
            const plateau = Math.min(1.0, 1.0 / Math.max(1.0, epsAlpha - 0.5));
            const frac = (gY - gA) / Math.max(1e-9, gE - gA);
            if (modMode === 'both') {
                if (frac < 0.2) return plateau * (frac / 0.2);
                if (frac > 0.8) return plateau * ((1 - frac) / 0.2);
                return plateau;
            }
            return plateau;
        }

        const rA = (gY - gA) / Math.max(1e-9, gB - gA);
        const rE = (gE - gY) / Math.max(1e-9, gE - gD);

        if (modMode === 'both') {
            if (gY < gB) return Math.max(0, rA);
            if (gY > gD) return Math.max(0, rE);
            return 1.0;
        }
        if (modMode === 'wheel_addendum') {
            if (gY <= gAB) return Math.max(0, rA);
            if (gY < gB) return (1 / 3) + (1 / 3) * rA;
            if (gY < gD) return 1.0;
            if (gY <= gDE) return Math.max(0, rE);
            return (1 / 3) + (1 / 3) * rE;
        }
        if (modMode === 'pinion_addendum') {
            if (gY < gAB) return (1 / 3) + (1 / 3) * rA;
            if (gY < gB) return Math.max(0, rA);
            if (gY <= gD) return 1.0;
            if (gY <= gDE) return (1 / 3) + (1 / 3) * rE;
            return Math.max(0, rE);
        }
        // Unmodified (Clause 9.2, Formulae 38–40)
        if (gY < gB) return base + (1 / 3) * rA;
        if (gY > gD) return base + (1 / 3) * rE;
        return 1.0;
    }

    function evalXBut(gY, gA, gE, betaBRad, epsBeta, modStart, modEnd) {
        const dGu = 0.2 * Math.sin(betaBRad);
        if (dGu <= 1e-9) return 1.0;
        const xButEdge = Math.min(1.3, 1.0 + 0.3 * epsBeta);
        const gAU = gA + dGu;
        const gEU = gE - dGu;
        if (!modStart && gY < gAU) {
            return xButEdge - (xButEdge - 1.0) * ((gY - gA) / dGu);
        }
        if (!modEnd && gY > gEU) {
            return 1.0 + (xButEdge - 1.0) * ((gY - gEU) / dGu);
        }
        return 1.0;
    }

    function evalXGammaHelicalHigh(gY, gA, gB, gD, gE, epsAlpha, betaBRad, epsBeta, modMode) {
        const gAB = 0.5 * (gA + gB);
        const gDE = 0.5 * (gD + gE);
        const modStart = (modMode === 'both' || modMode === 'wheel_addendum');
        const modEnd = (modMode === 'both' || modMode === 'pinion_addendum');

        if (modMode === 'unmodified') {
            const xb = evalXBut(gY, gA, gE, betaBRad, epsBeta, false, false);
            return (1.0 / epsAlpha) * xb;
        }
        if (modMode === 'both') {
            const cHel = (1.0 / epsAlpha) + (epsAlpha - 1.0) / (epsAlpha * (epsAlpha + 1.0));
            if (gY < gAB) return cHel * Math.max(0, (gY - gA) / Math.max(1e-9, gAB - gA));
            if (gY > gDE) return cHel * Math.max(0, (gE - gY) / Math.max(1e-9, gE - gDE));
            return cHel;
        }
        const cHel1 = (1.0 / epsAlpha) + (epsAlpha - 1.0) / (2.0 * epsAlpha * (epsAlpha + 1.0));
        if (modMode === 'wheel_addendum') {
            if (gY < gAB) return cHel1 * Math.max(0, (gY - gA) / Math.max(1e-9, gAB - gA));
            if (gY > gDE) return cHel1 * evalXBut(gY, gA, gE, betaBRad, epsBeta, true, false);
            return cHel1;
        }
        // pinion_addendum
        if (gY < gAB) return cHel1 * evalXBut(gY, gA, gE, betaBRad, epsBeta, false, true);
        if (gY > gDE) return cHel1 * Math.max(0, (gE - gY) / Math.max(1e-9, gE - gDE));
        return cHel1;
    }

    function evalXGamma(gY, gA, gB, gD, gE, epsAlpha, epsBeta, betaBRad, A_qual, modMode) {
        const isHelical = betaBRad > 1e-6;
        if (!isHelical) {
            return evalXGammaSpur(gY, gA, gB, gD, gE, epsAlpha, A_qual, modMode);
        }
        const modStart = (modMode === 'both' || modMode === 'wheel_addendum');
        const modEnd = (modMode === 'both' || modMode === 'pinion_addendum');

        const evalLow = () => evalXGammaSpur(gY, gA, gB, gD, gE, epsAlpha, A_qual, modMode) *
            evalXBut(gY, gA, gE, betaBRad, Math.min(epsBeta, 0.8), modStart, modEnd);
        const evalHigh = () => evalXGammaHelicalHigh(gY, gA, gB, gD, gE, epsAlpha, betaBRad, Math.max(epsBeta, 1.2), modMode);

        if (epsBeta <= 0.8) return evalLow();
        if (epsBeta >= 1.2) return evalHigh();
        return evalLow() * ((1.2 - epsBeta) / 0.4) + evalHigh() * ((epsBeta - 0.8) / 0.4);
    }

    /**
     * Main ISO/TS 6336-20:2022 Flash Temperature Scuffing Calculation.
     */
    function calculateScuffingFlashTemp(params = {}) {
        const L = getLubeLib();
        const z1 = Math.abs(Number(params.z1) || 0);
        const z2 = Math.abs(Number(params.z2) || 0);
        const isInternal = Boolean(params.isInternal || Number(params.z2) < 0);
        const mn = Number(params.mn) || 0;
        const alphaN = Number(params.alpha_n) || 20;
        const alphaT = Number(params.alpha_t) || alphaN;
        const alphaWt = Number(params.alpha_wt) || alphaT;
        const beta = Math.abs(Number(params.beta) || 0);
        const aw = Math.abs(Number(params.aw) || 0);
        const b = Number(params.b) || 0;
        const d1 = Math.abs(Number(params.d1) || 0);
        const d2 = Math.abs(Number(params.d2) || 0);
        const da1 = Math.abs(Number(params.da1) || 0);
        const da2 = Math.abs(Number(params.da2) || 0);
        const db1 = Math.abs(Number(params.db1) || (d1 * Math.cos(alphaT * Math.PI / 180)));
        const db2 = Math.abs(Number(params.db2) || (d2 * Math.cos(alphaT * Math.PI / 180)));
        const epsAlpha = Number(params.eps_alpha) || 1.4;
        const epsBeta = Math.max(0, Number(params.eps_beta) || 0);
        const Ft = Math.abs(Number(params.Ft) || 0);
        const vt = Math.abs(Number(params.v) || 0);

        if (z1 <= 0 || z2 <= 0 || mn <= 0 || aw <= 0 || b <= 0 || Ft <= 0 || vt <= 0) {
            return { success: false, error: 'Invalid geometry, load, or velocity for ISO 6336-20.' };
        }

        const u = z2 / z1;
        const alphaNRad = alphaN * Math.PI / 180;
        const alphaTRad = alphaT * Math.PI / 180;
        const alphaWtRad = alphaWt * Math.PI / 180;
        const betaRad = beta * Math.PI / 180;
        const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));
        const cosBetaB = Math.cos(betaBRad);
        const tanAlphaWt = Math.tan(alphaWtRad);

        const KA = Math.max(1.0, Number(params.KA) || 1.0);
        const Kv = Math.max(1.0, Number(params.Kv) || 1.0);
        const KBbeta = Math.max(1.0, Number(params.KHbeta) || 1.0);
        const KBalpha = Math.max(1.0, Number(params.KHalpha) || 1.0);
        const numPlanets = Math.max(1, Number(params.numPlanets) || 1);
        const Kmp = (params.isPlanetary && numPlanets >= 3) ? (1 + 0.25 * Math.sqrt(numPlanets - 3)) : 1.0;
        const Xmp = (1 + numPlanets) / 2;

        // Formula (11): Specific tangential load w_Bt (N/mm)
        const wBt = KA * Kv * KBbeta * KBalpha * Kmp * (Ft / b);

        // Lubricant properties
        const lubeType = params.lubeType || 'mineral';
        const lubeMethod = params.lubeMethod || 'splash';
        const nu40 = Number(params.v40) || 220;
        const nu100 = (Number(params.v100) > 0) ? Number(params.v100) : (L ? L.getTypicalNu100(lubeType, nu40) : 19.0);
        const rho15 = (Number(params.rho15) > 0) ? Number(params.rho15) : (L ? L.getTypicalRho15(lubeType, nu40) : 895);
        const thetaOil = isFinite(Number(params.oilTemp)) ? Number(params.oilTemp) : 70;
        const etaOil_mPaS = L ? (L.calcDynamicViscosityPaS(thetaOil, nu40, nu100, rho15) * 1000) : 25.0;
        const CL = L ? L.getLubricantXL(lubeType) : 1.0;
        const XL = CL * Math.pow(Math.max(0.5, etaOil_mPaS), -0.05); // Formula (25)
        const XS = L ? L.getLubricationXS(lubeMethod) : 1.0;

        // Roughness factor X_R (Formula 26)
        const Ra1 = (Number(params.Ra1) > 0) ? Number(params.Ra1) : 0.8;
        const Ra2 = (Number(params.Ra2) > 0) ? Number(params.Ra2) : 0.8;
        const Ra = 0.5 * (Ra1 + Ra2);
        const XR = Math.pow(Ra, 0.25);

        // Mean coefficient of friction mu_m (Clause 6.4, Formulae 23–24)
        const vtCapped = Math.min(50, Math.max(0.1, vt));
        const vgSigmaC = 2 * vtCapped * Math.sin(alphaWtRad);
        const rhoRelC = isInternal
            ? (u / Math.pow(Math.max(0.1, u - 1), 2)) * aw * Math.sin(alphaWtRad)
            : (u / Math.pow(1 + u, 2)) * aw * Math.sin(alphaWtRad);
        const mu_m = 0.060 * Math.pow(wBt / Math.max(1e-6, vgSigmaC * rhoRelC), 0.2) * XL * XR;

        // Coordinates along path of contact Gamma_A .. Gamma_E (Clause 7, Formulae 27–33)
        const tanAlphaA1 = Math.sqrt(Math.max(0, Math.pow(da1 / db1, 2) - 1));
        const tanAlphaA2 = Math.sqrt(Math.max(0, Math.pow(da2 / db2, 2) - 1));
        const gE = (tanAlphaA1 / tanAlphaWt) - 1;
        const gA = isInternal
            ? -u * (1 - (tanAlphaA2 / tanAlphaWt))
            : -u * ((tanAlphaA2 / tanAlphaWt) - 1);
        const stepPitch = (2 * Math.PI) / (z1 * tanAlphaWt);
        const gB = gE - stepPitch;
        const gD = gA + stepPitch;

        if (!(gE > gA)) {
            return { success: false, error: 'Invalid active path of contact (Gamma_E <= Gamma_A).' };
        }

        // Angle factor X_alpha_beta (Annex A.3, Formula A.8)
        const Xab = 1.22 * Math.pow(Math.sin(alphaWtRad), 0.25) * Math.pow(Math.cos(alphaWtRad), -0.5) * Math.pow(cosBetaB, 0.5);

        // Thermo-elastic factor X_M (Annex A.4, default steel = 50.0)
        const E1 = Number(params.E1) || 206000;
        const E2 = Number(params.E2) || 206000;
        const nu1 = Number(params.nu1) || 0.3;
        const nu2 = Number(params.nu2) || 0.3;
        const Er = 2 / ((1 - nu1 * nu1) / E1 + (1 - nu2 * nu2) / E2);
        const BM = Number(params.BM) || 13.784; // N/(mm·s^0.5·K) steel default
        const XM = (Math.sqrt(1000) * Math.pow(Er, 0.25)) / BM; // ~50.0 for steel

        // Approach factor X_J (Clause 8, Formulae 34–37)
        const cGamma = Number(params.c_gamma) || 20.0;
        const Ceff = (KA * Kmp * Ft) / (b * Math.cos(alphaTRad) * cGamma);
        const Ca1 = Math.max(0, Number(params.Ca1) || 0);
        const Ca2 = Math.max(0, Number(params.Ca2) || 0);
        const pinionDrives = params.pinionDrives !== false;

        const evalXJ = (gY) => {
            const span = Math.max(1e-9, gE - gA);
            if (pinionDrives) {
                if (gY >= 0) return 1.0;
                return Math.max(1.0, 1 + ((Ceff - Ca2) / 50) * Math.pow(-gY / span, 3));
            } else {
                if (gY <= 0) return 1.0;
                return Math.max(1.0, 1 + ((Ceff - Ca1) / 50) * Math.pow(gY / span, 3));
            }
        };

        const evalXG = (gY) => {
            const p1 = Math.max(1e-6, 1 + gY);
            if (isInternal) {
                const p2 = Math.max(1e-6, 1 + gY / u);
                const den = Math.pow(p1, 0.25) * Math.pow(Math.max(1e-6, u + gY), 0.25);
                return 0.51 * Xab * Math.sqrt(Math.max(1e-6, u - 1)) * Math.abs(Math.sqrt(p1) - Math.sqrt(p2)) / den;
            }
            const p2 = Math.max(1e-6, 1 - gY / u);
            const den = Math.pow(p1, 0.25) * Math.pow(Math.max(1e-6, u - gY), 0.25);
            return 0.51 * Xab * Math.sqrt(u + 1) * Math.abs(Math.sqrt(p1) - Math.sqrt(p2)) / den;
        };

        const A_qual = Math.max(7, Number(params.toleranceClass) || 7);
        const modMode = params.modMode || 'unmodified';

        // Build discretization grid including critical points & discontinuity sides
        const eps = 1e-6 * (gE - gA);
        const crit = [gA, 0, gE];
        if (gB > gA && gB < gE) crit.push(gB - eps, gB + eps, 0.5 * (gA + gB));
        if (gD > gA && gD < gE) crit.push(gD - eps, gD + eps, 0.5 * (gD + gE));
        const dGu = 0.2 * Math.sin(betaBRad);
        if (dGu > 1e-6) {
            if (gA + dGu < gE) crit.push(gA + dGu);
            if (gE - dGu > gA) crit.push(gE - dGu);
        }
        const N = 80;
        const pts = [];
        for (let k = 0; k <= N; k++) pts.push(gA + (k / N) * (gE - gA));
        crit.forEach(c => { if (c >= gA && c <= gE) pts.push(c); });
        pts.sort((x, y) => x - y);

        // Deduplicate closely spaced points (keep discontinuity pairs)
        const grid = [];
        for (let k = 0; k < pts.length; k++) {
            if (grid.length === 0 || pts[k] - grid[grid.length - 1] > eps * 0.2) {
                grid.push(pts[k]);
            }
        }

        const velTerm = Math.pow(vt, 0.5) * Math.pow(aw, -0.25);
        let thetaFlMax = 0;
        let gammaAtMax = gA;
        const flVals = grid.map(gY => {
            const xG = evalXG(gY);
            const xJ = evalXJ(gY);
            const xGam = evalXGamma(gY, gA, gB, gD, gE, epsAlpha, epsBeta, betaBRad, A_qual, modMode);
            const fl = (xGam > 0) ? (mu_m * XM * xJ * xG * Math.pow(xGam * wBt, 0.75) * velTerm) : 0;
            if (fl > thetaFlMax) {
                thetaFlMax = fl;
                gammaAtMax = gY;
            }
            return fl;
        });

        // Trapezoidal integration for average flash temp Theta_flm (Formula 22)
        let integral = 0;
        for (let k = 0; k < grid.length - 1; k++) {
            integral += 0.5 * (flVals[k] + flVals[k + 1]) * (grid[k + 1] - grid[k]);
        }
        const thetaFlm = integral / (gE - gA);

        // Bulk temperature Theta_M (Formula 20) & Max contact temperature Theta_Bmax (Formula 2)
        const thetaM = thetaOil + 0.47 * XS * Xmp * thetaFlm;
        const thetaBmax = thetaM + thetaFlMax;

        // Scuffing temperature Theta_S from FZG A/8.3/90 load stage (Clause 10.4, Formula 77)
        const fzgStage = Math.max(1, Number(params.fzgStage) || 12);
        const XW = Number(params.XW) || 1.0;
        const thetaS = 80 + (0.85 + 1.4 * XW) * XL * fzgStage * fzgStage;

        // Safety factor S_B (Clause 10.5, Formula 78)
        const denom = Math.max(1e-3, thetaBmax - thetaOil);
        const SB = (thetaS - thetaOil) / denom;

        return {
            success: true,
            SB,
            thetaM,
            thetaFlMax,
            thetaFlm,
            thetaBmax,
            thetaS,
            tempMargin: thetaS - thetaBmax,
            mu_m,
            wBt,
            XL,
            XR,
            XS,
            XM,
            XW,
            gammaAtMax,
            bulkTempWarn: thetaM > 150,
            isHCRSpurNote: (!beta && epsAlpha >= 2.0)
        };
    }

    const api = { calculateScuffingFlashTemp };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    root.ISO6336_20 = api;
    root.calculateScuffingFlashTemp = calculateScuffingFlashTemp;
})(typeof window !== 'undefined' ? window : globalThis);
