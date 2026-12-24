/**
 * step-export.js — Pure JavaScript ISO 10303-21 (AP214) Watertight B-Rep STEP Exporter
 * for Cylindrical Involute Gears (Spur, Helical, External, Internal, Bore & Bolt Holes,
 * and Multi-Component Assemblies).
 *
 * - Tooth flanks & root fillets: Smooth clamped cubic B-spline curves & surfaces
 *   (exact helical sweep along Z for helical gears; linear extrusion for spur gears).
 * - Bores, straight-through bolt holes, and internal ring OD: Exact CYLINDRICAL_SURFACE.
 * - End caps: Exact PLANE faces with outer and inner loops.
 * - Assemblies: AP214 NEXT_ASSEMBLY_USAGE_OCCURRENCE instancing (each unique gear B-Rep
 *   is written once and placed at its exact meshed (x, y, rot) transform).
 */
(function (root) {
    'use strict';

    // =========================================================================
    // 1. NUMERICAL HELPERS & CLAMPED CUBIC B-SPLINE INTERPOLATION
    // =========================================================================
    function fmtNum(v) {
        if (!isFinite(v) || Math.abs(v) < 1e-11) return '0.';
        let s = v.toFixed(6);
        s = s.replace(/0+$/, '');
        if (s === '-0.') return '0.';
        return s;
    }

    /**
     * Evaluate normalized cubic B-spline basis functions N_{i,3}(u) at parameter u
     * for clamped knot vector U. Returns { span, N: [N0, N1, N2, N3] }.
     */
    function evalBasis3(u, U, nCtrl) {
        const p = 3;
        let span = p;
        if (u >= U[nCtrl]) {
            span = nCtrl - 1;
        } else {
            let lo = p, hi = nCtrl;
            while (lo <= hi) {
                const mid = (lo + hi) >> 1;
                if (u < U[mid]) hi = mid - 1;
                else if (u >= U[mid + 1]) lo = mid + 1;
                else { span = mid; break; }
            }
        }
        const N = [1, 0, 0, 0];
        const left = [0, 0, 0, 0];
        const right = [0, 0, 0, 0];
        for (let j = 1; j <= p; j++) {
            left[j] = u - U[span + 1 - j];
            right[j] = U[span + j] - u;
            let saved = 0;
            for (let r = 0; r < j; r++) {
                const denom = right[r + 1] + left[j - r];
                const temp = denom > 1e-14 ? (N[r] / denom) : 0;
                N[r] = saved + right[r + 1] * temp;
                saved = left[j - r] * temp;
            }
            N[j] = saved;
        }
        return { span, N };
    }

    /**
     * Fits an exact clamped cubic B-spline (degree 3) interpolating 3D points `pts` (length >= 4),
     * or falls back to degree 1 (exact polyline) / degree 2 for 2–3 points.
     * Guarantees exact endpoints: ctrl[0] === pts[0], ctrl[last] === pts[last].
     * Returns { degree, ctrl: [{x,y,z}], knots: number[], mults: number[] }.
     */
    function interpolateBSpline3D(pts) {
        const n = pts.length;
        if (n <= 2) {
            return {
                degree: 1,
                ctrl: pts.map(p => ({ x: p.x, y: p.y, z: p.z })),
                knots: [0, 1],
                mults: [2, 2]
            };
        }
        if (n === 3) {
            // Exact quadratic B-spline through 3 points (P0, P1, P2) at u = 0, 0.5, 1
            const q1 = {
                x: 2 * pts[1].x - 0.5 * (pts[0].x + pts[2].x),
                y: 2 * pts[1].y - 0.5 * (pts[0].y + pts[2].y),
                z: 2 * pts[1].z - 0.5 * (pts[0].z + pts[2].z)
            };
            return {
                degree: 2,
                ctrl: [{ x: pts[0].x, y: pts[0].y, z: pts[0].z }, q1, { x: pts[2].x, y: pts[2].y, z: pts[2].z }],
                knots: [0, 1],
                mults: [3, 3]
            };
        }

        // Chord-length parameterization
        const params = new Float64Array(n);
        let totalLen = 0;
        for (let i = 1; i < n; i++) {
            const dx = pts[i].x - pts[i - 1].x;
            const dy = pts[i].y - pts[i - 1].y;
            const dz = pts[i].z - pts[i - 1].z;
            totalLen += Math.hypot(dx, dy, dz);
            params[i] = totalLen;
        }
        if (totalLen < 1e-9) {
            return { degree: 1, ctrl: [pts[0], pts[n - 1]], knots: [0, 1], mults: [2, 2] };
        }
        for (let i = 1; i < n - 1; i++) params[i] /= totalLen;
        params[n - 1] = 1.0;

        // Averaged clamped cubic knot vector (Piegl & Tiller Eq. 9.8)
        const p = 3;
        const mKnot = n + p + 1;
        const U = new Float64Array(mKnot);
        for (let i = 0; i <= p; i++) U[i] = 0.0;
        for (let i = n; i < mKnot; i++) U[i] = 1.0;
        for (let j = 1; j <= n - p - 1; j++) {
            U[j + p] = (params[j] + params[j + 1] + params[j + 2]) / 3.0;
        }

        // Solve N * Q = P (banded tridiagonal system for interior points 1..n-2; Q_0=P_0, Q_{n-1}=P_{n-1})
        // Wait: Piegl & Tiller Eq. 9.8 gives a tridiagonal system ONLY for 1..n-2? Check bandwidth:
        // At param[i], 4 basis functions are non-zero (span-3..span). For general averaging, solve via dense Gaussian elimination (n <= 12 so O(n^3) < 1000 ops!).
        const A = Array.from({ length: n }, () => new Float64Array(n));
        A[0][0] = 1;
        A[n - 1][n - 1] = 1;
        for (let i = 1; i < n - 1; i++) {
            const { span, N } = evalBasis3(params[i], U, n);
            for (let k = 0; k <= 3; k++) {
                const col = span - 3 + k;
                if (col >= 0 && col < n) A[i][col] = N[k];
            }
        }

        const solveDense = (rhs) => {
            const M = A.map((row, idx) => {
                const r = new Float64Array(n + 1);
                r.set(row);
                r[n] = rhs[idx];
                return r;
            });
            for (let i = 0; i < n; i++) {
                let piv = i;
                for (let r = i + 1; r < n; r++) {
                    if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
                }
                if (piv !== i) { const tmp = M[i]; M[i] = M[piv]; M[piv] = tmp; }
                const diag = M[i][i] || 1e-12;
                for (let r = i + 1; r < n; r++) {
                    const f = M[r][i] / diag;
                    for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
                }
            }
            const sol = new Float64Array(n);
            for (let i = n - 1; i >= 0; i--) {
                let s = M[i][n];
                for (let c = i + 1; c < n; c++) s -= M[i][c] * sol[c];
                sol[i] = s / (M[i][i] || 1e-12);
            }
            return sol;
        };

        const qx = solveDense(pts.map(pt => pt.x));
        const qy = solveDense(pts.map(pt => pt.y));
        const qz = solveDense(pts.map(pt => pt.z));
        const ctrl = [];
        for (let i = 0; i < n; i++) {
            ctrl.push({ x: qx[i], y: qy[i], z: qz[i] });
        }
        // Snap exact endpoints
        ctrl[0] = { x: pts[0].x, y: pts[0].y, z: pts[0].z };
        ctrl[n - 1] = { x: pts[n - 1].x, y: pts[n - 1].y, z: pts[n - 1].z };

        // Compress U into (knots, mults)
        const knots = [];
        const mults = [];
        for (let i = 0; i < mKnot; i++) {
            if (knots.length === 0 || Math.abs(U[i] - knots[knots.length - 1]) > 1e-9) {
                knots.push(U[i]);
                mults.push(1);
            } else {
                mults[mults.length - 1]++;
            }
        }
        return { degree: 3, ctrl, knots, mults };
    }

    /**
     * Check if a 2D segment is effectively a straight line within tolerance (mm).
     */
    function isCollinear2D(seg, tol = 1e-4) {
        if (seg.length <= 2) return true;
        const p0 = seg[0], p1 = seg[seg.length - 1];
        const dx = p1.x - p0.x, dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-9) return true;
        for (let i = 1; i < seg.length - 1; i++) {
            const dist = Math.abs((seg[i].x - p0.x) * dy - (seg[i].y - p0.y) * dx) / len;
            if (dist > tol) return false;
        }
        return true;
    }

    /**
     * Subsample a polyline segment to at most `maxPts` evenly-spaced points by arc length,
     * preserving exact first and last points.
     */
    function resampleSegment2D(seg, maxPts) {
        if (seg.length <= maxPts) return seg;
        const cum = [0];
        for (let i = 1; i < seg.length; i++) {
            cum.push(cum[i - 1] + Math.hypot(seg[i].x - seg[i - 1].x, seg[i].y - seg[i - 1].y));
        }
        const total = cum[cum.length - 1];
        if (total < 1e-9) return [seg[0], seg[seg.length - 1]];
        const out = [seg[0]];
        let idx = 0;
        for (let k = 1; k < maxPts - 1; k++) {
            const target = (k / (maxPts - 1)) * total;
            while (idx < seg.length - 2 && cum[idx + 1] < target) idx++;
            const span = cum[idx + 1] - cum[idx];
            const t = span > 1e-12 ? (target - cum[idx]) / span : 0;
            out.push({
                x: seg[idx].x + t * (seg[idx + 1].x - seg[idx].x),
                y: seg[idx].y + t * (seg[idx + 1].y - seg[idx].y)
            });
        }
        out.push(seg[seg.length - 1]);
        return out;
    }

    /**
     * Clean, orient CCW, and split a closed 2D gear profile into smooth per-tooth segments
     * at sharp corners (tip-to-flank junctions, turning angle > 18 deg).
     */
    function splitProfileIntoSmoothSegments(rawPoints, absZ) {
        // 1. Deduplicate near-identical consecutive points
        const pts = [];
        for (let i = 0; i < rawPoints.length; i++) {
            const p = rawPoints[i];
            if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
            if (pts.length === 0 || Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y) > 1e-5) {
                pts.push({ x: p.x, y: p.y });
            }
        }
        while (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-5) {
            pts.pop();
        }
        if (pts.length < 3) return [];

        // 2. Ensure CCW orientation (positive signed area)
        let area2 = 0;
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            area2 += a.x * b.y - b.x * a.y;
        }
        if (area2 < 0) pts.reverse();

        // 3. Detect sharp corners (turning angle > 16 deg)
        const n = pts.length;
        const cosThresh = Math.cos(16 * Math.PI / 180);
        const corners = [];
        for (let i = 0; i < n; i++) {
            const prev = pts[(i - 1 + n) % n];
            const curr = pts[i];
            const next = pts[(i + 1) % n];
            const v1x = curr.x - prev.x, v1y = curr.y - prev.y;
            const v2x = next.x - curr.x, v2y = next.y - curr.y;
            const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
            if (l1 > 1e-8 && l2 > 1e-8) {
                const cosA = (v1x * v2x + v1y * v2y) / (l1 * l2);
                if (cosA < cosThresh) corners.push(i);
            }
        }

        // Fallback if smooth curve had too few sharp corners: split into 4 * |z| even arcs
        if (corners.length < Math.max(4, absZ)) {
            corners.length = 0;
            const numSegs = Math.max(8, absZ * 4);
            for (let k = 0; k < numSegs; k++) {
                const idx = Math.floor((k / numSegs) * n);
                if (corners.length === 0 || corners[corners.length - 1] !== idx) corners.push(idx);
            }
        }

        // 4. Build closed chain of open segments [corner[k] .. corner[k+1]]
        const maxSegPts = Math.max(6, Math.ceil(n / Math.max(1, absZ * 2)));
        const rawSegs = [];
        for (let k = 0; k < corners.length; k++) {
            const iStart = corners[k];
            const iEnd = corners[(k + 1) % corners.length];
            const seg = [];
            let idx = iStart;
            while (true) {
                seg.push(pts[idx]);
                if (idx === iEnd) break;
                idx = (idx + 1) % n;
                if (seg.length > n + 1) break;
            }
            if (seg.length >= 2) {
                // Split very long smooth spans (e.g., flank + root + flank with no corner) at midpoint
                if (seg.length > maxSegPts && seg.length >= 6) {
                    const mid = Math.floor(seg.length / 2);
                    rawSegs.push(seg.slice(0, mid + 1));
                    rawSegs.push(seg.slice(mid));
                } else {
                    rawSegs.push(seg);
                }
            }
        }

        // 5. Resample each segment to <= 9 points for compact, clean cubic B-splines
        return rawSegs.map(seg => isCollinear2D(seg, 2e-4) ? [seg[0], seg[seg.length - 1]] : resampleSegment2D(seg, 9));
    }

    // =========================================================================
    // 2. STEP AP214 ENTITY WRITER
    // =========================================================================
    class StepWriter {
        constructor(docName) {
            this.docName = String(docName || 'Gear').replace(/['\r\n]/g, '_');
            this.lines = [];
            this.nextId = 1;
        }

        add(entityStr) {
            const id = this.nextId++;
            this.lines.push(`#${id}=${entityStr};`);
            return id;
        }

        pt(x, y, z) {
            return this.add(`CARTESIAN_POINT('',(${fmtNum(x)},${fmtNum(y)},${fmtNum(z)}))`);
        }

        dir(x, y, z) {
            const len = Math.hypot(x, y, z) || 1;
            return this.add(`DIRECTION('',(${fmtNum(x / len)},${fmtNum(y / len)},${fmtNum(z / len)}))`);
        }

        axis2(ox, oy, oz, zx, zy, zz, xx, xy, xz) {
            const p = this.pt(ox, oy, oz);
            const dz = this.dir(zx, zy, zz);
            const dx = this.dir(xx, xy, xz);
            return this.add(`AXIS2_PLACEMENT_3D('',#${p},#${dz},#${dx})`);
        }

        vertex(x, y, z) {
            const p = this.pt(x, y, z);
            return this.add(`VERTEX_POINT('',#${p})`);
        }

        lineCurve(p0, p1) {
            const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
            const len = Math.hypot(dx, dy, dz) || 1;
            const o = this.pt(p0.x, p0.y, p0.z);
            const d = this.dir(dx / len, dy / len, dz / len);
            const vec = this.add(`VECTOR('',#${d},1.)`);
            return this.add(`LINE('',#${o},#${vec})`);
        }

        bSplineCurve(spline) {
            const ctrlIds = spline.ctrl.map(p => `#${this.pt(p.x, p.y, p.z)}`).join(',');
            const multStr = spline.mults.join(',');
            const knotStr = spline.knots.map(fmtNum).join(',');
            return this.add(
                `B_SPLINE_CURVE_WITH_KNOTS('',${spline.degree},(${ctrlIds}),.UNSPECIFIED.,.F.,.F.,(${multStr}),(${knotStr}),.UNSPECIFIED.)`
            );
        }

        bSplineSurface(uDeg, vDeg, ctrlGrid, uMults, vMults, uKnots, vKnots) {
            // ctrlGrid[i][j]: i = 0..nU-1, j = 0..nV-1
            const rowsStr = ctrlGrid.map(row =>
                '(' + row.map(p => `#${this.pt(p.x, p.y, p.z)}`).join(',') + ')'
            ).join(',');
            return this.add(
                `B_SPLINE_SURFACE_WITH_KNOTS('',${uDeg},${vDeg},(${rowsStr}),.UNSPECIFIED.,.F.,.F.,.F.,(${uMults.join(',')}),(${vMults.join(',')}),(${uKnots.map(fmtNum).join(',')}),(${vKnots.map(fmtNum).join(',')}),.UNSPECIFIED.)`
            );
        }

        edgeCurve(vStart, vEnd, curveId) {
            return this.add(`EDGE_CURVE('',#${vStart},#${vEnd},#${curveId},.T.)`);
        }

        orientedEdge(edgeId, sense) {
            return this.add(`ORIENTED_EDGE('',*,*,#${edgeId},${sense ? '.T.' : '.F.'})`);
        }

        edgeLoop(oeIds) {
            return this.add(`EDGE_LOOP('',(${oeIds.map(id => `#${id}`).join(',')}))`);
        }

        faceOuterBound(loopId) {
            return this.add(`FACE_OUTER_BOUND('',#${loopId},.T.)`);
        }

        faceBound(loopId) {
            return this.add(`FACE_BOUND('',#${loopId},.T.)`);
        }

        advancedFace(boundIds, surfId, sameSense) {
            return this.add(`ADVANCED_FACE('',(${boundIds.map(id => `#${id}`).join(',')}),#${surfId},${sameSense ? '.T.' : '.F.'})`);
        }

        /**
         * Build shared AP214 geometric context (millimetres, radians).
         */
        createContext() {
            const lenUnit = this.add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`);
            const angUnit = this.add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`);
            const solUnit = this.add(`(NAMED_UNIT(*)SOLID_ANGLE_UNIT()SI_UNIT($,.STERADIAN.))`);
            const unc = this.add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04),#${lenUnit},'distance_accuracy_value','Maximum model space distance between geometric entities')`);
            const ctx = this.add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lenUnit},#${angUnit},#${solUnit}))REPRESENTATION_CONTEXT('Context3D','3D Context with UNIT and UNCERTAINTY'))`);
            const appCtx = this.add(`APPLICATION_CONTEXT('automotive_design')`);
            this.add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appCtx})`);
            const prodCtx = this.add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
            const defCtx = this.add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
            return { ctx, prodCtx, defCtx };
        }

        createProductPart(name, ctxBundle, repItemId) {
            const safeName = String(name || 'Gear').replace(/['\r\n]/g, '_');
            const prod = this.add(`PRODUCT('${safeName}','${safeName}','',(#${ctxBundle.prodCtx}))`);
            const pdf = this.add(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`);
            const pd = this.add(`PRODUCT_DEFINITION('design','',#${pdf},#${ctxBundle.defCtx})`);
            const pds = this.add(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`);
            const origin = this.axis2(0, 0, 0, 0, 0, 1, 1, 0, 0);
            const items = repItemId ? `#${origin},#${repItemId}` : `#${origin}`;
            const shapeRep = repItemId
                ? this.add(`ADVANCED_BREP_SHAPE_REPRESENTATION('${safeName}',(${items}),#${ctxBundle.ctx})`)
                : this.add(`SHAPE_REPRESENTATION('${safeName}',(${items}),#${ctxBundle.ctx})`);
            this.add(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${shapeRep})`);
            this.add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(#${prod}))`);
            return { prod, pdf, pd, pds, shapeRep, origin };
        }

        toString() {
            const now = new Date().toISOString().replace(/\.\d+Z$/, '');
            const header = [
                'ISO-10303-21;',
                'HEADER;',
                `FILE_DESCRIPTION(('Cylindrical Involute Gear B-Rep Solid'),'2;1');`,
                `FILE_NAME('${this.docName}.step','${now}',('Cylindrical Gear Design'),(''),'step-export.js','Cylindrical Gear Design','');`,
                `FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`,
                'ENDSEC;',
                'DATA;'
            ].join('\n');
            return `${header}\n${this.lines.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
        }
    }

    // =========================================================================
    // 3. SINGLE GEAR B-REP SOLID BUILDER (MANIFOLD_SOLID_BREP)
    // =========================================================================
    /**
     * Adds a watertight cylindrical feature (bore, bolt hole, or internal ring OD)
     * split into 2 semicircular arcs (0..pi, pi..2pi) along z in [z0, z1].
     * Returns { frontEdges: [e1, e2], backEdges: [e1, e2], faces: [f1, f2] }.
     * - isOuter === true: cylinder normal points outward (internal ring OD)
     * - isOuter === false: cylinder normal points inward toward hole axis (bore / bolt hole)
     */
    function buildCylinderFeature(w, cx, cy, r, z0, z1, isOuter) {
        const vF0 = w.vertex(cx + r, cy, z0);
        const vF1 = w.vertex(cx - r, cy, z0);
        const vB0 = w.vertex(cx + r, cy, z1);
        const vB1 = w.vertex(cx - r, cy, z1);

        // Circles centered at (cx, cy, z0) and (cx, cy, z1), normal +Z, X-axis +X (CCW in XY)
        const axF = w.axis2(cx, cy, z0, 0, 0, 1, 1, 0, 0);
        const axB = w.axis2(cx, cy, z1, 0, 0, 1, 1, 0, 0);
        const cF1 = w.add(`CIRCLE('',#${axF},${fmtNum(r)})`);
        const cF2 = w.add(`CIRCLE('',#${axF},${fmtNum(r)})`);
        const cB1 = w.add(`CIRCLE('',#${axB},${fmtNum(r)})`);
        const cB2 = w.add(`CIRCLE('',#${axB},${fmtNum(r)})`);

        // Edge curves: CCW from v0->v1 (0..pi) and v1->v0 (pi..2pi)
        const eF1 = w.edgeCurve(vF0, vF1, cF1);
        const eF2 = w.edgeCurve(vF1, vF0, cF2);
        const eB1 = w.edgeCurve(vB0, vB1, cB1);
        const eB2 = w.edgeCurve(vB1, vB0, cB2);

        // Seam lines along +Z
        const l0 = w.lineCurve({ x: cx + r, y: cy, z: z0 }, { x: cx + r, y: cy, z: z1 });
        const l1 = w.lineCurve({ x: cx - r, y: cy, z: z0 }, { x: cx - r, y: cy, z: z1 });
        const eS0 = w.edgeCurve(vF0, vB0, l0);
        const eS1 = w.edgeCurve(vF1, vB1, l1);

        const cylSurf = w.add(`CYLINDRICAL_SURFACE('',#${axF},${fmtNum(r)})`);

        let f1, f2;
        if (isOuter) {
            // Outer cylinder: normal points radially outward (+R); CCW loop viewed from outside:
            // front (+T), right seam (+T), back (-F), left seam (-F)
            const loop1 = w.edgeLoop([
                w.orientedEdge(eF1, true), w.orientedEdge(eS1, true),
                w.orientedEdge(eB1, false), w.orientedEdge(eS0, false)
            ]);
            const loop2 = w.edgeLoop([
                w.orientedEdge(eF2, true), w.orientedEdge(eS0, true),
                w.orientedEdge(eB2, false), w.orientedEdge(eS1, false)
            ]);
            f1 = w.advancedFace([w.faceOuterBound(loop1)], cylSurf, true);
            f2 = w.advancedFace([w.faceOuterBound(loop2)], cylSurf, true);
        } else {
            // Inner hole cylinder: normal points radially inward (-R), so same_sense = .F.
            // Loop reversed so it shares edges with opposite orientation to end caps!
            const loop1 = w.edgeLoop([
                w.orientedEdge(eF1, false), w.orientedEdge(eS0, true),
                w.orientedEdge(eB1, true), w.orientedEdge(eS1, false)
            ]);
            const loop2 = w.edgeLoop([
                w.orientedEdge(eF2, false), w.orientedEdge(eS1, true),
                w.orientedEdge(eB2, true), w.orientedEdge(eS0, false)
            ]);
            f1 = w.advancedFace([w.faceOuterBound(loop1)], cylSurf, false);
            f2 = w.advancedFace([w.faceOuterBound(loop2)], cylSurf, false);
        }

        return { frontEdges: [eF1, eF2], backEdges: [eB1, eB2], faces: [f1, f2] };
    }

    /**
     * Builds a watertight MANIFOLD_SOLID_BREP for a single gear centered in Z: [-b/2, +b/2].
     * (Centering in Z matches the 3D assembly mesh placement in graphics3D.js!)
     */
    function buildGearSolidBRep(w, gearSource, name) {
        const { points, b, beta, geom, di, holePattern } = gearSource;
        const absZ = Math.abs(geom.z || 20);
        const isInternal = (geom.z || 0) < 0;
        const absB = Math.abs(b) || 10;
        const z0 = -absB / 2;
        const z1 = absB / 2;

        // Exact helical twist across facewidth centered at z = 0 (theta = -totalTwist/2 at z0, +totalTwist/2 at z1)
        // Centering twist at z = 0 ensures mating helical gears with different facewidths mesh accurately.
        // Use exact reference diameter d = |z|*mn/cos(beta) so mating helical gears share identical axial lead.
        const betaDeg = Number(beta) || 0;
        const isSpur = Math.abs(betaDeg) < 1e-6;
        const betaRad = betaDeg * Math.PI / 180;
        const dExact = (geom.d && geom.d > 0)
            ? geom.d
            : ((geom.mn && geom.mn > 0) ? (absZ * geom.mn / Math.cos(Math.abs(betaRad))) : ((geom.da + geom.dFf) / 2));
        const totalTwist = isSpur ? 0 : (2 * absB * Math.tan(betaRad)) / Math.max(1e-6, dExact);
        const thetaFront = -totalTwist * 0.5;
        const thetaBack = totalTwist * 0.5;

        const rot2D = (p, ang) => {
            const c = Math.cos(ang), s = Math.sin(ang);
            return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
        };

        const segs = splitProfileIntoSmoothSegments(points, absZ);
        if (segs.length < 3) {
            throw new Error('Insufficient gear profile points for STEP export.');
        }

        const nSegs = segs.length;

        // Axial V-stations for helical B-spline surfaces (2 for spur -> degree 1; 4..7 for helical -> degree 3)
        const numV = isSpur ? 2 : Math.max(4, Math.min(7, Math.ceil((Math.abs(totalTwist) * 180 / Math.PI) / 10) + 2));

        // 1. Create shared corner vertices at front (z0) and back (z1)
        const vFront = [];
        const vBack = [];
        const cornerFrontPts = [];
        const cornerBackPts = [];
        for (let k = 0; k < nSegs; k++) {
            const p0 = segs[k][0];
            const p0Front = rot2D(p0, thetaFront);
            const p0Back = rot2D(p0, thetaBack);
            cornerFrontPts.push({ x: p0Front.x, y: p0Front.y, z: z0 });
            cornerBackPts.push({ x: p0Back.x, y: p0Back.y, z: z1 });
            vFront.push(w.vertex(p0Front.x, p0Front.y, z0));
            vBack.push(w.vertex(p0Back.x, p0Back.y, z1));
        }

        // 2. Create seam edges connecting vFront[k] -> vBack[k] along the helix (or straight line for spur)
        const seamEdges = [];
        const seamSplines = [];
        for (let k = 0; k < nSegs; k++) {
            const p0 = segs[k][0];
            if (isSpur) {
                const lineId = w.lineCurve(cornerFrontPts[k], cornerBackPts[k]);
                seamEdges.push(w.edgeCurve(vFront[k], vBack[k], lineId));
                seamSplines.push(null);
            } else {
                const vPts = [];
                for (let j = 0; j < numV; j++) {
                    const t = j / (numV - 1);
                    const rp = rot2D(p0, thetaFront + t * totalTwist);
                    vPts.push({ x: rp.x, y: rp.y, z: z0 + t * absB });
                }
                const sp = interpolateBSpline3D(vPts);
                const cId = w.bSplineCurve(sp);
                seamEdges.push(w.edgeCurve(vFront[k], vBack[k], cId));
                seamSplines.push(sp);
            }
        }

        // 3. Create front edges, back edges, and tooth flank/root side faces
        const frontToothEdges = [];
        const backToothEdges = [];
        const allFaces = [];

        for (let k = 0; k < nSegs; k++) {
            const kNext = (k + 1) % nSegs;
            const seg2D = segs[k];
            const frontPts3D = seg2D.map(p => {
                const rp = rot2D(p, thetaFront);
                return { x: rp.x, y: rp.y, z: z0 };
            });
            const backPts3D = seg2D.map(p => {
                const rp = rot2D(p, thetaBack);
                return { x: rp.x, y: rp.y, z: z1 };
            });

            const isLineSeg = seg2D.length === 2;
            let eFront, eBack, surfId;

            if (isLineSeg) {
                const cFront = w.lineCurve(frontPts3D[0], frontPts3D[1]);
                const cBack = w.lineCurve(backPts3D[0], backPts3D[1]);
                eFront = w.edgeCurve(vFront[k], vFront[kNext], cFront);
                eBack = w.edgeCurve(vBack[k], vBack[kNext], cBack);

                if (isSpur) {
                    // Exact planar/bilinear surface for spur straight segment
                    const grid = [
                        [frontPts3D[0], backPts3D[0]],
                        [frontPts3D[1], backPts3D[1]]
                    ];
                    surfId = w.bSplineSurface(1, 1, grid, [2, 2], [2, 2], [0, 1], [0, 1]);
                } else {
                    // Helical ruled B-spline surface (degree 1 in U, degree 3 in V)
                    const sp0 = seamSplines[k];
                    const sp1 = seamSplines[kNext];
                    const grid = [sp0.ctrl, sp1.ctrl];
                    surfId = w.bSplineSurface(1, sp0.degree, grid, [2, 2], sp0.mults, [0, 1], sp0.knots);
                }
            } else {
                // Smooth clamped cubic B-spline in U (front at thetaFront, back rotated by +totalTwist)
                const spFront = interpolateBSpline3D(frontPts3D);
                const spBack = {
                    degree: spFront.degree,
                    ctrl: spFront.ctrl.map(cp => {
                        const rp = rot2D(cp, totalTwist);
                        return { x: rp.x, y: rp.y, z: z1 };
                    }),
                    knots: spFront.knots,
                    mults: spFront.mults
                };

                const cFront = w.bSplineCurve(spFront);
                const cBack = w.bSplineCurve(spBack);
                eFront = w.edgeCurve(vFront[k], vFront[kNext], cFront);
                eBack = w.edgeCurve(vBack[k], vBack[kNext], cBack);

                if (isSpur) {
                    const grid = spFront.ctrl.map((cp, idx) => [cp, spBack.ctrl[idx]]);
                    surfId = w.bSplineSurface(spFront.degree, 1, grid, spFront.mults, [2, 2], spFront.knots, [0, 1]);
                } else {
                    // Exact helical sweep of each U control point along V (matches seamSplines at u=0 and u=1 identically!)
                    let vDeg = 3, vMults = null, vKnots = null;
                    const grid = spFront.ctrl.map((cp, uIdx) => {
                        if (uIdx === 0) {
                            vDeg = seamSplines[k].degree;
                            vMults = seamSplines[k].mults;
                            vKnots = seamSplines[k].knots;
                            return seamSplines[k].ctrl;
                        }
                        if (uIdx === spFront.ctrl.length - 1) {
                            return seamSplines[kNext].ctrl;
                        }
                        const vPts = [];
                        for (let j = 0; j < numV; j++) {
                            const t = j / (numV - 1);
                            const rp = rot2D(cp, t * totalTwist);
                            vPts.push({ x: rp.x, y: rp.y, z: z0 + t * absB });
                        }
                        return interpolateBSpline3D(vPts).ctrl;
                    });
                    surfId = w.bSplineSurface(spFront.degree, vDeg, grid, spFront.mults, vMults, spFront.knots, vKnots);
                }
            }

            frontToothEdges.push(eFront);
            backToothEdges.push(eBack);

            // Surface normal dS/du x dS/dv points radially outward (+R) since u is CCW and v is +Z
            if (!isInternal) {
                const loop = w.edgeLoop([
                    w.orientedEdge(eFront, true),
                    w.orientedEdge(seamEdges[kNext], true),
                    w.orientedEdge(eBack, false),
                    w.orientedEdge(seamEdges[k], false)
                ]);
                allFaces.push(w.advancedFace([w.faceOuterBound(loop)], surfId, true));
            } else {
                // Internal gear: solid is outside teeth, so face normal points inward (-R) -> same_sense = .F.
                const loop = w.edgeLoop([
                    w.orientedEdge(eFront, false),
                    w.orientedEdge(seamEdges[k], true),
                    w.orientedEdge(eBack, true),
                    w.orientedEdge(seamEdges[kNext], false)
                ]);
                allFaces.push(w.advancedFace([w.faceOuterBound(loop)], surfId, false));
            }
        }

        // 4. Cylindrical features: Bore (external) or Outer Ring OD (internal) + Bolt Hole Pattern
        const innerHoleCyls = [];
        let outerRingCyl = null;

        if (isInternal) {
            const outerDia = (di && di > 0) ? di : ((geom.da || 100) + 4 * (geom.mn || 2));
            outerRingCyl = buildCylinderFeature(w, 0, 0, outerDia / 2, z0, z1, true);
            allFaces.push(...outerRingCyl.faces);
        } else {
            const boreDia = (di && di > 0) ? di : (geom.da ? geom.da * 0.20 : 0);
            if (boreDia > 1e-3) {
                const boreCyl = buildCylinderFeature(w, 0, 0, boreDia / 2, z0, z1, false);
                innerHoleCyls.push(boreCyl);
                allFaces.push(...boreCyl.faces);
            }
        }

        if (holePattern && holePattern.holeCircle > 0 && holePattern.holeDiameter > 0 && holePattern.numHoles > 0) {
            const rHC = holePattern.holeCircle / 2;
            const rH = holePattern.holeDiameter / 2;
            const step = (2 * Math.PI) / holePattern.numHoles;
            for (let h = 0; h < holePattern.numHoles; h++) {
                const ang = h * step;
                const hCyl = buildCylinderFeature(w, rHC * Math.cos(ang), rHC * Math.sin(ang), rH, z0, z1, false);
                innerHoleCyls.push(hCyl);
                allFaces.push(...hCyl.faces);
            }
        }

        // 5. Front Cap (z = z0, outward normal = -Z) and Back Cap (z = z1, outward normal = +Z)
        const axFrontPlane = w.axis2(0, 0, z0, 0, 0, -1, 1, 0, 0);
        const axBackPlane = w.axis2(0, 0, z1, 0, 0, 1, 1, 0, 0);
        const planeFront = w.add(`PLANE('',#${axFrontPlane})`);
        const planeBack = w.add(`PLANE('',#${axBackPlane})`);

        const makeReversedLoop = (edges) => {
            const oes = [];
            for (let k = edges.length - 1; k >= 0; k--) oes.push(w.orientedEdge(edges[k], false));
            return w.edgeLoop(oes);
        };
        const makeForwardLoop = (edges) => w.edgeLoop(edges.map(e => w.orientedEdge(e, true)));

        const frontBounds = [];
        const backBounds = [];

        if (!isInternal) {
            // External gear: tooth loop is outer boundary (CW on front -Z cap, CCW on back +Z cap)
            frontBounds.push(w.faceOuterBound(makeReversedLoop(frontToothEdges)));
            backBounds.push(w.faceOuterBound(makeForwardLoop(backToothEdges)));
        } else {
            // Internal gear: outer ring OD is outer boundary; tooth loop is inner boundary
            frontBounds.push(w.faceOuterBound(makeReversedLoop(outerRingCyl.frontEdges)));
            backBounds.push(w.faceOuterBound(makeForwardLoop(outerRingCyl.backEdges)));
            frontBounds.push(w.faceBound(makeForwardLoop(frontToothEdges)));
            backBounds.push(w.faceBound(makeReversedLoop(backToothEdges)));
        }

        // Inner holes (bore + bolt holes): CCW on front (-Z) cap, CW on back (+Z) cap
        innerHoleCyls.forEach(hc => {
            frontBounds.push(w.faceBound(makeForwardLoop(hc.frontEdges)));
            backBounds.push(w.faceBound(makeReversedLoop(hc.backEdges)));
        });

        allFaces.push(w.advancedFace(frontBounds, planeFront, true));
        allFaces.push(w.advancedFace(backBounds, planeBack, true));

        const shell = w.add(`CLOSED_SHELL('',(${allFaces.map(f => `#${f}`).join(',')}))`);
        const solidName = String(name || 'Gear').replace(/['\r\n]/g, '_');
        return w.add(`MANIFOLD_SOLID_BREP('${solidName}',#${shell})`);
    }

    // =========================================================================
    // 4. PUBLIC EXPORT FUNCTIONS (SINGLE GEAR & MULTI-PART ASSEMBLY)
    // =========================================================================
    function downloadStepFile(stepText, filename) {
        const blob = new Blob([stepText], { type: 'application/step;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function exportGearSTEP(canvasId, filename = 'gear.step') {
        const states = root.canvas3DStates;
        const state = states && states[canvasId];
        if (!state || !state.gearSource || !state.gearSource.points || state.gearSource.points.length < 3) {
            alert('No 3D gear model available to export. Please run "Calculate All" first.');
            return;
        }
        const baseName = filename.replace(/\.step$/i, '');
        const w = new StepWriter(baseName);
        const ctxBundle = w.createContext();
        const brepId = buildGearSolidBRep(w, state.gearSource, baseName);
        w.createProductPart(baseName, ctxBundle, brepId);
        downloadStepFile(w.toString(), filename);
    }

    function exportAssemblySTEP(canvasId, filename = 'gear_assembly.step') {
        const states = root.canvas3DStates;
        const state = states && states[canvasId];
        if (!state || !state.assemblyGearSources || Object.keys(state.assemblyGearSources).length === 0) {
            alert('No 3D assembly available to export. Please run "Calculate All" first.');
            return;
        }
        if (typeof root._computeAssemblyLayout !== 'function') {
            alert('Assembly layout engine unavailable.');
            return;
        }

        const layout = root._computeAssemblyLayout(state.rollPhase || 0, state.alignMode || 'center');
        if (!layout || !layout.gearInstances || layout.gearInstances.length === 0) {
            alert('No assembly gears to export.');
            return;
        }

        const baseName = filename.replace(/\.step$/i, '');
        const w = new StepWriter(baseName);
        const ctxBundle = w.createContext();

        // Top-level Assembly Product (empty SHAPE_REPRESENTATION; children placed via NAUO)
        const asmPart = w.createProductPart(baseName, ctxBundle, null);

        // Build each unique gear B-Rep once and cache its Product Part
        const partByGearIdx = {};
        const instanceCounts = {};
        const config = document.getElementById('gear-config')?.value || 'pair';
        const gearPartName = (idx) => {
            if (config === 'planetary') {
                if (idx === 1) return 'Sun_Gear';
                if (idx === 2) return 'Planet_Gear';
                if (idx === 3) return 'Ring_Gear';
            }
            return `Gear_${idx}`;
        };

        layout.gearInstances.forEach(inst => {
            const idx = inst.idx;
            const src = state.assemblyGearSources[idx];
            if (!src || !src.points || src.points.length < 3) return;

            if (!partByGearIdx[idx]) {
                const pName = gearPartName(idx);
                const brepId = buildGearSolidBRep(w, src, pName);
                partByGearIdx[idx] = w.createProductPart(pName, ctxBundle, brepId);
            }

            instanceCounts[idx] = (instanceCounts[idx] || 0) + 1;
            const childPart = partByGearIdx[idx];
            const occName = `${gearPartName(idx)}_${instanceCounts[idx]}`;

            // Placement transform: translate (inst.x, inst.y, 0), rotate Z by inst.rot
            const cosR = Math.cos(inst.rot || 0);
            const sinR = Math.sin(inst.rot || 0);
            const targetAxis = w.axis2(inst.x || 0, inst.y || 0, 0, 0, 0, 1, cosR, sinR, 0);
            const xform = w.add(`ITEM_DEFINED_TRANSFORMATION('','',#${childPart.origin},#${targetAxis})`);
            const repRel = w.add(`(REPRESENTATION_RELATIONSHIP('','',#${childPart.shapeRep},#${asmPart.shapeRep})REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(#${xform})SHAPE_REPRESENTATION_RELATIONSHIP())`);
            const nauo = w.add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${occName}','${occName}','',#${asmPart.pd},#${childPart.pd},$)`);
            const pdsOcc = w.add(`PRODUCT_DEFINITION_SHAPE('','',#${nauo})`);
            w.add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(#${repRel},#${pdsOcc})`);
        });

        downloadStepFile(w.toString(), filename);
    }

    const api = {
        exportGearSTEP,
        exportAssemblySTEP,
        StepWriter,
        buildGearSolidBRep
    };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    root.StepExport = api;
    root._exportGearSTEP = exportGearSTEP;
    root._exportAssemblySTEP = exportAssemblySTEP;
})(typeof window !== 'undefined' ? window : globalThis);
