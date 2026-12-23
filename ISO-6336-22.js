/**
 * ISO-6336-22.js — Micropitting Load Capacity of Cylindrical Gears:
 * Method B (ISO/TS 6336-22:2018), validated against ISO/TR 6336-31:2018.
 */
(function (root) {
    'use strict';

    function getLubeLib() {
        return root.ISO6336Lube || (typeof require === 'function' ? require('./ISO-6336-lube.js') : null);
    }

    // ISO/TS 6336-22 Annex B Guideline Power-Law Equations: lambda_GFP = c * (nu40 ^ p)
    const ANNEX_B_CURVES = {
        'MP-L': {
            60:  { c: 0.0279, p: 0.6303 },
            90:  { c: 0.0215, p: 0.5393 },
            120: { c: 0.0174, p: 0.4695 }
        },
        'MP-Q': {
            60:  { c: 0.0185, p: 0.5747 },
            90:  { c: 0.0149, p: 0.4929 },
            120: { c: 0.0123, p: 0.4348 }
        },
        'MP-E': {
            60:  { c: 0.0138, p: 0.5413 },
            90:  { c: 0.0113, p: 0.4694 },
            120: { c: 0.0093, p: 0.4199 }
        }
    };

    // FZG-FVA 54/7 C-GF Reference Test Table (ISO 6336-31 Table 8): T1Ref (Nm) & pH,A,ARef (MPa)
    const FZG_CGF_SKS_TABLE = {
        5:  { T1: 70.0,  pH_A: 764 },
        6:  { T1: 98.9,  pH_A: 906 },
        7:  { T1: 132.5, pH_A: 1048 },
        8:  { T1: 171.6, pH_A: 1191 },
        9:  { T1: 215.6, pH_A: 1333 },
        10: { T1: 265.1, pH_A: 1476 }
    };

    function calcKBgamma(epsGamma) {
        if (epsGamma <= 2.0) return 1.0;
        if (epsGamma >= 3.5) return 1.3;
        return 1.0 + 0.2 * Math.sqrt((epsGamma - 2.0) * (5.0 - epsGamma));
    }

    function evalXYSpur(gY, gB, gD, gAlpha, modMode) {
        if (gB >= gD) {
            return 1.0 / Math.max(1.0, gAlpha / Math.max(1e-6, gD));
        }
        if (modMode === 'both') {
            if (gY < gB) return Math.max(0, gY / Math.max(1e-9, gB));
            if (gY > gD) return Math.max(0, (gAlpha - gY) / Math.max(1e-9, gAlpha - gD));
            return 1.0;
        }
        if (modMode === 'wheel_addendum') {
            if (gY < gB) return Math.max(0, gY / Math.max(1e-9, gB));
            if (gY > gD) return (1 / 3) + (1 / 3) * ((gAlpha - gY) / Math.max(1e-9, gAlpha - gD));
            return 1.0;
        }
        if (modMode === 'pinion_addendum') {
            if (gY < gB) return (1 / 3) + (1 / 3) * (gY / Math.max(1e-9, gB));
            if (gY > gD) return Math.max(0, (gAlpha - gY) / Math.max(1e-9, gAlpha - gD));
            return 1.0;
        }
        // Unmodified (Clause 11.2, Formulae 44–46)
        if (gY < gB) return (1 / 3) + (1 / 3) * (gY / Math.max(1e-9, gB));
        if (gY > gD) return (1 / 3) + (1 / 3) * ((gAlpha - gY) / Math.max(1e-9, gAlpha - gD));
        return 1.0;
    }

    function evalXBut(gY, gAlpha, betaBRad, pinionDrives, modStart, modEnd) {
        const gAU = 0.2 * Math.sin(betaBRad);
        if (gAU <= 1e-9) return 1.0;
        const gEU = gAlpha - gAU;
        const xbA = pinionDrives ? 1.3 : 1.2;
        const xbE = pinionDrives ? 1.2 : 1.3;
        if (!modStart && gY < gAU) {
            return xbA - (xbA - 1.0) * (gY / gAU);
        }
        if (!modEnd && gY > gEU) {
            return 1.0 + (xbE - 1.0) * ((gY - gEU) / gAU);
        }
        return 1.0;
    }

    function evalXYHelicalHigh(gY, gAB, gDE, gAlpha, epsAlpha, betaBRad, pinionDrives, modMode) {
        const modStart = (modMode === 'both' || modMode === 'wheel_addendum');
        const modEnd = (modMode === 'both' || modMode === 'pinion_addendum');
        if (modMode === 'unmodified') {
            return (1.0 / epsAlpha) * evalXBut(gY, gAlpha, betaBRad, pinionDrives, false, false);
        }
        // Corrected '+' per ISO 6336-22 Figures 13–15 (published PDF typo in Formulae 70, 73, 74, 76)
        if (modMode === 'both') {
            const xPlat = (1.0 / epsAlpha) + (epsAlpha - 1.0) / (epsAlpha * (epsAlpha + 1.0));
            if (gY < gAB) return xPlat * Math.max(0, gY / Math.max(1e-9, gAB));
            if (gY > gDE) return xPlat * Math.max(0, (gAlpha - gY) / Math.max(1e-9, gAlpha - gDE));
            return xPlat;
        }
        const xPlat1 = (1.0 / epsAlpha) + (epsAlpha - 1.0) / (2.0 * epsAlpha * (epsAlpha + 1.0));
        if (modMode === 'wheel_addendum') {
            if (gY < gAB) return xPlat1 * Math.max(0, gY / Math.max(1e-9, gAB));
            if (gY > gDE) return xPlat1 * evalXBut(gY, gAlpha, betaBRad, pinionDrives, true, false);
            return xPlat1;
        }
        if (gY < gAB) return xPlat1 * evalXBut(gY, gAlpha, betaBRad, pinionDrives, false, true);
        if (gY > gDE) return xPlat1 * Math.max(0, (gAlpha - gY) / Math.max(1e-9, gAlpha - gDE));
        return xPlat1;
    }

    function evalXY(gY, gAB, gB, gD, gDE, gAlpha, epsAlpha, epsBeta, betaBRad, pinionDrives, modMode) {
        if (betaBRad <= 1e-6) {
            return evalXYSpur(gY, gB, gD, gAlpha, modMode);
        }
        const modStart = (modMode === 'both' || modMode === 'wheel_addendum');
        const modEnd = (modMode === 'both' || modMode === 'pinion_addendum');
        const evalLow = () => evalXYSpur(gY, gB, gD, gAlpha, modMode) *
            evalXBut(gY, gAlpha, betaBRad, pinionDrives, modStart, modEnd);
        const evalHigh = () => evalXYHelicalHigh(gY, gAB, gDE, gAlpha, epsAlpha, betaBRad, pinionDrives, modMode);
        if (epsBeta <= 0.8) return evalLow();
        if (epsBeta >= 1.2) return evalHigh();
        return evalLow() * ((1.2 - epsBeta) / 0.4) + evalHigh() * ((epsBeta - 0.8) / 0.4);
    }

    /**
     * Permissible specific film thickness lambda_GFP from Annex B guideline curves (MP-L, MP-Q, MP-E).
     */
    function calcLambdaGFP_AnnexB(grade, nu40, thetaOil) {
        const g = ANNEX_B_CURVES[grade] || ANNEX_B_CURVES['MP-Q'];
        const x = Math.max(32, Math.min(460, Number(nu40) || 220));
        const t = Math.max(60, Math.min(120, Number(thetaOil) || 70));
        const valAt = (tempKey) => g[tempKey].c * Math.pow(x, g[tempKey].p);
        if (t <= 90) {
            const v60 = valAt(60), v90 = valAt(90);
            return v60 + ((t - 60) / 30) * (v90 - v60);
        }
        const v90 = valAt(90), v120 = valAt(120);
        return v90 + ((t - 90) / 30) * (v120 - v90);
    }

    /**
     * Permissible specific film thickness lambda_GFP from FZG-FVA 54/7 C-GF reference test (SKS 5–10),
     * evaluated at point A per ISO/TS 6336-22 Annex A & ISO/TR 6336-31 Section 5.2.5.
     */
    function calcLambdaGFP_FZG_SKS(sksStage, lubeParams, WW = 1.0) {
        const L = getLubeLib();
        const stage = Math.max(5, Math.min(10, Math.round(Number(sksStage) || 8)));
        const ref = FZG_CGF_SKS_TABLE[stage];
        if (!ref || !L) return 0.20;

        // Fixed FZG C-GF gear geometry (ISO 6336-31 Section 5.2.5)
        const z1 = 16, z2 = 24, u = 1.5, mn = 4.5, b = 14, a = 91.5;
        const alphaNRad = 20 * Math.PI / 180;
        const d1 = z1 * mn, d2 = z2 * mn;
        const db1 = d1 * Math.cos(alphaNRad), db2 = d2 * Math.cos(alphaNRad);
        const da1 = 82.45, da2 = 118.35;
        const alphaWtRad = Math.acos(((d1 + d2) / (2 * a)) * Math.cos(alphaNRad));
        const dw1 = db1 / Math.cos(alphaWtRad), dw2 = db2 / Math.cos(alphaWtRad);
        const pet = Math.PI * mn * Math.cos(alphaNRad);
        const gA1 = 0.5 * Math.sqrt(da1 * da1 - db1 * db1);
        const gA2 = 0.5 * Math.sqrt(da2 * da2 - db2 * db2);
        const gAlpha = gA1 + gA2 - a * Math.sin(alphaWtRad);
        const eps1 = (gA1 - 0.5 * db1 * Math.tan(alphaWtRad)) / pet;
        const eps2 = (gA2 - 0.5 * db2 * Math.tan(alphaWtRad)) / pet;
        const epsAlpha = eps1 + eps2;

        // Point A & C radii of curvature & velocities at n1Ref = 2250 rpm
        const n1Ref = 2250;
        const rho1A = gA1 - gAlpha;
        const rho2A = gA2;
        const rhoA = (rho1A * rho2A) / (rho1A + rho2A);
        const rho1C = 0.5 * db1 * Math.tan(alphaWtRad);
        const rho2C = 0.5 * db2 * Math.tan(alphaWtRad);
        const rhoC = (rho1C * rho2C) / (rho1C + rho2C);

        const vr1A = (Math.PI * n1Ref / 30000) * rho1A;
        const vr2A = (Math.PI * n1Ref / (30000 * u)) * rho2A;
        const vSigA = vr1A + vr2A;
        const vgA = vr1A - vr2A;
        const vr1C = (Math.PI * n1Ref / 30000) * rho1C;
        const vr2C = (Math.PI * n1Ref / (30000 * u)) * rho2C;
        const vSigC = vr1C + vr2C;

        const Er = 206000 / (1 - 0.09);
        const BM = Math.sqrt(7800 * 440 * 45);
        const RaRef = 0.50;
        const thetaOilRef = 90.0; // Standard FVA 54/7 test temperature

        const { lubeType, nu40, nu100, rho15, alpha38Override } = lubeParams;
        const alpha38 = L.calcAlpha38(lubeType, nu40, nu100, rho15, alpha38Override);
        const etaOilRef = L.calcDynamicViscosityPaS(thetaOilRef, nu40, nu100, rho15);
        const XL = L.getLubricantXL(lubeType);

        // Load & bulk temperature at FZG rig (KA=1, Kv=1.05, KHalpha=1, KHbeta=1.10, XS=1.0 dip)
        const FbtRef = (2000 * ref.T1) / db1;
        const PRef = (2 * Math.PI * n1Ref * ref.T1) / 60000;
        const XRRef = 2.2 * Math.pow(RaRef / rhoC, 0.25);
        const muRef = 0.045 * Math.pow((1.0 * 1.05 * 1.0 * 1.10 * FbtRef * 1.0) / (b * vSigC * rhoC), 0.2) *
            Math.pow(1000 * etaOilRef, -0.05) * XRRef * XL;
        const HvRef = (eps1 * eps1 + eps2 * eps2 + 1 - epsAlpha) * (1 / z1 + 1 / z2) * Math.PI;
        const thetaMRef = thetaOilRef + 7400 * Math.pow((PRef * muRef * HvRef) / (a * b), 0.72) * (1.0 / 1.2);

        // Local EHL film thickness at point A
        const etaM = L.calcDynamicViscosityPaS(thetaMRef, nu40, nu100, rho15);
        const alphaM = L.calcAlphaTheta(thetaMRef, alpha38);
        const GM = 1e6 * alphaM * Er;
        const UA = etaM * (vSigA / (2000 * Er * rhoA));
        const pDynA = ref.pH_A * Math.sqrt(1.0 * 1.05 * 1.0 * 1.10); // Note: ISO 6336-31 uses Kv*KHbeta*KA*KHalpha
        const WA = (2 * Math.PI * pDynA * pDynA) / (Er * Er);

        const thetaFlA = (Math.sqrt(Math.PI) / 2) *
            ((muRef * pDynA * 1e6 * Math.abs(vgA)) / (BM * (Math.sqrt(vr1A) + Math.sqrt(vr2A)))) *
            Math.sqrt((8 * rhoA * pDynA) / (1000 * Er));
        const thetaBA = thetaMRef + thetaFlA;
        const etaB = L.calcDynamicViscosityPaS(thetaBA, nu40, nu100, rho15);
        const alphaB = L.calcAlphaTheta(thetaBA, alpha38);
        const SGFA = (alphaB * etaB) / Math.max(1e-18, alphaM * etaM);

        const hA = 1600 * rhoA * Math.pow(GM, 0.6) * Math.pow(UA, 0.7) * Math.pow(WA, -0.13) * Math.pow(SGFA, 0.22);
        const lambdaGFT = hA / RaRef;
        // Divide by WW (per ISO/TR 15144-1; identical to * WW for case-hardened steel WW = 1.0)
        return (1.4 * lambdaGFT) / Math.max(0.25, WW);
    }

    /**
     * Main ISO/TS 6336-22:2018 Method B Micropitting Calculation.
     */
    function calculateMicropitting(params = {}) {
        const L = getLubeLib();
        const z1 = Math.abs(Number(params.z1) || 0);
        const z2 = Math.abs(Number(params.z2) || 0);
        const isInternal = Boolean(params.isInternal || Number(params.z2) < 0);
        const mn = Number(params.mn) || 0;
        const alphaN = Number(params.alpha_n) || 20;
        const alphaT = Number(params.alpha_t) || alphaN;
        const alphaWt = Number(params.alpha_wt) || alphaT;
        const beta = Math.abs(Number(params.beta) || 0);
        const a = Math.abs(Number(params.aw) || 0);
        const b = Number(params.b) || 0;
        const d1 = Math.abs(Number(params.d1) || 0);
        const d2 = Math.abs(Number(params.d2) || 0);
        const da1 = Math.abs(Number(params.da1) || 0);
        const da2 = Math.abs(Number(params.da2) || 0);
        const alphaTRad = alphaT * Math.PI / 180;
        const db1 = Math.abs(Number(params.db1) || (d1 * Math.cos(alphaTRad)));
        const db2 = Math.abs(Number(params.db2) || (d2 * Math.cos(alphaTRad)));
        const epsBeta = Math.max(0, Number(params.eps_beta) || 0);
        const Ft = Math.abs(Number(params.Ft) || 0);
        const n1 = Math.abs(Number(params.n1) || 0);

        if (z1 <= 0 || z2 <= 0 || mn <= 0 || a <= 0 || b <= 0 || Ft <= 0 || n1 <= 0 || !L) {
            return { success: false, error: 'Invalid geometry, load, or speed for ISO 6336-22.' };
        }

        const u = z2 / z1;
        const alphaWtRad = alphaWt * Math.PI / 180;
        const betaRad = beta * Math.PI / 180;
        const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));
        const cosBetaB = Math.cos(betaBRad);
        const cosAlphaT = Math.cos(alphaTRad);
        const mt = mn / Math.cos(betaRad);
        const pet = Math.PI * mt * cosAlphaT;

        const rA1 = 0.5 * Math.sqrt(Math.max(0, da1 * da1 - db1 * db1));
        const rA2 = 0.5 * Math.sqrt(Math.max(0, da2 * da2 - db2 * db2));
        const T1T2 = a * Math.sin(alphaWtRad);
        const gAlpha = isInternal ? (rA1 - rA2 + T1T2) : (rA1 + rA2 - T1T2);
        if (!(gAlpha > 0)) {
            return { success: false, error: 'Non-positive path of contact for ISO 6336-22.' };
        }

        const rho1C = 0.5 * db1 * Math.tan(alphaWtRad);
        const rho2C = 0.5 * db2 * Math.tan(alphaWtRad);
        const eps1 = (rA1 - rho1C) / pet;
        const eps2 = isInternal ? ((rho2C - rA2) / pet) : ((rA2 - rho2C) / pet);
        const epsAlpha = Math.max(0.1, eps1 + eps2);
        const epsGamma = epsAlpha + epsBeta;

        // Material elastic & thermal properties (Table 3 defaults)
        const E1 = Number(params.E1) || 206000;
        const E2 = Number(params.E2) || 206000;
        const nu1 = Number(params.nu1) || 0.3;
        const nu2 = Number(params.nu2) || 0.3;
        const Er = 2 / ((1 - nu1 * nu1) / E1 + (1 - nu2 * nu2) / E2);
        const ZE = Math.sqrt(Er / (2 * Math.PI));
        const rhoM = Number(params.rhoM) || 7800;
        const cM = Number(params.cM) || 440;
        const lambdaM = Number(params.lambdaM) || 45;
        const BM = Math.sqrt(rhoM * cM * lambdaM); // ~12427.4 N/(m·s^0.5·K)

        // Load factors
        const KA = Math.max(1.0, Number(params.KA) || 1.0);
        const Kgamma = Math.max(1.0, Number(params.Kgamma) || 1.0);
        const Kv = Math.max(1.0, Number(params.Kv) || 1.0);
        const KHalpha = Math.max(1.0, Number(params.KHalpha) || 1.0);
        const KHbeta = Math.max(1.0, Number(params.KHbeta) || 1.0);
        const KBgamma = calcKBgamma(epsGamma);
        const Ktot = KA * Kgamma * Kv * KHalpha * KHbeta;

        const Fbt = Ft / cosAlphaT;
        const T1 = (Ft * d1) / 2000; // Nm
        const P_kW = (2 * Math.PI * n1 * T1) / 60000;

        // Lubricant properties
        const lubeType = params.lubeType || 'mineral';
        const lubeMethod = params.lubeMethod || 'splash';
        const nu40 = Number(params.v40) || 220;
        const nu100 = (Number(params.v100) > 0) ? Number(params.v100) : L.getTypicalNu100(lubeType, nu40);
        const rho15 = (Number(params.rho15) > 0) ? Number(params.rho15) : L.getTypicalRho15(lubeType, nu40);
        const thetaOil = isFinite(Number(params.oilTemp)) ? Number(params.oilTemp) : 70;
        const alpha38 = L.calcAlpha38(lubeType, nu40, nu100, rho15, params.alpha38);
        const etaOil = L.calcDynamicViscosityPaS(thetaOil, nu40, nu100, rho15);
        const XL = L.getLubricantXL(lubeType);
        const XS = L.getLubricationXS(lubeMethod);

        // Roughness
        const Ra1 = (Number(params.Ra1) > 0) ? Number(params.Ra1) : 0.8;
        const Ra2 = (Number(params.Ra2) > 0) ? Number(params.Ra2) : 0.8;
        const Ra = 0.5 * (Ra1 + Ra2);

        // Pitch point C curvature & velocities
        const rhoTC = isInternal ? ((rho1C * rho2C) / Math.max(1e-6, rho2C - rho1C)) : ((rho1C * rho2C) / (rho1C + rho2C));
        const rhoNC = rhoTC / cosBetaB;
        const vr1C = (Math.PI * n1 / 30000) * rho1C;
        const vr2C = (Math.PI * n1 / (30000 * u)) * rho2C;
        const vSigC = vr1C + vr2C;

        // Mean friction coefficient mu_m (Formula 85)
        const XR = 2.2 * Math.pow(Ra / Math.max(1e-6, rhoNC), 0.25);
        const mu_m = 0.045 * Math.pow((KA * Kv * KHalpha * KHbeta * Fbt * KBgamma) / Math.max(1e-6, b * vSigC * rhoNC), 0.2) *
            Math.pow(Math.max(1e-4, 1000 * etaOil), -0.05) * XR * XL;

        // Load losses factor Hv (Formulae 90–91)
        const zTerm = isInternal ? Math.abs(1 / z1 - 1 / z2) : (1 / z1 + 1 / z2);
        const Hv = (epsAlpha < 2.0)
            ? (eps1 * eps1 + eps2 * eps2 + 1 - epsAlpha) * zTerm * (Math.PI / cosBetaB)
            : 0.5 * epsAlpha * zTerm * (Math.PI / cosBetaB);

        const XCa = (Number(params.XCa) > 0) ? Number(params.XCa) : 1.0;

        // Bulk temperature theta_M (Formula 83)
        const thetaM = thetaOil + 7400 * Math.pow((P_kW * mu_m * Hv) / Math.max(1e-6, a * b), 0.72) * (XS / (1.2 * XCa));

        // Bulk lubricant properties
        const nuM = L.calcKinematicViscosity(thetaM, nu40, nu100);
        const rhoM_oil = L.calcDensity(thetaM, rho15);
        const etaM = 1e-6 * nuM * rhoM_oil;
        const alphaM = L.calcAlphaTheta(thetaM, alpha38);
        const GM = 1e6 * alphaM * Er;

        // 7 Method B contact points (Formulae 32–38)
        const gB = Math.max(0, gAlpha - pet);
        const gAB = 0.5 * gB;
        const gC = Math.max(0, Math.min(gAlpha, rho1C - rA1 + gAlpha));
        const gD = Math.min(gAlpha, pet);
        const gDE = gD + 0.5 * (gAlpha - gD);
        const pointsDef = [
            { name: 'A',  gY: 0 },
            { name: 'AB', gY: gAB },
            { name: 'B',  gY: gB },
            { name: 'C',  gY: gC },
            { name: 'D',  gY: gD },
            { name: 'DE', gY: gDE },
            { name: 'E',  gY: gAlpha }
        ];

        const pinionDrives = params.pinionDrives !== false;
        const modMode = params.modMode || 'unmodified';

        let lambdaMin = Infinity;
        let hMin = Infinity;
        let hAtC = NaN;
        let critPoint = 'A';
        const pointResults = [];

        pointsDef.forEach(pt => {
            const rho1Y = Math.max(1e-4, rA1 - gAlpha + pt.gY);
            const rho2Y = isInternal ? Math.max(rho1Y + 1e-3, rA2 + pt.gY) : Math.max(1e-4, rA2 - pt.gY);
            const rhoTY = isInternal ? ((rho1Y * rho2Y) / Math.max(1e-6, rho2Y - rho1Y)) : ((rho1Y * rho2Y) / (rho1Y + rho2Y));
            const rhoNY = rhoTY / cosBetaB;

            const XY = evalXY(pt.gY, gAB, gB, gD, gDE, gAlpha, epsAlpha, epsBeta, betaBRad, pinionDrives, modMode);
            if (XY <= 1e-6) {
                pointResults.push({ name: pt.name, gY: pt.gY, XY: 0, hY: Infinity, lambdaY: Infinity });
                return;
            }

            const pHY = ZE * Math.sqrt((Ft * XY) / Math.max(1e-6, b * rhoNY * cosAlphaT));
            const pDynY = pHY * Math.sqrt(Ktot);
            const vr1Y = (Math.PI * n1 / 30000) * rho1Y;
            const vr2Y = (Math.PI * n1 / (30000 * u)) * rho2Y;
            const vSigY = vr1Y + vr2Y;
            const vgY = vr1Y - vr2Y;

            const UY = etaM * (vSigY / (2000 * Er * rhoNY));
            const WY = (2 * Math.PI * pDynY * pDynY) / (Er * Er);

            const thetaFlY = (Math.sqrt(Math.PI) / 2) *
                ((mu_m * pDynY * 1e6 * Math.abs(vgY)) / (BM * (Math.sqrt(vr1Y) + Math.sqrt(vr2Y)))) *
                Math.sqrt((8 * rhoNY * pDynY) / (1000 * Er));
            const thetaBY = thetaM + thetaFlY;
            const etaBY = L.calcDynamicViscosityPaS(thetaBY, nu40, nu100, rho15);
            const alphaBY = L.calcAlphaTheta(thetaBY, alpha38);
            const SGFY = (alphaBY * etaBY) / Math.max(1e-18, alphaM * etaM);

            const hY = 1600 * rhoNY * Math.pow(GM, 0.6) * Math.pow(UY, 0.7) * Math.pow(WY, -0.13) * Math.pow(SGFY, 0.22);
            const lambdaY = hY / Ra;

            if (pt.name === 'C') hAtC = hY;
            if (lambdaY < lambdaMin) {
                lambdaMin = lambdaY;
                hMin = hY;
                critPoint = pt.name;
            }

            pointResults.push({ name: pt.name, gY: pt.gY, rhoNY, XY, pDynY, thetaFlY, thetaBY, SGFY, hY, lambdaY });
        });

        // Permissible specific film thickness lambda_GFP
        const mpMode = params.mpGrade || 'MP-Q';
        const WW = Number(params.WW) || 1.0;
        let lambdaGFP;
        if (typeof params.lambdaGFP === 'number' && isFinite(params.lambdaGFP) && params.lambdaGFP > 0) {
            lambdaGFP = params.lambdaGFP;
        } else if (String(mpMode).startsWith('SKS-')) {
            const sksNum = parseInt(String(mpMode).replace('SKS-', ''), 10);
            lambdaGFP = calcLambdaGFP_FZG_SKS(sksNum, { lubeType, nu40, nu100, rho15, alpha38Override: params.alpha38 }, WW);
        } else {
            lambdaGFP = calcLambdaGFP_AnnexB(mpMode, nu40, thetaOil);
        }

        const S_lambda = (isFinite(lambdaMin) && lambdaGFP > 0) ? (lambdaMin / lambdaGFP) : 0;

        return {
            success: true,
            S_lambda,
            lambdaMin,
            lambdaGFP,
            hMin,
            hAtC,
            critPoint,
            thetaM,
            nuM,
            etaM,
            GM,
            mu_m,
            Hv,
            Ra,
            wearWarning: isFinite(hAtC) && hAtC <= 0.1,
            isHCRNote: epsAlpha > 2.0,
            points: pointResults
        };
    }

    const api = {
        calculateMicropitting,
        calcLambdaGFP_AnnexB,
        calcLambdaGFP_FZG_SKS,
        ANNEX_B_CURVES,
        FZG_CGF_SKS_TABLE
    };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    root.ISO6336_22 = api;
    root.calculateMicropitting = calculateMicropitting;
})(typeof window !== 'undefined' ? window : globalThis);
