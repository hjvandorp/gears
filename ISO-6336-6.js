/**
 * ISO 6336-6:2019 / ISO 6336-2 & ISO 6336-3 Calculations
 * Calculation of service life and safety factors under constant and variable load
 */

/**
 * Returns ISO 6336-2 / ISO 6336-6 Table B.1 S-N curve parameters for pitting (contact stress).
 * Uses the sloping long-life curve (no horizontal endurance limit, per ISO 6336-6 Fig. 5 & Annex C).
 *
 * @param {string} [material='Eh'] - Gear material designation
 * @returns {Object} { NL_stat, statFactor, NL_ref, NL_long, longFactor, pFinite, pLong }
 */
function getPittingSNCurveParams(material = 'Eh') {
    const mat = (material || 'Eh').trim();

    let NL_stat = 1e5;
    let statFactor = 1.6;
    let NL_ref = 5e7;
    const NL_long = 1e10;
    const longFactor = 0.85;

    if (['GG', 'GGG(ferr.)', 'NT', 'NT(nitr.)', 'NV(nitr.)'].includes(mat)) {
        NL_stat = 1e5;
        statFactor = 1.3;
        NL_ref = 2e6;
    } else if (mat.startsWith('NV')) {
        NL_stat = 1e5;
        statFactor = 1.1;
        NL_ref = 2e6;
    }

    // Stress-based S-N exponents (exact log-log slopes matching ISO 6336-6 Table B.1 & Annex C.6)
    const pFinite = Math.log10(NL_ref / NL_stat) / Math.log10(statFactor / 1.0);
    const pLong = Math.log10(NL_long / NL_ref) / Math.log10(1.0 / longFactor);

    return { NL_stat, statFactor, NL_ref, NL_long, longFactor, pFinite, pLong };
}

/**
 * Returns ISO 6336-3 / ISO 6336-6 Table B.1 S-N curve parameters for tooth root bending.
 * Uses the sloping long-life curve (no horizontal endurance limit, per ISO 6336-6 Fig. 5 & Annex C).
 *
 * @param {string} [material='Eh'] - Gear material designation
 * @returns {Object} { NL_stat, statFactor, NL_ref, NL_long, longFactor, pFinite, pLong }
 */
function getBendingSNCurveParams(material = 'Eh') {
    const mat = (material || 'Eh').trim();

    let NL_stat = 1e3;
    let statFactor = 2.5;
    const NL_ref = 3e6;
    const NL_long = 1e10;
    const longFactor = 0.85;

    if (['St', 'V', 'GGG(perl. bai.)', 'GGG(perl., bai.)', 'GTS(perl.)', 'GGG'].includes(mat)) {
        NL_stat = 1e4;
        statFactor = 2.5;
    } else if (['Eh', 'IF', 'IF(root)'].includes(mat)) {
        NL_stat = 1e3;
        statFactor = 2.5;
    } else if (['GG', 'GGG(ferr.)', 'NT', 'NT(nitr.)', 'NV(nitr.)'].includes(mat)) {
        NL_stat = 1e3;
        statFactor = 1.6;
    } else {
        // NV (nitrocarburized)
        NL_stat = 1e3;
        statFactor = 1.1;
    }

    // Stress-based S-N exponents (exact log-log slopes matching ISO 6336-6 Table B.1 & Annex C.6)
    const pFinite = Math.log10(NL_ref / NL_stat) / Math.log10(statFactor / 1.0);
    const pLong = Math.log10(NL_long / NL_ref) / Math.log10(1.0 / longFactor);

    return { NL_stat, statFactor, NL_ref, NL_long, longFactor, pFinite, pLong };
}

