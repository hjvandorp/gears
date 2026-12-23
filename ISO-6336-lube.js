/**
 * ISO-6336-lube.js — Shared Lubricant & Thermal Properties for:
 *   - ISO/TS 6336-20:2022 (Scuffing — Flash Temperature Method)
 *   - ISO/TS 6336-21:2017 (Scuffing — Integral Temperature Method)
 *   - ISO/TS 6336-22:2018 (Micropitting Load Capacity — Method B)
 */
(function (root) {
    'use strict';

    // Standard typical kinematic viscosity at 100 °C (mm²/s) by base oil & ISO VG
    const TYPICAL_NU100 = {
        mineral:       { 32: 5.4, 46: 6.8, 68: 8.7, 100: 11.4, 150: 14.8, 220: 19.0, 320: 24.5, 460: 30.8, 680: 37.5 },
        synthetic_pao: { 32: 6.1, 46: 8.0, 68: 10.7, 100: 14.2, 150: 19.2, 220: 25.5, 320: 34.0, 460: 44.5, 680: 59.0 },
        synthetic_pag: { 32: 6.8, 46: 9.2, 68: 13.0, 100: 18.5, 150: 26.5, 220: 37.0, 320: 52.0, 460: 72.0, 680: 102.0 }
    };

    // Lubricant friction factor X_L (ISO 6336-20 Clause 6.4, ISO 6336-21 Clause 5.1, ISO 6336-22 Table 4)
    const LUBE_XL = {
        mineral: 1.0,
        synthetic_pao: 0.8,
        synthetic_pag: 0.7,
        synthetic_pag_water: 0.6,
        phosphate_ester: 1.3,
        traction_fluid: 1.5
    };

    // Lubrication method factor X_S (ISO 6336-20/21/22)
    const LUBE_XS = {
        splash: 1.0,
        dip: 1.0,
        pressure: 1.2,
        spray: 1.2,
        injection: 1.2,
        submerged: 0.2
    };

    function getTypicalNu100(lubeType, nu40) {
        const tbl = TYPICAL_NU100[lubeType] || TYPICAL_NU100.mineral;
        const v40 = Math.max(10, Number(nu40) || 220);
        if (tbl[v40] !== undefined) return tbl[v40];
        const keys = Object.keys(tbl).map(Number).sort((a, b) => a - b);
        if (v40 <= keys[0]) return tbl[keys[0]] * Math.pow(v40 / keys[0], 0.65);
        if (v40 >= keys[keys.length - 1]) {
            const kLast = keys[keys.length - 1];
            return tbl[kLast] * Math.pow(v40 / kLast, 0.65);
        }
        for (let i = 0; i < keys.length - 1; i++) {
            const k0 = keys[i], k1 = keys[i + 1];
            if (v40 >= k0 && v40 <= k1) {
                const t = (Math.log(v40) - Math.log(k0)) / (Math.log(k1) - Math.log(k0));
                return Math.exp(Math.log(tbl[k0]) + t * (Math.log(tbl[k1]) - Math.log(tbl[k0])));
            }
        }
        return tbl[220];
    }

    function getTypicalRho15(lubeType, nu40) {
        const v40 = Math.max(10, Number(nu40) || 220);
        if (lubeType === 'synthetic_pao') {
            return 815 + 15 * Math.log10(v40); // ~840–858 kg/m³
        }
        if (lubeType === 'synthetic_pag' || lubeType === 'synthetic_pag_water') {
            return 1040; // ~1030–1060 kg/m³
        }
        // Mineral oil — ISO/TS 6336-22 Formula (21)
        return 43.37 * Math.log10(v40) + 805.5;
    }

    function getLubricantXL(lubeType) {
        return LUBE_XL[lubeType] !== undefined ? LUBE_XL[lubeType] : 1.0;
    }

    function getLubricationXS(lubeMethod) {
        return LUBE_XS[lubeMethod] !== undefined ? LUBE_XS[lubeMethod] : 1.0;
    }

    /**
     * Walther kinematic viscosity at temperature theta (°C), in mm²/s (cSt).
     * ISO/TS 6336-22 Formulae (17)–(19) & (30): base-10 log, Kelvin = theta + 273.
     */
    function calcWaltherParams(nu40, nu100) {
        const y40 = Math.log10(Math.log10(Math.max(0.5, nu40) + 0.7));
        const y100 = Math.log10(Math.log10(Math.max(0.5, nu100) + 0.7));
        const A = (y40 - y100) / Math.log10(313 / 373);
        const B = y40 - A * Math.log10(313);
        return { A, B };
    }

    function calcKinematicViscosity(thetaC, nu40, nu100) {
        const { A, B } = calcWaltherParams(nu40, nu100);
        const T = Math.max(200, thetaC + 273);
        const exponent = Math.pow(10, A * Math.log10(T) + B);
        return Math.max(0.2, Math.pow(10, exponent) - 0.7);
    }

    /**
     * Density at temperature theta (°C), in kg/m³.
     * ISO/TS 6336-22 Formulae (20) & (31).
     */
    function calcDensity(thetaC, rho15) {
        return Math.max(500, rho15 - 0.7 * (thetaC - 15));
    }

    /**
     * Dynamic viscosity at temperature theta (°C), in Pa·s (multiply by 1000 for mPa·s / cP).
     * ISO/TS 6336-22 Formulae (16) & (29).
     */
    function calcDynamicViscosityPaS(thetaC, nu40, nu100, rho15) {
        const nu = calcKinematicViscosity(thetaC, nu40, nu100);
        const rho = calcDensity(thetaC, rho15);
        return 1e-6 * nu * rho;
    }

    /**
     * Pressure-viscosity coefficient alpha_38 (m²/N) at 38 °C.
     * ISO/TS 6336-22 Formulae (9)–(11).
     */
    function calcAlpha38(lubeType, nu40, nu100, rho15, alpha38Override) {
        if (typeof alpha38Override === 'number' && isFinite(alpha38Override) && alpha38Override > 0) {
            return alpha38Override;
        }
        const eta38 = calcDynamicViscosityPaS(38, nu40, nu100, rho15);
        if (lubeType === 'synthetic_pao') {
            return 1.466e-8 * Math.pow(eta38, 0.0507); // Formula (10)
        }
        if (lubeType === 'synthetic_pag' || lubeType === 'synthetic_pag_water') {
            return 1.392e-8 * Math.pow(eta38, 0.1572); // Formula (11)
        }
        // Mineral oil default — Formula (9)
        return 2.657e-8 * Math.pow(eta38, 0.1348);
    }

    /**
     * Pressure-viscosity coefficient alpha_theta (m²/N) at temperature theta (°C).
     * ISO/TS 6336-22 Formulae (8) & (28).
     */
    function calcAlphaTheta(thetaC, alpha38) {
        const T = Math.max(200, thetaC + 273);
        return Math.max(1e-10, alpha38 * (1 + 516 * (1 / T - 1 / 311)));
    }

    /**
     * Welding factor X_W (ISO 6336-20 Table 3 / ISO 6336-21 Table 4)
     * and Micropitting material factor W_W (ISO 6336-22 Table A.1) from ISO 6336-5 material key.
     */
    function getMaterialScuffingMPFactors(matKey) {
        switch (matKey) {
            case 'Eh':
                return { XW: 1.00, WW: 1.00 };
            case 'NT_nitr':
            case 'NT_thru':
            case 'NV':
                return { XW: 1.50, WW: 1.50 };
            case 'IF':
                return { XW: 1.00, WW: 0.65 };
            default:
                // Through-hardened, normalized, cast steels, cast irons
                return { XW: 1.00, WW: 0.50 };
        }
    }

    const api = {
        TYPICAL_NU100,
        LUBE_XL,
        LUBE_XS,
        getTypicalNu100,
        getTypicalRho15,
        getLubricantXL,
        getLubricationXS,
        calcWaltherParams,
        calcKinematicViscosity,
        calcDensity,
        calcDynamicViscosityPaS,
        calcAlpha38,
        calcAlphaTheta,
        getMaterialScuffingMPFactors
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    root.ISO6336Lube = api;
})(typeof window !== 'undefined' ? window : globalThis);
