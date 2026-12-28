/**
 * ISO 21771:2007 Calculations
 * Basic Data and Profile Calculations
 */

function calculateReferenceDiameter(z, mn, beta) {
    if (isNaN(z) || isNaN(mn) || isNaN(beta) || z === 0 || mn <= 0 || beta < 0 || beta >= 90) {
        return { success: false, error: 'Invalid limits.' };
    }
    const betaRadians = beta * (Math.PI / 180);
    const cosBeta = Math.cos(betaRadians);
    if (cosBeta <= 0) {
        return { success: false, error: 'Helix angle too large.' };
    }
    return { success: true, value: (Math.abs(z) * mn) / cosBeta };
}

/**
 * Calculates the base diameter (db).
 * Formula: db = d * cos(alpha_t)
 * @param {number} d - Reference diameter (mm)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @returns {Object} result - { success: boolean, value: number (mm), error: string }
 */
function calculateBaseDiameter(d, alpha_t) {
    if (isNaN(d) || isNaN(alpha_t)) {
        return { success: false, error: 'Invalid inputs.' };
    }
    const alphaTRad = alpha_t * (Math.PI / 180);
    return { success: true, value: d * Math.cos(alphaTRad) };
}

// Calculate standard center distance that will be suggested to the user
// Formula: aw = (z1 + z2) * mn / (2 * cos(beta))
function calculateStandardCenterDistance(z1, z2, mn, beta) {
    if (isNaN(z1) || isNaN(z2) || isNaN(mn) || isNaN(beta) || z1 === 0 || z2 === 0 || mn <= 0 || beta < 0 || beta >= 90) {
        return { success: false, error: 'Invalid config.' };
    }
    const betaRadians = beta * (Math.PI / 180);
    const cosBeta = Math.cos(betaRadians);
    if (cosBeta <= 0) {
        return { success: false, error: 'Helix angle too large.' };
    }
    return { success: true, value: Math.abs((z1 + z2) / 2) * mn / cosBeta };
}
function calculateWorkingTransversePressureAngle(z1, z2, mn, alpha_t, aw, beta) {
    if (isNaN(z1) || isNaN(z2) || isNaN(mn) || isNaN(alpha_t) || isNaN(aw) || isNaN(beta) || aw === 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const betaRadians = beta * (Math.PI / 180);
    const alphaTRadians = alpha_t * (Math.PI / 180);
    const cosBeta = Math.cos(betaRadians);

    if (cosBeta <= 0) {
        return { success: false, error: 'Helix angle too large.' };
    }

    // Formula calculation based on the ISO 21771:2007 equation 54:
    // alpha_wt = arccos[ abs(z1 + z2) * ( (mn * cos(alpha_t)) / (2 * abs(aw) * cos(beta)) ) ]
    const valueInsideAcos = Math.abs(z1 + z2) * ((mn * Math.cos(alphaTRadians)) / (2 * Math.abs(aw) * cosBeta));

    if (valueInsideAcos > 1 || valueInsideAcos < -1) {
        return { success: false, error: 'Domain error: Invalid geometry for arccos.' };
    }

    const alphaWtRadians = Math.acos(valueInsideAcos);
    const alphaWtDegrees = alphaWtRadians * (180 / Math.PI);

    return { success: true, value: alphaWtDegrees };
}

// Involute function: inv(alpha) = tan(alpha) - alpha (where alpha is in radians)
function involute(alphaDegrees) {
    const alphaRad = alphaDegrees * (Math.PI / 180);
    return Math.tan(alphaRad) - alphaRad;
}

// Rearranged sum of profile shift coefficients to solve for x2
// Equation: x1 + x2 = ((z1 + z2) * (inv(alpha_wt) - inv(alpha_t))) / (2 * tan(alpha_n))
// Therefore: x2 = [ ((z1 + z2) * (inv(alpha_wt) - inv(alpha_t))) / (2 * tan(alpha_n)) ] - x1
function calculateProfileShiftCoefficient2(z1, z2, alpha_wt, alpha_t, alpha_n, x1) {
    if (isNaN(z1) || isNaN(z2) || isNaN(alpha_wt) || isNaN(alpha_t) || isNaN(alpha_n) || isNaN(x1)) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const invAlphaWt = involute(alpha_wt);
    const invAlphaT = involute(alpha_t);
    const alphaNRad = alpha_n * (Math.PI / 180);
    const tanAlphaN = Math.tan(alphaNRad);

    if (tanAlphaN === 0) {
        return { success: false, error: 'Tangent of normal pressure angle is zero.' };
    }

    const sumX = ((z1 + z2) * (invAlphaWt - invAlphaT)) / (2 * tanAlphaN);
    const x2 = sumX - x1;

    return { success: true, value: x2 };
}
// Generating profile shift coefficient: xE = X - ((sn_reduction / 2) / tan(alpha_n)) / mn
function calculateGeneratingProfileShift(x, sn_reduction, mn, alpha_n) {
    if (isNaN(x) || isNaN(sn_reduction) || isNaN(mn) || isNaN(alpha_n) || mn <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const alphaNRad = alpha_n * (Math.PI / 180);
    const tanAlphaN = Math.tan(alphaNRad);

    if (tanAlphaN === 0) {
        return { success: false, error: 'Tangent of pressure angle is zero.' };
    }

    // xE = X - ((sn_reduction / 2) / tan(alpha_n)) / mn
    const xE = x - ((sn_reduction / 2) / tanAlphaN) / mn;

    return { success: true, value: xE };
}

// Transverse circular tooth thickness: st = (mn / cos(beta)) * (PI/2 + 2 * xE * tan(alpha_n))
function calculateTransverseToothThickness(mn, beta, xE, alpha_n) {
    if (isNaN(mn) || isNaN(beta) || isNaN(xE) || isNaN(alpha_n) || mn <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const betaRad = beta * (Math.PI / 180);
    const cosBeta = Math.cos(betaRad);

    if (cosBeta <= 0) {
        return { success: false, error: 'Helix angle too large.' };
    }

    const alphaNRad = alpha_n * (Math.PI / 180);
    const tanAlphaN = Math.tan(alphaNRad);

    const st = (mn / cosBeta) * (Math.PI / 2 + 2 * xE * tanAlphaN);

    return { success: true, value: st };
}

// V-circle diameter: dv = d + 2 * (z / |z|) * xE * mn
function calculateVCircleDiameter(d, z, xE, mn) {
    if (isNaN(d) || isNaN(z) || isNaN(xE) || isNaN(mn) || z === 0 || mn <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const sign = z / Math.abs(z); // +1 for external, -1 for internal
    const dv = d + 2 * sign * xE * mn;

    return { success: true, value: dv };
}

/**
 * Calculates the root diameter (df).
 * Formula: df = d - 2 * (abs(z)/z) * (hfP_coeff * mn - xE * mn)
 * @param {number} d - Reference diameter (mm)
 * @param {number} z - Number of teeth
 * @param {number} hfP_coeff - Dedendum coefficient (hfP*)
 * @param {number} xE - Generating profile shift coefficient
 * @param {number} mn - Normal module (mm)
 * @returns {Object} result - { success: boolean, value: number (mm), error: string }
 */
function calculateRootDiameter(d, z, hfP_coeff, xE, mn) {
    if (isNaN(d) || isNaN(z) || isNaN(hfP_coeff) || isNaN(xE) || isNaN(mn) || z === 0 || mn <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const sign = z / Math.abs(z);
    // df = d - 2 * sign * (hfP_coeff * mn - xE * mn)
    const df = d - 2 * sign * (hfP_coeff * mn - xE * mn);

    return { success: true, value: df };
    // Note that this calculation calculates the theoretical generated root diameters in the absence of the "additional root diameter tolerance".
    // The "additional root diameter tolerance" is used to calculate the min and max root diameters that are shown in the web UI and in the report.
}

/**
 * Calculates the tip diameter (da).
 * Formula: da = d + 2 * (abs(z)/z) * (haP_coeff + x + k) * mn
 * @param {number} d - Reference diameter (mm)
 * @param {number} z - Number of teeth
 * @param {number} haP_coeff - Addendum coefficient (haP*)
 * @param {number} x - Profile shift coefficient
 * @param {number} k - Tip alteration coefficient
 * @param {number} mn - Normal module (mm)
 * @returns {Object} result - { success: boolean, value: number (mm), error: string }
 */
function calculateTipDiameter(d, z, haP_coeff, x, k, mn) {
    if (isNaN(d) || isNaN(z) || isNaN(haP_coeff) || isNaN(x) || isNaN(k) || isNaN(mn) || z === 0 || mn <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const sign = z / Math.abs(z);
    // da = d + 2 * sign * (haP_coeff + x + k) * mn
    const da = d + 2 * sign * (haP_coeff + x + k) * mn;

    return { success: true, value: da };
}

/**
 * Calculates the active root diameter (dNf).
 * Formula (69): dNfA = sqrt( (2 * aw * sin(alpha_wt) - (zA / |zA|) * sqrt(daB^2 - dbB^2) )^2 + dbA^2 )
 * @param {number} aw - Working center distance (mm)
 * @param {number} alpha_wt - Working transverse pressure angle (degrees)
 * @param {number} dbA - Base diameter of the gear for which dNf is being calculated (mm)
 * @param {number} dbB - Base diameter of the mating gear (mm)
 * @param {number} daB - Tip diameter of the mating gear (mm)
 * @param {number} zA - Number of teeth of the gear for which dNf is being calculated
 * @returns {Object} result - { success: boolean, value: number (mm), error: string }
 */
function calculateActiveRootDiameter(aw, alpha_wt, dbA, dbB, daB, zA) {
    if (isNaN(aw) || isNaN(alpha_wt) || isNaN(dbA) || isNaN(dbB) || isNaN(daB) || isNaN(zA) || zA === 0) {
        return { success: false, error: 'Invalid inputs.' };
    }
    const alphaWtRad = alpha_wt * (Math.PI / 180);
    const sign = zA / Math.abs(zA);

    const rootTerm1 = Math.pow(daB, 2) - Math.pow(dbB, 2);
    if (rootTerm1 < 0) {
        return { success: false, error: 'Invalid tip/base diameter ratio.' };
    }

    const innerTerm = 2 * aw * Math.sin(alphaWtRad) - sign * Math.sqrt(rootTerm1);
    const dNfA = Math.sqrt(Math.pow(innerTerm, 2) + Math.pow(dbA, 2));

    return { success: true, value: dNfA };
}

/**
 * Calculates the radial involute reserve between the active root diameter (dNf)
 * and the root form diameter (dFf).
 * External gears (z > 0): reserve = (dNf - dFf) / 2
 * Internal gears (z < 0): reserve = (dFf - dNf) / 2
 * @param {number} dNf - Active root diameter (mm)
 * @param {number} dFf - Root form diameter (mm)
 * @param {number} z - Number of teeth (positive for external, negative for internal)
 * @returns {Object} result - { success: boolean, value: number (mm), error?: string }
 */
function calculateReserve(dNf, dFf, z) {
    if (isNaN(dNf) || isNaN(dFf) || isNaN(z) || z === 0) {
        return { success: false, error: 'Invalid inputs.' };
    }
    const sign = z / Math.abs(z);
    return { success: true, value: sign * (dNf - dFf) / 2 };
}

/**
 * Calculates the tight mesh (zero-backlash) center distance and working transverse pressure angle
 * using the minimum generating profile shifts (xE_min) of the two mating gears.
 * Formula:
 *   inv(alpha_wt_tight) = inv(alpha_t) + 2 * tan(alpha_n) * (xE1_min + xE2_min) / (z1 + z2)
 *   aw_tight = a * cos(alpha_t) / cos(alpha_wt_tight)
 *
 * @param {number} z1 - Number of teeth of gear 1
 * @param {number} z2 - Number of teeth of gear 2 (negative for internal gear)
 * @param {number} mn - Normal module (mm)
 * @param {number} alpha_n - Normal pressure angle (degrees)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @param {number} beta - Helix angle (degrees)
 * @param {number} xE1_min - Generating profile shift at minimum tooth thickness for gear 1
 * @param {number} xE2_min - Generating profile shift at minimum tooth thickness for gear 2
 * @returns {Object} result - { success: boolean, value: number (mm), alpha_wt_tight: number (deg), error?: string }
 */
function calculateTightMeshCenterDistance(z1, z2, mn, alpha_n, alpha_t, beta, xE1_min, xE2_min) {
    if (isNaN(z1) || isNaN(z2) || isNaN(mn) || isNaN(alpha_n) || isNaN(alpha_t) || isNaN(beta) ||
        isNaN(xE1_min) || isNaN(xE2_min) || z1 === 0 || z2 === 0 || (z1 + z2) === 0 || mn <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const stdRes = calculateStandardCenterDistance(z1, z2, mn, Math.abs(beta));
    if (!stdRes.success) {
        return { success: false, error: stdRes.error };
    }

    const alphaNRad = alpha_n * (Math.PI / 180);
    const alphaTRad = alpha_t * (Math.PI / 180);
    const invAlphaT = involute(alpha_t);

    const invAlphaWtTight = invAlphaT + (2 * Math.tan(alphaNRad) * (xE1_min + xE2_min)) / (z1 + z2);
    if (invAlphaWtTight < 0) {
        return { success: false, error: 'Negative involute value for tight mesh pressure angle.' };
    }

    const alphaWtTightRes = inverseInvolute(invAlphaWtTight);
    if (!alphaWtTightRes.success) {
        return { success: false, error: alphaWtTightRes.error };
    }

    const alphaWtTightDeg = alphaWtTightRes.value;
    const alphaWtTightRad = alphaWtTightDeg * (Math.PI / 180);
    const cosAlphaWtTight = Math.cos(alphaWtTightRad);
    if (cosAlphaWtTight <= 0) {
        return { success: false, error: 'Invalid tight mesh pressure angle.' };
    }

    const aw_tight = stdRes.value * (Math.cos(alphaTRad) / cosAlphaWtTight);

    return {
        success: true,
        value: aw_tight,
        alpha_wt_tight: alphaWtTightDeg
    };
}

/**
 * Calculates parameters for the Line of Action distances, single/double tooth contact
 * diameters (HPSTC/LPSTC or HPDTC/LPDTC), and transverse contact ratio (epsilon_alpha).
 * The distances are evaluated from the interference points T1 and T2 per ISO 21771:2007 Section 5.4.5.
 * @param {number} aw - Working center distance (mm)
 * @param {number} alpha_wt - Working transverse pressure angle at aw (degrees)
 * @param {number} db1 - Base diameter of gear 1 (mm)
 * @param {number} db2 - Base diameter of gear 2 (mm)
 * @param {number} da1 - Tip diameter of gear 1 (mm, active tip diameter dNa1 = da1)
 * @param {number} da2 - Tip diameter of gear 2 (mm, active tip diameter dNa2 = da2)
 * @param {number} p_bt - Transverse base pitch (mm)
 * @param {number} z2 - Number of teeth of gear 2 (positive for external, negative for internal)
 * @returns {Object} result - containing line of action parameters, diameters, and contact ratio
 */
function calculateLineOfActionDistances(aw, alpha_wt, db1, db2, da1, da2, p_bt, z2) {
    if (isNaN(aw) || isNaN(alpha_wt) || isNaN(db1) || isNaN(db2) || isNaN(da1) || isNaN(da2) || isNaN(p_bt) || isNaN(z2) || z2 === 0 || p_bt <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const rad1 = Math.pow(da1, 2) - Math.pow(db1, 2);
    const rad2 = Math.pow(da2, 2) - Math.pow(db2, 2);
    if (rad1 < 0 || rad2 < 0) {
        return { success: false, error: 'Tip diameter smaller than base diameter.' };
    }

    const alphaWtRad = alpha_wt * (Math.PI / 180);
    const sign = z2 / Math.abs(z2);

    // Formula (81), T1C, Gear 1 roll length at its Operating Pitch Diameter
    const rho_C1 = 0.5 * db1 * Math.tan(alphaWtRad);

    // Formula (82), T2C, Gear 2 roll length at its Operating Pitch Diameter
    const rho_C2 = 0.5 * sign * db2 * Math.tan(alphaWtRad);

    // Formula (83), T2A, Gear 2 roll length at its Tip Diameter
    const rho_A2 = 0.5 * sign * Math.sqrt(rad2);

    // Formula (84), T1E, Gear 1 roll length at its Tip Diameter
    const rho_E1 = 0.5 * Math.sqrt(rad1);

    // Formula (85), T1B, Gear 1 roll length at point B
    const rho_B1 = rho_E1 - p_bt;

    // Formula (86), T2D, Gear 2 roll length at point D
    const rho_D2 = rho_A2 - p_bt;

    // Formula (87), T1T2, distance between the two gears along the line of action
    const T1T2 = sign * aw * Math.sin(alphaWtRad);

    // Roll lengths at corresponding points on mating gears
    const rho_A1 = T1T2 - rho_A2;
    const rho_E2 = T1T2 - rho_E1;
    const rho_D1 = T1T2 - rho_D2;
    const rho_B2 = T1T2 - rho_B1;

    // Formula (88), Gear 1 diameter at point D
    const d_D1 = Math.sqrt(Math.pow(db1, 2) + 4 * Math.pow(rho_D1, 2));

    // Formula (89), Gear 1 diameter at point B
    const d_B1 = Math.sqrt(Math.pow(db1, 2) + 4 * Math.pow(rho_B1, 2));

    // Formula (90), Gear 2 diameter at point B
    const d_B2 = Math.sqrt(Math.pow(db2, 2) + 4 * Math.pow(rho_B2, 2));

    // Formula (91), Gear 2 diameter at point D
    const d_D2 = Math.sqrt(Math.pow(db2, 2) + 4 * Math.pow(rho_D2, 2));

    // Path of contact lengths: approach (g_f1), recess (g_a1), and total length (g_alpha)
    const g_f1 = rho_C1 - rho_A1;
    const g_a1 = rho_E1 - rho_C1;
    const g_alpha = rho_E1 + rho_A2 - T1T2;

    // Transverse contact ratio (epsilon_alpha)
    const epsilon_alpha = g_alpha / p_bt;

    // HPSTC/HPDTC is always closest to the tip diameter; LPSTC/LPDTC is always closest to the root diameter.
    // For external gears (z > 0), tip diameter > root diameter -> HPSTC = max(d_B, d_D), LPSTC = min(d_B, d_D).
    // For internal gears (z < 0), tip diameter < root diameter -> HPSTC = min(d_B, d_D), LPSTC = max(d_B, d_D).
    const hpstc1 = Math.max(d_B1, d_D1);
    const lpstc1 = Math.min(d_B1, d_D1);
    const hpstc2 = (sign > 0) ? Math.max(d_B2, d_D2) : Math.min(d_B2, d_D2);
    const lpstc2 = (sign > 0) ? Math.min(d_B2, d_D2) : Math.max(d_B2, d_D2);

    return {
        success: true,
        distances: {
            rho_C1: rho_C1,
            rho_C2: rho_C2,
            rho_A1: rho_A1,
            rho_A2: rho_A2,
            rho_E1: rho_E1,
            rho_E2: rho_E2,
            rho_B1: rho_B1,
            rho_B2: rho_B2,
            rho_D1: rho_D1,
            rho_D2: rho_D2,
            T1T2: T1T2,
            g_f1: g_f1,
            g_a1: g_a1,
            g_alpha: g_alpha
        },
        diameters: {
            d_D1: d_D1,
            d_B1: d_B1,
            d_B2: d_B2,
            d_D2: d_D2,
            hpstc1: hpstc1,
            lpstc1: lpstc1,
            hpstc2: hpstc2,
            lpstc2: lpstc2
        },
        epsilon_alpha: epsilon_alpha
    };
}

/**
 * Calculates the overlap ratio (epsilon_beta) per ISO 21771:2007 Section 5.4.5.3, Formula (97).
 * Formula: epsilon_beta = (b_w * sin(|beta|)) / (pi * mn)
 * @param {number} bw - Effective (working) facewidth of the gear pair (mm)
 * @param {number} beta - Helix angle at reference diameter (degrees)
 * @param {number} mn - Normal module (mm)
 * @returns {Object} result - { success: boolean, value: number, error?: string }
 */
function calculateOverlapRatio(bw, beta, mn) {
    if (isNaN(bw) || isNaN(beta) || isNaN(mn) || bw < 0 || mn <= 0 || Math.abs(beta) >= 90) {
        return { success: false, error: 'Invalid inputs.' };
    }
    const betaRad = Math.abs(beta) * (Math.PI / 180);
    const epsBeta = (bw * Math.sin(betaRad)) / (Math.PI * mn);
    return { success: true, value: epsBeta };
}

/**
 * Evaluates min, mean, and max HPSTC/LPSTC (or HPDTC/LPDTC) and min/max transverse, overlap,
 * and total contact ratios across the center distance, tip diameter, and facewidth tolerance ranges.
 *
 * @param {number} awMin - Minimum working center distance (mm)
 * @param {number} awMax - Maximum working center distance (mm)
 * @param {number} mn - Normal module (mm)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @param {number} beta - Helix angle (degrees)
 * @param {number} db1 - Base diameter of gear 1 (mm)
 * @param {number} db2 - Base diameter of gear 2 (mm)
 * @param {number} da1Min - Minimum tip diameter of gear 1 (mm)
 * @param {number} da1Max - Maximum tip diameter of gear 1 (mm)
 * @param {number} da2Min - Minimum tip diameter of gear 2 (mm)
 * @param {number} da2Max - Maximum tip diameter of gear 2 (mm)
 * @param {number} z1 - Number of teeth of gear 1
 * @param {number} z2 - Number of teeth of gear 2 (negative for internal gear)
 * @param {number} [b1Min=0] - Minimum facewidth of gear 1 (mm)
 * @param {number} [b1Max=0] - Maximum facewidth of gear 1 (mm)
 * @param {number} [b2Min=0] - Minimum facewidth of gear 2 (mm)
 * @param {number} [b2Max=0] - Maximum facewidth of gear 2 (mm)
 * @returns {Object} result - min/max contact ratios and min/mean/max HPSTC & LPSTC for both gears
 */
function calculateMeshContactParameters(awMin, awMax, mn, alpha_t, beta, db1, db2, da1Min, da1Max, da2Min, da2Max, z1, z2, b1Min = 0, b1Max = 0, b2Min = 0, b2Max = 0) {
    if (isNaN(awMin) || isNaN(awMax) || isNaN(mn) || isNaN(alpha_t) || isNaN(beta) ||
        isNaN(db1) || isNaN(db2) || isNaN(da1Min) || isNaN(da1Max) || isNaN(da2Min) || isNaN(da2Max) ||
        isNaN(z1) || isNaN(z2) || z1 === 0 || z2 === 0 || mn <= 0 || awMin <= 0 || awMax <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const betaRad = Math.abs(beta) * (Math.PI / 180);
    const alphaTRad = alpha_t * (Math.PI / 180);
    const cosBeta = Math.cos(betaRad);
    if (cosBeta <= 0) {
        return { success: false, error: 'Helix angle too large.' };
    }

    // Transverse base pitch p_et = p_bt = pi * m_t * cos(alpha_t)
    const p_bt = (Math.PI * mn * Math.cos(alphaTRad)) / cosBeta;

    const awList = [awMin, awMax];
    const da1List = [da1Min, da1Max];
    const da2List = [da2Min, da2Max];

    let epsMin = Infinity, epsMax = -Infinity;
    let hpstc1Min = Infinity, hpstc1Max = -Infinity;
    let lpstc1Min = Infinity, lpstc1Max = -Infinity;
    let hpstc2Min = Infinity, hpstc2Max = -Infinity;
    let lpstc2Min = Infinity, lpstc2Max = -Infinity;
    let validCount = 0;

    for (const aw of awList) {
        const awRes = calculateWorkingTransversePressureAngle(z1, z2, mn, alpha_t, aw, Math.abs(beta));
        if (!awRes.success) continue;

        for (const da1 of da1List) {
            for (const da2 of da2List) {
                const loaRes = calculateLineOfActionDistances(aw, awRes.value, db1, db2, da1, da2, p_bt, z2);
                if (!loaRes.success) continue;

                validCount++;
                const eps = loaRes.epsilon_alpha;
                const { hpstc1, lpstc1, hpstc2, lpstc2 } = loaRes.diameters;

                if (eps < epsMin) epsMin = eps;
                if (eps > epsMax) epsMax = eps;

                if (hpstc1 < hpstc1Min) hpstc1Min = hpstc1;
                if (hpstc1 > hpstc1Max) hpstc1Max = hpstc1;
                if (lpstc1 < lpstc1Min) lpstc1Min = lpstc1;
                if (lpstc1 > lpstc1Max) lpstc1Max = lpstc1;

                if (hpstc2 < hpstc2Min) hpstc2Min = hpstc2;
                if (hpstc2 > hpstc2Max) hpstc2Max = hpstc2;
                if (lpstc2 < lpstc2Min) lpstc2Min = lpstc2;
                if (lpstc2 > lpstc2Max) lpstc2Max = lpstc2;
            }
        }
    }

    if (validCount === 0) {
        return { success: false, error: 'Failed to evaluate line of action parameters.' };
    }

    const epsMean = 0.5 * (epsMin + epsMax);

    // Exact nominal HPSTC / LPSTC at nominal center distance and nominal tip diameters
    const awNom = 0.5 * (awMin + awMax);
    const da1Nom = 0.5 * (da1Min + da1Max);
    const da2Nom = 0.5 * (da2Min + da2Max);
    let hpstc1Nom = 0.5 * (hpstc1Min + hpstc1Max);
    let lpstc1Nom = 0.5 * (lpstc1Min + lpstc1Max);
    let hpstc2Nom = 0.5 * (hpstc2Min + hpstc2Max);
    let lpstc2Nom = 0.5 * (lpstc2Min + lpstc2Max);
    const awNomRes = calculateWorkingTransversePressureAngle(z1, z2, mn, alpha_t, awNom, Math.abs(beta));
    if (awNomRes.success) {
        const loaNomRes = calculateLineOfActionDistances(awNom, awNomRes.value, db1, db2, da1Nom, da2Nom, p_bt, z2);
        if (loaNomRes.success && loaNomRes.diameters) {
            hpstc1Nom = loaNomRes.diameters.hpstc1;
            lpstc1Nom = loaNomRes.diameters.lpstc1;
            hpstc2Nom = loaNomRes.diameters.hpstc2;
            lpstc2Nom = loaNomRes.diameters.lpstc2;
        }
    }

    // Effective (working) facewidth b_w = min(b_A, b_B) across facewidth tolerances
    const validBw = !isNaN(b1Min) && !isNaN(b1Max) && !isNaN(b2Min) && !isNaN(b2Max) && b1Max > 0 && b2Max > 0;
    const bwMin = validBw ? Math.max(0, Math.min(b1Min, b2Min)) : 0;
    const bwMax = validBw ? Math.max(0, Math.min(b1Max, b2Max)) : 0;

    const epsBetaMinRes = calculateOverlapRatio(bwMin, beta, mn);
    const epsBetaMaxRes = calculateOverlapRatio(bwMax, beta, mn);
    const epsBetaMin = epsBetaMinRes.success ? epsBetaMinRes.value : 0;
    const epsBetaMax = epsBetaMaxRes.success ? epsBetaMaxRes.value : 0;
    const epsBetaMean = 0.5 * (epsBetaMin + epsBetaMax);

    // Total contact ratio: epsilon_gamma = epsilon_alpha + epsilon_beta (ISO 21771 Formula 98)
    const epsGammaMin = epsMin + epsBetaMin;
    const epsGammaMax = epsMax + epsBetaMax;
    const epsGammaMean = 0.5 * (epsGammaMin + epsGammaMax);

    return {
        success: true,
        p_bt: p_bt,
        bwMin: bwMin,
        bwMax: bwMax,
        epsAlphaMin: epsMin,
        epsAlphaMax: epsMax,
        epsAlphaMean: epsMean,
        epsBetaMin: epsBetaMin,
        epsBetaMax: epsBetaMax,
        epsBetaMean: epsBetaMean,
        epsGammaMin: epsGammaMin,
        epsGammaMax: epsGammaMax,
        epsGammaMean: epsGammaMean,
        isLowContactRatio: epsMin < 1.0,
        isLowTotalContactRatio: epsGammaMin < 1.0,
        // Double-tooth vs single-tooth contact ONLY considers transverse contact ratio (eps_alpha)
        isDoubleToothContact: epsMax > 2.0,
        gear1: {
            hpstcMin: hpstc1Min,
            hpstcNom: hpstc1Nom,
            hpstcMean: 0.5 * (hpstc1Min + hpstc1Max),
            hpstcMax: hpstc1Max,
            lpstcMin: lpstc1Min,
            lpstcNom: lpstc1Nom,
            lpstcMean: 0.5 * (lpstc1Min + lpstc1Max),
            lpstcMax: lpstc1Max
        },
        gear2: {
            hpstcMin: hpstc2Min,
            hpstcNom: hpstc2Nom,
            hpstcMean: 0.5 * (hpstc2Min + hpstc2Max),
            hpstcMax: hpstc2Max,
            lpstcMin: lpstc2Min,
            lpstcNom: lpstc2Nom,
            lpstcMean: 0.5 * (lpstc2Min + lpstc2Max),
            lpstcMax: lpstc2Max
        }
    };
}

/**
 * Calculates sliding speed (v_g), sliding factor (K_g), and specific sliding (zeta)
 * along the path of contact A -> E per ISO 21771:2007 Section 5.6 (Equations 105-117).
 *
 * @param {number} aw - Nominal working center distance (mm)
 * @param {number} alpha_wt - Nominal working transverse pressure angle (degrees)
 * @param {number} db1 - Base diameter of gear 1 (mm)
 * @param {number} db2 - Base diameter of gear 2 (mm)
 * @param {number} da1 - Nominal tip diameter of gear 1 (mm)
 * @param {number} da2 - Nominal tip diameter of gear 2 (mm)
 * @param {number} p_bt - Transverse base pitch (mm)
 * @param {number} z1 - Number of teeth of gear 1 (positive for external)
 * @param {number} z2 - Number of teeth of gear 2 (positive for external, negative for internal)
 * @param {number} [n1_rpm=0] - Effective rotational speed of gear 1 relative to carrier (RPM)
 * @param {number} [numSamples=120] - Number of sample points along path of contact A -> E
 * @returns {Object} result - endpoint maxima, special points A-E, and sampled curve arrays
 */
function calculateSlidingConditions(aw, alpha_wt, db1, db2, da1, da2, p_bt, z1, z2, n1_rpm = 0, numSamples = 120) {
    if (isNaN(aw) || isNaN(alpha_wt) || isNaN(db1) || isNaN(db2) || isNaN(da1) || isNaN(da2) ||
        isNaN(p_bt) || isNaN(z1) || isNaN(z2) || z1 === 0 || z2 === 0 || p_bt <= 0 || aw <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const loaRes = calculateLineOfActionDistances(aw, alpha_wt, db1, db2, da1, da2, p_bt, z2);
    if (!loaRes.success) {
        return { success: false, error: loaRes.error };
    }

    const {
        rho_A1, rho_A2,
        rho_B1, rho_B2,
        rho_C1, rho_C2,
        rho_D1, rho_D2,
        rho_E1, rho_E2,
        T1T2, g_f1, g_a1, g_alpha
    } = loaRes.distances;

    const alphaWtRad = alpha_wt * (Math.PI / 180);
    const cosAlphaWt = Math.cos(alphaWtRad);
    if (cosAlphaWt <= 0) {
        return { success: false, error: 'Invalid working pressure angle.' };
    }

    // Signed gear ratio u = z2 / z1 (positive for external pair, negative for internal pair)
    const u = z2 / z1;
    const onePlusInvU = 1 + (1 / u);
    const sign2 = z2 / Math.abs(z2);

    // Working pitch diameters (ISO 21771 Eqs. 56 & 57)
    const dw1 = db1 / cosAlphaWt;
    const dw2 = db2 / cosAlphaWt;

    // Angular velocity of gear 1 (rad/s)
    const hasSpeed = !isNaN(n1_rpm) && Math.abs(n1_rpm) > 0;
    const omega1 = hasSpeed ? (2 * Math.PI * Math.abs(n1_rpm)) / 60.0 : 0;

    const evalAtRho1 = (rho1) => {
        const rho2 = T1T2 - rho1;
        const d1 = Math.sqrt(db1 * db1 + 4 * rho1 * rho1);
        const d2 = Math.sqrt(db2 * db2 + 4 * rho2 * rho2);
        // Eq. (107): g_alpha_y = |rho_C1 - rho_y1|
        const g_ay = Math.abs(rho_C1 - rho1);
        // Eq. (108): v_g = |omega_1 * g_alpha_y * (1 + 1/u)| (mm/s -> m/s via /1000)
        const vg = hasSpeed ? Math.abs(omega1 * g_ay * onePlusInvU) / 1000.0 : 0;
        // Eq. (111): K_g = (2 * g_alpha_y / dw1) * (1 + 1/u)
        const Kg = Math.abs((2 * g_ay / dw1) * onePlusInvU);
        // Eq. (114) & (115): zeta_1 = 1 - rho_y2 / (u * rho_y1), zeta_2 = 1 - (u * rho_y1) / rho_y2
        const interf1 = rho1 <= 1e-9;
        const interf2 = (sign2 * rho2) <= 1e-9;
        const zeta1 = interf1 ? -Infinity : (1 - rho2 / (u * rho1));
        const zeta2 = interf2 ? -Infinity : (1 - (u * rho1) / rho2);
        return { rho1, rho2, d1, d2, g_ay, vg, Kg, zeta1, zeta2, interf1, interf2 };
    };

    const span = rho_E1 - rho_A1;
    const ptA = evalAtRho1(rho_A1);
    const ptB = evalAtRho1(rho_B1);
    const ptC = evalAtRho1(rho_C1);
    const ptD = evalAtRho1(rho_D1);
    const ptE = evalAtRho1(rho_E1);

    const isInRange = (rho1) => {
        if (Math.abs(span) < 1e-12) return false;
        const s = (rho1 - rho_A1) / span;
        return s >= -1e-6 && s <= 1 + 1e-6;
    };

    const specialPoints = {
        A: { label: 'A', ...ptA, inRange: true },
        B: { label: 'B', ...ptB, inRange: isInRange(rho_B1) },
        C: { label: 'C', ...ptC, inRange: isInRange(rho_C1) },
        D: { label: 'D', ...ptD, inRange: isInRange(rho_D1) },
        E: { label: 'E', ...ptE, inRange: true }
    };

    // Build sorted sample positions s in [0, 1], injecting exact positions of B, C, D if in range
    const sValues = [];
    const N = Math.max(20, numSamples);
    for (let i = 0; i <= N; i++) {
        sValues.push(i / N);
    }
    if (Math.abs(span) > 1e-12) {
        [rho_B1, rho_C1, rho_D1].forEach(r => {
            const s = (r - rho_A1) / span;
            if (s > 1e-6 && s < 1 - 1e-6) sValues.push(s);
        });
    }
    sValues.sort((a, b) => a - b);

    // Deduplicate very close s values
    const samples = [];
    for (let i = 0; i < sValues.length; i++) {
        if (i > 0 && Math.abs(sValues[i] - sValues[i - 1]) < 1e-9) continue;
        const rho1 = rho_A1 + sValues[i] * span;
        samples.push(evalAtRho1(rho1));
    }

    // Eqs. (109)-(110): Max sliding speeds at A and E (m/s)
    const v_gf = hasSpeed ? Math.abs(omega1 * Math.abs(g_f1) * onePlusInvU) / 1000.0 : 0;
    const v_ga = hasSpeed ? Math.abs(omega1 * Math.abs(g_a1) * onePlusInvU) / 1000.0 : 0;

    // Eqs. (112)-(113): Max sliding factors at A and E
    const K_gf = Math.abs((2 * Math.abs(g_f1) / dw1) * onePlusInvU);
    const K_ga = Math.abs((2 * Math.abs(g_a1) / dw1) * onePlusInvU);

    // Eqs. (116)-(117): Specific sliding at endpoints A and E
    const zeta_f1 = ptA.zeta1;
    const zeta_a1 = ptE.zeta1;
    const zeta_f2 = ptE.zeta2;
    const zeta_a2 = ptA.zeta2;

    const interference1 = ptA.interf1 || ptE.interf1;
    const interference2 = ptE.interf2 || ptA.interf2;

    const maxAbsZeta1 = interference1 ? Infinity : Math.max(Math.abs(zeta_f1), Math.abs(zeta_a1));
    const maxAbsZeta2 = interference2 ? Infinity : Math.max(Math.abs(zeta_f2), Math.abs(zeta_a2));

    return {
        success: true,
        hasSpeed,
        n1_rpm: Math.abs(n1_rpm) || 0,
        u,
        dw1,
        dw2,
        g_f1,
        g_a1,
        g_alpha,
        epsilon_alpha: loaRes.epsilon_alpha,
        v_gf,
        v_ga,
        v_g_max: Math.max(v_gf, v_ga),
        K_gf,
        K_ga,
        K_g_max: Math.max(K_gf, K_ga),
        gear1: {
            zeta_f: zeta_f1,
            zeta_a: zeta_a1,
            maxAbsZeta: maxAbsZeta1,
            interference: interference1
        },
        gear2: {
            zeta_f: zeta_f2,
            zeta_a: zeta_a2,
            maxAbsZeta: maxAbsZeta2,
            interference: interference2
        },
        specialPoints,
        samples
    };
}

/**
 * Builds crisp inline SVG plots of Sliding Speed (v_g), Sliding Factor (K_g), and Specific Sliding (zeta)
 * vs. Gear Diameter (d_y) with vertical reference lines for A, B, C, D, E.
 * Shared between the UI pinned popover (theme: 'dark') and the printable HTML report (theme: 'light').
 *
 * @param {Object} entry - { meshTag, gearNum, mateNum, gearLabel, mateLabel, role: 'gear1'|'gear2', data }
 * @param {Object} [options] - { theme: 'dark'|'light', width: number }
 * @returns {string} HTML string containing summary metrics and 3 stacked SVG charts
 */
function buildSlidingPlotsHTML(entry, options = {}) {
    if (!entry || !entry.data || !entry.data.success) {
        return '<div style="padding: 12px; color: #8b949e; font-style: italic;">No sliding data available. Run "Calculate All" first.</div>';
    }

    const isLight = options.theme !== 'dark';
    const isReport = options.theme === 'light';
    const W = options.width || 540;

    const colors = isLight ? {
        bg: isReport ? '#ffffff' : '#edf0f3',
        plotBg: isReport ? '#f8fafc' : '#e5e8ec',
        border: isReport ? '#cbd5e1' : '#aab2bd',
        grid: isReport ? '#e2e8f0' : '#cfd6df',
        zeroLine: '#94a3b8',
        axisText: '#334155',
        titleText: '#1b1f26',
        mutedText: '#4b5563',
        vgLine: '#e87000',
        kgLine: '#b34d00',
        zetaSelf: '#e87000',
        zetaMate: '#64748b',
        markerLine: '#8b95a5',
        markerC: '#15803d',
        markerText: '#334155',
        summaryBg: isReport ? '#f8fafc' : '#e2e6eb',
        summaryBorder: isReport ? '#cbd5e1' : '#aab2bd',
        warnText: '#b91c1c'
    } : {
        bg: '#2c313a',
        plotBg: '#232830',
        border: '#4b5563',
        grid: '#373e47',
        zeroLine: '#64748b',
        axisText: '#cbd5e1',
        titleText: '#f1f5f9',
        mutedText: '#94a3b8',
        vgLine: '#ff800d',
        kgLine: '#ffa047',
        zetaSelf: '#ff800d',
        zetaMate: '#94a3b8',
        markerLine: '#4b5563',
        markerC: '#3fb950',
        markerText: '#e2e8f0',
        summaryBg: '#232830',
        summaryBorder: '#4b5563',
        warnText: '#f85149'
    };

    const d = entry.data;
    const isGear1 = entry.role === 'gear1';
    const selfStats = isGear1 ? d.gear1 : d.gear2;
    const mateStats = isGear1 ? d.gear2 : d.gear1;
    const gearName = entry.gearLabel || ('Gear ' + entry.gearNum);
    const mateName = entry.mateLabel || ('Gear ' + entry.mateNum);

    const getX = (pt) => isGear1 ? pt.d1 : pt.d2;
    const getZetaSelf = (pt) => isGear1 ? pt.zeta1 : pt.zeta2;
    const getZetaMate = (pt) => isGear1 ? pt.zeta2 : pt.zeta1;

    // Sort samples by increasing diameter of the viewed gear
    const pts = d.samples.slice().sort((a, b) => getX(a) - getX(b));
    const xMin = getX(pts[0]);
    const xMax = getX(pts[pts.length - 1]);
    const xSpan = Math.max(1e-6, xMax - xMin);

    // Special points A, B, C, D, E with diameter X values
    const spKeys = ['A', 'B', 'C', 'D', 'E'];
    const markers = spKeys
        .map(k => d.specialPoints[k])
        .filter(p => p && p.inRange)
        .map(p => ({ label: p.label, x: getX(p), isC: p.label === 'C' }))
        .sort((a, b) => a.x - b.x);

    const fmtVal = (v, dec = 3) => {
        if (!isFinite(v)) return '&infin;';
        return v.toFixed(dec);
    };

    const renderSingleChart = ({ title, yUnit, series, yMinForced, yMaxForced, note, legend }) => {
        const H = 152;
        const padL = 56, padR = 16, padT = 28, padB = 28;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        let yMin = (yMinForced !== undefined) ? yMinForced : Infinity;
        let yMax = (yMaxForced !== undefined) ? yMaxForced : -Infinity;

        series.forEach(s => {
            s.values.forEach(v => {
                if (isFinite(v)) {
                    if (v < yMin) yMin = v;
                    if (v > yMax) yMax = v;
                }
            });
        });

        if (!isFinite(yMin) || !isFinite(yMax)) { yMin = 0; yMax = 1; }
        if (Math.abs(yMax - yMin) < 1e-6) {
            yMin = Math.min(0, yMin - 0.5);
            yMax = Math.max(1, yMax + 0.5);
        } else {
            const margin = (yMax - yMin) * 0.08;
            if (yMinForced === undefined) yMin -= margin;
            if (yMaxForced === undefined) yMax += margin;
        }
        const ySpan = Math.max(1e-9, yMax - yMin);

        const sx = (x) => padL + ((x - xMin) / xSpan) * plotW;
        const sy = (y) => padT + plotH - ((y - yMin) / ySpan) * plotH;

        let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block; background:${colors.bg}; border:1px solid ${colors.border}; border-radius:6px; margin-bottom:8px;" xmlns="http://www.w3.org/2000/svg">`;

        // Plot background
        svg += `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="${colors.plotBg}" />`;

        // Title
        svg += `<text x="${padL}" y="14" fill="${colors.titleText}" font-size="11" font-weight="600" font-family="sans-serif">${title}${yUnit ? ` (${yUnit})` : ''}</text>`;

        // Optional legend on top right
        if (legend && legend.length > 0) {
            let lx = W - padR;
            for (let i = legend.length - 1; i >= 0; i--) {
                const item = legend[i];
                const textW = item.label.length * 5.6 + 6;
                lx -= textW;
                svg += `<text x="${lx}" y="14" fill="${colors.axisText}" font-size="9.5" font-family="sans-serif">${item.label}</text>`;
                lx -= 18;
                svg += `<line x1="${lx}" y1="11" x2="${lx + 14}" y2="11" stroke="${item.color}" stroke-width="2" ${item.dashed ? 'stroke-dasharray="3,2"' : ''} />`;
                lx -= 8;
            }
        }

        // Horizontal Y grid lines (4 ticks)
        const yTicks = 4;
        for (let i = 0; i <= yTicks; i++) {
            const val = yMin + (i / yTicks) * ySpan;
            const py = sy(val);
            svg += `<line x1="${padL}" y1="${py.toFixed(1)}" x2="${padL + plotW}" y2="${py.toFixed(1)}" stroke="${colors.grid}" stroke-width="1" />`;
            const lbl = Math.abs(val) >= 100 ? val.toFixed(0) : (Math.abs(val) >= 10 ? val.toFixed(1) : val.toFixed(2));
            svg += `<text x="${padL - 5}" y="${(py + 3).toFixed(1)}" fill="${colors.axisText}" font-size="9" text-anchor="end" font-family="sans-serif">${lbl}</text>`;
        }

        // Zero horizontal reference line if 0 is strictly inside (yMin, yMax)
        if (yMin < 0 && yMax > 0) {
            const py0 = sy(0);
            svg += `<line x1="${padL}" y1="${py0.toFixed(1)}" x2="${padL + plotW}" y2="${py0.toFixed(1)}" stroke="${colors.zeroLine}" stroke-width="1" stroke-dasharray="4,3" />`;
        }

        // X-axis ticks (5 evenly spaced diameters)
        const xTicks = 4;
        for (let i = 0; i <= xTicks; i++) {
            const val = xMin + (i / xTicks) * xSpan;
            const px = sx(val);
            svg += `<line x1="${px.toFixed(1)}" y1="${padT + plotH}" x2="${px.toFixed(1)}" y2="${padT + plotH + 4}" stroke="${colors.axisText}" stroke-width="1" />`;
            svg += `<text x="${px.toFixed(1)}" y="${H - 12}" fill="${colors.axisText}" font-size="9" text-anchor="middle" font-family="sans-serif">${val.toFixed(2)}</text>`;
        }
        svg += `<text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 2}" fill="${colors.mutedText}" font-size="8.5" text-anchor="middle" font-family="sans-serif">${gearName} Diameter, d_y (mm)</text>`;

        // Vertical lines for A, B, C, D, E with collision-aware label stagger
        let lastLabelX = -1e9;
        let stagger = false;
        markers.forEach(m => {
            const px = sx(m.x);
            const lineCol = m.isC ? colors.markerC : colors.markerLine;
            const dash = m.isC ? '4,2' : '2,2';
            svg += `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${padT + plotH}" stroke="${lineCol}" stroke-width="${m.isC ? 1.2 : 1}" stroke-dasharray="${dash}" />`;
            if (px - lastLabelX < 14) {
                stagger = !stagger;
            } else {
                stagger = false;
            }
            const labelY = stagger ? (padT + 10) : (padT - 3);
            const labelCol = m.isC ? colors.markerC : colors.markerText;
            svg += `<text x="${px.toFixed(1)}" y="${labelY}" fill="${labelCol}" font-size="9" font-weight="700" text-anchor="middle" font-family="sans-serif">${m.label}</text>`;
            lastLabelX = px;
        });

        // Plot border
        svg += `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="none" stroke="${colors.border}" stroke-width="1" />`;

        // Clip path for curves
        const clipId = 'clip-' + Math.random().toString(36).slice(2, 9);
        svg += `<defs><clipPath id="${clipId}"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" /></clipPath></defs>`;

        // Polylines
        series.forEach(s => {
            let pathD = '';
            let drawing = false;
            for (let i = 0; i < pts.length; i++) {
                const yv = s.values[i];
                if (!isFinite(yv)) {
                    drawing = false;
                    continue;
                }
                const px = sx(getX(pts[i])).toFixed(1);
                const py = sy(yv).toFixed(1);
                pathD += (drawing ? ` L ${px} ${py}` : ` M ${px} ${py}`);
                drawing = true;
            }
            if (pathD) {
                svg += `<path d="${pathD.trim()}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" ${s.dashed ? 'stroke-dasharray="4,3"' : ''} clip-path="url(#${clipId})" />`;
            }
        });

        // Optional note overlay (e.g., when speed = 0)
        if (note) {
            svg += `<text x="${(padL + plotW / 2).toFixed(1)}" y="${(padT + plotH / 2 + 3).toFixed(1)}" fill="${colors.mutedText}" font-size="10" font-style="italic" text-anchor="middle" font-family="sans-serif">${note}</text>`;
        }

        svg += '</svg>';
        return svg;
    };

    // Clip extreme specific sliding asymptotes for plot readability while keeping exact values in summary
    const ZETA_PLOT_CAP = 10;
    let zetaClipped = false;
    const zetaSelfVals = pts.map(p => {
        const z = getZetaSelf(p);
        if (!isFinite(z)) { zetaClipped = true; return -ZETA_PLOT_CAP; }
        if (z < -ZETA_PLOT_CAP) { zetaClipped = true; return -ZETA_PLOT_CAP; }
        if (z > ZETA_PLOT_CAP) { zetaClipped = true; return ZETA_PLOT_CAP; }
        return z;
    });
    const zetaMateVals = pts.map(p => {
        const z = getZetaMate(p);
        if (!isFinite(z)) return NaN;
        if (z < -ZETA_PLOT_CAP || z > ZETA_PLOT_CAP) return NaN;
        return z;
    });

    const vgChart = renderSingleChart({
        title: 'Sliding Speed (v_g)',
        yUnit: 'm/s',
        yMinForced: 0,
        yMaxForced: d.hasSpeed ? Math.max(d.v_g_max * 1.12, 1e-4) : 1,
        series: d.hasSpeed ? [{ values: pts.map(p => p.vg), color: colors.vgLine, width: 2 }] : [],
        note: d.hasSpeed ? null : 'Enter operating speed in Rating tab to calculate sliding speed'
    });

    const kgChart = renderSingleChart({
        title: 'Sliding Factor (K_g = v_g / v_t)',
        yUnit: '',
        yMinForced: 0,
        yMaxForced: Math.max(d.K_g_max * 1.12, 0.05),
        series: [{ values: pts.map(p => p.Kg), color: colors.kgLine, width: 2 }]
    });

    const zetaChart = renderSingleChart({
        title: 'Specific Sliding (\u03B6)',
        yUnit: '',
        series: [
            { values: zetaMateVals, color: colors.zetaMate, width: 1.4, dashed: true },
            { values: zetaSelfVals, color: colors.zetaSelf, width: 2.2 }
        ],
        legend: [
            { label: gearName, color: colors.zetaSelf, dashed: false },
            { label: mateName, color: colors.zetaMate, dashed: true }
        ]
    });

    const warnInterf = selfStats.interference
        ? `<div style="color:${colors.warnText}; font-weight:600; font-size:0.75rem; margin-bottom:6px;">&#9888; Base-circle interference detected: active profile reaches/crosses base circle (&zeta; &rarr; -&infin;).</div>`
        : (zetaClipped ? `<div style="color:${colors.mutedText}; font-size:0.72rem; margin-bottom:6px;">Note: Specific sliding plot clipped at &plusmn;${ZETA_PLOT_CAP} for readability; exact values shown above.</div>` : '');

    const summaryHTML = `
        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:6px; margin-bottom:8px; padding:7px 9px; background:${colors.summaryBg}; border:1px solid ${colors.summaryBorder}; border-radius:6px; font-size:0.74rem;">
            <div><span style="color:${colors.mutedText};">|&zeta;|<sub>max</sub> (${gearName}):</span> <strong style="color:${selfStats.interference ? colors.warnText : colors.titleText};">${fmtVal(selfStats.maxAbsZeta, 3)}</strong></div>
            <div><span style="color:${colors.mutedText};">&zeta;<sub>f</sub> / &zeta;<sub>a</sub>:</span> <strong style="color:${colors.titleText};">${fmtVal(selfStats.zeta_f, 3)} / ${fmtVal(selfStats.zeta_a, 3)}</strong></div>
            <div><span style="color:${colors.mutedText};">K<sub>g,max</sub>:</span> <strong style="color:${colors.titleText};">${fmtVal(d.K_g_max, 3)}</strong></div>
            <div><span style="color:${colors.mutedText};">v<sub>g,max</sub>:</span> <strong style="color:${colors.titleText};">${d.hasSpeed ? fmtVal(d.v_g_max, 3) + ' m/s' : '--'}</strong></div>
            <div><span style="color:${colors.mutedText};">d<sub>A</sub> / d<sub>E</sub>:</span> <strong style="color:${colors.titleText};">${getX(d.specialPoints.A).toFixed(2)} / ${getX(d.specialPoints.E).toFixed(2)} mm</strong></div>
            <div><span style="color:${colors.mutedText};">d<sub>C</sub> (d<sub>w</sub>):</span> <strong style="color:${colors.markerC};">${getX(d.specialPoints.C).toFixed(2)} mm</strong></div>
        </div>
    `;

    return summaryHTML + warnInterf + vgChart + kgChart + zetaChart;
}

/**
 * Calculates the root form diameter (dFf) for a gear cut by a pinion cutter.
 * Internally calls equivalentGearAlphaN0 to obtain all kinematic and cutter
 * geometry results, then derives the active generating cutter tip diameter for
 * the supplied rhoaP_coeff and computes dFf.
 *
 * @param {number} z           - Number of teeth (negative for internal gears)
 * @param {number} mn          - Normal module (mm)
 * @param {number} alpha_n     - Normal pressure angle (degrees)
 * @param {number} beta        - Helix angle (degrees)
 * @param {number} d           - Reference diameter (mm)
 * @param {number} db          - Base diameter (mm)
 * @param {number} sn          - Normal circular tooth thickness (mm)
 * @param {number} dF          - Root diameter (mm)
 * @param {number} dA          - Tip diameter (mm)
 * @param {number} alpha_P0    - Generating normal pressure angle (degrees)
 * @param {number} haP0_coeff  - Addendum coefficient of the basic rack
 * @param {number} hfP0_coeff  - Dedendum coefficient of the basic rack
 * @param {number} rhoaP_coeff - Basic rack tip radius coefficient (ÏaP* = ÏaP/mn)
 * @param {number} z0          - Number of cutter teeth
 * @param {string} toolType    - Manufacturing process ('hob' or 'shaper')
 * @returns {{ success: boolean, value: number, error?: string }}
 */
function calculateRootFormDiameterPinionCutter(z, mn, alpha_n, beta, d, db, sn, dF, dA, alpha_P0, haP0_coeff, hfP0_coeff, rhoaP_coeff, z0, toolType, userX0 = null) {

    // --- 1. Delegate all kinematic solving to equivalentGearAlphaN0 ---
    const eqResult = equivalentGearAlphaN0(z, mn, alpha_n, beta, d, db, sn, dF, dA, alpha_P0, haP0_coeff, hfP0_coeff, rhoaP_coeff, z0, toolType, userX0);
    if (!eqResult.success) {
        return { success: false, error: eqResult.error || 'equivalentGearAlphaN0 failed.' };
    }

    const {
        db0,
        rhoaP_max,
        rhoaP_coeff_max,
        gen_alpha_t, gen_mt,
        gen_da0,
        gen_rhoaP_max,
        gen_rhoaP_coeff_max,
    } = eqResult.value;

    const absZ = Math.abs(z);
    const sign = z / absZ;

    const safeAcos = (val) => Math.acos(Math.max(-1, Math.min(1, val)));

    // --- 2. Scale actual fillet from standard cutter to generating cutter ---
    // rhoaP_coeff * mn  â†’  actual fillet radius on the standard cutter (mm)
    // rhoaP_max   â†’  maximum possible fillet radius on the standard cutter (mm)
    // The same proportion is applied to the generating cutter's maximum fillet.
    const rhoPercent = (rhoaP_max > 0)
        ? Math.min(1, (rhoaP_coeff * mn) / rhoaP_max)
        : 0;
    const actual_gen_fillet = rhoPercent * gen_rhoaP_max;   // mm

    // --- 3. Iterate for the actual generating cutter active tip diameter ---
    // gen_dFa0 is the diameter at which the generating cutter tooth tip fillet
    // arc is tangent to the involute, for the actual (not maximum) fillet radius.
    let gen_dFa0_act = gen_da0 - 2 * actual_gen_fillet * (1 - Math.sin(gen_alpha_t));
    let iterations = 0;
    while (iterations < 100) {
        if (gen_dFa0_act < db0) break;
        const gen_alpha_Fa0_act = safeAcos(db0 / gen_dFa0_act);
        const next_gen_dFa0_act = gen_da0 - 2 * actual_gen_fillet * (1 - Math.sin(gen_alpha_Fa0_act));
        if (Math.abs(next_gen_dFa0_act - gen_dFa0_act) < 1e-6) {
            gen_dFa0_act = next_gen_dFa0_act;
            break;
        }
        gen_dFa0_act = next_gen_dFa0_act;
        iterations++;
    }

    // --- 4. Root form diameter (ISO 21771 formula) ---
    // Math.abs(z0 + z) handles internal gears correctly (z is negative).
    const gen_aw0 = 0.5 * Math.abs(z0 + z) * gen_mt;
    const term1 = 2 * gen_aw0 * Math.sin(gen_alpha_t)
        - sign * Math.sqrt(Math.max(0, Math.pow(gen_dFa0_act, 2) - Math.pow(db0, 2)));
    // When term1 < 0 the gear is undercut: the generating cutter tip sweeps past the
    // base circle, so dFf lies below db.  Squaring a negative term1 would give a false
    // result above db, so we handle the two cases separately.
    const dFf = (term1 < 0)
        ? Math.max(0, db - Math.abs(term1))
        : Math.sqrt(Math.pow(term1, 2) + Math.pow(db, 2));


    return {
        success: true,
        value: dFf,
        steps: {
            ...eqResult.steps,
            "10": `Fillet Scaling: rhoPercent = ${(rhoPercent * 100).toFixed(2)}%, actual_gen_fillet = ${actual_gen_fillet.toFixed(4)} mm`,
            "11": `Generating Cutter: gen_dFa0_act = ${gen_dFa0_act.toFixed(4)} mm (iterations: ${iterations})`,
            "12": `Final dFf: gen_aw0 = ${gen_aw0.toFixed(4)}, term1 = ${term1.toFixed(4)}, dFf = ${dFf.toFixed(4)} mm`
        }
    };
}

/**
 * Inverse Involute function: solves tan(theta) - theta = inv_val for theta (in radians)
 * Uses Newton-Raphson method.
 * @param {number} invValue - The involute value inv(theta)
 * @returns {Object} result - { success: boolean, value: number (radians), error: string }
 */
function inverseInvolute(invValue) {
    if (isNaN(invValue) || invValue < 0) {
        return { success: false, error: 'Invalid involute value.' };
    }

    if (invValue === 0) return { success: true, value: 0 };

    // Initial guess for alpha (in radians)
    // For small inv_val, alpha Ã¢â€°Ë† (3 * inv_val)^(1/3)
    let alpha = Math.pow(3 * invValue, 1 / 3);
    const maxIterations = 20;
    const tolerance = 1e-10;

    for (let i = 0; i < maxIterations; i++) {
        const tanAlpha = Math.tan(alpha);
        const f = tanAlpha - alpha - invValue;
        const df = tanAlpha * tanAlpha; // d/dx[tan(x) - x] = sec^2(x) - 1 = tan^2(x)

        if (Math.abs(df) < 1e-14) break;

        const delta = f / df;
        alpha -= delta;

        if (Math.abs(delta) < tolerance) {
            return { success: true, value: alpha * (180 / Math.PI) };
        }
    }

    return { success: false, error: 'Inverse involute failed to converge.' };
}

/**
 * Calculates the dimension over balls for an external gear (9-step method).
 * @param {number} z - Number of teeth
 * @param {number} d - Reference diameter (mm)
 * @param {number} beta - Helix angle at reference diameter (degrees)
 * @param {number} alpha_n - Normal pressure angle at reference diameter (degrees)
 * @param {number} st - Transverse circular tooth thickness (mm)
 * @param {number} d_M - Ball diameter (mm)
 * @returns {Object} result - { success: boolean, value: number (mm), error: string }
 */
function calculateDimensionOverBalls(z, d, beta, alpha_n, st, d_M) {
    if (isNaN(z) || isNaN(d) || isNaN(beta) || isNaN(alpha_n) || isNaN(st) || isNaN(d_M) || z === 0 || d <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const absZ = Math.abs(z);
    const betaRad = beta * (Math.PI / 180);
    const alphaNRad = alpha_n * (Math.PI / 180);

    // Step 1: Transverse pressure angle, alpha_t = arctan(tan(alpha_n)/cos(beta))
    const alphaTRad = Math.atan(Math.tan(alphaNRad) / Math.cos(betaRad));

    // Step 2: Helix angle on the base diameter, beta_b = arctan(tan(beta)*cos(alpha_t))
    const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));

    // Step 3: Transverse ball diameter, d_Mt = d_M / cos(beta_b)
    const dMt = d_M / Math.cos(betaBRad);

    // Step 4: Base diameter, d_b = d * cos(alpha_t)
    const db = d * Math.cos(alphaTRad);

    // Step 5: inv(alpha_t)
    const invAlphaT = Math.tan(alphaTRad) - alphaTRad;

    // Step 6: Involute of transverse pressure angle at pin centers
    // inv_alpha_Kt = st/d + d_Mt/d_b + inv(alpha_t) - PI/z
    const invAlphaKt = (st / d) + (dMt / db) + invAlphaT - (Math.PI / absZ);

    // Step 7: Calculate alpha_Kt using the inverse involute function
    const alphaKtRes = inverseInvolute(invAlphaKt);
    if (!alphaKtRes.success) {
        return { success: false, error: 'Failed to solve for alpha_Kt: ' + alphaKtRes.error };
    }
    const alphaKtRad = alphaKtRes.value * (Math.PI / 180);

    // Step 8: Diameter of ball centers, d_K = d_b / cos(alpha_Kt)
    const dK = db / Math.cos(alphaKtRad);

    // Step 9: Calculate the dimension over balls
    let MdK;
    if (absZ % 2 === 0) {
        // z is even
        MdK = dK + d_M;
    } else {
        // z is odd
        MdK = Math.cos((90 / absZ) * (Math.PI / 180)) * dK + d_M;
    }

    return { success: true, value: MdK, dK: dK };
}

/**
 * Calculates the dimension between balls for an internal gear (9-step method).
 * @param {number} z - Number of teeth
 * @param {number} d - Reference diameter (mm)
 * @param {number} beta - Helix angle at reference diameter (degrees)
 * @param {number} alpha_n - Normal pressure angle at reference diameter (degrees)
 * @param {number} st - Transverse circular tooth thickness (mm)
 * @param {number} d_M - Ball diameter (mm)
 * @returns {Object} result - { success: boolean, value: number (mm), error: string }
 */
function calculateDimensionBetweenBalls(z, d, beta, alpha_n, st, d_M) {
    if (isNaN(z) || isNaN(d) || isNaN(beta) || isNaN(alpha_n) || isNaN(st) || isNaN(d_M) || z === 0 || d <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const absZ = Math.abs(z);
    const betaRad = beta * (Math.PI / 180);
    const alphaNRad = alpha_n * (Math.PI / 180);

    // Step 1: Transverse pressure angle, alpha_t = arctan(tan(alpha_n)/cos(beta))
    const alphaTRad = Math.atan(Math.tan(alphaNRad) / Math.cos(betaRad));

    // Step 2: Helix angle on the base diameter, beta_b = arctan(tan(beta)*cos(alpha_t))
    const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));

    // Step 3: Transverse ball diameter, d_Mt = d_M / cos(beta_b)
    const dMt = d_M / Math.cos(betaBRad);

    // Step 4: Base diameter, d_b = d * cos(alpha_t)
    const db = d * Math.cos(alphaTRad);

    // Step 5: inv(alpha_t)
    const invAlphaT = Math.tan(alphaTRad) - alphaTRad;

    // Step 6: Involute of transverse pressure angle at pin centers
    // Procedural change for internal gears:
    // inv_alpha_Kt = PI/|z| - st/d - d_Mt/d_b + inv(alpha_t)
    const invAlphaKt = (Math.PI / absZ) - (st / d) - (dMt / db) + invAlphaT;

    // Step 7: Calculate alpha_Kt using the inverse involute function
    const alphaKtRes = inverseInvolute(invAlphaKt);
    if (!alphaKtRes.success) {
        return { success: false, error: 'Failed to solve for alpha_Kt: ' + alphaKtRes.error };
    }
    const alphaKtRad = alphaKtRes.value * (Math.PI / 180);

    // Step 8: Diameter of ball centers, d_K = d_b / cos(alpha_Kt)
    const dK = db / Math.cos(alphaKtRad);

    // Step 9: Calculate the dimension between balls
    let MdK;
    if (absZ % 2 === 0) {
        // z is even
        MdK = dK - d_M;
    } else {
        // z is odd
        MdK = Math.cos((90 / absZ) * (Math.PI / 180)) * dK - d_M;
    }

    return { success: true, value: MdK, dK: dK };
}

/**
 * Calculates the base tangent length (span measurement, Wk) per ISO 21771:2007.
 * External gears: Eq. (A.6)
 * Internal gears: Eq. (A.17)
 * 
 * @param {number} mn - Normal module (mm)
 * @param {number} alpha_n - Normal pressure angle (degrees)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @param {number} z - Number of teeth (signed: z > 0 external, z < 0 internal)
 * @param {number} xE - Generating profile shift coefficient
 * @param {number} k - Number of teeth spanned (integer)
 * @returns {Object} result - { success: boolean, value: number, error: string }
 */
function calculateSpanMeasurement(mn, alpha_n, alpha_t, z, xE, k) {
    if (isNaN(mn) || isNaN(alpha_n) || isNaN(alpha_t) || isNaN(z) || isNaN(xE) || isNaN(k) || mn <= 0 || z === 0 || k <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const alphaNRad = alpha_n * (Math.PI / 180);
    const alphaTRad = alpha_t * (Math.PI / 180);
    const absZ = Math.abs(z);
    const invAlphaT = Math.tan(alphaTRad) - alphaTRad;
    const cosAlphaN = Math.cos(alphaNRad);
    const sinAlphaN = Math.sin(alphaNRad);

    let Wk;
    if (z > 0) {
        // External gears: ISO 21771 Eq. (A.6)
        // Wk = mn * cos(alpha_n) * [pi * (k - 0.5) + z * inv(alpha_t)] + 2 * xE * mn * sin(alpha_n)
        Wk = mn * cosAlphaN * (Math.PI * (k - 0.5) + absZ * invAlphaT) + 2 * xE * mn * sinAlphaN;
    } else {
        // Internal gears: ISO 21771 Eq. (A.17)
        // Wk = mn * cos(alpha_n) * [pi * (k - 0.5) + |z| * inv(alpha_t)] - 2 * xE * mn * sin(alpha_n)
        Wk = mn * cosAlphaN * (Math.PI * (k - 0.5) + absZ * invAlphaT) - 2 * xE * mn * sinAlphaN;
    }

    return { success: true, value: Wk };
}

/**
 * Calculates the usable range of number of teeth spanned (k_min, k_max) per ISO 21771:2007.
 * External gears: Eq. (A.4) and (A.5)
 * Internal gears: Eq. (A.15) and (A.16)
 *
 * @param {number} z - Number of teeth (signed)
 * @param {number} mn - Normal module (mm)
 * @param {number} alpha_n - Normal pressure angle (degrees)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @param {number} beta - Helix angle (degrees)
 * @param {number} x - Profile shift coefficient
 * @param {number} dFf - Root form diameter (mm)
 * @param {number} da - Tip diameter (mm)
 * @param {number} db - Base diameter (mm)
 * @returns {Object} result - { success: boolean, kMin: number, kMax: number, error: string }
 */
function calculateSpanToothCountRange(z, mn, alpha_n, alpha_t, beta, x, dFf, da, db) {
    if (isNaN(z) || isNaN(mn) || isNaN(alpha_n) || isNaN(alpha_t) || isNaN(beta) || isNaN(x) ||
        isNaN(dFf) || isNaN(da) || isNaN(db) || z === 0 || mn <= 0 || db <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }

    const absZ = Math.abs(z);
    const alphaNRad = alpha_n * (Math.PI / 180);
    const alphaTRad = alpha_t * (Math.PI / 180);
    const betaRad = Math.abs(beta) * (Math.PI / 180);
    const invAlphaT = Math.tan(alphaTRad) - alphaTRad;
    const pbn = Math.PI * mn * Math.cos(alphaNRad);

    // Base helix angle beta_b: tan(beta_b) = tan(beta) * cos(alpha_t)
    const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));
    const cosBetaB = Math.cos(betaBRad);

    let kMin, kMax;

    if (z > 0) {
        // External gears: Eq. (A.4) and (A.5)
        // s_bn = mn * cos(alpha_n) * [pi/2 + z * inv(alpha_t)] + 2 * x * mn * sin(alpha_n)
        const sbn = mn * Math.cos(alphaNRad) * (Math.PI / 2 + absZ * invAlphaT) + 2 * x * mn * Math.sin(alphaNRad);

        const dFa = Math.abs(da);
        const radFf = Math.max(0, Math.pow(Math.abs(dFf), 2) - Math.pow(db, 2));
        const radFa = Math.max(0, Math.pow(dFa, 2) - Math.pow(db, 2));

        const termMin = (Math.sqrt(radFf) / cosBetaB - sbn) / pbn + 1.5;
        const termMax = (Math.sqrt(radFa) / cosBetaB - sbn) / pbn + 0.5;

        kMin = Math.floor(termMin);
        kMax = Math.floor(termMax);
    } else {
        // Internal gears: Eq. (A.15) and (A.16)
        // s_bn = mn * cos(alpha_n) * [pi/2 - |z| * inv(alpha_t)] + 2 * x * mn * sin(alpha_n)
        const sbn = mn * Math.cos(alphaNRad) * (Math.PI / 2 - absZ * invAlphaT) + 2 * x * mn * Math.sin(alphaNRad);

        const radFf = Math.max(0, Math.pow(Math.abs(dFf), 2) - Math.pow(db, 2));
        const radA = Math.max(0, Math.pow(Math.abs(da), 2) - Math.pow(db, 2));

        const termMax = (Math.sqrt(radFf) + sbn) / pbn - 0.5;
        const termMin = (Math.sqrt(radA) + sbn) / pbn + 0.5;

        kMin = Math.floor(termMin);
        kMax = Math.floor(termMax);
    }

    // Optional facewidth cap for helical gears (bMin > Wk * sin(beta_b))
    const bMinArg = arguments[9];
    let cappedByFacewidth = false;
    if (typeof bMinArg === 'number' && isFinite(bMinArg) && bMinArg > 0 && Math.abs(beta) > 1e-6) {
        const sinBetaB = Math.sin(betaBRad);
        if (sinBetaB > 1e-6) {
            let kFaceMax = 0;
            const upperCheck = Math.max(kMax, Math.floor(0.5 * absZ));
            for (let kTry = Math.max(2, kMin); kTry <= upperCheck; kTry++) {
                const wkTry = calculateSpanMeasurement(mn, alpha_n, alpha_t, z, x, kTry);
                if (wkTry && wkTry.success && (wkTry.value * sinBetaB) < bMinArg) {
                    kFaceMax = kTry;
                } else {
                    break;
                }
            }
            if (kFaceMax < kMax) {
                kMax = kFaceMax;
                cappedByFacewidth = true;
            }
        }
    }

    if (kMax < kMin || kMax < 2) {
        return { success: true, kMin: null, kMax: null, impossible: true, cappedByFacewidth };
    }

    return { success: true, kMin: Math.max(2, kMin), kMax: kMax, impossible: false, cappedByFacewidth };
}

/**
 * Checks helical span measurement facewidth feasibility:
 * Axial distance between micrometer anvil contact points is b_req = WkMax * sin(beta_b).
 *
 * @param {number} WkMax - Maximum span measurement (mm)
 * @param {number} beta - Helix angle (degrees)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @param {number} bMin - Minimum facewidth of the gear (mm)
 * @param {number} [edgeMarginPerSide=0] - Recommended clearance per side (mm), e.g., 0.5 * mn
 * @returns {Object} { success, isPossible, isTightEdge, requiredWidth, recommendedWidth, clearance, beta_b }
 */
function checkSpanFacewidthFeasibility(WkMax, beta, alpha_t, bMin, edgeMarginPerSide = 0) {
    if (isNaN(WkMax) || isNaN(beta) || isNaN(alpha_t) || isNaN(bMin) || WkMax <= 0 || bMin <= 0) {
        return { success: false, isPossible: true, isTightEdge: false };
    }
    const betaRad = Math.abs(beta) * (Math.PI / 180);
    const alphaTRad = alpha_t * (Math.PI / 180);
    const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));
    const requiredWidth = WkMax * Math.sin(betaBRad);
    const totalMargin = 2 * Math.max(0, edgeMarginPerSide || 0);
    const recommendedWidth = requiredWidth + totalMargin;
    const clearance = bMin - requiredWidth;
    const isPossible = clearance > 1e-6;
    const isTightEdge = isPossible && (Math.abs(beta) > 1e-6) && (bMin < recommendedWidth);
    return {
        success: true,
        isPossible,
        isTightEdge,
        requiredWidth,
        recommendedWidth,
        clearance,
        beta_b: betaBRad * (180 / Math.PI)
    };
}

/**
 * Calculates the measurement diameter for span measurement (dM).
 * Formula: dM = sqrt(db^2 + (Wkm * cos(beta_b))^2)
 * where beta_b is the base helix angle: tan(beta_b) = tan(beta) * cos(alpha_t).
 *
 * @param {number} db - Base diameter (mm)
 * @param {number} Wkm - Mean span measurement (mm)
 * @param {number} beta - Helix angle (degrees)
 * @param {number} alpha_t - Transverse pressure angle (degrees)
 * @returns {Object} result - { success: boolean, value: number, beta_b: number, error: string }
 */
function calculateSpanMeasurementDiameter(db, Wkm, beta, alpha_t) {
    if (isNaN(db) || isNaN(Wkm) || isNaN(beta) || isNaN(alpha_t) || db <= 0 || Wkm <= 0) {
        return { success: false, error: 'Invalid inputs.' };
    }
    const betaRad = Math.abs(beta) * (Math.PI / 180);
    const alphaTRad = alpha_t * (Math.PI / 180);
    const betaBRad = Math.atan(Math.tan(betaRad) * Math.cos(alphaTRad));
    const cosBetaB = Math.cos(betaBRad);

    const dM = Math.sqrt(Math.pow(db, 2) + Math.pow(Wkm * cosBetaB, 2));
    return { success: true, value: dM, beta_b: betaBRad * (180 / Math.PI) };
}

/**
 * Calculates the equivalent gear parameters with the generating normal pressure angle.
 * @param {number} z          - Number of teeth
 * @param {number} mn         - Normal module (mm)
 * @param {number} alpha_n    - Normal pressure angle (degrees)
 * @param {number} beta       - Helix angle (degrees)
 * @param {number} d          - Reference diameter (mm)
 * @param {number} db         - Base diameter (mm)
 * @param {number} sn         - Normal circular tooth thickness (mm)
 * @param {number} dF         - Root diameter (mm)
 * @param {number} dA         - Tip diameter (mm)
 * @param {number} alpha_P0   - Generating normal pressure angle (degrees)
 * @param {number} haP0_coeff - Addendum coefficient of the basic rack
 * @param {number} hfP0_coeff - Dedendum coefficient of the basic rack
 * @param {number} rhoaP_coeff - Basic rack tip radius coefficient
 * @param {number} z0         - Number of cutter teeth
 * @param {string} toolType   - Manufacturing process ('hob' or 'shaper')
 * @returns {Object} result   - { success: boolean, value: object, error: string }
 */

// -------------------------------------------------------------------------
// THIS FUNCTION CALCULATES THE EQUIVALENT GEAR PARAMETERS WITH
// THE GENERATING NORMAL PRESSURE ANGLE alpha_P0.
// FOR THE CUTTING TOOL, ONLY THE EQUIVALENT PINION CUTTER GEOMETRY IS CALCULATED.
// FOR GEARS PRODUCED BY A RACK-TYPE CUTTER OR HOB, WE APPROXIMATE THE RACK-CUTTER AS A PINION CUTTER WITH Z0 > 1000.
// -------------------------------------------------------------------------
function equivalentGearAlphaN0(z, mn, alpha_n, beta, d, db, sn, dF, dA, alpha_P0, haP0_coeff, hfP0_coeff, rhoaP_coeff, z0, toolType, userX0 = null) {
    if (isNaN(z) || isNaN(mn) || isNaN(alpha_n) || isNaN(beta) || isNaN(d) || isNaN(db) ||
        isNaN(sn) || isNaN(dF) || isNaN(dA) || isNaN(alpha_P0) || isNaN(haP0_coeff) ||
        isNaN(hfP0_coeff) || isNaN(rhoaP_coeff) || isNaN(z0) || z === 0 || mn <= 0 || z0 === 0) {
        return { success: false, error: 'Invalid inputs.' };
    }
    // An internal gear can only be shaped by a cutter with strictly fewer teeth than the ring.
    if (z < 0 && z0 >= Math.abs(z)) {
        return { success: false, error: `Cutter teeth (z0 = ${z0}) must be fewer than the internal gear's tooth count (|z| = ${Math.abs(z)}).` };
    }

    const inv = (angle) => Math.tan(angle) - angle;
    const safeAcos = (val) => Math.acos(Math.max(-1, Math.min(1, val)));

    // -------------------------------------------------------------------------
    // Standard gear parameters
    // -------------------------------------------------------------------------
    const betaRad = beta * (Math.PI / 180);
    const alphaNRad = alpha_n * (Math.PI / 180);
    const absZ = Math.abs(z);
    const sign = z / absZ;
    const mt = mn / Math.cos(betaRad);
    const alphaTRad = Math.atan(Math.tan(alphaNRad) / Math.cos(betaRad));
    const xE = (sn / mn - Math.PI / 2) / (2 * Math.tan(alphaNRad));
    const st = sn / Math.cos(betaRad);

    // Standard pinion shaper cutter geometry
    const d0 = z0 * mt;
    const db0 = d0 * Math.cos(alphaTRad);
    const std_haP0_coeff = sign * (d - dF) / (2 * mn);
    const da0 = d0 + mn * 2 * std_haP0_coeff;
    const alpha_at0 = safeAcos(db0 / da0);
    const st0 = Math.PI * mt - st;

    // Lead
    const pz = (beta === 0 || Math.abs(beta) < 1e-10)
        ? Infinity
        : (absZ * mn * Math.PI) / Math.sin(betaRad);

    // Cutter transverse tooth thickness at the cutter tip diameter
    const st_a0 = da0 * (st0 / d0 + inv(alphaTRad) - inv(alpha_at0));

    // Normal-plane virtual cutter geometry for maximum basic rack / cutter tip radius
    // (rhoaP_coeff is defined in the normal plane relative to mn)
    const cosBeta = Math.cos(betaRad);
    const zv0 = (z0 > 1000) ? z0 : (z0 / Math.pow(cosBeta, 3));
    const dn0 = zv0 * mn;
    const dbn0 = dn0 * Math.cos(alphaNRad);
    const dan0 = dn0 + mn * 2 * std_haP0_coeff;
    const alpha_an0 = safeAcos(dbn0 / dan0);
    const sn0 = Math.PI * mn - sn;
    const sn_a0 = dan0 * (sn0 / dn0 + inv(alphaNRad) - inv(alpha_an0));

    // Iterative calculation for maximum basic rack / cutter tip radius in the normal plane
    let rhoaP_max = 0.5 * sn_a0;
    let dFan0 = dan0 - 2 * rhoaP_max * (1 - Math.sin(alphaNRad));
    let std_rho_iterations = 0;
    while (std_rho_iterations < 100) {
        if (dFan0 < dbn0) break;
        const alpha_Fan0 = safeAcos(dbn0 / dFan0);
        const sn_Fan0 = dFan0 * (sn0 / dn0 + inv(alphaNRad) - inv(alpha_Fan0));
        const HalfToothAngle = sn_Fan0 / dFan0;
        const next_rho = 0.5 * sn_Fan0 / Math.cos(alpha_Fan0 + HalfToothAngle);
        dFan0 = dan0 - 2 * next_rho * (1 - Math.sin(alpha_Fan0 + HalfToothAngle));

        if (Math.abs(next_rho - rhoaP_max) < 1e-6) {
            rhoaP_max = next_rho;
            break;
        }
        rhoaP_max = next_rho;
        std_rho_iterations++;
    }
    const rhoaP_coeff_max = rhoaP_max / mn;

    // -------------------------------------------------------------------------
    // Equivalent gear parameters
    // -------------------------------------------------------------------------
    let gen_alpha_t, gen_mt, gen_d, gen_beta, gen_mn;
    let gen_st, gen_xE, gen_haP0_coeff, gen_hfP0_coeff;
    let gen_d0, gen_da0, gen_st0, gen_alpha_at0, gen_st_a0;
    let kin_iterations = 0;
    // Shaper-only diagnostics (NaN for hob path)
    let shaper_x0 = NaN, recommended_shaper_x0 = NaN, shaper_gen_aw0 = NaN;

    if (toolType === 'shaper') {
        // Solve exact ISO 21771 generating kinematics from true cutter profile shift coefficient x0
        const solveShaperFromX0 = (candX0) => {
            const invGenAlphaT = inv(alphaTRad) + (2 * (xE + candX0) * Math.tan(alphaNRad)) / (z + z0);
            if (!isFinite(invGenAlphaT) || invGenAlphaT < 0) return null;
            const invRes = inverseInvolute(invGenAlphaT);
            if (!invRes || !invRes.success) return null;
            const c_alpha_t = invRes.value * (Math.PI / 180);
            const cosGen = Math.cos(c_alpha_t);
            if (cosGen <= 1e-9) return null;
            const c_aw0 = 0.5 * Math.abs(db + sign * db0) / cosGen;
            const c_da0 = sign * (2 * c_aw0 - Math.abs(dF));
            if (!(c_da0 > db0)) return null;
            const c_df0 = d0 - 2 * mn * (hfP0_coeff + 0.03) + 2 * candX0 * mn;
            const c_d = db / cosGen;
            const c_d0 = db0 / cosGen;
            const c_mt = c_d0 / z0;
            // Signed involute transfer from reference circle d to generating pitch circle gen_d:
            // External (sign = +1): tooth thins as diameter grows; Internal (sign = -1): tooth thickens as diameter grows.
            const c_st = c_d * (st / d + sign * (inv(alphaTRad) - inv(c_alpha_t)));
            // Exact zero-backlash meshing identity at the generating pitch circles (gen_d, gen_d0)
            const c_st0 = Math.PI * c_mt - c_st;
            const c_alpha_at0 = safeAcos(db0 / c_da0);
            const c_st_a0 = c_da0 * (c_st0 / c_d0 + inv(c_alpha_t) - inv(c_alpha_at0));
            return { c_alpha_t, c_aw0, c_da0, c_df0, c_d, c_d0, c_mt, c_st, c_st0, c_alpha_at0, c_st_a0 };
        };

        const isValidCandidate = (sol) => {
            if (!sol) return false;
            if (sol.c_df0 < db0 - 1e-9) return false;
            if (sol.c_st_a0 <= 1e-6) return false;
            const absDA = Math.abs(dA);
            const clearance = (sign === 1)
                ? sol.c_aw0 - 0.5 * sol.c_df0 - 0.5 * absDA
                : 0.5 * absDA - sol.c_aw0 - 0.5 * sol.c_df0;
            return clearance >= 0.03 * mn - 1e-5;
        };

        recommended_shaper_x0 = NaN;
        for (let step = 0; step <= 200; step++) {
            const candidate_x0 = step * 0.01;
            if (isValidCandidate(solveShaperFromX0(candidate_x0))) {
                recommended_shaper_x0 = candidate_x0;
                break;
            }
        }
        if (isNaN(recommended_shaper_x0)) {
            for (let step = 1; step <= 200; step++) {
                const candidate_x0 = -step * 0.01;
                if (isValidCandidate(solveShaperFromX0(candidate_x0))) {
                    recommended_shaper_x0 = candidate_x0;
                    break;
                }
            }
        }
        if (isNaN(recommended_shaper_x0)) {
            recommended_shaper_x0 = Math.max(0, 0.5 * (db0 + 2 * mn * (hfP0_coeff + 0.03) - d0) / mn);
        }

        const hasUserX0 = (userX0 !== null && userX0 !== undefined && !isNaN(userX0));
        shaper_x0 = hasUserX0 ? userX0 : recommended_shaper_x0;
        const sol = solveShaperFromX0(shaper_x0);
        if (!sol) {
            return {
                success: false,
                error: `Shaper cutter profile shift x0 = ${shaper_x0.toFixed(4)} does not yield a valid generating mesh with this gear. Try x0 near ${recommended_shaper_x0.toFixed(2)}.`,
                recommended_shaper_x0,
                rhoaP_coeff_max
            };
        }

        gen_alpha_t = sol.c_alpha_t;
        shaper_gen_aw0 = sol.c_aw0;
        gen_da0 = sol.c_da0;
        gen_d = sol.c_d;
        gen_d0 = sol.c_d0;
        gen_mt = sol.c_mt;

        gen_beta = (beta === 0 || !isFinite(pz)) ? 0 : Math.atan(gen_d * Math.PI / pz);
        gen_mn = gen_mt * Math.cos(gen_beta);

        gen_st = sol.c_st;
        gen_st0 = sol.c_st0;

        gen_xE = (gen_st / gen_mt - Math.PI / 2) / (2 * Math.tan(gen_alpha_t));
        gen_haP0_coeff = sign * (gen_d - Math.abs(dF)) / (2 * gen_mn);
        gen_hfP0_coeff = haP0_coeff + hfP0_coeff - gen_haP0_coeff;

        gen_alpha_at0 = sol.c_alpha_at0;
        gen_st_a0 = sol.c_st_a0;
    } else {
        // Hob/Rack: iterative calculation for generating kinematics
        let alphaP0Rad = alpha_P0 * (Math.PI / 180);

        gen_d = d * Math.cos(alphaNRad) / Math.cos(alphaP0Rad);
        gen_beta = (beta === 0 || !isFinite(pz)) ? 0 : Math.atan(gen_d * Math.PI / pz);
        gen_alpha_t = Math.atan(Math.tan(alphaP0Rad) / Math.cos(gen_beta));
        gen_mt = mt * Math.cos(alphaTRad) / Math.cos(gen_alpha_t);

        while (kin_iterations < 100) {
            const next_gen_d = absZ * gen_mt;

            const next_gen_beta = (beta === 0 || !isFinite(pz))
                ? 0
                : Math.atan((next_gen_d * Math.PI) / pz);

            const next_gen_alpha_t = Math.atan(Math.tan(alphaP0Rad) / Math.cos(next_gen_beta));
            const next_gen_mt = mt * Math.cos(alphaTRad) / Math.cos(next_gen_alpha_t);

            const diff = Math.max(
                Math.abs(next_gen_alpha_t - gen_alpha_t),
                Math.abs(next_gen_mt - gen_mt),
                Math.abs(next_gen_d - gen_d),
                Math.abs(next_gen_beta - gen_beta)
            );

            gen_alpha_t = next_gen_alpha_t;
            gen_mt = next_gen_mt;
            gen_d = next_gen_d;
            gen_beta = next_gen_beta;

            if (diff < 1e-8) break;
            kin_iterations++;
        }
        gen_mn = gen_mt * Math.cos(gen_beta);

        gen_st = gen_d * (st / d + sign * (inv(alphaTRad) - inv(gen_alpha_t)));
        gen_xE = (gen_st / gen_mt - Math.PI / 2) / (2 * Math.tan(gen_alpha_t));

        gen_haP0_coeff = sign * (gen_d - Math.abs(dF)) / (2 * gen_mn);
        gen_hfP0_coeff = haP0_coeff + hfP0_coeff - gen_haP0_coeff;

        gen_d0 = z0 * gen_mt;
        gen_da0 = gen_d0 + gen_mn * 2 * gen_haP0_coeff;
        gen_st0 = Math.PI * gen_mt - gen_st;
        gen_alpha_at0 = safeAcos(db0 / gen_da0);
        gen_st_a0 = gen_da0 * (gen_st0 / gen_d0 + inv(gen_alpha_t) - inv(gen_alpha_at0));
    }

    // Iterative calculation for maximum generating basic rack tip radius
    let gen_rhoaP_max = 0.5 * gen_st_a0;
    let gen_dFa0 = gen_da0 - 2 * gen_rhoaP_max * (1 - Math.sin(gen_alpha_t));
    let gen_rho_iterations = 0;
    while (gen_rho_iterations < 100) {
        if (gen_dFa0 < db0) break;
        const gen_alpha_Fat0 = safeAcos(db0 / gen_dFa0);
        const gen_st_Fat0 = gen_dFa0 * (gen_st0 / gen_d0 + inv(gen_alpha_t) - inv(gen_alpha_Fat0));
        const gen_HalfToothAngle = gen_st_Fat0 / gen_dFa0;
        const gen_next_rho = 0.5 * gen_st_Fat0 / Math.cos(gen_alpha_Fat0 + gen_HalfToothAngle);
        gen_dFa0 = gen_da0 - 2 * gen_next_rho * (1 - Math.sin(gen_alpha_Fat0 + gen_HalfToothAngle));

        if (Math.abs(gen_next_rho - gen_rhoaP_max) < 1e-6) {
            gen_rhoaP_max = gen_next_rho;
            break;
        }
        gen_rhoaP_max = gen_next_rho;
        gen_rho_iterations++;
    }
    const gen_rhoaP_coeff_max = gen_rhoaP_max / gen_mn;

    // Calculate actual generating fillet radius scaled by user coefficient rhoaP_coeff
    const rhoPercent = (rhoaP_max > 0) ? Math.min(1, (rhoaP_coeff * mn) / rhoaP_max) : 0;
    const actual_gen_fillet = rhoPercent * gen_rhoaP_max;

    // Calculate generating cutter root diameter ensuring clearance with gear tip dA
    let gen_df0 = d0 - 2 * mn * (hfP0_coeff + 0.03) + (!isNaN(shaper_x0) ? 2 * shaper_x0 * mn : 0);
    if (!isNaN(shaper_gen_aw0)) {
        const absDA = Math.abs(dA);
        const max_allowed_df0 = (sign === 1)
            ? 2 * Math.abs(shaper_gen_aw0) - absDA - 0.06 * mn
            : absDA - 2 * Math.abs(shaper_gen_aw0) - 0.06 * mn;
        if (gen_df0 > max_allowed_df0) {
            gen_df0 = Math.max(db0, max_allowed_df0);
        }
        // Final guard: the cutter root must stay at or above its base circle, otherwise the flanks
        // would dip below the base circle.
        if (gen_df0 < db0 - 1e-9) {
            return { success: false, error: 'Shaper cutter root diameter would fall below the cutter base circle while keeping clearance to the gear tip. Choose a different cutter tooth count or cutter profile shift x0.', recommended_shaper_x0, rhoaP_coeff_max };
        }
    }

    // Iterative calculation for generating cutter active tip diameter where actual_gen_fillet is tangent to involute
    let gen_dFa0_act = gen_da0 - 2 * actual_gen_fillet * (1 - Math.sin(gen_alpha_t));
    let act_rho_iterations = 0;
    while (act_rho_iterations < 100) {
        if (gen_dFa0_act < db0) break;
        const gen_alpha_Fat0 = safeAcos(db0 / gen_dFa0_act);
        const next_gen_dFa0 = gen_da0 - 2 * actual_gen_fillet * (1 - Math.sin(gen_alpha_Fat0));
        if (Math.abs(next_gen_dFa0 - gen_dFa0_act) < 1e-6) {
            gen_dFa0_act = next_gen_dFa0;
            break;
        }
        gen_dFa0_act = next_gen_dFa0;
        act_rho_iterations++;
    }

    const steps = {
        "Eq.1": `Std Gear: mt=${mt.toFixed(4)}, alpha_t=${(alphaTRad * 180 / Math.PI).toFixed(4)}°, st=${st.toFixed(4)}`,
        "Eq.2": `Std Cutter: d0=${d0.toFixed(4)}, db0=${db0.toFixed(4)}, da0=${da0.toFixed(4)}, st0=${st0.toFixed(4)}`,
        "Eq.3": `Std Cutter Tip: alpha_at0=${(alpha_at0 * 180 / Math.PI).toFixed(4)}°, st_a0=${st_a0.toFixed(4)}, haP0*=${std_haP0_coeff.toFixed(4)}`,
        "Eq.4": `Std Cutter Max Fillet: rhoaP_max=${rhoaP_max.toFixed(4)}, rhoaP_coeff_max=${rhoaP_coeff_max.toFixed(4)} (iterations: ${std_rho_iterations})`,
        ...(!isNaN(shaper_x0) ? {
            "Eq.4a": `Shaper Cutter Shift: x0=${shaper_x0.toFixed(4)}, gen_da0=${gen_da0.toFixed(4)} mm`,
            "Eq.4b": `Shaper Gen Center Dist: gen_aw0=${shaper_gen_aw0.toFixed(4)} mm`,
        } : {}),
        "Eq.5": `Gen Kinematics: gen_alpha_t=${(gen_alpha_t * 180 / Math.PI).toFixed(4)}°, gen_beta=${(gen_beta * 180 / Math.PI).toFixed(4)}°, gen_mn=${gen_mn.toFixed(4)}${isNaN(shaper_x0) ? ` (iterations: ${kin_iterations})` : ''}`,
        "Eq.6": `Gen Gear: gen_st=${gen_st.toFixed(4)}, gen_xE=${gen_xE.toFixed(4)}`,
        "Eq.6a": `Gen Cutter Pitch Dia: gen_d0=${gen_d0.toFixed(4)} mm, gen_st0=${gen_st0.toFixed(4)} mm`,
        "Eq.7": `Gen Rack: gen_haP0*=${gen_haP0_coeff.toFixed(4)}, gen_hfP0*=${gen_hfP0_coeff.toFixed(4)}`,
        "Eq.8": `Gen Cutter: gen_d0=${gen_d0.toFixed(4)}, gen_da0=${gen_da0.toFixed(4)}, gen_df0=${gen_df0.toFixed(4)}, gen_st0=${gen_st0.toFixed(4)}`,
        "Eq.9": `Gen Cutter Tip: alpha_at0=${(gen_alpha_at0 * 180 / Math.PI).toFixed(4)}°, st_a0=${gen_st_a0.toFixed(4)}`,
        "Eq.10": `Gen Cutter Max Fillet: gen_rhoaP_max=${gen_rhoaP_max.toFixed(4)}, gen_rhoaP_coeff_max=${gen_rhoaP_coeff_max.toFixed(4)} (iterations: ${gen_rho_iterations})`,
        "Eq.10a": `Actual Gen Fillet: rho=${actual_gen_fillet.toFixed(4)} mm, dFa0_act=${gen_dFa0_act.toFixed(4)} mm`,
        "Eq.11": `Lead (pz): ${pz === Infinity ? 'Infinity' : pz.toFixed(4)}`
    };

    return {
        success: true,
        value: {
            // Standard cutter results
            mt, alphaTRad, xE, st,
            d0, db0, da0, st0, st_a0,
            rhoaP_max, rhoaP_coeff_max,
            // Equivalent gear kinematic results
            gen_alpha_t, gen_mt, gen_d, gen_beta, gen_mn,
            gen_st, gen_xE,
            // Generating basic rack coefficients
            gen_haP0_coeff, gen_hfP0_coeff,
            // Generating cutter results
            gen_d0, gen_da0, gen_df0, gen_st0, gen_alpha_at0, gen_st_a0,
            gen_rhoaP_max, gen_rhoaP_coeff_max, actual_gen_fillet, gen_dFa0_act,
            shaper_gen_aw0, shaper_x0, recommended_shaper_x0,
        },
        steps
    };
}