/**
 * Calculates allowable load cycles to failure N_i for a given life factor (Z_NTi or Y_NTi)
 * according to ISO 6336-6:2019 Annex C.6 (Formulae C.8–C.9 and C.12–C.13).
 *
 * Note per ISO 6336-6 Clause 5.4 & Table C.2: During safety factor iteration, sigma * S
 * may exceed the static limit (e.g., Z_NT > 1.6 or Y_NT > 2.5); the finite-life slope is
 * continued smoothly so the Miner sum remains strictly monotonic in S.
 *
 * @param {number} lifeFactor - Required life factor (sigma_i * S) / sigma_G_ref
 * @param {Object} curveParams - Output of getPittingSNCurveParams or getBendingSNCurveParams
 * @returns {number} Allowable cycles to failure N_i (Infinity if lifeFactor <= 0)
 */
function calculateCyclesToFailureISO6336_6(lifeFactor, curveParams) {
    if (!isFinite(lifeFactor) || lifeFactor <= 0) {
        return Infinity;
    }
    const { NL_ref, pFinite, pLong } = curveParams;

    if (lifeFactor > 1.0) {
        // Finite-life branch (and extrapolated above statFactor during iteration)
        return NL_ref * Math.pow(lifeFactor, -pFinite);
    }
    // Long-life sloping branch (ISO 6336-6 Fig. 5 & Annex C Formulae C.9 / C.13)
    return NL_ref * Math.pow(lifeFactor, -pLong);
}

/**
 * Formats expected service life in hours for UI display.
 *
 * @param {number} hours
 * @param {boolean} [isInfinite=false]
 * @param {string} [overloadLabel='Immediate overload']
 * @returns {string}
 */
function formatExpectedLifeHours(hours, isInfinite = false, overloadLabel = 'Immediate overload') {
    if (!isFinite(hours) || isInfinite || hours >= 100000) {
        return '> 100,000 h (Endurance)';
    }
    if (hours < 1) {
        return `< 1 h (${overloadLabel})`;
    }
    return `${Math.round(hours).toLocaleString()} h`;
}

/**
 * Calculates Palmgren-Miner cumulative damage sum U(S) for a stress spectrum scaled by safety factor S.
 * Reference: ISO 6336-6:2019 Clause 4.3, 5.1, Formulae (1)-(3) & Annex C.6-C.7.
 *
 * @param {Array<Object>} bins - Array of { stress: number, refStress: number, cycles: number }
 * @param {number} safetyFactor - Trial safety factor S
 * @param {'pitting'|'bending'} mode - Failure mode
 * @param {string} [material='Eh'] - Gear material designation
 * @returns {Object} { minerSum: number, binDamages: Array<{ lifeFactor: number, allowableCycles: number, damage: number }> }
 */
function calculateMinerSumISO6336_6(bins, safetyFactor, mode = 'pitting', material = 'Eh') {
    const curveParams = (mode === 'bending')
        ? getBendingSNCurveParams(material)
        : getPittingSNCurveParams(material);

    let minerSum = 0;
    const binDamages = [];

    for (let i = 0; i < bins.length; i++) {
        const bin = bins[i];
        const stress = Number(bin.stress) || 0;
        const refStress = Number(bin.refStress) || 0;
        const cycles = Number(bin.cycles) || 0;

        if (cycles <= 0 || stress <= 0 || refStress <= 0 || safetyFactor <= 0) {
            binDamages.push({ lifeFactor: 0, allowableCycles: Infinity, damage: 0 });
            continue;
        }

        const lifeFactor = (stress * safetyFactor) / refStress;
        const allowableCycles = calculateCyclesToFailureISO6336_6(lifeFactor, curveParams);
        const damage = (allowableCycles > 0 && isFinite(allowableCycles))
            ? (cycles / allowableCycles)
            : (allowableCycles === 0 ? Infinity : 0);

        minerSum += damage;
        binDamages.push({ lifeFactor, allowableCycles, damage });
    }

    return { minerSum, binDamages };
}

/**
 * Iteratively determines the safety factor S for a given stress spectrum per ISO 6336-6:2019 Section 5.4, Figure 7.
 * Converges until 0.99 <= U(S) <= 1.00 (targeting [0.999, 1.000] within the Figure 7 band for high accuracy).
 *
 * @param {Array<Object>} bins - Array of { stress: number, refStress: number, cycles: number }
 * @param {'pitting'|'bending'} mode - Failure mode
 * @param {string} [material='Eh'] - Gear material designation
 * @returns {Object} { safetyFactor: number, minerSumAtS: number, iterations: number, converged: boolean }
 */
