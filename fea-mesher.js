/**
 * Structured 2D Q8 (8-node Serendipity Quadrilateral) Gear Tooth + Rim Mesher
 * ---------------------------------------------------------------------------
 * Generates a watertight, positive-Jacobian 2D Q8 mesh for a multi-tooth sector
 * (default 3 or 5 teeth) of either an external or internal cylindrical gear.
 *
 * Geometry source:
 *   - Uses exact 1-tooth profile points from graphics2D.js (`assembleToothProfile`)
 *     when available, OR generates an analytical involute + circular root fillet
 *     contour as a standalone fallback (for tests or headless runs).
 *
 * Node numbering:
 *   - Radial-first ordering (inner loop along radial layers, outer loop around
 *     circumference) keeps the Skyline Cholesky half-bandwidth very small (~80-110 DOFs),
 *     enabling <100 ms solves in pure JavaScript.
 */
(function (globalScope) {
    'use strict';

    const inv = (a) => Math.tan(a) - a;

    /**
     * Generates a clean analytical 1-tooth profile centered on +Y (angle = pi/2),
     * ordered CCW from right-space-center (pi/2 - pi/|z|) to left-space-center (pi/2 + pi/|z|).
     * Used as fallback when graphics2D.js profile points are not supplied.
     */
    function buildFallbackToothContour(gear) {
        const isInternal = gear.z < 0;
        const absZ = Math.abs(gear.z);
        const mn = Number(gear.mn) || 3.0;
        const rPitch = Math.abs(gear.d) / 2;
        const rBase = Math.abs(gear.db) / 2;
        const rTip = Math.abs(gear.da) / 2;
        const rRoot = Math.abs(gear.df) / 2;
        const alphaT = (Number(gear.alpha_t) || Number(gear.alpha_n) || 20) * Math.PI / 180;
        const st = (gear.st && gear.st > 0) ? gear.st : (Math.PI * mn / 2);
        const halfPitch = Math.PI / absZ;
        const psiPitch = st / (2 * rPitch);

        // Right flank involute angle at radius r (relative to tooth centerline at pi/2)
        const rightFlankAngleOffset = (r) => {
            const rc = Math.max(rBase * 1.00001, r);
            const alpha = Math.acos(Math.min(1, rBase / rc));
            if (!isInternal) {
                return psiPitch + inv(alphaT) - inv(alpha);
            } else {
                // Internal gear: tooth space is wider toward tip (smaller r), tooth is wider toward root (larger r)
                return psiPitch - inv(alphaT) + inv(alpha);
            }
        };

        const pts = [];
        const addPolar = (r, relAng) => {
            const a = Math.PI / 2 + relAng;
            pts.push({ x: r * Math.cos(a), y: r * Math.sin(a) });
        };

        const rStartInv = isInternal
            ? Math.max(rTip, rBase * 1.002)
            : Math.max(rRoot + 0.28 * mn, rBase * 1.002);
        const rEndInv = isInternal
            ? Math.min(rRoot - 0.25 * mn, rRoot)
            : rTip;

        const rightInvAngStart = -rightFlankAngleOffset(isInternal ? rEndInv : rStartInv);
        const rightInvAngTip = -rightFlankAngleOffset(isInternal ? rStartInv : rEndInv);
        const rightSpaceEnd = Math.min(-halfPitch * 0.82, rightInvAngStart - halfPitch * 0.14);

        // 1. Right root land: -halfPitch -> rightSpaceEnd
        const nLand = 6;
        for (let i = 0; i <= nLand; i++) {
            const t = i / nLand;
            addPolar(rRoot, -halfPitch + (rightSpaceEnd - (-halfPitch)) * t);
        }

        // 2. Right root fillet (smooth Hermite blend from root circle to involute start)
        const nFillet = 14;
        const rFilletEnd = isInternal ? rEndInv : rStartInv;
        const angFilletEnd = rightInvAngStart;
        for (let i = 1; i <= nFillet; i++) {
            const t = i / nFillet;
            const s = t * t * (3 - 2 * t); // smoothstep
            const r = rRoot + (rFilletEnd - rRoot) * (t * t);
            const a = rightSpaceEnd + (angFilletEnd - rightSpaceEnd) * s;
            addPolar(r, a);
        }

        // 3. Right active involute flank
        const nInv = 24;
        for (let i = 1; i <= nInv; i++) {
            const t = i / nInv;
            const r = isInternal
                ? (rEndInv + (rTip - rEndInv) * t)
                : (rStartInv + (rTip - rStartInv) * t);
            addPolar(r, -rightFlankAngleOffset(r));
        }

        // 4. Tip land: rightInvAngTip -> -rightInvAngTip
        const tipAngR = Math.min(-0.002, rightInvAngTip);
        const nTip = 6;
        for (let i = 1; i <= nTip; i++) {
            const t = i / nTip;
            addPolar(rTip, tipAngR + (-2 * tipAngR) * t);
        }

        // 5. Left active involute flank (mirror of right)
        for (let i = 1; i <= nInv; i++) {
            const t = i / nInv;
            const r = isInternal
                ? (rTip + (rEndInv - rTip) * t)
                : (rTip + (rStartInv - rTip) * t);
            addPolar(r, rightFlankAngleOffset(r));
        }

        // 6. Left root fillet (mirror of right)
        for (let i = 1; i <= nFillet; i++) {
            const t = i / nFillet;
            const u = 1 - t;
            const s = u * u * (3 - 2 * u);
            const r = rRoot + (rFilletEnd - rRoot) * (u * u);
            const a = -(rightSpaceEnd + (angFilletEnd - rightSpaceEnd) * s);
            addPolar(r, a);
        }

        // 7. Left root land -> +halfPitch
        for (let i = 1; i <= nLand; i++) {
            const t = i / nLand;
            addPolar(rRoot, -rightSpaceEnd + (halfPitch - (-rightSpaceEnd)) * t);
        }

        return pts;
    }

    /**
     * Resamples an ordered polyline of {x, y} points to exact count `nSamples`
     * (inclusive of endpoints) by arc length.
     */
    function resampleByArcLength(pts, nSamples) {
        if (!pts || pts.length < 2) return [];
        const cum = new Float64Array(pts.length);
        cum[0] = 0;
        for (let i = 1; i < pts.length; i++) {
            cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        }
        const total = cum[pts.length - 1];
        if (total <= 1e-12) return Array.from({ length: nSamples }, () => ({ x: pts[0].x, y: pts[0].y }));

        const out = new Array(nSamples);
        let seg = 0;
        for (let k = 0; k < nSamples; k++) {
            const target = (k / (nSamples - 1)) * total;
            while (seg < pts.length - 2 && cum[seg + 1] < target) seg++;
            const segLen = cum[seg + 1] - cum[seg];
            const f = segLen > 1e-12 ? (target - cum[seg]) / segLen : 0;
            out[k] = {
                x: pts[seg].x + (pts[seg + 1].x - pts[seg].x) * f,
                y: pts[seg].y + (pts[seg + 1].y - pts[seg].y) * f
            };
        }
        return out;
    }

    /**
     * Ensures a 1-tooth profile runs monotonically from right-space (-halfPitch)
     * to left-space (+halfPitch) relative to +Y (pi/2).
     */
    function normalizeSingleToothContour(rawPts, absZ) {
        if (!rawPts || rawPts.length < 10) return null;
        const halfPitch = Math.PI / absZ;
        const pts = rawPts.slice();
        const relAngle = (p) => {
            let a = Math.atan2(p.y, p.x) - Math.PI / 2;
            while (a > Math.PI) a -= 2 * Math.PI;
            while (a < -Math.PI) a += 2 * Math.PI;
            return a;
        };
        if (relAngle(pts[0]) > relAngle(pts[pts.length - 1])) {
            pts.reverse();
        }
        // Clamp endpoints strictly onto the exact sector cut rays (-halfPitch, +halfPitch)
        const r0 = Math.hypot(pts[0].x, pts[0].y);
        const r1 = Math.hypot(pts[pts.length - 1].x, pts[pts.length - 1].y);
        pts[0] = { x: r0 * Math.cos(Math.PI / 2 - halfPitch), y: r0 * Math.sin(Math.PI / 2 - halfPitch) };
        pts[pts.length - 1] = { x: r1 * Math.cos(Math.PI / 2 + halfPitch), y: r1 * Math.sin(Math.PI / 2 + halfPitch) };
        return pts;
    }

    /**
     * Generates a structured 2D Q8 (8-node serendipity quadrilateral) mesh
     * for a `numTeeth` sector (odd: 3 or 5) centered on +Y (angle = pi/2).
     *
     * @param {Object} gear - { z, mn, d, db, da, df, b, di, alpha_n, alpha_t, st, E, nu }
     * @param {Object} [options]
     * @param {number} [options.numTeeth=3] - Number of teeth in sector (3 or 5)
     * @param {number} [options.nCircPerTooth=22] - Q8 elements circumferentially per tooth
     * @param {number} [options.nRad=9] - Q8 elements radially from bore/OD to tooth profile
     * @param {Array<{x:number,y:number}>} [options.toothPoints] - Optional exact 1-tooth profile from graphics2D.js
     * @returns {Object} mesh
     */
    function generateGearSectorMeshQ8(gear, options = {}) {
        const isInternal = gear.z < 0;
        const absZ = Math.abs(Math.round(gear.z));
        const mn = Number(gear.mn) || 3.0;
        const rTip = Math.abs(gear.da) / 2;
        const rRoot = Math.abs(gear.df) / 2;
        const rBase = Math.abs(gear.db) / 2;
        const rPitch = Math.abs(gear.d) / 2;
        const hTooth = Math.abs(rTip - rRoot);

        // Determine inner bore (external) or outer rim diameter (internal)
        let rSupport;
        if (!isInternal) {
            const diVal = (gear.di && gear.di > 0 && gear.di < Math.abs(gear.df) - 0.4 * mn)
                ? Number(gear.di)
                : Math.max(0.25 * Math.abs(gear.df), Math.abs(gear.df) - 5.0 * mn);
            rSupport = diVal / 2;
        } else {
            const doVal = (gear.di && gear.di > Math.abs(gear.df) + 0.4 * mn)
                ? Number(gear.di)
                : (Math.abs(gear.df) + 5.0 * mn);
            rSupport = doVal / 2;
        }

        const rimThickness = Math.abs(rRoot - rSupport);
        const backupRatio = hTooth > 1e-6 ? (rimThickness / hTooth) : 1.5;

        const holeBcd = Number(options.holeCircleDiam || gear.holeCircleDiam || 0);
        const holeDiam = Number(options.holeDiam || gear.holeDiam || 0);
        const numHolesTotal = Math.round(Number(options.numHoles || gear.numHoles || 0));
        const includeHoles = (options.includeHoles !== false) && holeBcd > 0 && holeDiam > 0 && numHolesTotal > 0;
        const holePhase = options.holePhase || 'under-tooth'; // 'under-tooth' | 'between-teeth' | 'nominal'

        const rHoleBcd = holeBcd / 2;
        const rHole = holeDiam / 2;
        const rRimMin = Math.min(rSupport, rRoot);
        const rRimMax = Math.max(rSupport, rRoot);
        const holesValid = includeHoles
            && (rHoleBcd - rHole > rRimMin + 0.05 * mn)
            && (rHoleBcd + rHole < rRimMax - 0.05 * mn);

        const numTeeth = Math.min(absZ, Math.max(1, options.numTeeth || (backupRatio < 1.0 ? 5 : 3)));
        const nCircPerTooth = Math.max(holesValid ? 22 : 12, Math.round(options.nCircPerTooth || (holesValid ? 24 : 22)));
        const nRad = Math.max(holesValid ? 10 : 6, Math.round(options.nRad || (holesValid ? 11 : 9)));
        const nCircTotal = numTeeth * nCircPerTooth;

        // 1) Obtain exact 1-tooth contour (fallback to analytical if not supplied)
        let baseToothPts = normalizeSingleToothContour(options.toothPoints, absZ);
        if (!baseToothPts) {
            baseToothPts = buildFallbackToothContour(gear);
        }
        // Sample 2 * nCircPerTooth + 1 boundary nodes per tooth (corner + midside for Q8)
        const nBndPerTooth = 2 * nCircPerTooth + 1;
        const sampledOneTooth = resampleByArcLength(baseToothPts, nBndPerTooth);

        // 2) Replicate across `numTeeth` centered on +Y
        const halfPitch = Math.PI / absZ;
        const toothPitch = 2 * halfPitch;
        const centerToothIdx = Math.floor(numTeeth / 2);

        const nU = 2 * nCircTotal + 1; // circumferential Q8 grid indices (0..2*nCircTotal)
        const nV = 2 * nRad + 1;       // radial Q8 grid indices (0..2*nRad), v=0 at support, v=2*nRad at tooth contour

        const outerPts = new Array(nU);
        const innerPts = new Array(nU);

        for (let t = 0; t < numTeeth; t++) {
            const rot = (t - centerToothIdx) * toothPitch;
            const cosR = Math.cos(rot);
            const sinR = Math.sin(rot);
            for (let k = 0; k < nBndPerTooth; k++) {
                const u = t * (2 * nCircPerTooth) + k;
                if (t > 0 && k === 0) continue; // shared cut boundary
                const p = sampledOneTooth[k];
                const ox = p.x * cosR - p.y * sinR;
                const oy = p.x * sinR + p.y * cosR;
                outerPts[u] = { x: ox, y: oy };

                // Match inner support angle smoothly along sector
                const localFrac = k / (nBndPerTooth - 1);
                const ang = Math.PI / 2 + rot + (-halfPitch + localFrac * toothPitch);
                innerPts[u] = { x: rSupport * Math.cos(ang), y: rSupport * Math.sin(ang) };
            }
        }

        // 3) Radial grading: finer near tooth profile (v -> 1), coarser near bore/OD (v -> 0)
        const vFrac = new Float64Array(nV);
        const betaGrade = 1.45; // > 1 clusters layers near outer tooth/fillet boundary
        for (let v = 0; v < nV; v++) {
            const s = v / (nV - 1);
            // Smooth clustering toward s = 1
            vFrac[v] = 1.0 - Math.pow(1.0 - s, betaGrade);
        }

        // 4) Build Q8 node grid (radial-first numbering -> tiny Skyline bandwidth!)
        // In a Q8 element, center nodes (odd u, odd v) do NOT exist.
        const gridNodeId = new Int32Array(nU * nV);
        gridNodeId.fill(-1);
        const nodeX = [];
        const nodeY = [];
        const nodeU = [];
        const nodeV = [];

        for (let u = 0; u < nU; u++) {
            const iP = innerPts[u];
            const oP = outerPts[u];
            for (let v = 0; v < nV; v++) {
                if ((u & 1) === 1 && (v & 1) === 1) continue; // Q8 has no center node
                const f = vFrac[v];
                const id = nodeX.length;
                gridNodeId[u * nV + v] = id;
                nodeX.push(iP.x + (oP.x - iP.x) * f);
                nodeY.push(iP.y + (oP.y - iP.y) * f);
                nodeU.push(u);
                nodeV.push(v);
            }
        }

        const nNodes = nodeX.length;
        const coords = new Float64Array(nNodes * 2);
        for (let i = 0; i < nNodes; i++) {
            coords[2 * i] = nodeX[i];
            coords[2 * i + 1] = nodeY[i];
        }

        // 5) Build Q8 elements (standard CCW ordering: 4 corners 0-3, then 4 midsides 4-7)
        //    3 --- 6 --- 2
        //    |           |
        //    7           5
        //    |           |
        //    0 --- 4 --- 1
        // Check orientation once (for internal gears, v increases inward so we swap order to keep CCW!)
        const nElems = nCircTotal * nRad;
        const elems = new Int32Array(nElems * 8);
        let eIdx = 0;
        for (let eu = 0; eu < nCircTotal; eu++) {
            const u0 = 2 * eu, u1 = u0 + 1, u2 = u0 + 2;
            for (let ev = 0; ev < nRad; ev++) {
                const v0 = 2 * ev, v1 = v0 + 1, v2 = v0 + 2;
                const n00 = gridNodeId[u0 * nV + v0];
                const n20 = gridNodeId[u2 * nV + v0];
                const n22 = gridNodeId[u2 * nV + v2];
                const n02 = gridNodeId[u0 * nV + v2];
                const n10 = gridNodeId[u1 * nV + v0];
                const n21 = gridNodeId[u2 * nV + v1];
                const n12 = gridNodeId[u1 * nV + v2];
                const n01 = gridNodeId[u0 * nV + v1];

                // Ensure positive CCW signed area of corner quad
                const ax = coords[2 * n20] - coords[2 * n00];
                const ay = coords[2 * n20 + 1] - coords[2 * n00 + 1];
                const bx = coords[2 * n02] - coords[2 * n00];
                const by = coords[2 * n02 + 1] - coords[2 * n00 + 1];
                const cross = ax * by - ay * bx;

                const off = eIdx * 8;
                if (cross >= 0) {
                    elems[off] = n00; elems[off + 1] = n20; elems[off + 2] = n22; elems[off + 3] = n02;
                    elems[off + 4] = n10; elems[off + 5] = n21; elems[off + 6] = n12; elems[off + 7] = n01;
                } else {
                    // Reverse winding to guarantee positive Jacobian (e.g. internal gear)
                    elems[off] = n00; elems[off + 1] = n02; elems[off + 2] = n22; elems[off + 3] = n20;
                    elems[off + 4] = n01; elems[off + 5] = n12; elems[off + 6] = n21; elems[off + 7] = n10;
                }
                eIdx++;
            }
        }

        // 6) Gentle interior Laplacian smoothing on corner nodes (keeps all boundary nodes fixed)
        //    then re-center interior midside nodes to guarantee straight/smooth interior edges.
        const isCornerBoundary = (u, v) => (u === 0 || u === nU - 1 || v === 0 || v === nV - 1);
        for (let pass = 0; pass < 8; pass++) {
            for (let u = 2; u < nU - 1; u += 2) {
                for (let v = 2; v < nV - 1; v += 2) {
                    if (isCornerBoundary(u, v)) continue;
                    const id = gridNodeId[u * nV + v];
                    const idL = gridNodeId[(u - 2) * nV + v];
                    const idR = gridNodeId[(u + 2) * nV + v];
                    const idD = gridNodeId[u * nV + (v - 2)];
                    const idU = gridNodeId[u * nV + (v + 2)];
                    const avgX = 0.25 * (coords[2 * idL] + coords[2 * idR] + coords[2 * idD] + coords[2 * idU]);
                    const avgY = 0.25 * (coords[2 * idL + 1] + coords[2 * idR + 1] + coords[2 * idD + 1] + coords[2 * idU + 1]);
                    coords[2 * id] = 0.65 * coords[2 * id] + 0.35 * avgX;
                    coords[2 * id + 1] = 0.65 * coords[2 * id + 1] + 0.35 * avgY;
                }
            }
        }
        // Re-center interior midside nodes so Q8 element edges stay smooth & convex
        for (let u = 0; u < nU; u++) {
            for (let v = 0; v < nV; v++) {
                if ((u & 1) === 1 && (v & 1) === 0 && v > 0 && v < nV - 1) {
                    const id = gridNodeId[u * nV + v];
                    const a = gridNodeId[(u - 1) * nV + v];
                    const b = gridNodeId[(u + 1) * nV + v];
                    coords[2 * id] = 0.5 * (coords[2 * a] + coords[2 * b]);
                    coords[2 * id + 1] = 0.5 * (coords[2 * a + 1] + coords[2 * b + 1]);
                } else if ((u & 1) === 0 && (v & 1) === 1 && u > 0 && u < nU - 1) {
                    const id = gridNodeId[u * nV + v];
                    const a = gridNodeId[u * nV + (v - 1)];
                    const b = gridNodeId[u * nV + (v + 1)];
                    coords[2 * id] = 0.5 * (coords[2 * a] + coords[2 * b]);
                    coords[2 * id + 1] = 0.5 * (coords[2 * a + 1] + coords[2 * b + 1]);
                }
            }
        }

        // 7) Identify boundary node sets (support arc, left/right cut faces, center-tooth right flank & fillets)
        const supportNodes = [];
        const rightCutNodes = [];
        const leftCutNodes = [];
        const outerBoundaryNodes = [];

        for (let u = 0; u < nU; u++) {
            supportNodes.push(gridNodeId[u * nV + 0]);
            outerBoundaryNodes.push(gridNodeId[u * nV + (nV - 1)]);
        }
        for (let v = 0; v < nV; v++) {
            rightCutNodes.push(gridNodeId[0 * nV + v]);
            leftCutNodes.push(gridNodeId[(nU - 1) * nV + v]);
        }

        // Identify active right-flank nodes for ALL teeth in the sector (for multi-tooth M2 contact)
        // plus root-fillet nodes on the center tooth.
        const cUStart = centerToothIdx * (2 * nCircPerTooth);
        const cUEnd = (centerToothIdx + 1) * (2 * nCircPerTooth);
        const cUMid = Math.floor(0.5 * (cUStart + cUEnd));

        const rootFilletNodes = []; // both right (tension) and left (compression) fillets of center tooth
        const rActiveLo = isInternal ? (rTip + 0.05 * hTooth) : Math.max(rBase * 1.001, rRoot + 0.20 * hTooth);
        const rActiveHi = isInternal ? (rRoot - 0.18 * hTooth) : (rTip - 0.01 * hTooth);

        for (let u = cUStart; u <= cUEnd; u++) {
            const nid = gridNodeId[u * nV + (nV - 1)];
            const x = coords[2 * nid], y = coords[2 * nid + 1];
            const r = Math.hypot(x, y);
            const inFilletBand = isInternal
                ? (r >= rRoot - 0.35 * hTooth)
                : (r <= rRoot + 0.42 * hTooth);
            if (inFilletBand) {
                rootFilletNodes.push({
                    nodeId: nid,
                    u,
                    side: u < cUMid ? 'right' : 'left',
                    r, x, y
                });
            }
        }

        const toothFlanks = [];
        for (let t = 0; t < numTeeth; t++) {
            const uStart = t * (2 * nCircPerTooth);
            const uEnd = (t + 1) * (2 * nCircPerTooth);
            const uMid = Math.floor(0.5 * (uStart + uEnd));
            const flk = [];
            for (let u = uStart; u <= uMid; u++) {
                const nid = gridNodeId[u * nV + (nV - 1)];
                const x = coords[2 * nid], y = coords[2 * nid + 1];
                const r = Math.hypot(x, y);
                if (r >= rActiveLo && r <= rActiveHi) {
                    const nPrev = gridNodeId[Math.max(0, u - 1) * nV + (nV - 1)];
                    const nNext = gridNodeId[Math.min(nU - 1, u + 1) * nV + (nV - 1)];
                    const tx = coords[2 * nNext] - coords[2 * nPrev];
                    const ty = coords[2 * nNext + 1] - coords[2 * nPrev + 1];
                    const tLen = Math.hypot(tx, ty) || 1;
                    let nx = -ty / tLen;
                    let ny = tx / tLen;
                    const innerId = gridNodeId[u * nV + (nV - 2)];
                    const toIntX = coords[2 * innerId] - x;
                    const toIntY = coords[2 * innerId + 1] - y;
                    if (nx * toIntX + ny * toIntY < 0) {
                        nx = -nx;
                        ny = -ny;
                    }
                    flk.push({ nodeId: nid, u, r, d: 2 * r, x, y, nx, ny, toothOffset: t - centerToothIdx });
                }
            }
            for (let i = 0; i < flk.length; i++) {
                flk[i].s = (i === 0)
                    ? 0
                    : (flk[i - 1].s + Math.hypot(flk[i].x - flk[i - 1].x, flk[i].y - flk[i - 1].y));
            }
            toothFlanks.push(flk);
        }
        const rightFlankNodes = toothFlanks[centerToothIdx] || [];

        // 8) M3: Circular Lightening / Mounting Hole Carving + Conforming Circle-Snap
        let finalElems = elems;
        let finalCoords = coords;
        let finalNNodes = nNodes;
        let finalNElems = nElems;
        let finalSupportNodes = supportNodes;
        let finalRightCutNodes = rightCutNodes;
        let finalLeftCutNodes = leftCutNodes;
        let finalOuterBoundaryNodes = outerBoundaryNodes;
        let finalToothFlanks = toothFlanks;
        let finalRootFilletNodes = rootFilletNodes;
        let holeBoundaryNodes = [];
        const holes = [];
        let minLigamentMm = null;

        if (holesValid) {
            const sectorHalfSpan = numTeeth * halfPitch;
            const holeStep = (2 * Math.PI) / numHolesTotal;
            // Align holes relative to +Y (center tooth axis = pi/2)
            const phaseOffset = holePhase === 'between-teeth' ? halfPitch : 0;
            const kMax = Math.ceil((sectorHalfSpan + holeStep) / holeStep);
            for (let k = -kMax; k <= kMax; k++) {
                const relA = phaseOffset + k * holeStep;
                if (Math.abs(relA) <= sectorHalfSpan - 1.35 * (rHole / Math.max(1, rHoleBcd))) {
                    const ang = Math.PI / 2 + relA;
                    holes.push({
                        cx: rHoleBcd * Math.cos(ang),
                        cy: rHoleBcd * Math.sin(ang),
                        r: rHole,
                        relAngle: relA
                    });
                }
            }
            minLigamentMm = Math.min(Math.abs(rRoot - rHoleBcd) - rHole, Math.abs(rSupport - rHoleBcd) - rHole);
        }

        if (holes.length > 0) {
            // Carve each hole as a topologically clean rectangular (eu, ev) grid block,
            // guaranteeing ZERO staircase re-entrant corners (every side element shares
            // exactly 1 edge with the hole; corner elements touch at 1 node only).
            const elemRemoved = new Uint8Array(nElems);
            const nodeNearHole = new Int16Array(nNodes); // -1 = none, else hole index
            nodeNearHole.fill(-1);

            const elemCentroid = (eu, ev) => {
                const e = eu * nRad + ev;
                const off = e * 8;
                let cx = 0, cy = 0;
                for (let a = 0; a < 4; a++) {
                    const nid = elems[off + a];
                    cx += coords[2 * nid];
                    cy += coords[2 * nid + 1];
                }
                return [cx * 0.25, cy * 0.25];
            };

            const validHoles = [];
            for (let h = 0; h < holes.length; h++) {
                const hl = holes[h];
                let euMin = nCircTotal, euMax = -1, evMin = nRad, evMax = -1;
                let bestEu = -1, bestEv = -1, bestDist = Infinity;

                for (let eu = 1; eu < nCircTotal - 1; eu++) {
                    for (let ev = 1; ev < nRad - 1; ev++) {
                        const [cx, cy] = elemCentroid(eu, ev);
                        const d = Math.hypot(cx - hl.cx, cy - hl.cy);
                        if (d < bestDist) { bestDist = d; bestEu = eu; bestEv = ev; }
                        if (d < hl.r * 0.88) {
                            if (eu < euMin) euMin = eu;
                            if (eu > euMax) euMax = eu;
                            if (ev < evMin) evMin = ev;
                            if (ev > evMax) evMax = ev;
                        }
                    }
                }
                // Fallback for small holes: ensure at least a 2x2 grid cutout around closest element
                if (euMax < euMin && bestEu >= 1 && bestEv >= 1) {
                    euMin = bestEu; euMax = Math.min(nCircTotal - 2, bestEu + 1);
                    evMin = bestEv; evMax = Math.min(nRad - 2, bestEv + 1);
                }
                if (euMax < euMin || evMax < evMin) continue;

                // Ensure at least 2 elements wide if room permits (gives >=16 quadratic nodes around circle)
                if (euMax === euMin) {
                    if (euMax + 1 < nCircTotal - 1) euMax++;
                    else if (euMin - 1 >= 1) euMin--;
                }
                if (evMax === evMin) {
                    if (evMax + 1 < nRad - 1) evMax++;
                    else if (evMin - 1 >= 1) evMin--;
                }

                // Skip if this cutout collides with an already-carved neighboring hole (keep >=1 element ligament)
                let overlap = false;
                for (let eu = Math.max(0, euMin - 1); eu <= Math.min(nCircTotal - 1, euMax + 1) && !overlap; eu++) {
                    for (let ev = Math.max(0, evMin - 1); ev <= Math.min(nRad - 1, evMax + 1); ev++) {
                        if (elemRemoved[eu * nRad + ev]) { overlap = true; break; }
                    }
                }
                if (overlap) continue;

                const hIdx = validHoles.length;
                validHoles.push(hl);
                for (let eu = euMin; eu <= euMax; eu++) {
                    for (let ev = evMin; ev <= evMax; ev++) {
                        const e = eu * nRad + ev;
                        elemRemoved[e] = 1;
                        const off = e * 8;
                        for (let a = 0; a < 8; a++) {
                            nodeNearHole[elems[off + a]] = hIdx;
                        }
                    }
                }
            }
            holes.length = 0;
            for (let i = 0; i < validHoles.length; i++) holes.push(validHoles[i]);

            // Build surviving element list & count node references
            const survivingIds = [];
            const nodeRefCount = new Int32Array(nNodes);
            for (let e = 0; e < nElems; e++) {
                if (elemRemoved[e]) continue;
                survivingIds.push(e);
                const off = e * 8;
                for (let a = 0; a < 8; a++) nodeRefCount[elems[off + a]]++;
            }

            // Identify locked outer boundaries & hole-perimeter nodes
            const lockedBnd = new Uint8Array(nNodes);
            for (let i = 0; i < supportNodes.length; i++) lockedBnd[supportNodes[i]] = 1;
            for (let i = 0; i < outerBoundaryNodes.length; i++) lockedBnd[outerBoundaryNodes[i]] = 1;
            for (let i = 0; i < rightCutNodes.length; i++) lockedBnd[rightCutNodes[i]] = 1;
            for (let i = 0; i < leftCutNodes.length; i++) lockedBnd[leftCutNodes[i]] = 1;

            const isHoleNode = new Uint8Array(nNodes);
            const rawHoleBndSet = [];
            for (let i = 0; i < nNodes; i++) {
                if (nodeNearHole[i] >= 0 && nodeRefCount[i] > 0 && !lockedBnd[i]) {
                    isHoleNode[i] = 1;
                    rawHoleBndSet.push({ nid: i, hIdx: nodeNearHole[i] });
                }
            }

            // 1) Project all hole-perimeter corner nodes smoothly onto the exact circle
            for (let i = 0; i < rawHoleBndSet.length; i++) {
                const { nid, hIdx } = rawHoleBndSet[i];
                const u = nodeU[nid], v = nodeV[nid];
                if ((u & 1) !== 0 || (v & 1) !== 0) continue; // corners first
                const hl = holes[hIdx];
                const dx = coords[2 * nid] - hl.cx;
                const dy = coords[2 * nid + 1] - hl.cy;
                const d = Math.hypot(dx, dy) || 1;
                coords[2 * nid] = hl.cx + (dx / d) * hl.r;
                coords[2 * nid + 1] = hl.cy + (dy / d) * hl.r;
            }

            // 2) Relax surrounding interior corner nodes via Laplacian smoothing (12 passes)
            //    keeping outer boundaries AND the circular hole perimeter locked -> smooth O-ring transition!
            const cornerNeighbors = new Map();
            for (let si = 0; si < survivingIds.length; si++) {
                const e = survivingIds[si];
                const off = e * 8;
                const c0 = elems[off], c1 = elems[off + 1], c2 = elems[off + 2], c3 = elems[off + 3];
                const pairs = [[c0, c1], [c1, c2], [c2, c3], [c3, c0]];
                for (let p = 0; p < 4; p++) {
                    const a = pairs[p][0], b = pairs[p][1];
                    if (!cornerNeighbors.has(a)) cornerNeighbors.set(a, new Set());
                    if (!cornerNeighbors.has(b)) cornerNeighbors.set(b, new Set());
                    cornerNeighbors.get(a).add(b);
                    cornerNeighbors.get(b).add(a);
                }
            }
            for (let pass = 0; pass < 14; pass++) {
                cornerNeighbors.forEach((nbrs, nid) => {
                    if (lockedBnd[nid] || isHoleNode[nid]) return;
                    let sx = 0, sy = 0, cnt = 0;
                    nbrs.forEach(nb => {
                        sx += coords[2 * nb];
                        sy += coords[2 * nb + 1];
                        cnt++;
                    });
                    if (cnt > 0) {
                        coords[2 * nid] = 0.55 * coords[2 * nid] + 0.45 * (sx / cnt);
                        coords[2 * nid + 1] = 0.55 * coords[2 * nid + 1] + 0.45 * (sy / cnt);
                    }
                });
            }

            // 3) Re-center all surviving midside nodes; project hole-perimeter midsides onto exact circular arc
            const midPairs = [[0, 1], [1, 2], [2, 3], [3, 0]];
            for (let si = 0; si < survivingIds.length; si++) {
                const e = survivingIds[si];
                const off = e * 8;
                for (let m = 0; m < 4; m++) {
                    const midId = elems[off + 4 + m];
                    if (lockedBnd[midId]) continue;
                    const cA = elems[off + midPairs[m][0]];
                    const cB = elems[off + midPairs[m][1]];
                    let mx = 0.5 * (coords[2 * cA] + coords[2 * cB]);
                    let my = 0.5 * (coords[2 * cA + 1] + coords[2 * cB + 1]);
                    if (isHoleNode[midId] && isHoleNode[cA] && isHoleNode[cB] && nodeNearHole[midId] >= 0) {
                        const hl = holes[nodeNearHole[midId]];
                        const d = Math.hypot(mx - hl.cx, my - hl.cy) || 1;
                        mx = hl.cx + ((mx - hl.cx) / d) * hl.r;
                        my = hl.cy + ((my - hl.cy) / d) * hl.r;
                    }
                    coords[2 * midId] = mx;
                    coords[2 * midId + 1] = my;
                }
            }

            // Compact surviving nodes (preserving radial-first order -> narrow Skyline bandwidth!)
            const oldToNew = new Int32Array(nNodes);
            oldToNew.fill(-1);
            let newN = 0;
            for (let i = 0; i < nNodes; i++) {
                if (nodeRefCount[i] > 0) oldToNew[i] = newN++;
            }

            finalNNodes = newN;
            finalCoords = new Float64Array(newN * 2);
            for (let i = 0; i < nNodes; i++) {
                const ni = oldToNew[i];
                if (ni >= 0) {
                    finalCoords[2 * ni] = coords[2 * i];
                    finalCoords[2 * ni + 1] = coords[2 * i + 1];
                }
            }

            finalNElems = survivingIds.length;
            finalElems = new Int32Array(finalNElems * 8);
            for (let si = 0; si < finalNElems; si++) {
                const e = survivingIds[si];
                const srcOff = e * 8;
                const dstOff = si * 8;
                for (let a = 0; a < 8; a++) {
                    finalElems[dstOff + a] = oldToNew[elems[srcOff + a]];
                }
            }

            const remapList = (arr) => arr.map(id => oldToNew[id]).filter(id => id >= 0);
            finalSupportNodes = remapList(supportNodes);
            finalRightCutNodes = remapList(rightCutNodes);
            finalLeftCutNodes = remapList(leftCutNodes);
            finalOuterBoundaryNodes = remapList(outerBoundaryNodes);
            finalRootFilletNodes = rootFilletNodes
                .map(rn => Object.assign({}, rn, { nodeId: oldToNew[rn.nodeId] }))
                .filter(rn => rn.nodeId >= 0);
            finalToothFlanks = toothFlanks.map(flk =>
                flk.map(fn => Object.assign({}, fn, { nodeId: oldToNew[fn.nodeId] })).filter(fn => fn.nodeId >= 0)
            );
            holeBoundaryNodes = rawHoleBndSet
                .map(hb => ({ nodeId: oldToNew[hb.nid], holeIdx: hb.hIdx }))
                .filter(hb => hb.nodeId >= 0);
        }

        return {
            elemType: 'Q8',
            nodesPerElem: 8,
            isInternal,
            absZ,
            numTeeth,
            centerToothIdx,
            nCircPerTooth,
            nRad,
            nU,
            nV,
            nNodes: finalNNodes,
            nElems: finalNElems,
            coords: finalCoords,
            elems: finalElems,
            supportNodes: finalSupportNodes,
            rightCutNodes: finalRightCutNodes,
            leftCutNodes: finalLeftCutNodes,
            outerBoundaryNodes: finalOuterBoundaryNodes,
            rightFlankNodes: finalToothFlanks[centerToothIdx] || [],
            toothFlanks: finalToothFlanks,
            rootFilletNodes: finalRootFilletNodes,
            holes,
            holeBoundaryNodes,
            geomMeta: {
                rTip, rRoot, rBase, rPitch, rSupport,
                hTooth, rimThickness, backupRatio,
                mn, b: Number(gear.b) || 20,
                holeBcd: holesValid ? holeBcd : 0,
                holeDiam: holesValid ? holeDiam : 0,
                numHolesTotal: holesValid ? numHolesTotal : 0,
                minLigamentMm
            }
        };
    }

    // =========================================================================
    // T6 (6-NODE QUADRATIC TRIANGLE) DELAUNAY MESHER WITH O-RING HOLE REFINEMENT
    // =========================================================================

    function pointInPolygon(px, py, poly) {
        let inside = false;
        const n = poly.length;
        for (let i = 0, j = n - 1; i < n; j = i++) {
            const xi = poly[i].x, yi = poly[i].y;
            const xj = poly[j].x, yj = poly[j].y;
            const intersect = ((yi > py) !== (yj > py)) &&
                (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-30) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    function distPointToSegSq(px, py, ax, ay, bx, by) {
        const dx = bx - ax, dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        let t = lenSq > 1e-24 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const ex = px - (ax + t * dx);
        const ey = py - (ay + t * dy);
        return ex * ex + ey * ey;
    }

    function minDistToPolygon(px, py, poly) {
        let minSq = Infinity;
        const n = poly.length;
        for (let i = 0; i < n; i++) {
            const a = poly[i], b = poly[(i + 1) % n];
            const dSq = distPointToSegSq(px, py, a.x, a.y, b.x, b.y);
            if (dSq < minSq) minSq = dSq;
        }
        return Math.sqrt(minSq);
    }

    /**
     * Bowyer-Watson 2D Delaunay triangulation.
     * Input: array of { x, y } points. Output: array of CCW [i0, i1, i2] index triples.
     */
    function bowyerWatsonTriangulate(pts) {
        const n = pts.length;
        if (n < 3) return [];

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < n; i++) {
            if (pts[i].x < minX) minX = pts[i].x;
            if (pts[i].x > maxX) maxX = pts[i].x;
            if (pts[i].y < minY) minY = pts[i].y;
            if (pts[i].y > maxY) maxY = pts[i].y;
        }
        const dx = Math.max(1, maxX - minX);
        const dy = Math.max(1, maxY - minY);
        const dmax = Math.max(dx, dy);
        const midX = 0.5 * (minX + maxX);
        const midY = 0.5 * (minY + maxY);

        // Append 3 super-triangle vertices
        const allX = new Float64Array(n + 3);
        const allY = new Float64Array(n + 3);
        for (let i = 0; i < n; i++) { allX[i] = pts[i].x; allY[i] = pts[i].y; }
        const st0 = n, st1 = n + 1, st2 = n + 2;
        allX[st0] = midX - 20 * dmax; allY[st0] = midY - dmax;
        allX[st1] = midX;             allY[st1] = midY + 20 * dmax;
        allX[st2] = midX + 20 * dmax; allY[st2] = midY - dmax;

        const makeTri = (a, b, c) => {
            const ax = allX[a], ay = allY[a];
            const bx = allX[b], by = allY[b];
            const cx = allX[c], cy = allY[c];
            // Ensure CCW
            const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
            let i0 = a, i1 = b, i2 = c;
            if (cross < 0) { i1 = c; i2 = b; }
            const x1 = allX[i0], y1 = allY[i0];
            const x2 = allX[i1], y2 = allY[i1];
            const x3 = allX[i2], y3 = allY[i2];
            const D = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
            if (Math.abs(D) < 1e-18) {
                return { a: i0, b: i1, c: i2, cx: 0, cy: 0, r2: -1 };
            }
            const x1s = x1 * x1 + y1 * y1;
            const x2s = x2 * x2 + y2 * y2;
            const x3s = x3 * x3 + y3 * y3;
            const ux = (x1s * (y2 - y3) + x2s * (y3 - y1) + x3s * (y1 - y2)) / D;
            const uy = (x1s * (x3 - x2) + x2s * (x1 - x3) + x3s * (x2 - x1)) / D;
            const r2 = (ux - x1) * (ux - x1) + (uy - y1) * (uy - y1);
            return { a: i0, b: i1, c: i2, cx: ux, cy: uy, r2 };
        };

        let tris = [makeTri(st0, st1, st2)];

        for (let p = 0; p < n; p++) {
            const px = allX[p], py = allY[p];
            const bad = [];
            const keep = [];
            for (let t = 0; t < tris.length; t++) {
                const tr = tris[t];
                const d2 = (px - tr.cx) * (px - tr.cx) + (py - tr.cy) * (py - tr.cy);
                if (tr.r2 >= 0 && d2 < tr.r2 * (1 + 1e-10)) {
                    bad.push(tr);
                } else {
                    keep.push(tr);
                }
            }

            // Boundary edges of polygonal cavity (edges appearing only once among bad triangles)
            const edgeCount = new Map();
            const edgeList = [];
            const addEdge = (u, v) => {
                const key = u < v ? `${u}_${v}` : `${v}_${u}`;
                const cnt = (edgeCount.get(key) || 0) + 1;
                edgeCount.set(key, cnt);
                edgeList.push([u, v, key]);
            };
            for (let i = 0; i < bad.length; i++) {
                const tr = bad[i];
                addEdge(tr.a, tr.b);
                addEdge(tr.b, tr.c);
                addEdge(tr.c, tr.a);
            }
            for (let i = 0; i < edgeList.length; i++) {
                if (edgeCount.get(edgeList[i][2]) === 1) {
                    keep.push(makeTri(edgeList[i][0], edgeList[i][1], p));
                }
            }
            tris = keep;
        }

        const out = [];
        for (let t = 0; t < tris.length; t++) {
            const tr = tris[t];
            if (tr.a >= n || tr.b >= n || tr.c >= n || tr.r2 < 0) continue;
            out.push([tr.a, tr.b, tr.c]);
        }
        return out;
    }

    /**
     * Reverse Cuthill-McKee (RCM) node renumbering for minimizing Skyline bandwidth
     * of unstructured T6 meshes.
     */
    function computeRcmPermutation(nNodes, elems, nodesPerElem) {
        const adj = Array.from({ length: nNodes }, () => new Set());
        const nElems = elems.length / nodesPerElem;
        for (let e = 0; e < nElems; e++) {
            const off = e * nodesPerElem;
            for (let a = 0; a < nodesPerElem; a++) {
                const na = elems[off + a];
                for (let b = a + 1; b < nodesPerElem; b++) {
                    const nb = elems[off + b];
                    adj[na].add(nb);
                    adj[nb].add(na);
                }
            }
        }
        const adjArr = adj.map(s => Array.from(s));
        const deg = adjArr.map(a => a.length);
        const visited = new Uint8Array(nNodes);
        const order = [];

        for (let startSeed = 0; startSeed < nNodes; startSeed++) {
            if (visited[startSeed]) continue;
            // Pick lowest-degree unvisited node as pseudo-peripheral start
            let start = startSeed;
            let minDeg = deg[start];
            for (let i = startSeed + 1; i < nNodes; i++) {
                if (!visited[i] && deg[i] < minDeg) {
                    minDeg = deg[i];
                    start = i;
                }
            }
            const queue = [start];
            visited[start] = 1;
            let qHead = 0;
            while (qHead < queue.length) {
                const u = queue[qHead++];
                order.push(u);
                const nbrs = adjArr[u].filter(v => !visited[v]);
                nbrs.sort((a, b) => deg[a] - deg[b]);
                for (let k = 0; k < nbrs.length; k++) {
                    const v = nbrs[k];
                    if (!visited[v]) {
                        visited[v] = 1;
                        queue.push(v);
                    }
                }
            }
        }

        order.reverse(); // Reverse Cuthill-McKee
        const oldToNew = new Int32Array(nNodes);
        for (let newId = 0; newId < nNodes; newId++) {
            oldToNew[order[newId]] = newId;
        }
        return oldToNew;
    }

    /**
     * Generates an unstructured 2D T6 (6-node quadratic triangle) mesh for a gear sector
     * with exact curved circular hole boundaries, concentric O-ring triangle layers around
     * every hole, interior Laplacian smoothing, and RCM bandwidth renumbering.
     */
    function generateGearSectorMeshT6(gear, options = {}) {
        const isInternal = gear.z < 0;
        const absZ = Math.abs(Math.round(gear.z));
        const mn = Number(gear.mn) || 3.0;
        const rTip = Math.abs(gear.da) / 2;
        const rRoot = Math.abs(gear.df) / 2;
        const rBase = Math.abs(gear.db) / 2;
        const rPitch = Math.abs(gear.d) / 2;
        const hTooth = Math.abs(rTip - rRoot);

        let rSupport;
        if (!isInternal) {
            const diVal = (gear.di && gear.di > 0 && gear.di < Math.abs(gear.df) - 0.4 * mn)
                ? Number(gear.di)
                : Math.max(0.25 * Math.abs(gear.df), Math.abs(gear.df) - 5.0 * mn);
            rSupport = diVal / 2;
        } else {
            const doVal = (gear.di && gear.di > Math.abs(gear.df) + 0.4 * mn)
                ? Number(gear.di)
                : (Math.abs(gear.df) + 5.0 * mn);
            rSupport = doVal / 2;
        }

        const rimThickness = Math.abs(rRoot - rSupport);
        const backupRatio = hTooth > 1e-6 ? (rimThickness / hTooth) : 1.5;

        const holeBcd = Number(options.holeCircleDiam || gear.holeCircleDiam || 0);
        const holeDiam = Number(options.holeDiam || gear.holeDiam || 0);
        const numHolesTotal = Math.round(Number(options.numHoles || gear.numHoles || 0));
        const includeHoles = (options.includeHoles !== false) && holeBcd > 0 && holeDiam > 0 && numHolesTotal > 0;
        const holePhase = options.holePhase || 'under-tooth';

        const rHoleBcd = holeBcd / 2;
        const rHole = holeDiam / 2;
        const rRimMin = Math.min(rSupport, rRoot);
        const rRimMax = Math.max(rSupport, rRoot);
        const holesValid = includeHoles
            && (rHoleBcd - rHole > rRimMin + 0.05 * mn)
            && (rHoleBcd + rHole < rRimMax - 0.05 * mn);

        const numTeeth = Math.min(absZ, Math.max(1, options.numTeeth || (backupRatio < 1.0 ? 5 : 3)));
        const densityKey = options.density || ((options.nCircPerTooth && options.nCircPerTooth >= 110) ? 'extra-fine' : ((options.nCircPerTooth && options.nCircPerTooth >= 70) ? 'fine' : 'standard'));
        const isExtraFine = densityKey === 'extra-fine';
        const isFine = densityKey === 'fine';
        const segPerTooth = isExtraFine ? 104 : (isFine ? 74 : 52);
        const nRadBg = isExtraFine ? 40 : (isFine ? 28 : 20);
        const halfPitch = Math.PI / absZ;
        const toothPitch = 2 * halfPitch;
        const centerToothIdx = Math.floor(numTeeth / 2);

        // 1) Build exact outer tooth+space contour for numTeeth with pinned flank-to-tip corners
        let baseToothPts = normalizeSingleToothContour(options.toothPoints, absZ);
        if (!baseToothPts) baseToothPts = buildFallbackToothContour(gear);

        const polyArcLen = (arr) => {
            let L = 0;
            for (let i = 1; i < arr.length; i++) L += Math.hypot(arr[i].x - arr[i - 1].x, arr[i].y - arr[i - 1].y);
            return L;
        };

        // Locate exact right & left flank-to-tip corners using the actual extreme tip radius of baseToothPts
        // (avoids mismatch if da in graphics cache vs. rating cache differs slightly from tip alteration)
        let rTipActual = isInternal ? Infinity : -Infinity;
        for (let i = 0; i < baseToothPts.length; i++) {
            const r = Math.hypot(baseToothPts[i].x, baseToothPts[i].y);
            if (isInternal ? (r < rTipActual) : (r > rTipActual)) rTipActual = r;
        }
        const tipTol = Math.max(1e-3, 0.012 * mn);
        let idxTipR = -1, idxTipL = -1;
        for (let i = 1; i < baseToothPts.length - 1; i++) {
            const r = Math.hypot(baseToothPts[i].x, baseToothPts[i].y);
            if (Math.abs(r - rTipActual) <= tipTol) {
                if (idxTipR < 0) idxTipR = i;
                idxTipL = i;
            }
        }

        let sampledOne;
        let rightTipK = Math.floor(0.45 * segPerTooth);
        if (idxTipR > 2 && idxTipL > idxTipR && idxTipL < baseToothPts.length - 3) {
            const segR = baseToothPts.slice(0, idxTipR + 1);
            const segTip = baseToothPts.slice(idxTipR, idxTipL + 1);
            const segL = baseToothPts.slice(idxTipL);
            const lenR = polyArcLen(segR), lenTip = polyArcLen(segTip), lenL = polyArcLen(segL);
            const lenTot = Math.max(1e-9, lenR + lenTip + lenL);
            const nTip = Math.max(2, Math.round((lenTip / lenTot) * segPerTooth));
            const nSideR = Math.max(4, Math.round((lenR / (lenR + lenL)) * (segPerTooth - nTip)));
            const nSideL = Math.max(4, segPerTooth - nTip - nSideR);

            const ptsR = resampleByArcLength(segR, nSideR + 1);
            const ptsTip = resampleByArcLength(segTip, nTip + 1);
            const ptsL = resampleByArcLength(segL, nSideL + 1);
            sampledOne = ptsR.concat(ptsTip.slice(1), ptsL.slice(1));
            rightTipK = nSideR;
        } else {
            sampledOne = resampleByArcLength(baseToothPts, segPerTooth + 1);
        }
        const segPerToothActual = sampledOne.length - 1;

        const outerContour = [];
        for (let t = 0; t < numTeeth; t++) {
            const rot = (t - centerToothIdx) * toothPitch;
            const cosR = Math.cos(rot), sinR = Math.sin(rot);
            for (let k = 0; k <= segPerToothActual; k++) {
                if (t > 0 && k === 0) continue;
                const p = sampledOne[k];
                outerContour.push({
                    x: p.x * cosR - p.y * sinR,
                    y: p.x * sinR + p.y * cosR,
                    toothIdx: t,
                    localK: k
                });
            }
        }

        // Support arc (bore or OD) from right cut to left cut
        const sectorHalfSpan = numTeeth * halfPitch;
        const nSupSeg = Math.max(32, numTeeth * (isExtraFine ? 40 : (isFine ? 28 : 20)));
        const supportArc = [];
        for (let i = 0; i <= nSupSeg; i++) {
            const ang = Math.PI / 2 - sectorHalfSpan + (i / nSupSeg) * (2 * sectorHalfSpan);
            supportArc.push({ x: rSupport * Math.cos(ang), y: rSupport * Math.sin(ang) });
        }

        // Right & left cut faces (connecting supportArc endpoints to outerContour endpoints)
        const nCutSeg = Math.max(6, nRadBg);
        const rightCutPts = [];
        const leftCutPts = [];
        const rStart = supportArc[0], rEnd = outerContour[0];
        const lStart = outerContour[outerContour.length - 1], lEnd = supportArc[supportArc.length - 1];
        for (let i = 1; i < nCutSeg; i++) {
            const f = i / nCutSeg;
            rightCutPts.push({ x: rStart.x + (rEnd.x - rStart.x) * f, y: rStart.y + (rEnd.y - rStart.y) * f });
            leftCutPts.push({ x: lStart.x + (lEnd.x - lStart.x) * f, y: lStart.y + (lEnd.y - lStart.y) * f });
        }

        // Assemble closed outer polygon: supportArc -> rightCut -> outerContour -> leftCut (or reversed for internal)
        // Wait: supportArc goes right->left; outerContour goes right->left.
        // So closed loop is: supportArc (right->left) -> leftCut (support->outer, reversed) -> outerContour (left->right) -> rightCut (outer->support)
        const outerPoly = [];
        for (let i = 0; i < supportArc.length; i++) outerPoly.push({ x: supportArc[i].x, y: supportArc[i].y });
        for (let i = leftCutPts.length - 1; i >= 0; i--) outerPoly.push({ x: leftCutPts[i].x, y: leftCutPts[i].y });
        for (let i = outerContour.length - 1; i >= 0; i--) outerPoly.push({ x: outerContour[i].x, y: outerContour[i].y });
        for (let i = rightCutPts.length - 1; i >= 0; i--) outerPoly.push({ x: rightCutPts[i].x, y: rightCutPts[i].y });

        // 2) Resolve circular holes inside sector
        const holes = [];
        let minLigamentMm = null;
        if (holesValid) {
            const holeStep = (2 * Math.PI) / numHolesTotal;
            const phaseOffset = holePhase === 'between-teeth' ? halfPitch : 0;
            const kMax = Math.ceil((sectorHalfSpan + holeStep) / holeStep);
            for (let k = -kMax; k <= kMax; k++) {
                const relA = phaseOffset + k * holeStep;
                const angMargin = 1.25 * (rHole / Math.max(1, rHoleBcd));
                if (Math.abs(relA) <= sectorHalfSpan - angMargin) {
                    const ang = Math.PI / 2 + relA;
                    holes.push({
                        cx: rHoleBcd * Math.cos(ang),
                        cy: rHoleBcd * Math.sin(ang),
                        r: rHole,
                        relAngle: relA
                    });
                }
            }
            minLigamentMm = Math.min(Math.abs(rRoot - rHoleBcd) - rHole, Math.abs(rSupport - rHoleBcd) - rHole);
        }

        // 3) Assemble vertex list with boundary tags
        // tag: 'outer' | 'support' | 'right-cut' | 'left-cut' | 'hole' | 'interior'
        const verts = [];
        const addVert = (x, y, tag, meta = null) => {
            const id = verts.length;
            verts.push({ x, y, tag, meta });
            return id;
        };

        const outerVertIds = outerContour.map(p => addVert(p.x, p.y, 'outer', { toothIdx: p.toothIdx, localK: p.localK }));
        const supportVertIds = supportArc.map(p => addVert(p.x, p.y, 'support', null));
        const rightCutVertIds = rightCutPts.map(p => addVert(p.x, p.y, 'right-cut', null));
        const leftCutVertIds = leftCutPts.map(p => addVert(p.x, p.y, 'left-cut', null));

        // Add hole boundary vertices + smooth 1.20x geometric-growth concentric O-rings around each hole
        const growthRate = 1.20;
        const nHolePts = isExtraFine ? 88 : (isFine ? 62 : 44);
        const holeArcStep = (2 * Math.PI * rHole) / nHolePts;
        const nOut = outerContour.length;
        const minRimSpacing = Math.max(0.22 * mn, rimThickness / (nRadBg + 2));
        const holeClearRadii = new Float64Array(holes.length);

        for (let h = 0; h < holes.length; h++) {
            const hl = holes[h];
            for (let i = 0; i < nHolePts; i++) {
                const a = (i / nHolePts) * 2 * Math.PI;
                addVert(hl.cx + hl.r * Math.cos(a), hl.cy + hl.r * Math.sin(a), 'hole', { holeIdx: h });
            }
            // Concentric O-rings starting at equilateral height (0.866 * holeArcStep), growing at 1.20x per layer
            let dr = 0.8660254 * holeArcStep;
            let rad = hl.r;
            let maxRingRad = hl.r + dr;
            for (let ring = 0; ring < 6; ring++) {
                rad += dr;
                if (rad > hl.r + Math.max(1.8 * hl.r, 3.2 * minRimSpacing)) break;
                const edgeTarget = dr / 0.8660254;
                const rn = Math.max(16, Math.round((2 * Math.PI * rad) / edgeTarget));
                const shift = (ring % 2 === 0) ? 0.5 : 0.0;
                for (let i = 0; i < rn; i++) {
                    const a = ((i + shift) / rn) * 2 * Math.PI;
                    const px = hl.cx + rad * Math.cos(a);
                    const py = hl.cy + rad * Math.sin(a);
                    if (!pointInPolygon(px, py, outerPoly)) continue;
                    if (minDistToPolygon(px, py, outerPoly) < 0.45 * dr) continue;
                    let tooCloseOther = false;
                    for (let h2 = 0; h2 < holes.length; h2++) {
                        if (h2 === h) continue;
                        if (Math.hypot(px - holes[h2].cx, py - holes[h2].cy) < holes[h2].r + 0.65 * dr) {
                            tooCloseOther = true; break;
                        }
                    }
                    if (!tooCloseOther) addVert(px, py, 'interior', null);
                }
                maxRingRad = rad;
                dr *= growthRate;
                if (dr >= 0.92 * minRimSpacing) break;
            }
            holeClearRadii[h] = maxRingRad + 0.55 * dr;
        }

        // Conforming equilateral-height first layer immediately behind the tooth & root-fillet contour
        const filletLayerPts = [];
        for (let i = 1; i < nOut - 1; i++) {
            const pPrev = outerContour[i - 1], pCur = outerContour[i], pNext = outerContour[i + 1];
            const segLen = 0.5 * (Math.hypot(pCur.x - pPrev.x, pCur.y - pPrev.y) + Math.hypot(pNext.x - pCur.x, pNext.y - pCur.y));
            const tx = pNext.x - pPrev.x, ty = pNext.y - pPrev.y;
            const tLen = Math.hypot(tx, ty) || 1;
            let nx = -ty / tLen, ny = tx / tLen;
            const offset = 0.8660254 * segLen;
            if (!pointInPolygon(pCur.x + nx * offset * 0.25, pCur.y + ny * offset * 0.25, outerPoly)) {
                nx = -nx; ny = -ny;
            }
            const px = pCur.x + nx * offset;
            const py = pCur.y + ny * offset;
            if (!pointInPolygon(px, py, outerPoly)) continue;
            if (minDistToPolygon(px, py, outerPoly) < 0.52 * offset) continue;
            let inHoleZone = false;
            for (let h = 0; h < holes.length; h++) {
                if (Math.hypot(px - holes[h].cx, py - holes[h].cy) < holeClearRadii[h]) {
                    inHoleZone = true; break;
                }
            }
            if (inHoleZone) continue;
            let crowded = false;
            for (let k = Math.max(0, filletLayerPts.length - 4); k < filletLayerPts.length; k++) {
                if (Math.hypot(px - filletLayerPts[k].x, py - filletLayerPts[k].y) < 0.62 * segLen) {
                    crowded = true; break;
                }
            }
            if (!crowded) {
                filletLayerPts.push({ x: px, y: py });
                addVert(px, py, 'interior', null);
            }
        }

        // Seed graded interior background points (avoiding fillet first layer & hole O-rings)
        for (let i = 1; i < nOut - 1; i += 2) {
            const oP = outerContour[i];
            const fracU = i / (nOut - 1);
            const ang = Math.PI / 2 - sectorHalfSpan + fracU * (2 * sectorHalfSpan);
            const iPx = rSupport * Math.cos(ang);
            const iPy = rSupport * Math.sin(ang);
            for (let v = 1; v < nRadBg; v++) {
                const s = v / nRadBg;
                const f = 1.0 - Math.pow(1.0 - s, 1.35);
                const px = iPx + (oP.x - iPx) * f;
                const py = iPy + (oP.y - iPy) * f;
                if (!pointInPolygon(px, py, outerPoly)) continue;
                if (minDistToPolygon(px, py, outerPoly) < 0.60 * minRimSpacing) continue;
                let insideHoleZone = false;
                for (let h = 0; h < holes.length; h++) {
                    if (Math.hypot(px - holes[h].cx, py - holes[h].cy) < holeClearRadii[h]) {
                        insideHoleZone = true; break;
                    }
                }
                if (!insideHoleZone) addVert(px, py, 'interior', null);
            }
        }

        // Helper: Delaunay triangulate + filter to gear sector outside all holes
        const triangulateAndFilter = () => {
            const raw = bowyerWatsonTriangulate(verts);
            const out = [];
            for (let t = 0; t < raw.length; t++) {
                const [a, b, c] = raw[t];
                const cx = (verts[a].x + verts[b].x + verts[c].x) / 3;
                const cy = (verts[a].y + verts[b].y + verts[c].y) / 3;
                if (!pointInPolygon(cx, cy, outerPoly)) continue;
                let inHole = false;
                for (let h = 0; h < holes.length; h++) {
                    if (Math.hypot(cx - holes[h].cx, cy - holes[h].cy) < holes[h].r * 0.995) {
                        inHole = true; break;
                    }
                }
                if (inHole) continue;
                const area2 = (verts[b].x - verts[a].x) * (verts[c].y - verts[a].y) -
                              (verts[b].y - verts[a].y) * (verts[c].x - verts[a].x);
                if (Math.abs(area2) < 1e-10) continue;
                out.push(area2 > 0 ? [a, b, c] : [a, c, b]);
            }
            return out;
        };

        // Helper: Area-guarded Laplacian smoothing of interior vertices
        const smoothInterior = (triList, nPasses) => {
            const vAdj = Array.from({ length: verts.length }, () => new Set());
            const vTris = Array.from({ length: verts.length }, () => []);
            for (let t = 0; t < triList.length; t++) {
                const [a, b, c] = triList[t];
                vAdj[a].add(b); vAdj[a].add(c);
                vAdj[b].add(a); vAdj[b].add(c);
                vAdj[c].add(a); vAdj[c].add(b);
                vTris[a].push(t); vTris[b].push(t); vTris[c].push(t);
            }
            for (let pass = 0; pass < nPasses; pass++) {
                for (let i = 0; i < verts.length; i++) {
                    if (verts[i].tag !== 'interior' || vAdj[i].size === 0) continue;
                    let sx = 0, sy = 0;
                    vAdj[i].forEach(nb => { sx += verts[nb].x; sy += verts[nb].y; });
                    const nx = 0.5 * verts[i].x + 0.5 * (sx / vAdj[i].size);
                    const ny = 0.5 * verts[i].y + 0.5 * (sy / vAdj[i].size);
                    const ox = verts[i].x, oy = verts[i].y;
                    verts[i].x = nx; verts[i].y = ny;
                    let ok = true;
                    for (let k = 0; k < vTris[i].length; k++) {
                        const [a, b, c] = triList[vTris[i][k]];
                        const ar = (verts[b].x - verts[a].x) * (verts[c].y - verts[a].y) -
                                   (verts[b].y - verts[a].y) * (verts[c].x - verts[a].x);
                        if (ar <= 1e-7) { ok = false; break; }
                    }
                    if (!ok) { verts[i].x = ox; verts[i].y = oy; }
                }
            }
        };

        // 4) Initial Bowyer-Watson Delaunay Triangulation
        let tris = triangulateAndFilter();

        // 4b) Ruppert-style bad-triangle circumcenter refinement (eliminates skewed transition elements)
        const minSteinerGap = 0.35 * Math.min(minRimSpacing, holes.length > 0 ? holeArcStep : minRimSpacing);
        for (let rPass = 0; rPass < 2; rPass++) {
            let added = 0;
            const maxAdd = isExtraFine ? 320 : (isFine ? 220 : 150);
            for (let t = 0; t < tris.length && added < maxAdd; t++) {
                const [i0, i1, i2] = tris[t];
                const x1 = verts[i0].x, y1 = verts[i0].y;
                const x2 = verts[i1].x, y2 = verts[i1].y;
                const x3 = verts[i2].x, y3 = verts[i2].y;
                const ea = Math.hypot(x2 - x1, y2 - y1);
                const eb = Math.hypot(x3 - x2, y3 - y2);
                const ec = Math.hypot(x1 - x3, y1 - y3);
                const area = 0.5 * Math.abs((x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1));
                const denom = ea * ea + eb * eb + ec * ec;
                const q = denom > 1e-12 ? (6.928203230275509 * area) / denom : 0;
                if (q >= 0.48) continue;

                // Circumcenter of bad triangle
                const D = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
                if (Math.abs(D) < 1e-12) continue;
                const x1s = x1 * x1 + y1 * y1, x2s = x2 * x2 + y2 * y2, x3s = x3 * x3 + y3 * y3;
                const ux = (x1s * (y2 - y3) + x2s * (y3 - y1) + x3s * (y1 - y2)) / D;
                const uy = (x1s * (x3 - x2) + x2s * (x1 - x3) + x3s * (x2 - x1)) / D;

                if (!pointInPolygon(ux, uy, outerPoly)) continue;
                if (minDistToPolygon(ux, uy, outerPoly) < minSteinerGap) continue;
                let nearHole = false;
                for (let h = 0; h < holes.length; h++) {
                    if (Math.hypot(ux - holes[h].cx, uy - holes[h].cy) < holes[h].r + minSteinerGap) {
                        nearHole = true; break;
                    }
                }
                if (nearHole) continue;
                let dup = false;
                for (let k = Math.max(0, verts.length - added); k < verts.length; k++) {
                    if (Math.hypot(ux - verts[k].x, uy - verts[k].y) < minSteinerGap) { dup = true; break; }
                }
                if (!dup) {
                    addVert(ux, uy, 'interior', null);
                    added++;
                }
            }
            if (added === 0) break;
            tris = triangulateAndFilter();
        }

        // 5) Alternating Smooth -> Re-Delaunay cycles (2 cycles + final polish)
        for (let cyc = 0; cyc < 2; cyc++) {
            smoothInterior(tris, 5);
            tris = triangulateAndFilter();
        }
        smoothInterior(tris, 6);

        // 6) Elevate T3 -> T6: create curved midside nodes on every unique triangle edge
        const nCorners = verts.length;
        const nodes = verts.map(v => ({ x: v.x, y: v.y, tag: v.tag, meta: v.meta }));
        const edgeMidMap = new Map();

        const getOrCreateMid = (a, b) => {
            const key = a < b ? `${a}_${b}` : `${b}_${a}`;
            if (edgeMidMap.has(key)) return edgeMidMap.get(key);
            const va = nodes[a], vb = nodes[b];
            let mx = 0.5 * (va.x + vb.x);
            let my = 0.5 * (va.y + vb.y);
            let tag = 'interior';
            let meta = null;

            if (va.tag === 'hole' && vb.tag === 'hole' && va.meta.holeIdx === vb.meta.holeIdx) {
                const hl = holes[va.meta.holeIdx];
                const d = Math.hypot(mx - hl.cx, my - hl.cy) || 1;
                mx = hl.cx + ((mx - hl.cx) / d) * hl.r;
                my = hl.cy + ((my - hl.cy) / d) * hl.r;
                tag = 'hole';
                meta = { holeIdx: va.meta.holeIdx };
            } else if (va.tag === 'support' && vb.tag === 'support') {
                const d = Math.hypot(mx, my) || 1;
                mx = (mx / d) * rSupport;
                my = (my / d) * rSupport;
                tag = 'support';
            } else if (va.tag === 'right-cut' && vb.tag === 'right-cut') {
                tag = 'right-cut';
            } else if (va.tag === 'left-cut' && vb.tag === 'left-cut') {
                tag = 'left-cut';
            } else if (va.tag === 'outer' && vb.tag === 'outer' && Math.abs(a - b) === 1) {
                tag = 'outer';
                meta = { toothIdx: va.meta.toothIdx, localK: 0.5 * (va.meta.localK + vb.meta.localK) };
            }
            const midId = nodes.length;
            nodes.push({ x: mx, y: my, tag, meta });
            edgeMidMap.set(key, midId);
            return midId;
        };

        const rawT6Elems = new Int32Array(tris.length * 6);
        const usedNode = new Uint8Array(nCorners + tris.length * 3);
        for (let t = 0; t < tris.length; t++) {
            const [n0, n1, n2] = tris[t];
            const n3 = getOrCreateMid(n0, n1);
            const n4 = getOrCreateMid(n1, n2);
            const n5 = getOrCreateMid(n2, n0);
            const off = t * 6;
            rawT6Elems[off] = n0; rawT6Elems[off + 1] = n1; rawT6Elems[off + 2] = n2;
            rawT6Elems[off + 3] = n3; rawT6Elems[off + 4] = n4; rawT6Elems[off + 5] = n5;
            usedNode[n0] = 1; usedNode[n1] = 1; usedNode[n2] = 1;
            usedNode[n3] = 1; usedNode[n4] = 1; usedNode[n5] = 1;
        }

        // Compact only referenced nodes, then apply RCM renumbering!
        const compactMap = new Int32Array(nodes.length);
        compactMap.fill(-1);
        const compNodes = [];
        for (let i = 0; i < nodes.length; i++) {
            if (usedNode[i]) {
                compactMap[i] = compNodes.length;
                compNodes.push(nodes[i]);
            }
        }
        for (let i = 0; i < rawT6Elems.length; i++) rawT6Elems[i] = compactMap[rawT6Elems[i]];

        const nFinalNodes = compNodes.length;
        const rcmMap = computeRcmPermutation(nFinalNodes, rawT6Elems, 6);

        const finalCoords = new Float64Array(nFinalNodes * 2);
        const finalNodesMeta = new Array(nFinalNodes);
        for (let oldId = 0; oldId < nFinalNodes; oldId++) {
            const newId = rcmMap[oldId];
            finalCoords[2 * newId] = compNodes[oldId].x;
            finalCoords[2 * newId + 1] = compNodes[oldId].y;
            finalNodesMeta[newId] = compNodes[oldId];
        }
        const finalElems = new Int32Array(rawT6Elems.length);
        for (let i = 0; i < rawT6Elems.length; i++) finalElems[i] = rcmMap[rawT6Elems[i]];

        // 7) Collect boundary sets in RCM-numbered IDs
        const supportNodes = [];
        const rightCutNodes = [];
        const leftCutNodes = [];
        const outerBoundaryNodes = [];
        const holeBoundaryNodes = [];
        const rootFilletNodes = [];
        const toothFlanks = Array.from({ length: numTeeth }, () => []);

        const rActiveLo = isInternal ? (rTip + 0.05 * hTooth) : Math.max(rBase * 1.001, rRoot + 0.20 * hTooth);
        const rActiveHi = isInternal ? (rRoot - 0.18 * hTooth) : (rTip - 0.01 * hTooth);

        // Ordered outer-contour node IDs (corners + midsides) for accurate flank normal computation
        const orderedOuterIds = [];
        for (let i = 0; i < outerVertIds.length; i++) {
            const c0 = compactMap[outerVertIds[i]];
            if (c0 >= 0) orderedOuterIds.push(rcmMap[c0]);
            if (i < outerVertIds.length - 1) {
                const a = outerVertIds[i], b = outerVertIds[i + 1];
                const key = a < b ? `${a}_${b}` : `${b}_${a}`;
                const midRaw = edgeMidMap.get(key);
                if (midRaw !== undefined && compactMap[midRaw] >= 0) {
                    orderedOuterIds.push(rcmMap[compactMap[midRaw]]);
                }
            }
        }

        for (let nid = 0; nid < nFinalNodes; nid++) {
            const nd = finalNodesMeta[nid];
            if (nd.tag === 'support') supportNodes.push(nid);
            else if (nd.tag === 'right-cut') rightCutNodes.push(nid);
            else if (nd.tag === 'left-cut') leftCutNodes.push(nid);
            else if (nd.tag === 'hole') holeBoundaryNodes.push({ nodeId: nid, holeIdx: nd.meta.holeIdx });
            else if (nd.tag === 'outer') outerBoundaryNodes.push(nid);
        }
        // Include corner endpoints on cut faces
        if (supportVertIds.length > 0) {
            const r0 = compactMap[supportVertIds[0]], l0 = compactMap[supportVertIds[supportVertIds.length - 1]];
            if (r0 >= 0) rightCutNodes.push(rcmMap[r0]);
            if (l0 >= 0) leftCutNodes.push(rcmMap[l0]);
        }

        // Extract toothFlanks and center-tooth rootFilletNodes along orderedOuterIds
        for (let idx = 0; idx < orderedOuterIds.length; idx++) {
            const nid = orderedOuterIds[idx];
            const nd = finalNodesMeta[nid];
            if (!nd || !nd.meta) continue;
            const tIdx = nd.meta.toothIdx;
            const localK = nd.meta.localK;
            const x = finalCoords[2 * nid], y = finalCoords[2 * nid + 1];
            const r = Math.hypot(x, y);

            if (tIdx === centerToothIdx) {
                const inFillet = isInternal ? (r >= rRoot - 0.35 * hTooth) : (r <= rRoot + 0.42 * hTooth);
                if (inFillet) {
                    rootFilletNodes.push({
                        nodeId: nid,
                        side: localK < 0.5 * segPerTooth ? 'right' : 'left',
                        r, x, y
                    });
                }
            }
            const inActiveFlankR = isInternal
                ? (r >= rTip - tipTol && r <= rActiveHi)
                : (r >= rActiveLo && r <= rTip + tipTol);
            if (localK <= rightTipK + 1e-6 && inActiveFlankR) {
                const nPrev = orderedOuterIds[Math.max(0, idx - 1)];
                const nNext = orderedOuterIds[Math.min(orderedOuterIds.length - 1, idx + 1)];
                // At or right beside the pinned tip corner, use one-sided flank tangent so load stays strictly normal to the involute
                const atTipCorner = (localK >= rightTipK - 0.6);
                const tx = atTipCorner
                    ? (finalCoords[2 * nid] - finalCoords[2 * nPrev])
                    : (finalCoords[2 * nNext] - finalCoords[2 * nPrev]);
                const ty = atTipCorner
                    ? (finalCoords[2 * nid + 1] - finalCoords[2 * nPrev + 1])
                    : (finalCoords[2 * nNext + 1] - finalCoords[2 * nPrev + 1]);
                const tLen = Math.hypot(tx, ty) || 1;
                let nx = -ty / tLen;
                let ny = tx / tLen;
                // Inward normal points toward tooth centerline (opposite to outward radial/flank direction)
                // For external right flank (x > 0 on center tooth), inward normal has nx < 0; check by shifting 1e-3*mn and testing pointInPolygon!
                const eps = 0.02 * mn;
                if (!pointInPolygon(x + nx * eps, y + ny * eps, outerPoly)) {
                    nx = -nx;
                    ny = -ny;
                }
                toothFlanks[tIdx].push({
                    nodeId: nid, r, d: 2 * r, x, y, nx, ny,
                    toothOffset: tIdx - centerToothIdx
                });
            }
        }
        for (let t = 0; t < numTeeth; t++) {
            const flk = toothFlanks[t];
            for (let i = 0; i < flk.length; i++) {
                flk[i].s = (i === 0)
                    ? 0
                    : (flk[i - 1].s + Math.hypot(flk[i].x - flk[i - 1].x, flk[i].y - flk[i - 1].y));
            }
        }

        return {
            elemType: 'T6',
            nodesPerElem: 6,
            isInternal,
            absZ,
            numTeeth,
            centerToothIdx,
            nNodes: nFinalNodes,
            nElems: tris.length,
            coords: finalCoords,
            elems: finalElems,
            supportNodes,
            rightCutNodes,
            leftCutNodes,
            outerBoundaryNodes,
            rightFlankNodes: toothFlanks[centerToothIdx] || [],
            toothFlanks,
            rootFilletNodes,
            holes,
            holeBoundaryNodes,
            geomMeta: {
                rTip, rRoot, rBase, rPitch, rSupport,
                hTooth, rimThickness, backupRatio,
                mn, b: Number(gear.b) || 20,
                holeBcd: holesValid ? holeBcd : 0,
                holeDiam: holesValid ? holeDiam : 0,
                numHolesTotal: holesValid ? numHolesTotal : 0,
                minLigamentMm
            }
        };
    }

    const api = {
        generateGearSectorMeshQ8,
        generateGearSectorMeshT6,
        buildFallbackToothContour,
        resampleByArcLength
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        globalScope.FeaMesher = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
