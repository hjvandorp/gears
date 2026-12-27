/**
 * Preliminary Sizing Module for Cylindrical Involute Gears
 *
 * Estimates macrogeometry (teeth, helix angle, profile shift, center distance, face width, module)
 * and verifies ISO 6336-1/2/3 surface durability (S_H >= 1.2) and root bending (S_F >= 1.4).
 */
(function () {
    const TARGET_SH_MIN = 1.2;
    const TARGET_SF_MIN = 1.4;
    const TARGET_LIFE_HOURS = 20000;
    const DEFAULT_KA = 1.25;
    const DEFAULT_ALPHA_N = 20.0;
    const MAX_BETA_DEG = 35.0;
    const MAX_ABS_PROFILE_SHIFT = 1.0;
    const KW_TORQUE_CONST = 9549.29658551372; // 60000 / (2 * pi)
    const HP_TORQUE_CONST = 5252.113122032545;

    const OPT_B_FACTOR = {
        'min-width': 4,
        'balance': 12,
        'min-cd': 22
    };

    /**
     * Compute minimum profile shift x for an external gear (z > 0) to avoid involute undercutting (dFf >= db).
     * Uses the straight-flank height of the generating rack down to the tip-fillet tangency point:
     *   haP_straight* = hfP* - rhofP* * (1 - sin(alpha_n))
     *   x_min = haP_straight* - (|z| * sin^2(alpha_t)) / (2 * cos(beta))
     */
    function minExternalProfileShift(z, alphaN_deg, alphaT_deg, beta_deg, hfP, rhofP) {
        const cosBeta = Math.cos(beta_deg * Math.PI / 180);
        const sinAlphaN = Math.sin(alphaN_deg * Math.PI / 180);
        const sinAlphaT = Math.sin(alphaT_deg * Math.PI / 180);
        const haPStraight = hfP - rhofP * (1 - sinAlphaN);
        const xMin = haPStraight - (Math.abs(z) * sinAlphaT * sinAlphaT) / (2 * cosBeta);
        if (xMin <= 0) return 0;
        const rounded = Math.ceil(xMin * 10000) / 10000;
        return Math.min(MAX_ABS_PROFILE_SHIFT, Math.max(-MAX_ABS_PROFILE_SHIFT, rounded));
    }

    /**
     * Compute transverse pressure angle (deg) from normal pressure angle and helix angle.
     */
    function calcAlphaT(alphaN_deg, beta_deg) {
        const tanAlphaN = Math.tan(alphaN_deg * Math.PI / 180);
        const cosBeta = Math.cos(beta_deg * Math.PI / 180);
        return Math.atan(tanAlphaN / cosBeta) * (180 / Math.PI);
    }

    /**
     * Compute helix angle (deg) for gear type & face-width factor b/mn, capped at 35 deg.
     */
    function calcHelixAngle(gearType, bFactor) {
        if (gearType === 'std-spur' || gearType === 'hcr-spur') {
            return 0;
        }
        const epsBetaTarget = (gearType === 'hcr-helical') ? 2.05 : 1.05;
        const sinBeta = (Math.PI * epsBetaTarget) / bFactor;
        const maxSin = Math.sin(MAX_BETA_DEG * Math.PI / 180);
        if (sinBeta >= maxSin) {
            return MAX_BETA_DEG;
        }
        return Math.round(Math.asin(sinBeta) * (180 / Math.PI) * 100) / 100;
    }

    /**
     * Select tooth counts, profile shifts, and unit-module center distances for 2/3/4-gear idler trains.
     */
    function selectIdlerTrainGeometry(config, ratio, isHCR, alphaN, alphaT, beta, hfP, rhofP) {
        const z1Min = isHCR ? 25 : 17;
        const z1Base = Math.round((isHCR ? 40 : 30) - 4 * (ratio - 1));
        const z1 = Math.max(z1Min, z1Base);
        const zLast = Math.max(z1Min, Math.round(z1 * ratio));

        let teeth;
        if (config === 'pair') {
            teeth = [z1, zLast];
        } else if (config === '3-train') {
            const zIdler = Math.max(z1Min, Math.round((z1 + zLast) / 2));
            teeth = [z1, zIdler, zLast];
        } else {
            const zIdler = Math.max(z1Min, Math.round((z1 + zLast) / 2));
            teeth = [z1, zIdler, zIdler, zLast];
        }

        const shifts = teeth.map(z => minExternalProfileShift(z, alphaN, alphaT, beta, hfP, rhofP));

        // Unit-module (mn = 1) operating center distances for each mesh
        const awUnit = [];
        for (let i = 0; i < teeth.length - 1; i++) {
            const res = calculateTightMeshCenterDistance(
                teeth[i], teeth[i + 1], 1.0, alphaN, alphaT, beta, shifts[i], shifts[i + 1]
            );
            if (!res || !res.success) {
                return { success: false, error: 'Failed to calculate center distance for gear train.' };
            }
            awUnit.push(res.value);
        }

        return {
            success: true,
            teeth,
            shifts,
            awUnit,
            numPlanets: null
        };
    }

    /**
     * Select planetary tooth counts (z1 sun, z2 planet, z3 < 0 ring), highest valid Np in {6,5,4,3},
     * using the compact minus-1-planet method:
     *   1. Choose standard (zs, zp_std, |zr| = zs + 2*zp_std) matching ratio and equal spacing.
     *   2. Keep center distance fixed at a_std = (zs + zp_std)*mn / (2*cos(beta)).
     *   3. Subtract 1 tooth from the planet (zp = zp_std - 1) and solve profile shifts (x1, x2, x3)
     *      so both sun-planet and planet-ring meshes work at aw1 = aw2 = a_std within [-1.0, +1.0].
     * Falls back to general tooth-count offsets if no minus-1-planet candidate exists for an extreme case.
     */
    function selectPlanetaryGeometry(ratio, isHCR, alphaN, alphaT, beta, haP, haPRing, hfP, rhofP) {
        if (ratio < 2.5 || ratio > 7.5) {
            return { success: false, error: 'Planetary ratio must be between 2.5 and 7.5.' };
        }

        const cosBeta = Math.cos(beta * Math.PI / 180);
        const cosAlphaT = Math.cos(alphaT * Math.PI / 180);
        const PLANET_TIP_CLEARANCE = 0.15; // * mn

        const evaluateCandidate = (Np, zs, zp, zrAbs, aw1, x1, x2, relRatioErr, bonusPenalty) => {
            if (Math.abs(x1) > MAX_ABS_PROFILE_SHIFT || Math.abs(x2) > MAX_ABS_PROFILE_SHIFT) return null;

            // Adjacent planet tip clearance: 2 * aw * sin(pi / Np) > da2 + 0.15*mn
            const d2 = zp / cosBeta;
            const da2 = d2 + 2 * (haP + x2);
            const planetSpacing = 2 * aw1 * Math.sin(Math.PI / Np);
            if (planetSpacing <= da2 + PLANET_TIP_CLEARANCE) return null;

            // Planet-Ring mesh at identical center distance aw2 = aw1
            const z3 = -zrAbs;
            const awt2Res = calculateWorkingTransversePressureAngle(zp, z3, 1.0, alphaT, aw1, beta);
            if (!awt2Res || !awt2Res.success) return null;
            const alphaWt2 = awt2Res.value;
            if (alphaWt2 <= 5 || alphaWt2 >= 40) return null;

            const x3Res = calculateProfileShiftCoefficient2(zp, z3, alphaWt2, alphaT, alphaN, x2);
            if (!x3Res || !x3Res.success) return null;
            const x3 = x3Res.value;
            if (Math.abs(x3) > MAX_ABS_PROFILE_SHIFT) return null;

            // Check internal ring tip diameter > base diameter (da3 > db3)
            const d3 = Math.abs(z3) / cosBeta;
            const db3 = d3 * cosAlphaT;
            const da3Res = calculateTipDiameter(d3, z3, haPRing, x3, 0, 1.0);
            if (!da3Res || !da3Res.success) return null;
            if (da3Res.value <= db3 + 0.05) return null;

            // Check sun-planet working pressure angle and contact ratios on both meshes
            const d1 = zs / cosBeta;
            const db1 = d1 * cosAlphaT;
            const db2 = d2 * cosAlphaT;
            const da1 = d1 + 2 * (haP + x1);
            const awt1Res = calculateWorkingTransversePressureAngle(zs, zp, 1.0, alphaT, aw1, beta);
            if (!awt1Res || !awt1Res.success) return null;
            if (awt1Res.value <= 5 || awt1Res.value >= 40) return null;

            const mc1 = calculateMeshContactParameters(
                aw1, aw1, 1.0, alphaT, beta, db1, db2, da1, da1, da2, da2, zs, zp, 10, 10, 10, 10
            );
            const mc2 = calculateMeshContactParameters(
                aw1, aw1, 1.0, alphaT, beta, db2, db3, da2, da2, da3Res.value, da3Res.value, zp, z3, 10, 10, 10, 10
            );
            if (!mc1 || !mc1.success || mc1.eps_alpha_nom < 1.05) return null;
            if (!mc2 || !mc2.success || mc2.eps_alpha_nom < 1.05) return null;

            // Balanced score: favor compact sun tooth count while staying accurate within ±2% ratio
            const score = zs * 1.5 + relRatioErr * 200 + Math.abs(x3) * 5 + bonusPenalty;
            return {
                score,
                teeth: [zs, zp, z3],
                shifts: [Math.round(x1 * 10000) / 10000, Math.round(x2 * 10000) / 10000, Math.round(x3 * 10000) / 10000],
                awUnit: [aw1, aw1],
                numPlanets: Np
            };
        };

        // Search compact zs range first so high Np doesn't bloat tooth counts; widen only if needed
        const searchPasses = [
            { zsMin: isHCR ? 18 : 13, zsMax: isHCR ? 36 : 30, maxRelErr: 0.02 },
            { zsMin: 13, zsMax: 60, maxRelErr: 0.02 },
            { zsMin: 13, zsMax: 60, maxRelErr: 0.04 }
        ];

        for (const pass of searchPasses) {
            for (let Np = 6; Np >= 3; Np--) {
                let best = null;

                // Primary pass: Compact minus-1-planet method (zrAbs = zs + 2*zpStd, zp = zpStd - 1, aw = a_std(zs, zpStd))
                for (let zs = pass.zsMin; zs <= pass.zsMax; zs++) {
                    const idealZr = zs * (ratio - 1);
                    const zpStdCenter = Math.round((idealZr - zs) / 2);

                    for (let zpStd = Math.max(18, zpStdCenter - 3); zpStd <= Math.max(18, zpStdCenter + 3); zpStd++) {
                        const zrAbs = zs + 2 * zpStd;
                        if ((zs + zrAbs) % Np !== 0) continue;

                        const actualRatio = 1 + zrAbs / zs;
                        if (actualRatio < 2.45 || actualRatio > 7.55) continue;
                        const relRatioErr = Math.abs(actualRatio - ratio) / ratio;
                        if (relRatioErr > pass.maxRelErr) continue;

                        const zp = zpStd - 1; // Subtract 1 tooth from planet while keeping aw = a_std
                        const aw1 = (zs + zpStd) / (2 * cosBeta);

                        const awt1Res = calculateWorkingTransversePressureAngle(zs, zp, 1.0, alphaT, aw1, beta);
                        if (!awt1Res || !awt1Res.success) continue;

                        const xSum1Res = calculateProfileShiftCoefficient2(zs, zp, awt1Res.value, alphaT, alphaN, 0);
                        if (!xSum1Res || !xSum1Res.success) continue;
                        const xSum1 = xSum1Res.value;

                        const x1Min = minExternalProfileShift(zs, alphaN, alphaT, beta, hfP, rhofP);
                        const x2Min = minExternalProfileShift(zp, alphaN, alphaT, beta, hfP, rhofP);
                        if (xSum1 < x1Min + x2Min - 1e-6) continue;

                        let x1 = Math.max(x1Min, Math.round(xSum1 * 0.55 * 10000) / 10000);
                        let x2 = xSum1 - x1;
                        if (x2 < x2Min) {
                            x2 = x2Min;
                            x1 = xSum1 - x2;
                        }

                        const cand = evaluateCandidate(Np, zs, zp, zrAbs, aw1, x1, x2, relRatioErr, 0);
                        if (cand && (!best || cand.score < best.score)) {
                            best = cand;
                        }
                    }
                }

                // Fallback pass within same Np & compact range (if minus-1-planet had no match)
                if (!best) {
                    for (let zs = pass.zsMin; zs <= pass.zsMax; zs++) {
                        const idealZr = zs * (ratio - 1);
                        const zpCenter = Math.round((idealZr - zs) / 2);

                        for (let zp = Math.max(17, zpCenter - 3); zp <= Math.max(17, zpCenter + 3); zp++) {
                            for (const delta of [0, 1, -1, 2, -2]) {
                                const zrAbs = zs + 2 * zp + delta;
                                if (zrAbs <= zs + 2) continue;
                                if ((zs + zrAbs) % Np !== 0) continue;

                                const actualRatio = 1 + zrAbs / zs;
                                if (actualRatio < 2.45 || actualRatio > 7.55) continue;
                                const relRatioErr = Math.abs(actualRatio - ratio) / ratio;
                                if (relRatioErr > pass.maxRelErr) continue;

                                const x1 = minExternalProfileShift(zs, alphaN, alphaT, beta, hfP, rhofP);
                                const x2 = minExternalProfileShift(zp, alphaN, alphaT, beta, hfP, rhofP);
                                const awRes = calculateTightMeshCenterDistance(zs, zp, 1.0, alphaN, alphaT, beta, x1, x2);
                                if (!awRes || !awRes.success) continue;

                                const cand = evaluateCandidate(Np, zs, zp, zrAbs, awRes.value, x1, x2, relRatioErr, Math.abs(delta) * 5);
                                if (cand && (!best || cand.score < best.score)) {
                                    best = cand;
                                }
                            }
                        }
                    }
                }

                if (best) {
                    return {
                        success: true,
                        teeth: best.teeth,
                        shifts: best.shifts,
                        awUnit: best.awUnit,
                        numPlanets: best.numPlanets
                    };
                }
            }
        }

        return {
            success: false,
            error: 'No valid equally-spaced planetary gear set (3–6 planets, z₁ ≥ 13, z₂ ≥ 17) found for this ratio.'
        };
    }

    /**
     * Evaluate ISO 6336-1/2/3 minimum SH and SF across all meshes for a candidate module mn (mm).
     */
    function evaluateModuleRating(mn, ctx) {
        const {
            config, teeth, shifts, awUnit, numPlanets,
            bFactor, alphaN, alphaT, beta, haP, haPRing, hfP, rhofP, rhofPRing,
            tolClass, speed1Rpm, torque1Nm, sigHlim, sigFlim
        } = ctx;

        const b = bFactor * mn;
        const cosBeta = Math.cos(beta * Math.PI / 180);
        const cosAlphaT = Math.cos(alphaT * Math.PI / 180);
        const betaB_deg = Math.asin(Math.sin(Math.abs(beta) * Math.PI / 180) * Math.cos(alphaN * Math.PI / 180)) * (180 / Math.PI);

        // Build mesh definitions matching main.js
        const meshes = [];
        if (config === 'pair') {
            meshes.push({ gA: 0, gB: 1, awIdx: 0, isInternal: false, isPlanetary: false });
        } else if (config === '3-train') {
            meshes.push({ gA: 0, gB: 1, awIdx: 0, isInternal: false, isPlanetary: false });
            meshes.push({ gA: 1, gB: 2, awIdx: 1, isInternal: false, isPlanetary: false });
        } else if (config === '4-train') {
            meshes.push({ gA: 0, gB: 1, awIdx: 0, isInternal: false, isPlanetary: false });
            meshes.push({ gA: 1, gB: 2, awIdx: 1, isInternal: false, isPlanetary: false });
            meshes.push({ gA: 2, gB: 3, awIdx: 2, isInternal: false, isPlanetary: false });
        } else if (config === 'planetary') {
            meshes.push({ gA: 0, gB: 1, awIdx: 0, isInternal: false, isPlanetary: true, isSunPlanet: true, isPlanetRing: false });
            meshes.push({ gA: 1, gB: 2, awIdx: 1, isInternal: true, isPlanetary: true, isSunPlanet: false, isPlanetRing: true });
        }

        // Gear speeds & torques for non-planetary idler trains
        const speeds = [];
        const torques = [];
        if (config !== 'planetary') {
            const z0 = Math.abs(teeth[0]);
            for (let i = 0; i < teeth.length; i++) {
                const zi = Math.abs(teeth[i]);
                speeds[i] = speed1Rpm * (z0 / zi);
                torques[i] = torque1Nm * (zi / z0);
            }
        }

        let minSH = Infinity;
        let minSF = Infinity;

        for (const m of meshes) {
            const zA_raw = teeth[m.gA];
            const zB_raw = teeth[m.gB];
            const zA = Math.abs(zA_raw);
            const zB = Math.abs(zB_raw);
            const xA = shifts[m.gA];
            const xB = shifts[m.gB];
            const awMesh = awUnit[m.awIdx] * mn;

            const d1 = (zA * mn) / cosBeta;
            const d2 = (zB * mn) / cosBeta;
            const db1 = d1 * cosAlphaT;
            const db2 = d2 * cosAlphaT;

            const haPA = (zA_raw < 0) ? haPRing : haP;
            const haPB = (zB_raw < 0) ? haPRing : haP;
            const rhofPA = (zA_raw < 0) ? rhofPRing : rhofP;
            const rhofPB = (zB_raw < 0) ? rhofPRing : rhofP;

            const daA_res = calculateTipDiameter(d1, zA_raw, haPA, xA, 0, mn);
            const daB_res = calculateTipDiameter(d2, zB_raw, haPB, xB, 0, mn);
            const dfA_res = calculateRootDiameter(d1, zA_raw, hfP, xA, mn);
            const dfB_res = calculateRootDiameter(d2, zB_raw, hfP, xB, mn);
            if (!daA_res.success || !daB_res.success || !dfA_res.success || !dfB_res.success) {
                return { pass: false, minSH: 0, minSF: 0 };
            }

            const da1 = daA_res.value;
            const da2 = daB_res.value;
            const df1 = dfA_res.value;
            const df2 = dfB_res.value;

            const awtRes = calculateWorkingTransversePressureAngle(zA_raw, zB_raw, mn, alphaT, awMesh, beta);
            if (!awtRes || !awtRes.success) return { pass: false, minSH: 0, minSF: 0 };
            const alpha_wt = awtRes.value;

            const mc = calculateMeshContactParameters(
                awMesh, awMesh, mn, alphaT, beta,
                db1, db2,
                da1, da1, da2, da2,
                zA_raw, zB_raw, b, b, b, b
            );
            const eps_alpha = (mc && mc.success && mc.eps_alpha_nom > 0.5) ? mc.eps_alpha_nom : 1.5;
            const eps_beta = (mc && mc.success) ? (mc.eps_beta_nom || 0) : calculateOverlapRatio(b, beta, mn).value;

            let FtMesh, vPitch, effSpeedA, effSpeedB;
            if (m.isPlanetary) {
                const zS = Math.abs(teeth[0]);
                const zP = Math.abs(teeth[1]);
                const zR = Math.abs(teeth[2]);
                const dSun = (zS * mn) / cosBeta;
                const nCarrier = speed1Rpm / (1 + zR / zS);
                const nRelSun = Math.abs(speed1Rpm - nCarrier);
                const nPlanetRel = nRelSun * (zS / zP);
                FtMesh = (2000.0 * torque1Nm) / (dSun * numPlanets);
                vPitch = (Math.PI * dSun * nRelSun) / 60000.0;
                if (m.isSunPlanet) {
                    effSpeedA = nRelSun;
                    effSpeedB = nPlanetRel;
                } else {
                    effSpeedA = nPlanetRel;
                    effSpeedB = nCarrier;
                }
            } else {
                FtMesh = (2000.0 * torques[m.gA]) / d1;
                vPitch = (Math.PI * d1 * speeds[m.gA]) / 60000.0;
                effSpeedA = speeds[m.gA];
                effSpeedB = speeds[m.gB];
            }

            const Kgamma = 1.0;

            const resStiff = calculateToothStiffness_B({
                z1: zA, z2: zB, x1: xA, x2: xB, beta: Math.abs(beta),
                eps_alpha, b, Ft: FtMesh, KA: DEFAULT_KA, Kgamma,
                hfp_mn: hfP, alpha_Pn: alphaN
            });
            const c_gamma_alpha = resStiff.success ? resStiff.c_gamma_alpha : 20.0;
            const c_gamma_beta = resStiff.success ? resStiff.c_gamma_beta : 17.0;

            const resKv = calculateDynamicFactor_C({
                v: Math.max(0.1, vPitch), z1: zA, u: Math.max(1.0, zB / zA),
                toleranceClass: tolClass, Ft: FtMesh, b,
                KA: DEFAULT_KA, Kgamma, beta: Math.abs(beta), eps_beta
            });
            const Kv = resKv.success ? resKv.value : 1.15;

            const resFace = calculateFaceLoadFactors_C({
                Ft: FtMesh, b, d1,
                dsh: 0, l: 0, s: 0, h: 2.25 * mn,
                c_gamma_beta, KA: DEFAULT_KA, Kgamma, Kv,
                toleranceClass: tolClass, material: 'Eh',
                sigmaHlim: sigHlim, v: Math.max(0.1, vPitch), K_prime: 0.48
            });
            const KHbeta = resFace.success ? resFace.K_Hbeta : 1.15;
            const KFbeta = resFace.success ? resFace.K_Fbeta : 1.12;

            const resTrans = calculateTransverseLoadFactors_B({
                d1, mn, alpha_t: alphaT, eps_alpha, eps_beta, b,
                Ft: FtMesh, c_gamma_alpha, KA: DEFAULT_KA, Kgamma, Kv, KHbeta,
                toleranceClass: tolClass, material: 'Eh',
                sigmaHlim: sigHlim, v: Math.max(0.1, vPitch)
            });
            const KHalpha = resTrans.success ? resTrans.K_Halpha : 1.05;
            const KFalpha = resTrans.success ? resTrans.K_Falpha : 1.05;

            const contactsPerRevA = (m.isPlanetary && !m.isPlanetRing && m.gA === 0) ? numPlanets : 1;
            const contactsPerRevB = (m.isPlanetary && m.isPlanetRing && m.gB === 2) ? numPlanets : 1;
            const NL1 = Math.max(1e4, effSpeedA * contactsPerRevA * 60.0 * TARGET_LIFE_HOURS);
            const NL2 = Math.max(1e4, effSpeedB * contactsPerRevB * 60.0 * TARGET_LIFE_HOURS);

            const isIdlerA = (config === '3-train' && m.gA === 1) ||
                (config === '4-train' && (m.gA === 1 || m.gA === 2)) ||
                (config === 'planetary' && m.gA === 1);
            const isIdlerB = (config === '3-train' && m.gB === 1) ||
                (config === '4-train' && (m.gB === 1 || m.gB === 2)) ||
                (config === 'planetary' && m.gB === 1);
            const YM1 = isIdlerA ? 0.7 : 1.0;
            const YM2 = isIdlerB ? 0.7 : 1.0;

            const resPitting = calculateSurfaceDurability({
                z1: zA, z2: zB, mn, b, beta: Math.abs(beta),
                alpha_n: alphaN, alpha_t: alphaT, alpha_wt, beta_b: betaB_deg,
                d1, d2, db1, db2, da1, da2,
                eps_alpha, eps_beta, Ft: FtMesh, v: Math.max(0.1, vPitch),
                NL1, NL2, material1: 'Eh', material2: 'Eh',
                sigmaHlim1: sigHlim, sigmaHlim2: sigHlim,
                KA: DEFAULT_KA, Kgamma, Kv, KHbeta, KHalpha,
                v40: 100, Rz1: 4.0, Rz2: 4.0,
                isInternal: m.isInternal
            });

            const ht1 = Math.abs(da1 - df1) / 2.0;
            const ht2 = Math.abs(da2 - df2) / 2.0;

            const resBending = calculateToothBendingStrength({
                z1: zA, z2: zB, mn, b, beta: Math.abs(beta),
                alpha_n: alphaN, x1: xA, x2: xB,
                eps_alpha, eps_beta, Ft: FtMesh,
                KA: DEFAULT_KA, Kgamma, Kv, KFbeta, KFalpha,
                material1: 'Eh', material2: 'Eh',
                sigmaFlim1: sigFlim, sigmaFlim2: sigFlim,
                NL1, NL2,
                hfp_mn1: hfP, hfp_mn2: hfP,
                rhofp_mn1: rhofPA, rhofp_mn2: rhofPB,
                ht1, ht2, toleranceClass: tolClass,
                isInternal: m.isInternal, YM1, YM2
            });

            if (!resPitting || !resPitting.success || !resBending || !resBending.success) {
                return { pass: false, minSH: 0, minSF: 0 };
            }

            const sh = Math.min(resPitting.SH1, resPitting.SH2);
            const sf = Math.min(resBending.SF1, resBending.SF2);
            minSH = Math.min(minSH, sh);
            minSF = Math.min(minSF, sf);
        }

        return {
            pass: (minSH >= TARGET_SH_MIN && minSF >= TARGET_SF_MIN),
            minSH,
            minSF
        };
    }

    /**
     * Find the smallest module (rounded to nearest 0.25 mm in Metric, or nearest 0.25 DP in US Customary)
     * that satisfies SH >= 1.2 and SF >= 1.4.
     */
    function solveModule(ctx, isUS) {
        if (!isUS) {
            // Metric: bracket using powers of 2, then step by 0.25 mm
            let low = 0.5;
            let high = 0.5;
            while (high <= 60) {
                if (evaluateModuleRating(high, ctx).pass) break;
                low = high;
                high = Math.min(64, high * 2);
                if (low >= 60) return null;
            }
            if (!evaluateModuleRating(high, ctx).pass) return null;

            const startMn = Math.max(0.5, Math.ceil(low * 4) / 4);
            for (let mn = startMn; mn <= high + 0.001; mn += 0.25) {
                const rounded = Math.round(mn * 4) / 4;
                const evalRes = evaluateModuleRating(rounded, ctx);
                if (evalRes.pass) {
                    return { mn: rounded, dp: 25.4 / rounded, ...evalRes };
                }
            }
            return null;
        } else {
            // US Customary: iterate Diametral Pitch in 0.25 1/in increments (smaller DP = larger teeth)
            // First find a passing DP (large enough teeth)
            const candidates = [];
            for (let dp = 48; dp >= 0.5; dp -= 0.25) {
                candidates.push(Math.round(dp * 4) / 4);
            }
            // Binary search over descending DP array (monotonically stronger as index increases)
            let lo = 0;
            let hi = candidates.length - 1;
            if (!evaluateModuleRating(25.4 / candidates[hi], ctx).pass) return null;
            while (lo < hi) {
                const mid = Math.floor((lo + hi) / 2);
                const mn = 25.4 / candidates[mid];
                if (evaluateModuleRating(mn, ctx).pass) {
                    hi = mid;
                } else {
                    lo = mid + 1;
                }
            }
            const dp = candidates[lo];
            const mn = 25.4 / dp;
            const evalRes = evaluateModuleRating(mn, ctx);
            return { mn, dp, ...evalRes };
        }
    }

    /**
     * Main preliminary-sizing computation.
     */
    function computePreliminarySizing(params) {
        const { config, ratio, speed1Rpm, torque1Nm, power1Kw, optMode, gearType, isUS } = params;
        const isHCR = (gearType === 'hcr-spur' || gearType === 'hcr-helical');
        const bFactor = OPT_B_FACTOR[optMode] || 12;
        const alphaN = DEFAULT_ALPHA_N;
        const beta = calcHelixAngle(gearType, bFactor);
        const alphaT = calcAlphaT(alphaN, beta);

        const isPlanetary = (config === 'planetary');
        const hfP = isHCR ? 1.55 : 1.40;
        const rhofP = isHCR ? 0.30 : 0.39;
        const rhofPRing = isPlanetary ? Math.round(rhofP * 0.5 * 1000) / 1000 : rhofP;
        const haP = isHCR ? 1.25 : (isPlanetary ? 0.90 : 1.00);
        const haPRing = isPlanetary ? (isHCR ? 1.10 : 0.90) : haP;
        const referenceProfile = (isHCR || isPlanetary) ? 'manual' : 'iso-53d';
        const referenceProfileRing = 'manual';
        const tolClass = isHCR ? 6 : 8;

        const geom = isPlanetary
            ? selectPlanetaryGeometry(ratio, isHCR, alphaN, alphaT, beta, haP, haPRing, hfP, rhofP)
            : selectIdlerTrainGeometry(config, ratio, isHCR, alphaN, alphaT, beta, hfP, rhofP);

        if (!geom.success) return geom;

        const matStrength = (typeof getMaterialStrength === 'function')
            ? getMaterialStrength('Eh', 'MQ')
            : { sigmaHlim: 1500, sigmaFlim: 461 };

        const ctx = {
            config,
            teeth: geom.teeth,
            shifts: geom.shifts,
            awUnit: geom.awUnit,
            numPlanets: geom.numPlanets,
            bFactor,
            alphaN,
            alphaT,
            beta,
            haP,
            haPRing,
            hfP,
            rhofP,
            rhofPRing,
            tolClass,
            speed1Rpm,
            torque1Nm,
            sigHlim: matStrength.sigmaHlim || 1500,
            sigFlim: matStrength.sigmaFlim || 461
        };

        const solved = solveModule(ctx, isUS);
        if (!solved) {
            return {
                success: false,
                error: 'Could not find a module within range (up to 60 mm / 0.5 DP) meeting S_H ≥ 1.2 and S_F ≥ 1.4. Try lowering torque or choosing a wider face width option.'
            };
        }

        const mn = solved.mn;
        const b = Math.round(bFactor * mn * 100) / 100;
        const aw = geom.awUnit.map(v => Math.round(v * mn * 10000) / 10000);

        // Recommended bore (external) or outer diameter (internal) to avoid thin rim (matches main.js)
        const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);
        const diRecList = geom.teeth.map((zVal, idx) => {
            const xVal = geom.shifts[idx] || 0;
            const haGear = (zVal < 0) ? haPRing : haP;
            const d = (Math.abs(zVal) * mn) / cosBeta;
            const dF = calculateRootDiameter(d, zVal, hfP, xVal, mn).value;
            const dA = calculateTipDiameter(d, zVal, haGear, xVal, 0, mn).value;
            const wholeDepth = Math.abs(dA - dF) / 2;
            const diRec = (zVal > 0) ? Math.max(0, dF - 2.5 * wholeDepth) : (dF + 2.5 * wholeDepth);
            return Math.round(diRec * 1000) / 1000;
        });

        return {
            success: true,
            config,
            gearType,
            optMode,
            mn,
            dp: solved.dp,
            alphaN,
            beta,
            b,
            teeth: geom.teeth,
            shifts: geom.shifts,
            aw,
            diRecList,
            numPlanets: geom.numPlanets,
            referenceProfile,
            referenceProfileRing,
            hfP,
            rhofP,
            rhofPRing,
            haP,
            haPRing,
            tolClass,
            speed1Rpm,
            torque1Nm,
            power1Kw,
            minSH: solved.minSH,
            minSF: solved.minSF
        };
    }

    /**
     * Helper to set a DOM input value (with Metric->US conversion if applicable).
     */
    function setField(id, val, unitType) {
        const el = document.getElementById(id);
        if (!el) return;
        if (unitType && typeof Units !== 'undefined' && typeof Units.setInputMetric === 'function') {
            Units.setInputMetric(el, val, unitType);
        } else {
            el.value = String(val);
        }
        el.dispatchEvent(new Event('change'));
    }

    /**
     * Apply preliminary-sizing result directly into the calculator UI and run Calculate All.
     */
    function applyPreliminarySizingToUI(res) {
        if (typeof window.resetCalculatorDefaults === 'function') {
            window.resetCalculatorDefaults();
        }

        const typeNames = {
            'std-spur': 'Std Spur',
            'hcr-spur': 'HCR Spur',
            'std-helical': 'Std Helical',
            'hcr-helical': 'HCR Helical'
        };
        const cfgNames = {
            'pair': 'Pair',
            '3-train': '3-Train',
            '4-train': '4-Train',
            'planetary': 'Planetary'
        };

        setField('project-name', `Preliminary Sized ${cfgNames[res.config] || res.config} (${typeNames[res.gearType] || res.gearType})`);
        setField('gear-config', res.config);
        setField('module', res.mn, 'pitch');
        setField('pressure-angle', res.alphaN);
        setField('helix-angle', res.beta);

        if (res.config === 'planetary' && res.numPlanets) {
            setField('num-planets', res.numPlanets);
        }

        for (let i = 0; i < res.aw.length; i++) {
            setField('aw' + (i + 1), res.aw[i], 'length');
        }

        const isHCR = (res.gearType === 'hcr-spur' || res.gearType === 'hcr-helical');
        const meshCount = (res.config === 'pair') ? 1 : (res.config === '4-train' ? 3 : 2);
        for (let m = 1; m <= meshCount; m++) {
            setField('aw-tol-' + m, 0.1, 'length');
        }

        const cosBeta = Math.cos(Math.abs(res.beta) * Math.PI / 180);
        const alphaT = calcAlphaT(res.alphaN, res.beta);
        const gearCount = res.teeth.length;
        for (let i = 1; i <= gearCount; i++) {
            const zVal = res.teeth[i - 1];
            const isInternal = zVal < 0;
            const dNom = (Math.abs(zVal) * res.mn) / cosBeta;
            const suggestedDaTol = Math.round((0.05 + 0.001 * dNom) * 1000) / 1000;

            setField('z' + i, zVal);
            setField('b' + i, res.b, 'length');
            if (i === 1) {
                setField('x1', res.shifts[0]);
            }
            if (res.diRecList && isFinite(res.diRecList[i - 1]) && res.diRecList[i - 1] > 0) {
                setField('di' + i, res.diRecList[i - 1], 'length');
            }
            setField('mat' + i, 'Eh');
            setField('mat-qual-' + i, 'MQ');
            // Leave mat-hard / core-hard blank so ISO 6336-5 uses default Eh/MQ hardness
            setField('tool-type-' + i, isInternal ? 'shaper' : 'hob');
            if (isInternal) {
                // Shaper cutter for internal ring gear must have strictly fewer teeth than |z_ring|
                const zPlanet = Math.abs(res.teeth[1] || 20);
                const zCutter = Math.max(12, Math.min(zPlanet, Math.abs(zVal) - 1));
                setField('alpha-p0-' + i, res.alphaN);
                setField('cutter-teeth-' + i, zCutter);
            }
            setField('reference-profile-' + i, isInternal ? res.referenceProfileRing : res.referenceProfile);
            setField('dedendum-coeff-' + i, res.hfP);
            setField('root-radius-coeff-' + i, isInternal ? res.rhofPRing : res.rhofP);
            setField('addendum-coeff-' + i, isInternal ? res.haPRing : res.haP);
            setField('tip-alteration-' + i, 0, 'length');
            setField('quality-grade-' + i, res.tolClass);

            // Tolerances defaults
            setField('da-tol-' + i, suggestedDaTol, 'length');
            setField('b-tol-' + i, 0.1, 'length');
            setField('sn-tol-upper-' + i, 0.1, 'length');
            setField('sn-tol-lower-' + i, 0.15, 'length');
            setField('df-allowance-' + i, 0.15, 'length');
            setField('ra-' + i, isHCR ? 0.3 : 0.8, 'roughness');

            // Profile & Helix Modifications
            if (isHCR) {
                setField('mod-type-' + i, 'crown-roll');
                setField('mod-crown-' + i, 8, 'micro');
                setField('mod-helix-type-' + i, 'crown');
                setField('mod-cbeta-' + i, 8, 'micro');
            } else {
                setField('mod-type-' + i, 'none');
                setField('mod-crown-' + i, 0, 'micro');
                setField('mod-helix-type-' + i, 'none');
                setField('mod-cbeta-' + i, 0, 'micro');
            }
        }

        // Operating & Rating defaults
        setField('speed-1', Math.round(res.speed1Rpm * 100) / 100);
        setField('torque-1', res.torque1Nm, 'torque');
        setField('power-1', res.power1Kw, 'power');

        if (res.config === 'planetary') {
            const zS = Math.abs(res.teeth[0]);
            const zR = Math.abs(res.teeth[2]);
            const actualU = 1 + zR / zS;
            setField('speed-2', Math.round((res.speed1Rpm / actualU) * 1000) / 1000);
            setField('torque-2', res.torque1Nm * actualU, 'torque');
            setField('power-2', res.power1Kw, 'power');
            setField('speed-3', 0);
            setField('torque-3', res.torque1Nm * (zR / zS), 'torque');
            setField('power-3', 0, 'power');
        }

        setField('target-life-hours', TARGET_LIFE_HOURS);
        setField('ka-factor', DEFAULT_KA);
        setField('lube-type', 'synthetic_pao');
        setField('viscosity-grade', '100');
        setField('oil-temp', 70, 'temp');
        setField('lube-method', 'splash');

        // Reset preset dropdown selection since this is a newly sized configuration
        const presetSelect = document.getElementById('preset-select');
        if (presetSelect) presetSelect.value = '';

        // Initial Calculate All so da_min/da_max, dFf, db, st_min/st_max, xE_min/xE_max, and k_min are computed
        const gearConfigEl = document.getElementById('gear-config');
        if (gearConfigEl) gearConfigEl.dispatchEvent(new Event('change'));
        const calcAllBtn = document.getElementById('calc-all-btn');
        if (calcAllBtn) calcAllBtn.click();

        // Iteratively select measuring ball diameter (dM) and teeth spanned (k) using calculated geometry
        const readOutLen = (id) => (typeof Units !== 'undefined' && typeof Units.readOutputMetric === 'function')
            ? Units.readOutputMetric(id, 'length')
            : parseFloat(document.getElementById(id)?.textContent);

        let updatedInspectionInputs = false;
        for (let i = 1; i <= gearCount; i++) {
            const zVal = res.teeth[i - 1];
            const isInternal = zVal < 0;
            const dNom = (Math.abs(zVal) * res.mn) / cosBeta;
            const daMax = readOutLen('da-max-' + i + '-out');
            const daMin = readOutLen('da-min-' + i + '-out');
            const stMin = readOutLen('st-min-' + i + '-out');
            const stMax = readOutLen('st-max-' + i + '-out');
            const dbVal = readOutLen('db' + i + '-out');
            const dFfVal = readOutLen('dff-' + i + '-out');
            const xeMin = parseFloat(document.getElementById('xe-min-' + i + '-out')?.textContent);
            const xeMax = parseFloat(document.getElementById('xe-max-' + i + '-out')?.textContent);

            // 6) Measuring ball diameter: start at 1.7*mn rounded to nearest 0.5 mm, step +0.5 mm until ball extends past tip dia
            if (typeof calculateDimensionOverBalls === 'function' && isFinite(stMin) && isFinite(stMax) && isFinite(daMax) && isFinite(daMin)) {
                let dM = Math.max(0.5, Math.round((1.7 * res.mn) * 2) / 2);
                let chosenDM = dM;
                for (let iter = 0; iter < 40; iter++) {
                    const md1 = calculateDimensionOverBalls(zVal, dNom, Math.abs(res.beta), res.alphaN, stMin, dM);
                    const md2 = calculateDimensionOverBalls(zVal, dNom, Math.abs(res.beta), res.alphaN, stMax, dM);
                    if (md1 && md1.success && md2 && md2.success) {
                        const mdMinVal = Math.min(md1.value, md2.value);
                        const mdMaxVal = Math.max(md1.value, md2.value);
                        const clearsTip = isInternal ? (mdMaxVal < daMin) : (mdMinVal > daMax);
                        if (clearsTip) {
                            chosenDM = dM;
                            break;
                        }
                    }
                    dM = Math.round((dM + 0.5) * 100) / 100;
                    chosenDM = dM;
                }
                setField('dm-' + i, chosenDM, 'length');
                updatedInspectionInputs = true;
            }

            // 7) Optimal number of teeth spanned (external gears only):
            //    Find actual feasible [kMin, kMax] where d_Ff <= d_M <= d_a,min AND WkMax * sin(beta_b) < b_min,
            //    then pick ceil((kMin + kMax) / 2). Leave blank if helical facewidth makes span impossible.
            if (!isInternal && typeof calculateSpanMeasurement === 'function' && typeof calculateSpanMeasurementDiameter === 'function' &&
                isFinite(dbVal) && isFinite(dFfVal) && isFinite(daMin) && isFinite(xeMin) && isFinite(xeMax)) {
                const bMinGear = Math.max(0, res.b - 0.1);
                const kUpper = Math.max(2, Math.floor(0.5 * Math.abs(zVal)));
                let kValidMin = Infinity;
                let kValidMax = -Infinity;
                for (let k = 2; k <= kUpper; k++) {
                    const wk1 = calculateSpanMeasurement(res.mn, res.alphaN, alphaT, zVal, xeMax, k);
                    const wk2 = calculateSpanMeasurement(res.mn, res.alphaN, alphaT, zVal, xeMin, k);
                    if (wk1 && wk1.success && wk2 && wk2.success) {
                        const wkMaxVal = Math.max(wk1.value, wk2.value);
                        const Wkm = 0.5 * (wk1.value + wk2.value);
                        const faceOk = (typeof checkSpanFacewidthFeasibility === 'function')
                            ? checkSpanFacewidthFeasibility(wkMaxVal, Math.abs(res.beta), alphaT, bMinGear, 0).isPossible
                            : true;
                        if (!faceOk) break;
                        const dMSpanRes = calculateSpanMeasurementDiameter(dbVal, Wkm, Math.abs(res.beta), alphaT);
                        if (dMSpanRes && dMSpanRes.success) {
                            if (dMSpanRes.value >= dFfVal && dMSpanRes.value <= daMin) {
                                if (k < kValidMin) kValidMin = k;
                                if (k > kValidMax) kValidMax = k;
                            } else if (dMSpanRes.value > daMin) {
                                break;
                            }
                        }
                    }
                }
                if (isFinite(kValidMin) && isFinite(kValidMax) && kValidMin <= kValidMax) {
                    const chosenK = Math.ceil(0.5 * (kValidMin + kValidMax));
                    setField('k-spanned-' + i, chosenK);
                    updatedInspectionInputs = true;
                } else {
                    setField('k-spanned-' + i, '');
                }
            }
        }

        // Re-run Calculate All to populate MdK, Wk, d_M span, and updated graphics
        if (updatedInspectionInputs && calcAllBtn) {
            calcAllBtn.click();
        }
    }

    // Export for testing / programmatic use
    window.PreliminarySizing = {
        compute: computePreliminarySizing,
        apply: applyPreliminarySizingToUI
    };

    document.addEventListener('DOMContentLoaded', () => {
        const openBtn = document.getElementById('open-prelim-sizing-btn');
        const modal = document.getElementById('prelim-sizing-modal');
        const closeBtn = document.getElementById('rs-close-btn');
        const cancelBtn = document.getElementById('rs-cancel-btn');
        const form = document.getElementById('prelim-sizing-form');

        const configEl = document.getElementById('rs-config');
        const typeEl = document.getElementById('rs-type');
        const ratioEl = document.getElementById('rs-ratio');
        const ratioHintEl = document.getElementById('rs-ratio-hint');
        const speedEl = document.getElementById('rs-speed');
        const modePowerRadio = document.getElementById('rs-mode-power');
        const modeTorqueRadio = document.getElementById('rs-mode-torque');
        const powerEl = document.getElementById('rs-power');
        const torqueEl = document.getElementById('rs-torque');
        const powerLabel = document.getElementById('rs-power-label');
        const torqueLabel = document.getElementById('rs-torque-label');
        const optEl = document.getElementById('rs-opt');
        const errorEl = document.getElementById('rs-error-msg');

        if (!openBtn || !modal || !form) return;

        function isUS() {
            return (typeof Units !== 'undefined' && typeof Units.isUS === 'function' && Units.isUS());
        }

        function showError(msg) {
            if (!errorEl) return;
            if (!msg) {
                errorEl.textContent = '';
                errorEl.hidden = true;
            } else {
                errorEl.textContent = msg;
                errorEl.hidden = false;
            }
        }

        function updateUnitLabels() {
            const us = isUS();
            if (powerLabel) powerLabel.textContent = us ? 'Power (hp)' : 'Power (kW)';
            if (torqueLabel) torqueLabel.textContent = us ? 'Torque (lbf-ft)' : 'Torque (Nm)';
        }

        function updateConfigHint() {
            if (!configEl || !ratioEl || !ratioHintEl) return;
            if (configEl.value === 'planetary') {
                ratioEl.min = '2.5';
                ratioEl.max = '7.5';
                ratioHintEl.textContent = 'Planetary ratio u = 1 + |z₃|/z₁ (allowed: 2.5 to 7.5)';
            } else {
                ratioEl.min = '1';
                ratioEl.removeAttribute('max');
                ratioHintEl.textContent = 'Gear train speed ratio (u ≥ 1)';
            }
        }

        function syncLoadBoxes() {
            const speed = parseFloat(speedEl.value);
            const c = isUS() ? HP_TORQUE_CONST : KW_TORQUE_CONST;
            const byPower = modePowerRadio.checked;

            powerEl.readOnly = !byPower;
            torqueEl.readOnly = byPower;

            if (!isFinite(speed) || speed <= 0) {
                if (byPower) torqueEl.value = '';
                else powerEl.value = '';
                return;
            }

            if (byPower) {
                const p = parseFloat(powerEl.value);
                torqueEl.value = (isFinite(p) && p > 0) ? ((p * c) / speed).toFixed(2) : '';
            } else {
                const t = parseFloat(torqueEl.value);
                powerEl.value = (isFinite(t) && t > 0) ? ((t * speed) / c).toFixed(3) : '';
            }
        }

        function openModal() {
            showError('');
            updateUnitLabels();
            updateConfigHint();
            syncLoadBoxes();
            modal.hidden = false;
            configEl.focus();
        }

        function closeModal() {
            modal.hidden = true;
            showError('');
        }

        openBtn.addEventListener('click', openModal);
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal.hidden) closeModal();
        });

        configEl.addEventListener('change', () => {
            updateConfigHint();
            showError('');
        });

        [modePowerRadio, modeTorqueRadio].forEach(r => {
            r.addEventListener('change', () => {
                syncLoadBoxes();
                if (modePowerRadio.checked) powerEl.focus();
                else torqueEl.focus();
            });
        });

        speedEl.addEventListener('input', syncLoadBoxes);
        powerEl.addEventListener('input', () => { if (modePowerRadio.checked) syncLoadBoxes(); });
        torqueEl.addEventListener('input', () => { if (modeTorqueRadio.checked) syncLoadBoxes(); });

        if (typeof Units !== 'undefined' && typeof Units.onChange === 'function') {
            Units.onChange(() => {
                if (!modal.hidden) {
                    updateUnitLabels();
                    syncLoadBoxes();
                }
            });
        }

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            showError('');
            syncLoadBoxes();

            const config = configEl.value;
            const gearType = typeEl.value;
            const optMode = optEl.value;
            const ratio = parseFloat(ratioEl.value);
            const speed = parseFloat(speedEl.value);
            const us = isUS();

            if (!isFinite(ratio) || ratio < 1) {
                showError('Please enter a valid gear ratio (u ≥ 1).');
                return;
            }
            if (config === 'planetary' && (ratio < 2.5 || ratio > 7.5)) {
                showError('Planetary ratio must be between 2.5 and 7.5.');
                return;
            }
            if (!isFinite(speed) || speed <= 0) {
                showError('Please enter a positive input speed (rpm).');
                return;
            }

            let powerKw, torqueNm;
            if (modePowerRadio.checked) {
                const pInput = parseFloat(powerEl.value);
                if (!isFinite(pInput) || pInput <= 0) {
                    showError('Please enter a positive input power.');
                    return;
                }
                powerKw = us ? Units.toMetric(pInput, 'power') : pInput;
                torqueNm = (powerKw * KW_TORQUE_CONST) / speed;
            } else {
                const tInput = parseFloat(torqueEl.value);
                if (!isFinite(tInput) || tInput <= 0) {
                    showError('Please enter a positive input torque.');
                    return;
                }
                torqueNm = us ? Units.toMetric(tInput, 'torque') : tInput;
                powerKw = (torqueNm * speed) / KW_TORQUE_CONST;
            }

            const result = computePreliminarySizing({
                config,
                ratio,
                speed1Rpm: speed,
                torque1Nm: torqueNm,
                power1Kw: powerKw,
                optMode,
                gearType,
                isUS: us
            });

            if (!result.success) {
                showError(result.error || 'Unable to size this configuration.');
                return;
            }

            applyPreliminarySizingToUI(result);
            closeModal();
        });
    });
})();