function iterateSafetyFactorISO6336_6(bins, mode = 'pitting', material = 'Eh') {
    const hasLoad = Array.isArray(bins) && bins.some(b => (Number(b.cycles) || 0) > 0 && (Number(b.stress) || 0) > 0 && (Number(b.refStress) || 0) > 0);
    if (!hasLoad) {
        return { safetyFactor: 99.99, minerSumAtS: 0, iterations: 0, converged: true };
    }

    const evalU = (s) => calculateMinerSumISO6336_6(bins, s, mode, material).minerSum;

    // Step 1: Bracket S such that U(sLow) < 0.999 and U(sHigh) > 1.0
    let sLow = 0.5;
    let sHigh = 2.0;
    let uLow = evalU(sLow);
    let uHigh = evalU(sHigh);

    let guard = 0;
    while (uLow >= 0.999 && sLow > 1e-4 && guard < 40) {
        sHigh = sLow;
        uHigh = uLow;
        sLow *= 0.5;
        uLow = evalU(sLow);
        guard++;
    }

    guard = 0;
    while (uHigh < 1.0 && sHigh < 100.0 && guard < 40) {
        sLow = sHigh;
        uLow = uHigh;
        sHigh *= 2.0;
        uHigh = evalU(sHigh);
        guard++;
    }

    // Edge cases outside practical bounds
    if (uHigh < 0.99) {
        return { safetyFactor: sHigh, minerSumAtS: uHigh, iterations: guard, converged: false };
    }
    if (uLow > 1.0) {
        return { safetyFactor: sLow, minerSumAtS: uLow, iterations: guard, converged: false };
    }

    // Step 2: Bisection per ISO 6336-6 Figure 7 (strictly inside [0.99, 1.00], targeting [0.999, 1.000])
    let sMid = 0.5 * (sLow + sHigh);
    let uMid = evalU(sMid);
    let iterations = 0;
    const maxIterations = 60;

    while (iterations < maxIterations) {
        iterations++;
        if (uMid <= 1.0 && uMid >= 0.999) {
            return { safetyFactor: sMid, minerSumAtS: uMid, iterations, converged: true };
        }
        if (uMid > 1.0) {
            sHigh = sMid;
        } else {
            sLow = sMid;
        }
        sMid = 0.5 * (sLow + sHigh);
        uMid = evalU(sMid);

        if ((sHigh - sLow) < 1e-7) {
            break;
        }
    }

    return {
        safetyFactor: sMid,
        minerSumAtS: uMid,
        iterations,
        converged: (uMid >= 0.99 && uMid <= 1.0)
    };
}

/**
 * Computes full ISO 6336-6:2019 variable-load rating for one gear and one failure mode.
 *
 * @param {Object} params
 * @param {Array<Object>} params.bins - Array of { stress: number, refStress: number, cycles: number }
 * @param {'pitting'|'bending'} params.mode - Failure mode
 * @param {string} [params.material='Eh'] - Material designation
 * @param {number} [params.targetLifeHours=20000] - Target design life L_h (hours)
 * @returns {Object} {
 *   safetyFactor, minerSumAt1, minerSumAtS, expectedHours, expectedCycles,
 *   isInfinite, formatted, staticSafety, maxStress, totalCycles, iterations, converged
 * }
 */
