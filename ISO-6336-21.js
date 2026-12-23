/**
 * ISO-6336-21.js — Scuffing Load Capacity of Cylindrical Gears:
 * Integral Temperature Method (ISO/TS 6336-21:2017)
 */
(function (root) {
    'use strict';

    function getLubeLib() {
        return root.ISO6336Lube || (typeof require === 'function' ? require('./ISO-6336-lube.js') : null);
    }

    /**
     * Contact ratio factor X_epsilon (Clause 6.1.14, Formulae 40–45).
     */
    function calcXEpsilon(eps1, eps2) {
        const epsAlpha = eps1 + eps2;
        const denom = Math.max(1e-9, 2 * epsAlpha * eps1);
        if (epsAlpha < 1.0) {
            return (eps1 * eps1 + eps2 * eps2) / denom; // Formula (40)
        }
        if (epsAlpha < 2.0) {
            if (eps1 < 1.0 && eps2 < 1.0) {
                return (0.70 * (eps1 * eps1 + eps2 * eps2) - 0.22 * epsAlpha + 0.52 - 0.60 * eps1 * eps2) / denom; // (41)
            }
            if (eps1 >= 1.0) {
                return (0.18 * eps1 * eps1 + 0.70 * eps2 * eps2 + 0.82 * eps1 - 0.52 * eps2 - 0.30 * eps1 * eps2) / denom; // (42)
            }
            return (0.70 * eps1 * eps1 + 0.18 * eps2 * eps2 - 0.52 * eps1 + 0.82 * eps2 - 0.30 * eps1 * eps2) / denom; // (43)
        }
        // HCR: 2 <= epsAlpha < 3
        if (eps1 >= eps2) {
            return (0.44 * eps1 * eps1 + 0.59 * eps2 * eps2 + 0.30 * eps1 - 0.30 * eps2 - 0.15 * eps1 * eps2) / denom; // (44)
        }
        return (0.59 * eps1 * eps1 + 0.44 * eps2 * eps2 - 0.30 * eps1 + 0.30 * eps2 - 0.15 * eps1 * eps2) / denom; // (45)
    }

    /**
     * Helical load factor K_Bgamma (Clause 5.1, Formula 6).
     */
    function calcKBgamma(epsGamma) {
        if (epsGamma <= 2.0) return 1.0;
        if (epsGamma >= 3.5) return 1.3;
        return 1.0 + 0.2 * Math.sqrt((epsGamma - 2.0) * (5.0 - epsGamma));
    }

    /**
     * Main ISO/TS 6336-21:2017 Integral Temperature Scuffing Calculation.
     */
    function calculateScuffingIntegralTemp(params = {}) {
        const L = getLubeLib();
        const z1 = Math.abs(Number(params.z1) || 0);
        const z2Abs = Math.abs(Number(params.z2) || 0);
        const isInternal = Boolean(params.isInternal || Number(params.z2) < 0);
        const z2Signed = isInternal ? -z2Abs : z2Abs;
        const mn = Number(params.mn) || 0;
        const alphaN = Number(params.alpha_n) || 20;
        const alphaT = Number(params.alpha_t) || alphaN;
        const alphaWt = Number(params.alpha_wt) || alphaT;
        const beta = Math.abs(Number(params.beta) || 0);
        const awAbs = Math.abs(Number(params.aw) || 0);
        const aSigned = isInternal ? -awAbs : awAbs;
        const b = Number(params.b) || 0;
        const da1 = Math.abs(Number(params.da1) || 0);
        const da2 = Math.abs(Number(params.da2) || 0);
        const d1 = Math.abs(Number(params.d1) || 0);
        const d2 = Math.abs(Number(params.d2) || 0);
        const alphaTRad = alphaT * Math.PI / 180;
        const db1 = Math.abs(Number(params.db1) || (d1 * Math.cos(alphaTRad)));
        const db2 = Math.abs(Number(params.db2) || (d2 * Math.cos(alphaTRad)));
        const epsBeta = Math.max(0, Number(params.eps_beta) || 0);
        const Ft = Math.abs(Number(params.Ft) || 0);
        const vt = Math.abs(Number(params.v) || 0);

        if (z1 <= 0 || z2Abs <= 0 || mn <= 0 || awAbs <= 0 || b <= 0 || Ft <= 0 || vt <= 0) {
            return { success: false, error: 'Invalid geometry, load, or velocity for ISO 6336-21.' };
        }

        const uSigned = z2Signed / z1;
        const alphaNRad = alphaN * Math.PI / 180;
        const alphaWtRad = alphaWt * Math.PI / 180;
        const betaRad = beta * Math.PI / 180;
        const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));
        const cosBetaB = Math.cos(betaBRad);
        const tanAlphaWt = Math.tan(alphaWtRad);

        // Addendum contact ratios eps1, eps2 (Formulae 31–32)
        const eps1 = (z1 / (2 * Math.PI)) * (Math.sqrt(Math.max(0, Math.pow(da1 / db1, 2) - 1)) - tanAlphaWt);
        const eps2 = isInternal
            ? (z2Abs / (2 * Math.PI)) * (tanAlphaWt - Math.sqrt(Math.max(0, Math.pow(da2 / db2, 2) - 1)))
            : (z2Abs / (2 * Math.PI)) * (Math.sqrt(Math.max(0, Math.pow(da2 / db2, 2) - 1)) - tanAlphaWt);
        const epsAlpha = Math.max(0.1, eps1 + eps2);
        const epsGamma = epsAlpha + epsBeta;

        const KA = Math.max(1.0, Number(params.KA) || 1.0);
        const Kv = Math.max(1.0, Number(params.Kv) || 1.0);
        const KBbeta = Math.max(1.0, Number(params.KHbeta) || 1.0);
        const KBalpha = Math.max(1.0, Number(params.KHalpha) || 1.0);
        const KBgamma = calcKBgamma(epsGamma);
        const wBt = KA * Kv * KBbeta * KBalpha * (Ft / b); // Formula (5)

        // Lubricant properties
        const lubeType = params.lubeType || 'mineral';
        const lubeMethod = params.lubeMethod || 'splash';
        const nu40 = Number(params.v40) || 220;
        const nu100 = (Number(params.v100) > 0) ? Number(params.v100) : (L ? L.getTypicalNu100(lubeType, nu40) : 19.0);
        const rho15 = (Number(params.rho15) > 0) ? Number(params.rho15) : (L ? L.getTypicalRho15(lubeType, nu40) : 895);
        const thetaOil = isFinite(Number(params.oilTemp)) ? Number(params.oilTemp) : 70;
        const etaOil_mPaS = L ? (L.calcDynamicViscosityPaS(thetaOil, nu40, nu100, rho15) * 1000) : 25.0;
        const XL = L ? L.getLubricantXL(lubeType) : 1.0;
        const XS = L ? L.getLubricationXS(lubeMethod) : 1.0;

        // Mean coefficient of friction mu_mC (Clause 5.1, Formula 1)
        const vForMu = Math.min(50, Math.max(1.0, vt));
        const wBtForMu = Math.max(150, wBt);
        const vSigmaC = 2 * vForMu * tanAlphaWt * Math.cos(alphaTRad); // Formula (3)
        const rhoRedC = Math.abs((uSigned / Math.pow(1 + uSigned, 2)) * aSigned * (Math.sin(alphaWtRad) / cosBetaB)); // Formula (4)

        const Ra1 = (Number(params.Ra1) > 0) ? Number(params.Ra1) : 0.8;
        const Ra2 = (Number(params.Ra2) > 0) ? Number(params.Ra2) : 0.8;
        const Ra = 0.5 * (Ra1 + Ra2);
        const XR = 2.2 * Math.pow(Ra / Math.max(1e-6, rhoRedC), 0.25); // Formula (8)

        const mu_mC = 0.045 * Math.pow((wBtForMu * KBgamma) / Math.max(1e-6, vSigmaC * rhoRedC), 0.2) *
            Math.pow(Math.max(0.5, etaOil_mPaS), -0.05) * XR * XL;

        // Run-in factor X_E (Formula 9; default run-in phi_E = 1 -> X_E = 1.0)
        const phiE = (params.phiE !== undefined) ? Number(params.phiE) : 1.0;
        const XE = 1 + (1 - phiE) * (30 * Ra / Math.max(1e-6, rhoRedC));

        // Thermal flash factor X_M (Clause 5.3, default steel = 50.0)
        const E1 = Number(params.E1) || 206000;
        const E2 = Number(params.E2) || 206000;
        const nu1 = Number(params.nu1) || 0.3;
        const nu2 = Number(params.nu2) || 0.3;
        const Er = 2 / ((1 - nu1 * nu1) / E1 + (1 - nu2 * nu2) / E2);
        const BM = Number(params.BM) || 13.784;
        const XM = (Math.sqrt(1000) * Math.pow(Er, 0.25)) / BM;

        // Pressure angle factor X_alpha_beta (Clause 5.4, Formula 14)
        const Xab = 1.22 * (Math.pow(Math.sin(alphaWtRad), 0.25) * Math.pow(Math.cos(alphaNRad), 0.25) * Math.pow(Math.cos(betaRad), 0.25)) /
            (Math.pow(Math.cos(alphaWtRad), 0.5) * Math.pow(Math.cos(alphaTRad), 0.5));

        // Geometry factor at pinion tip X_BE (Clause 6.1.11, Formulae 23–25)
        const rhoE1 = 0.5 * Math.sqrt(Math.max(1e-6, da1 * da1 - db1 * db1));
        const rhoE2 = aSigned * Math.sin(alphaWtRad) - rhoE1;
        const signZ2 = isInternal ? -1 : 1;
        const XBE = 0.51 * Math.sqrt(Math.max(1e-6, signZ2 * (uSigned + 1))) *
            Math.abs(Math.sqrt(rhoE1) - Math.sqrt(Math.max(1e-6, rhoE2 / uSigned))) /
            Math.pow(Math.max(1e-6, rhoE1 * Math.abs(rhoE2)), 0.25);

        // Approach factor X_Q (Clause 6.1.12, Formulae 26–30)
        const pinionDrives = params.pinionDrives !== false;
        const epsF = pinionDrives ? eps2 : eps1;
        const epsA = pinionDrives ? eps1 : eps2;
        const ratioFA = epsF / Math.max(1e-6, epsA);
        let XQ = 1.0;
        if (ratioFA >= 3.0) XQ = 0.60;
        else if (ratioFA > 1.5) XQ = 1.40 - (4 / 15) * ratioFA;

        // Tip relief factor X_Ca (Clause 6.1.13, Formulae 33–39)
        const tolClass = Number(params.toleranceClass) || 7;
        const Ca1 = Math.max(0, Number(params.Ca1) || 0);
        const Ca2 = Math.max(0, Number(params.Ca2) || 0);
        const cGamma = Number(params.c_gamma) || 20.0;
        let XCa = 1.0;
        if (tolClass <= 6 && (Ca1 > 0 || Ca2 > 0)) {
            const Ceff = (KA * Ft) / (b * cGamma);
            const useGear1 = (pinionDrives && eps1 > 1.5 * eps2) || (!pinionDrives && eps1 > (2 / 3) * eps2);
            const Ca = Math.min(useGear1 ? Ca1 : Ca2, Ceff);
            const epsMax = Math.max(eps1, eps2);
            const ratioC = Ceff > 1e-6 ? (Ca / Ceff) : 0;
            XCa = 1 + (0.06 + 0.18 * ratioC) * epsMax + (0.02 + 0.69 * ratioC) * epsMax * epsMax;
        }

        // Contact ratio factor X_epsilon (Clause 6.1.14, Formulae 40–45)
        const Xeps = calcXEpsilon(Math.max(0.05, eps1), Math.max(0.05, eps2));

        // Tip flash temperature theta_flaE (Formula 20) & mean flash temperature theta_flaint (Formula 19)
        const thetaFlaE = mu_mC * XM * XBE * Xab *
            (Math.pow(KBgamma * wBt, 0.75) * Math.pow(vt, 0.5) / Math.pow(awAbs, 0.25)) *
            (XE / (XQ * XCa));
        const thetaFlaint = thetaFlaE * Xeps;

        // Bulk temperature theta_M-C (Formula 21) & Integral temperature theta_int (Formula 18)
        const C1 = 0.7;
        const C2 = 1.5;
        const numPlanets = Math.max(1, Number(params.numPlanets) || 1);
        const Xmp = (1 + numPlanets) / 2;
        const thetaM = thetaOil + C1 * Xmp * thetaFlaint * XS;
        const thetaInt = thetaM + C2 * thetaFlaint;

        // Allowable integral temperature theta_intS from FZG A/8.3/90 (Clause 6.4, Formulae 95–98)
        const fzgStage = Math.max(1, Number(params.fzgStage) || 12);
        const T1T = (Number(params.T1T) > 0) ? Number(params.T1T) : (3.726 * fzgStage * fzgStage);
        const XWrelT = Number(params.XW) || 1.0; // X_WT = 1.0 for FZG
        const thetaMT = 80 + 0.23 * T1T * XL;
        const thetaFlaintT = 0.2 * T1T * Math.pow(100 / Math.max(5, nu40), 0.02) * XL;
        const thetaIntS = thetaMT + XWrelT * C2 * thetaFlaintT;

        // Safety factor S_intS (Formula 15) and approximate load safety S_Sl (Formula 16)
        const SintS = thetaIntS / Math.max(1e-3, thetaInt);
        const SSl = (thetaIntS - thetaOil) / Math.max(1e-3, thetaInt - thetaOil);

        return {
            success: true,
            SintS,
            SSl,
            thetaM,
            thetaFlaE,
            thetaFlaint,
            thetaInt,
            thetaIntS,
            mu_mC,
            wBt,
            KBgamma,
            XBE,
            Xab,
            XQ,
            XCa,
            Xeps,
            XE,
            XM,
            XL,
            XR,
            XS,
            T1T
        };
    }

    const api = { calculateScuffingIntegralTemp, calcXEpsilon, calcKBgamma };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    root.ISO6336_21 = api;
    root.calculateScuffingIntegralTemp = calculateScuffingIntegralTemp;
})(typeof window !== 'undefined' ? window : globalThis);