function calculateVariableLoadRatingISO6336_6(params = {}) {
    const bins = Array.isArray(params.bins) ? params.bins : [];
    const mode = params.mode === 'bending' ? 'bending' : 'pitting';
    const material = (params.material || 'Eh').trim();
    const targetLifeHours = Math.max(0, Number(params.targetLifeHours) || 20000);
    const curveParams = (mode === 'bending')
        ? getBendingSNCurveParams(material)
        : getPittingSNCurveParams(material);

    // 1. Miner sum at S = 1.0 (actual unscaled load spectrum over targetLifeHours)
    const atOne = calculateMinerSumISO6336_6(bins, 1.0, mode, material);
    const minerSumAt1 = atOne.minerSum;

    // 2. Total cycles & maximum stress for static plastic yielding check (Clause 5.1 & Annex C.3)
    let totalCycles = 0;
    let maxStress = 0;
    let refAtMaxStress = 0;
    for (let i = 0; i < bins.length; i++) {
        const c = Number(bins[i].cycles) || 0;
        const st = Number(bins[i].stress) || 0;
        const rf = Number(bins[i].refStress) || 0;
        totalCycles += c;
        if (c > 0 && st > maxStress) {
            maxStress = st;
            refAtMaxStress = rf;
        }
    }

    const staticSafety = (maxStress > 0 && refAtMaxStress > 0)
        ? ((refAtMaxStress * curveParams.statFactor) / maxStress)
        : 99.99;

    // 3. Expected service life (since n_i scales linearly with operating hours, U = 1 at L_h / U(1.0))
    const expectedHours = (minerSumAt1 > 0 && isFinite(minerSumAt1))
        ? (targetLifeHours / minerSumAt1)
        : (minerSumAt1 === 0 ? Infinity : 0);
    const expectedCycles = (minerSumAt1 > 0 && isFinite(minerSumAt1))
        ? (totalCycles / minerSumAt1)
        : Infinity;
    const isInfinite = !isFinite(expectedHours) || expectedHours >= 100000;
    const overloadLabel = mode === 'bending' ? 'Immediate yield/fracture' : 'Immediate overload';
    const formatted = (totalCycles <= 0 && maxStress <= 0)
        ? '--'
        : formatExpectedLifeHours(expectedHours, isInfinite, overloadLabel);

    // 4. Iterative safety factor per ISO 6336-6 Section 5.4 Figure 7
    const iterRes = iterateSafetyFactorISO6336_6(bins, mode, material);

    return {
        safetyFactor: iterRes.safetyFactor,
        minerSumAt1,
        minerSumAtS: iterRes.minerSumAtS,
        expectedHours,
        expectedCycles,
        isInfinite,
        formatted,
        staticSafety,
        maxStress,
        totalCycles,
        iterations: iterRes.iterations,
        converged: iterRes.converged
    };
}

/**
 * Calculates expected number of cycles and operating hours before pitting failure (SH = 1.0)
 * under constant (single-stage) load.
 * Inverts the ISO 6336-2:2019 Clause 11.3 S-N curve (ZNT).
 *
 * @param {Object} params
 * @param {number} params.sigma_H - Actual contact stress (MPa)
 * @param {number} params.sigma_HP_ref - Permissible contact stress evaluated at ZNT = 1.0 (MPa)
 * @param {string} [params.material='Eh'] - Gear material
 * @param {number} [params.speedRpm=1440] - Rotational speed (RPM)
 * @param {number} [params.meshCyclesPerRev=1] - Mesh contacts per revolution
 * @returns {Object} { cycles: number, hours: number, isInfinite: boolean, formatted: string }
 */
function calculateExpectedLifetimePitting(params = {}) {
    const sigma_H = Number(params.sigma_H) || 0;
    const sigma_HP_ref = Number(params.sigma_HP_ref) || 0;
    const mat = (params.material || 'Eh').trim();
    const speedRpm = Math.max(0, Number(params.speedRpm) || 0);
    const meshCyclesPerRev = Math.max(1, Number(params.meshCyclesPerRev) || 1);

    if (sigma_H <= 0 || sigma_HP_ref <= 0 || speedRpm <= 0) {
        return { cycles: 0, hours: 0, isInfinite: false, formatted: '--' };
    }

    // Required ZNT so that sigma_HP = sigma_H
    const ZNT_req = sigma_H / sigma_HP_ref;
    const curve = getPittingSNCurveParams(mat);

    let cycles;
    let isInfinite = false;

    if (ZNT_req <= curve.longFactor) {
        isInfinite = true;
        cycles = curve.NL_long;
    } else if (ZNT_req <= 1.0) {
        cycles = curve.NL_ref * Math.pow(ZNT_req, -curve.pLong);
        if (cycles >= 1e9) isInfinite = true;
    } else if (ZNT_req <= curve.statFactor) {
        cycles = curve.NL_ref * Math.pow(ZNT_req, -curve.pFinite);
    } else {
        cycles = Math.max(1, curve.NL_stat * (curve.statFactor / ZNT_req));
    }

    const hours = cycles / (speedRpm * 60.0 * meshCyclesPerRev);
    const formatted = formatExpectedLifeHours(hours, isInfinite, 'Immediate overload');

    return { cycles, hours, isInfinite, formatted };
}

/**
 * Calculates expected number of cycles and operating hours before tooth bending failure (SF = 1.0)
 * under constant (single-stage) load.
 * Inverts the ISO 6336-3:2019 Clause 12.3 S-N curve (YNT).
 *
 * @param {Object} params
 * @param {number} params.sigma_F - Actual tooth root stress (MPa)
 * @param {number} params.sigma_FP_ref - Permissible bending stress evaluated at YNT = 1.0 (MPa)
 * @param {string} [params.material='Eh'] - Gear material
 * @param {number} [params.speedRpm=1440] - Rotational speed (RPM)
 * @param {number} [params.meshCyclesPerRev=1] - Mesh contacts per revolution
 * @returns {Object} { cycles: number, hours: number, isInfinite: boolean, formatted: string }
 */
function calculateExpectedLifetimeBending(params = {}) {
    const sigma_F = Number(params.sigma_F) || 0;
    const sigma_FP_ref = Number(params.sigma_FP_ref) || 0;
    const mat = (params.material || 'Eh').trim();
    const speedRpm = Math.max(0, Number(params.speedRpm) || 0);
    const meshCyclesPerRev = Math.max(1, Number(params.meshCyclesPerRev) || 1);

    if (sigma_F <= 0 || sigma_FP_ref <= 0 || speedRpm <= 0) {
        return { cycles: 0, hours: 0, isInfinite: false, formatted: '--' };
    }

    // Required YNT so that sigma_FP = sigma_F
    const YNT_req = sigma_F / sigma_FP_ref;
    const curve = getBendingSNCurveParams(mat);

    let cycles;
    let isInfinite = false;

    if (YNT_req <= curve.longFactor) {
        isInfinite = true;
        cycles = curve.NL_long;
    } else if (YNT_req <= 1.0) {
        cycles = curve.NL_ref * Math.pow(YNT_req, -curve.pLong);
        if (cycles >= 1e9) isInfinite = true;
    } else if (YNT_req <= curve.statFactor) {
        cycles = curve.NL_ref * Math.pow(YNT_req, -curve.pFinite);
    } else {
        cycles = Math.max(1, curve.NL_stat * (curve.statFactor / YNT_req));
    }

    const hours = cycles / (speedRpm * 60.0 * meshCyclesPerRev);
    const formatted = formatExpectedLifeHours(hours, isInfinite, 'Immediate yield/fracture');

    return { cycles, hours, isInfinite, formatted };
}

if (typeof window !== 'undefined') {
    window.getPittingSNCurveParams = getPittingSNCurveParams;
    window.getBendingSNCurveParams = getBendingSNCurveParams;
    window.calculateCyclesToFailureISO6336_6 = calculateCyclesToFailureISO6336_6;
    window.calculateMinerSumISO6336_6 = calculateMinerSumISO6336_6;
    window.iterateSafetyFactorISO6336_6 = iterateSafetyFactorISO6336_6;
    window.calculateVariableLoadRatingISO6336_6 = calculateVariableLoadRatingISO6336_6;
    window.calculateExpectedLifetimePitting = calculateExpectedLifetimePitting;
    window.calculateExpectedLifetimeBending = calculateExpectedLifetimeBending;
}
