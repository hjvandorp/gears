/**
 * 2D Q8 Plane-Stress / Plane-Strain Finite Element Solver (Skyline Cholesky)
 * --------------------------------------------------------------------------
 * Solves 2D elasticity on structured Q8 gear meshes from fea-mesher.js:
 *  - 8-node Serendipity Quadrilateral (Q8) with 3x3 Gauss-Legendre integration
 *  - Exact Dirichlet BC elimination (zero row/col + unit diagonal)
 *  - Compact Skyline Cholesky (L * L^T) factorization in Float64Array
 *  - Hertzian semi-elliptical contact spread load vector (b_H)
 *  - Superconvergent 2x2 Barlow/Gauss stress extrapolation + nodal averaging
 *  - Runs inside a Blob Web Worker with automatic async fallback for file:// URLs
 */
(function (globalScope) {
    'use strict';

    // -------------------------------------------------------------------------
    // PURE CORE SOLVER (self-contained so it can be serialized into a Blob Worker)
    // -------------------------------------------------------------------------
    function feaCoreSolve(mesh, params) {
        const tStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

        const nNodes = mesh.nNodes;
        const nElems = mesh.nElems;
        const nDof = 2 * nNodes;
        const coords = mesh.coords;
        const elems = mesh.elems;

        const E = Number(params.E) || 206000;        // MPa (N/mm^2)
        const nu = (params.nu !== undefined) ? Number(params.nu) : 0.30;
        const thickness = Math.max(0.1, Number(params.thickness) || mesh.geomMeta.b || 20); // mm
        const planeStrain = params.planeStrain !== false; // default plane strain for gears

        // 1) Constitutive matrix D (3x3 symmetric: [D00, D01, 0; D01, D11, 0; 0, 0, D22])
        let D00, D01, D22;
        if (planeStrain) {
            const c = E / ((1 + nu) * (1 - 2 * nu));
            D00 = c * (1 - nu);
            D01 = c * nu;
            D22 = E / (2 * (1 + nu));
        } else {
            const c = E / (1 - nu * nu);
            D00 = c;
            D01 = c * nu;
            D22 = E / (2 * (1 + nu));
        }

        // 2) Boundary Conditions (Dirichlet fixed DOFs)
        const bcMode = params.bcMode || 'fixed-bore';
        const holeFunction = params.holeFunction || 'lightening'; // 'lightening' | 'mounting'
        const hasHoles = Array.isArray(mesh.holeBoundaryNodes) && mesh.holeBoundaryNodes.length > 0;
        const useBoltedHolesBC = (bcMode === 'bolted-holes' || holeFunction === 'mounting') && hasHoles;
        const isFixed = new Uint8Array(nDof);
        const fixNodeXY = (nid) => {
            isFixed[2 * nid] = 1;
            isFixed[2 * nid + 1] = 1;
        };

        if (useBoltedHolesBC) {
            // Mounting / Bolt Holes: constrain bolt-hole boundaries; inner bore & outer OD remain free!
            for (let i = 0; i < mesh.holeBoundaryNodes.length; i++) {
                fixNodeXY(mesh.holeBoundaryNodes[i].nodeId);
            }
        } else if (bcMode === 'fixed-bore' || bcMode === 'fixed-od') {
            for (let i = 0; i < mesh.supportNodes.length; i++) {
                fixNodeXY(mesh.supportNodes[i]);
            }
            if (params.fixCutFaces) {
                for (let i = 0; i < mesh.rightCutNodes.length; i++) fixNodeXY(mesh.rightCutNodes[i]);
                for (let i = 0; i < mesh.leftCutNodes.length; i++) fixNodeXY(mesh.leftCutNodes[i]);
            }
        } else if (bcMode === 'fixed-bore-and-cuts') {
            for (let i = 0; i < mesh.supportNodes.length; i++) fixNodeXY(mesh.supportNodes[i]);
            for (let i = 0; i < mesh.rightCutNodes.length; i++) fixNodeXY(mesh.rightCutNodes[i]);
            for (let i = 0; i < mesh.leftCutNodes.length; i++) fixNodeXY(mesh.leftCutNodes[i]);
        } else if (bcMode === 'free-bore-radial') {
            // Idler / Planet mode: bore is free to rotate (u_theta free) and supported by radial bearing springs,
            // while sector cut-faces carry tangential equilibrium (allowing realistic thin-rim ovalization).
            // No rigid Dirichlet fixity on bore; elastic polar springs are added directly to sky[] after assembly.
        } else {
            // Fallback: fixed support arc
            for (let i = 0; i < mesh.supportNodes.length; i++) fixNodeXY(mesh.supportNodes[i]);
        }

        // 3) Compute Skyline profile (colTop[j] = lowest row index i <= j in column j)
        const isT6 = (mesh.elemType === 'T6' || mesh.nodesPerElem === 6);
        const nodesPerElem = isT6 ? 6 : 8;
        const edofCount = 2 * nodesPerElem;

        const colTop = new Int32Array(nDof);
        for (let d = 0; d < nDof; d++) colTop[d] = d;

        for (let e = 0; e < nElems; e++) {
            const off = e * nodesPerElem;
            let minDof = nDof;
            for (let a = 0; a < nodesPerElem; a++) {
                const nid = elems[off + a];
                const dx = 2 * nid;
                if (!isFixed[dx] && dx < minDof) minDof = dx;
                const dy = dx + 1;
                if (!isFixed[dy] && dy < minDof) minDof = dy;
            }
            if (minDof >= nDof) continue;
            for (let a = 0; a < nodesPerElem; a++) {
                const nid = elems[off + a];
                const dx = 2 * nid;
                const dy = dx + 1;
                if (!isFixed[dx] && minDof < colTop[dx]) colTop[dx] = minDof;
                if (!isFixed[dy] && minDof < colTop[dy]) colTop[dy] = minDof;
            }
        }

        // Skyline column pointers: entry (i, j) with i <= j sits at sky[colPtr[j] + (j - i)]
        const colPtr = new Int32Array(nDof + 1);
        let maxHalfBw = 0;
        for (let j = 0; j < nDof; j++) {
            const h = j - colTop[j];
            if (h > maxHalfBw) maxHalfBw = h;
            colPtr[j + 1] = colPtr[j] + h + 1;
        }
        const skyLen = colPtr[nDof];
        const sky = new Float64Array(skyLen);

        // 4) Shape function derivatives & Gauss quadrature precomputation (Q8: 3x3 Gauss; T6: 3-pt Hammer)
        const q8Derivs = (xi, eta, dNdXi, dNdEta) => {
            const omx = 1 - xi, opx = 1 + xi;
            const ome = 1 - eta, ope = 1 + eta;
            dNdXi[0] = 0.25 * ome * (2 * xi + eta);     dNdEta[0] = 0.25 * omx * (xi + 2 * eta);
            dNdXi[1] = 0.25 * ome * (2 * xi - eta);     dNdEta[1] = 0.25 * opx * (-xi + 2 * eta);
            dNdXi[2] = 0.25 * ope * (2 * xi + eta);     dNdEta[2] = 0.25 * opx * (xi + 2 * eta);
            dNdXi[3] = 0.25 * ope * (2 * xi - eta);     dNdEta[3] = 0.25 * omx * (-xi + 2 * eta);
            dNdXi[4] = -xi * ome;                       dNdEta[4] = -0.5 * (1 - xi * xi);
            dNdXi[5] = 0.5 * (1 - eta * eta);           dNdEta[5] = -eta * opx;
            dNdXi[6] = -xi * ope;                       dNdEta[6] = 0.5 * (1 - xi * xi);
            dNdXi[7] = -0.5 * (1 - eta * eta);          dNdEta[7] = -eta * omx;
        };

        const t6Derivs = (xi, eta, dNdXi, dNdEta) => {
            const L1 = 1 - xi - eta;
            const L2 = xi;
            const L3 = eta;
            dNdXi[0] = -(4 * L1 - 1);   dNdEta[0] = -(4 * L1 - 1);
            dNdXi[1] = 4 * L2 - 1;      dNdEta[1] = 0;
            dNdXi[2] = 0;               dNdEta[2] = 4 * L3 - 1;
            dNdXi[3] = 4 * (L1 - L2);   dNdEta[3] = -4 * L2;
            dNdXi[4] = 4 * L3;          dNdEta[4] = 4 * L2;
            dNdXi[5] = -4 * L3;         dNdEta[5] = 4 * (L1 - L3);
        };

        const nGauss = isT6 ? 3 : 9;
        const gpDxi = new Array(nGauss);
        const gpDeta = new Array(nGauss);
        const gpW = new Float64Array(nGauss);
        if (isT6) {
            const t6Pts = [[1 / 6, 1 / 6], [2 / 3, 1 / 6], [1 / 6, 2 / 3]];
            for (let g = 0; g < 3; g++) {
                const dxi = new Float64Array(6);
                const deta = new Float64Array(6);
                t6Derivs(t6Pts[g][0], t6Pts[g][1], dxi, deta);
                gpDxi[g] = dxi;
                gpDeta[g] = deta;
                gpW[g] = 1 / 6;
            }
        } else {
            const gPts = [-0.7745966692414834, 0.0, 0.7745966692414834];
            const gWts = [0.5555555555555556, 0.8888888888888888, 0.5555555555555556];
            let gpIdx = 0;
            for (let ig = 0; ig < 3; ig++) {
                for (let jg = 0; jg < 3; jg++) {
                    const dxi = new Float64Array(8);
                    const deta = new Float64Array(8);
                    q8Derivs(gPts[ig], gPts[jg], dxi, deta);
                    gpDxi[gpIdx] = dxi;
                    gpDeta[gpIdx] = deta;
                    gpW[gpIdx] = gWts[ig] * gWts[jg];
                    gpIdx++;
                }
            }
        }

        // 5) Assemble global stiffness matrix into Skyline storage
        const ex = new Float64Array(nodesPerElem);
        const ey = new Float64Array(nodesPerElem);
        const dNdx = new Float64Array(nodesPerElem);
        const dNdy = new Float64Array(nodesPerElem);
        const edofs = new Int32Array(edofCount);
        const ke = new Float64Array(edofCount * edofCount);
        let minDetJ = Infinity;

        for (let e = 0; e < nElems; e++) {
            const off = e * nodesPerElem;
            for (let a = 0; a < nodesPerElem; a++) {
                const nid = elems[off + a];
                ex[a] = coords[2 * nid];
                ey[a] = coords[2 * nid + 1];
                edofs[2 * a] = 2 * nid;
                edofs[2 * a + 1] = 2 * nid + 1;
            }
            ke.fill(0);

            for (let g = 0; g < nGauss; g++) {
                const dxi = gpDxi[g];
                const deta = gpDeta[g];
                let J00 = 0, J01 = 0, J10 = 0, J11 = 0;
                for (let a = 0; a < nodesPerElem; a++) {
                    J00 += dxi[a] * ex[a];
                    J01 += dxi[a] * ey[a];
                    J10 += deta[a] * ex[a];
                    J11 += deta[a] * ey[a];
                }
                const detJ = J00 * J11 - J01 * J10;
                if (detJ < minDetJ) minDetJ = detJ;
                const invDet = 1.0 / detJ;
                const iJ00 = J11 * invDet;
                const iJ01 = -J01 * invDet;
                const iJ10 = -J10 * invDet;
                const iJ11 = J00 * invDet;

                for (let a = 0; a < nodesPerElem; a++) {
                    dNdx[a] = iJ00 * dxi[a] + iJ01 * deta[a];
                    dNdy[a] = iJ10 * dxi[a] + iJ11 * deta[a];
                }

                const wt = Math.abs(detJ) * gpW[g] * thickness;

                // Accumulate B^T * D * B * wt (upper triangle of edofCount x edofCount)
                for (let a = 0; a < nodesPerElem; a++) {
                    const ax = dNdx[a], ay = dNdy[a];
                    const db00 = D00 * ax, db01 = D01 * ax, db02 = D22 * ay;
                    const db10 = D01 * ay, db11 = D00 * ay, db12 = D22 * ax;
                    const r0 = 2 * a;
                    const r1 = r0 + 1;
                    for (let b = a; b < nodesPerElem; b++) {
                        const bx = dNdx[b], by = dNdy[b];
                        const c0 = 2 * b;
                        const c1 = c0 + 1;
                        ke[r0 * edofCount + c0] += (db00 * bx + db02 * by) * wt;
                        ke[r0 * edofCount + c1] += (db01 * by + db02 * bx) * wt;
                        if (b > a) {
                            ke[r1 * edofCount + c0] += (db10 * bx + db12 * by) * wt;
                        }
                        ke[r1 * edofCount + c1] += (db11 * by + db12 * bx) * wt;
                    }
                }
            }

            // Scatter upper triangle of ke into Skyline sky[]
            for (let i = 0; i < edofCount; i++) {
                const di = edofs[i];
                if (isFixed[di]) continue;
                for (let j = i; j < edofCount; j++) {
                    const dj = edofs[j];
                    if (isFixed[dj]) continue;
                    const val = ke[i * edofCount + j];
                    if (val === 0) continue;
                    if (di <= dj) {
                        sky[colPtr[dj] + (dj - di)] += val;
                    } else {
                        sky[colPtr[di] + (di - dj)] += val;
                    }
                }
            }
        }

        // Set unit diagonal for fixed DOFs (exact elimination)
        for (let d = 0; d < nDof; d++) {
            if (isFixed[d]) {
                sky[colPtr[d]] = 1.0;
            }
        }

        // For Idler/Planet 'free-bore-radial' mode (when not using bolted holes): add polar radial bearing springs on bore
        // and tangential equilibrium springs on sector cut-faces (always within existing Skyline profile)
        if (!useBoltedHolesBC && bcMode === 'free-bore-radial') {
            const addNodalSpring = (nid, ux, uy, kVal) => {
                const dx = 2 * nid;
                const dy = dx + 1;
                sky[colPtr[dx]] += kVal * ux * ux;
                sky[colPtr[dy]] += kVal * uy * uy;
                sky[colPtr[dy] + 1] += kVal * ux * uy; // (dx, dy) with dx < dy
            };
            const kRadTotal = 0.20 * E * thickness;
            const kRadNode = kRadTotal / Math.max(1, mesh.supportNodes.length);
            const kThetaStab = 1e-5 * kRadNode;
            for (let i = 0; i < mesh.supportNodes.length; i++) {
                const nid = mesh.supportNodes[i];
                const x = coords[2 * nid], y = coords[2 * nid + 1];
                const r = Math.hypot(x, y) || 1;
                const nrX = x / r, nrY = y / r;
                const ntX = -nrY, ntY = nrX;
                addNodalSpring(nid, nrX, nrY, kRadNode);
                addNodalSpring(nid, ntX, ntY, kThetaStab);
            }
            const kCutTotal = 0.08 * E * thickness;
            const cutNodes = mesh.rightCutNodes.concat(mesh.leftCutNodes);
            const kCutNode = kCutTotal / Math.max(1, cutNodes.length);
            for (let i = 0; i < cutNodes.length; i++) {
                const nid = cutNodes[i];
                const x = coords[2 * nid], y = coords[2 * nid + 1];
                const r = Math.hypot(x, y) || 1;
                const ntX = -y / r, ntY = x / r;
                addNodalSpring(nid, ntX, ntY, kCutNode);
            }
        }

        const tAssemble = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - tStart;

        // 6) In-place Skyline Cholesky factorization: K = U^T * U (upper triangular factor stored in sky[])
        const tFact0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        for (let j = 0; j < nDof; j++) {
            const pJ = colPtr[j];
            const topJ = colTop[j];
            for (let i = topJ; i < j; i++) {
                const pI = colPtr[i];
                const topI = colTop[i];
                const kStart = topI > topJ ? topI : topJ;
                let sum = sky[pJ + (j - i)];
                for (let k = kStart; k < i; k++) {
                    sum -= sky[pI + (i - k)] * sky[pJ + (j - k)];
                }
                sky[pJ + (j - i)] = sum / sky[pI];
            }
            let diag = sky[pJ];
            for (let k = topJ; k < j; k++) {
                const v = sky[pJ + (j - k)];
                diag -= v * v;
            }
            if (diag <= 1e-18) {
                return {
                    success: false,
                    error: `Stiffness matrix is not positive definite at DOF ${j} (diag=${diag.toExponential(2)}, minDetJ=${minDetJ.toExponential(2)}). Check boundary conditions or mesh geometry.`
                };
            }
            sky[pJ] = Math.sqrt(diag);
        }
        const tFactor = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - tFact0;

        // Helper: Forward + backward substitution for U^T * U * u = f
        const solveRHS = (fVec) => {
            const u = new Float64Array(nDof);
            for (let i = 0; i < nDof; i++) u[i] = isFixed[i] ? 0 : fVec[i];

            // Forward solve: U^T * y = f
            for (let j = 0; j < nDof; j++) {
                const pJ = colPtr[j];
                const topJ = colTop[j];
                let sum = u[j];
                for (let k = topJ; k < j; k++) {
                    sum -= sky[pJ + (j - k)] * u[k];
                }
                u[j] = sum / sky[pJ];
            }

            // Backward solve: U * x = y
            for (let j = nDof - 1; j >= 0; j--) {
                const pJ = colPtr[j];
                const topJ = colTop[j];
                const xj = u[j] / sky[pJ];
                u[j] = xj;
                for (let k = topJ; k < j; k++) {
                    u[k] -= sky[pJ + (j - k)] * xj;
                }
            }
            return u;
        };

        // Helper: Build Hertzian-distributed nodal force vector for a list of tooth contacts
        // Each contact: { flankList, rTarget, forceN, bH }
        const buildContactLoadVec = (contactList) => {
            const fv = new Float64Array(nDof);
            const applied = [];
            for (let c = 0; c < contactList.length; c++) {
                const ct = contactList[c];
                const flk = ct.flankList;
                if (!flk || flk.length < 2 || !(ct.forceN > 0)) continue;
                let bIdx = 0, bErr = Infinity;
                for (let i = 0; i < flk.length; i++) {
                    const err = Math.abs(flk[i].r - ct.rTarget);
                    if (err < bErr) { bErr = err; bIdx = i; }
                }
                const sC = flk[bIdx].s;
                const bh = Math.max(0, ct.bH || 0);
                const wts = new Float64Array(flk.length);
                let wS = 0;
                if (bh > 1e-4) {
                    for (let i = 0; i < flk.length; i++) {
                        const dist = Math.abs(flk[i].s - sC);
                        if (dist < bh) {
                            const rat = dist / bh;
                            const w = Math.sqrt(Math.max(0, 1 - rat * rat));
                            wts[i] = w;
                            wS += w;
                        }
                    }
                }
                if (wS <= 1e-12) {
                    wts[bIdx] = 1.0;
                    wS = 1.0;
                }
                for (let i = 0; i < flk.length; i++) {
                    if (wts[i] > 0) {
                        const fi = ct.forceN * (wts[i] / wS);
                        const nid = flk[i].nodeId;
                        fv[2 * nid] += fi * flk[i].nx;
                        fv[2 * nid + 1] += fi * flk[i].ny;
                        applied.push({
                            nodeId: nid,
                            x: flk[i].x,
                            y: flk[i].y,
                            nx: flk[i].nx,
                            ny: flk[i].ny,
                            forceN: fi
                        });
                    }
                }
            }
            return { fv, applied };
        };

        // Helper: Superconvergent Barlow/Hammer stress recovery for Q8 (2x2) or T6 (3-pt)
        const gp2 = 0.5773502691896257;
        const gp2Coords = [
            [-gp2, -gp2], [gp2, -gp2], [gp2, gp2], [-gp2, gp2]
        ];
        const sq3 = 1.7320508075688772;
        const extrapCornerQ8 = [
            [-sq3, -sq3], [sq3, -sq3], [sq3, sq3], [-sq3, sq3]
        ];
        const cornerWQ8 = extrapCornerQ8.map(([cx, cy]) => [
            0.25 * (1 - cx) * (1 - cy),
            0.25 * (1 + cx) * (1 - cy),
            0.25 * (1 + cx) * (1 + cy),
            0.25 * (1 - cx) * (1 + cy)
        ]);
        const t6RecPts = [[1 / 6, 1 / 6], [2 / 3, 1 / 6], [1 / 6, 2 / 3]];
        const cornerWT6 = [
            [5 / 3, -1 / 3, -1 / 3],
            [-1 / 3, 5 / 3, -1 / 3],
            [-1 / 3, -1 / 3, 5 / 3]
        ];
        const dxiTmp = new Float64Array(nodesPerElem);
        const detaTmp = new Float64Array(nodesPerElem);
        const nRecPts = isT6 ? 3 : 4;
        const gpSxx = new Float64Array(nRecPts);
        const gpSyy = new Float64Array(nRecPts);
        const gpTxy = new Float64Array(nRecPts);
        const cSxx = new Float64Array(nRecPts);
        const cSyy = new Float64Array(nRecPts);
        const cTxy = new Float64Array(nRecPts);
        const midPairs = isT6 ? [[0, 1], [1, 2], [2, 0]] : [[0, 1], [1, 2], [2, 3], [3, 0]];

        const recoverFieldFromDisp = (dispVec, useFloat32 = false) => {
            const sXX = new Float64Array(nNodes);
            const sYY = new Float64Array(nNodes);
            const tXY = new Float64Array(nNodes);
            const nCnt = new Float64Array(nNodes);

            for (let e = 0; e < nElems; e++) {
                const off = e * nodesPerElem;
                for (let a = 0; a < nodesPerElem; a++) {
                    const nid = elems[off + a];
                    ex[a] = coords[2 * nid];
                    ey[a] = coords[2 * nid + 1];
                }
                for (let g = 0; g < nRecPts; g++) {
                    if (isT6) {
                        t6Derivs(t6RecPts[g][0], t6RecPts[g][1], dxiTmp, detaTmp);
                    } else {
                        q8Derivs(gp2Coords[g][0], gp2Coords[g][1], dxiTmp, detaTmp);
                    }
                    let J00 = 0, J01 = 0, J10 = 0, J11 = 0;
                    for (let a = 0; a < nodesPerElem; a++) {
                        J00 += dxiTmp[a] * ex[a];
                        J01 += dxiTmp[a] * ey[a];
                        J10 += detaTmp[a] * ex[a];
                        J11 += detaTmp[a] * ey[a];
                    }
                    const invDet = 1.0 / (J00 * J11 - J01 * J10);
                    const iJ00 = J11 * invDet, iJ01 = -J01 * invDet;
                    const iJ10 = -J10 * invDet, iJ11 = J00 * invDet;

                    let epsX = 0, epsY = 0, gamXY = 0;
                    for (let a = 0; a < nodesPerElem; a++) {
                        const nid = elems[off + a];
                        const ux = dispVec[2 * nid], uy = dispVec[2 * nid + 1];
                        const nx = iJ00 * dxiTmp[a] + iJ01 * detaTmp[a];
                        const ny = iJ10 * dxiTmp[a] + iJ11 * detaTmp[a];
                        epsX += nx * ux;
                        epsY += ny * uy;
                        gamXY += ny * ux + nx * uy;
                    }
                    gpSxx[g] = D00 * epsX + D01 * epsY;
                    gpSyy[g] = D01 * epsX + D00 * epsY;
                    gpTxy[g] = D22 * gamXY;
                }
                const cW = isT6 ? cornerWT6 : cornerWQ8;
                for (let c = 0; c < nRecPts; c++) {
                    const w = cW[c];
                    let sxC = 0, syC = 0, txC = 0;
                    for (let g = 0; g < nRecPts; g++) {
                        sxC += w[g] * gpSxx[g];
                        syC += w[g] * gpSyy[g];
                        txC += w[g] * gpTxy[g];
                    }
                    cSxx[c] = sxC; cSyy[c] = syC; cTxy[c] = txC;
                    const nid = elems[off + c];
                    sXX[nid] += sxC;
                    sYY[nid] += syC;
                    tXY[nid] += txC;
                    nCnt[nid] += 1;
                }
                for (let m = 0; m < nRecPts; m++) {
                    const a = midPairs[m][0], b = midPairs[m][1];
                    const nid = elems[off + nRecPts + m];
                    sXX[nid] += 0.5 * (cSxx[a] + cSxx[b]);
                    sYY[nid] += 0.5 * (cSyy[a] + cSyy[b]);
                    tXY[nid] += 0.5 * (cTxy[a] + cTxy[b]);
                    nCnt[nid] += 1;
                }
            }

            const Arr = useFloat32 ? Float32Array : Float64Array;
            const vmArr = new Arr(nNodes);
            const s1Arr = new Arr(nNodes);
            const s3Arr = new Arr(nNodes);
            const uMag = new Arr(nNodes);
            let maxVm = 0, maxS1 = -Infinity, minS3 = Infinity, maxU = 0;

            for (let i = 0; i < nNodes; i++) {
                const cnt = nCnt[i] || 1;
                const sx = sXX[i] / cnt;
                const sy = sYY[i] / cnt;
                const txy = tXY[i] / cnt;
                const sz = planeStrain ? (nu * (sx + sy)) : 0;
                const vm = Math.sqrt(0.5 * ((sx - sy) * (sx - sy) + (sy - sz) * (sy - sz) + (sz - sx) * (sz - sx)) + 3 * txy * txy);
                const avg = 0.5 * (sx + sy);
                const rad = Math.hypot(0.5 * (sx - sy), txy);
                const s1 = avg + rad;
                const s3 = avg - rad;
                const um = Math.hypot(dispVec[2 * i], dispVec[2 * i + 1]) * 1000.0;
                vmArr[i] = vm;
                s1Arr[i] = s1;
                s3Arr[i] = s3;
                uMag[i] = um;
                if (vm > maxVm) maxVm = vm;
                if (s1 > maxS1) maxS1 = s1;
                if (s3 < minS3) minS3 = s3;
                if (um > maxU) maxU = um;
            }
            return { vonMises: vmArr, sigma1: s1Arr, sigma3: s3Arr, dispMagUm: uMag, maxVm, maxS1, minS3, maxU };
        };

        // 7) Primary load case at requested load diameter
        const Fn = Math.max(1.0, Number(params.Fn) || 1000.0);
        const flank = mesh.rightFlankNodes;
        if (!flank || flank.length < 2) {
            return { success: false, error: 'Could not identify active flank nodes on center tooth.' };
        }

        const rLoadTarget = (params.loadDiameter && params.loadDiameter > 0)
            ? (Number(params.loadDiameter) / 2)
            : mesh.geomMeta.rPitch;

        let bestIdx = 0, bestErr = Infinity;
        for (let i = 0; i < flank.length; i++) {
            const err = Math.abs(flank[i].r - rLoadTarget);
            if (err < bestErr) { bestErr = err; bestIdx = i; }
        }
        const bH = Math.max(0, Number(params.hertzHalfWidthMm) || 0);
        const primaryLoad = buildContactLoadVec([{ flankList: flank, rTarget: rLoadTarget, forceN: Fn, bH }]);
        const appliedLoadNodes = primaryLoad.applied;
        const disp = solveRHS(primaryLoad.fv);
        const primaryRec = recoverFieldFromDisp(disp, false);
        const vonMises = primaryRec.vonMises;
        const sigma1 = primaryRec.sigma1;
        const sigma3 = primaryRec.sigma3;
        const dispMagUm = primaryRec.dispMagUm;

        // 8) M2: Extract 2D FEA Unit-Width Tooth+Rim Compliance Curve c_FEA(r) [mm^2/N]
        //    for coupling into modifications.js (thin-rim STE & DTE).
        const feaComplianceCurve = [];
        if (params.extractCompliance !== false) {
            const nFlk = flank.length;
            const stride = nFlk > 14 ? Math.max(1, Math.floor(nFlk / 12)) : 1;
            const bhUnit = Math.max(bH, 0.15 * mesh.geomMeta.mn);
            for (let i = 0; i < nFlk; i += stride) {
                const uLoad = buildContactLoadVec([{ flankList: flank, rTarget: flank[i].r, forceN: 1.0, bH: bhUnit }]);
                const uDisp = solveRHS(uLoad.fv);
                let uNormMm = 0;
                for (let k = 0; k < uLoad.applied.length; k++) {
                    const al = uLoad.applied[k];
                    uNormMm += al.forceN * (uDisp[2 * al.nodeId] * al.nx + uDisp[2 * al.nodeId + 1] * al.ny);
                }
                feaComplianceCurve.push({
                    r: flank[i].r,
                    d: flank[i].d,
                    cTotal: Math.max(1e-9, uNormMm * thickness) // mm^2/N (unit facewidth)
                });
            }
            if ((nFlk - 1) % stride !== 0) {
                const last = flank[nFlk - 1];
                const uLoad = buildContactLoadVec([{ flankList: flank, rTarget: last.r, forceN: 1.0, bH: bhUnit }]);
                const uDisp = solveRHS(uLoad.fv);
                let uNormMm = 0;
                for (let k = 0; k < uLoad.applied.length; k++) {
                    const al = uLoad.applied[k];
                    uNormMm += al.forceN * (uDisp[2 * al.nodeId] * al.nx + uDisp[2 * al.nodeId + 1] * al.ny);
                }
                feaComplianceCurve.push({
                    r: last.r,
                    d: last.d,
                    cTotal: Math.max(1e-9, uNormMm * thickness)
                });
            }
            feaComplianceCurve.sort((a, b) => a.r - b.r);
        }

        // 9) M2: Multi-Phase Mesh Cycle Sweep & Modified Goodman Fatigue (Root + Rim)
        const runCycleSweep = params.runCycleSweep !== false;
        let cycleData = null;
        if (runCycleSweep) {
            const cIdx = mesh.centerToothIdx !== undefined ? mesh.centerToothIdx : Math.floor(mesh.numTeeth / 2);
            const flanksByOffset = (offset) => {
                const idx = cIdx + offset;
                if (mesh.toothFlanks && idx >= 0 && idx < mesh.toothFlanks.length) {
                    return mesh.toothFlanks[idx];
                }
                return null;
            };

            // Build phase schedule (from LTCA cycleLoads if passed, else 19-step sweep SAP->Tip with neighbor load sharing)
            const rMinF = Math.min(flank[0].r, flank[flank.length - 1].r);
            const rMaxF = Math.max(flank[0].r, flank[flank.length - 1].r);
            const nPhases = 19;
            const phaseSpecs = (Array.isArray(params.cycleLoads) && params.cycleLoads.length >= 5)
                ? params.cycleLoads
                : Array.from({ length: nPhases }, (_, p) => {
                    const frac = p / (nPhases - 1); // 0 = SAP/approach, 0.5 = pitch/single, 1 = tip/recess
                    const rMain = mesh.isInternal
                        ? (rMaxF - frac * (rMaxF - rMinF))
                        : (rMinF + frac * (rMaxF - rMinF));
                    const contacts = [];
                    if (frac < 0.28) {
                        // Double-tooth approach: center tooth shares load with leading neighbor (offset +1)
                        const shareMain = 0.35 + 0.65 * (frac / 0.28);
                        contacts.push({ toothOffset: 0, rTarget: rMain, forceN: Fn * shareMain });
                        const rAdj = mesh.isInternal
                            ? (rMinF + 0.25 * (rMaxF - rMinF) * (1 - frac / 0.28))
                            : (rMaxF - 0.25 * (rMaxF - rMinF) * (1 - frac / 0.28));
                        contacts.push({ toothOffset: 1, rTarget: rAdj, forceN: Fn * (1 - shareMain) });
                    } else if (frac > 0.72) {
                        // Double-tooth recess: center tooth shares load with trailing neighbor (offset -1)
                        const tRec = (frac - 0.72) / 0.28;
                        const shareMain = 1.0 - 0.65 * tRec;
                        contacts.push({ toothOffset: 0, rTarget: rMain, forceN: Fn * shareMain });
                        const rAdj = mesh.isInternal
                            ? (rMaxF - 0.25 * (rMaxF - rMinF) * tRec)
                            : (rMinF + 0.25 * (rMaxF - rMinF) * tRec);
                        contacts.push({ toothOffset: -1, rTarget: rAdj, forceN: Fn * (1 - shareMain) });
                    } else {
                        // Single-tooth contact on center tooth
                        contacts.push({ toothOffset: 0, rTarget: rMain, forceN: Fn });
                    }
                    return { phaseFrac: frac, contacts };
                });

            const envS1Max = new Float32Array(nNodes);
            const envS3Min = new Float32Array(nNodes);
            const envVmMax = new Float32Array(nNodes);
            envS1Max.fill(-1e30);
            envS3Min.fill(1e30);
            envVmMax.fill(0);

            const snapshots = [];
            let worstRootPhaseIdx = 0;
            let worstRootPhaseStress = -1;

            for (let p = 0; p < phaseSpecs.length; p++) {
                const sp = phaseSpecs[p];
                const cl = [];
                for (let k = 0; k < sp.contacts.length; k++) {
                    const ct = sp.contacts[k];
                    const flk = flanksByOffset(ct.toothOffset);
                    if (flk && flk.length >= 2 && ct.forceN > 0) {
                        cl.push({ flankList: flk, rTarget: ct.rTarget, forceN: ct.forceN, bH });
                    }
                }
                const ld = buildContactLoadVec(cl);
                const uP = solveRHS(ld.fv);
                const recP = recoverFieldFromDisp(uP, true);

                let phaseRootMax = 0;
                for (let i = 0; i < mesh.rootFilletNodes.length; i++) {
                    const s1 = recP.sigma1[mesh.rootFilletNodes[i].nodeId];
                    if (s1 > phaseRootMax) phaseRootMax = s1;
                }
                if (phaseRootMax > worstRootPhaseStress) {
                    worstRootPhaseStress = phaseRootMax;
                    worstRootPhaseIdx = p;
                }

                for (let i = 0; i < nNodes; i++) {
                    if (recP.sigma1[i] > envS1Max[i]) envS1Max[i] = recP.sigma1[i];
                    if (recP.sigma3[i] < envS3Min[i]) envS3Min[i] = recP.sigma3[i];
                    if (recP.vonMises[i] > envVmMax[i]) envVmMax[i] = recP.vonMises[i];
                }

                snapshots.push({
                    phaseFrac: sp.phaseFrac,
                    rootMaxMpa: phaseRootMax,
                    appliedLoadNodes: ld.applied,
                    disp: new Float32Array(uP),
                    dispMagUm: recP.dispMagUm,
                    vonMises: recP.vonMises,
                    sigma1: recP.sigma1,
                    sigma3: recP.sigma3
                });
            }

            // Modified Goodman Fatigue Safety Factors (Root Fillet vs. Rim/Bore)
            // ISO 6336-5 sigmaFlim is pulsating bending endurance; fully-reversed endurance sigma_e ~ 1.3 * sigmaFlim (with Y_ST=2.0 -> 0.65 * sigma_FE)
            const sigmaFlim = Math.max(100, Number(params.sigmaFlimMpa) || 430);
            const sigmaEndurance = 1.25 * sigmaFlim; // fully-reversed bending endurance limit (MPa)
            const sigmaUts = Math.max(300, Number(params.utsMpa) || (2.8 * sigmaFlim));

            const evalGoodmanSet = (nodeIds) => {
                let minSF = Infinity;
                let worstAlt = 0, worstMean = 0, worstMax = 0, worstMin = 0, worstNode = -1;
                for (let i = 0; i < nodeIds.length; i++) {
                    const nid = nodeIds[i];
                    const sMax = Math.max(0, envS1Max[nid]);
                    const sMin = Math.min(0, envS3Min[nid]);
                    const sAlt = 0.5 * (sMax - sMin);
                    const sMean = 0.5 * (sMax + sMin);
                    const invSF = (sAlt / sigmaEndurance) + (Math.max(0, sMean) / sigmaUts);
                    const sf = invSF > 1e-9 ? (1.0 / invSF) : 99.9;
                    if (sf < minSF) {
                        minSF = sf;
                        worstAlt = sAlt;
                        worstMean = sMean;
                        worstMax = sMax;
                        worstMin = sMin;
                        worstNode = nid;
                    }
                }
                return { minSF: isFinite(minSF) ? Math.min(99.9, minSF) : 99.9, worstAlt, worstMean, worstMax, worstMin, worstNode };
            };

            const rootNodeIds = mesh.rootFilletNodes.map(rn => rn.nodeId);
            const rootFatigue = evalGoodmanSet(rootNodeIds);
            const rimFatigue = evalGoodmanSet(mesh.supportNodes);
            const holeNodeIds = hasHoles ? mesh.holeBoundaryNodes.map(hb => hb.nodeId) : [];
            const holeFatigue = hasHoles ? evalGoodmanSet(holeNodeIds) : null;

            const rimAltRatio = rootFatigue.worstAlt > 1e-3 ? (rimFatigue.worstAlt / rootFatigue.worstAlt) : 0;
            const holeAltRatio = (holeFatigue && rootFatigue.worstAlt > 1e-3) ? (holeFatigue.worstAlt / rootFatigue.worstAlt) : 0;
            const mB = mesh.geomMeta.backupRatio;
            const minLig = mesh.geomMeta.minLigamentMm;
            const thinLigament = (minLig !== null && minLig !== undefined && minLig < 0.75 * mesh.geomMeta.mn);

            let rimRiskLevel = 'low';
            let rimRiskLabel = 'Low Risk (Tooth-Dominant)';
            if (holeFatigue && (holeFatigue.minSF < rootFatigue.minSF || holeAltRatio > 0.60 || thinLigament)) {
                rimRiskLevel = 'high';
                rimRiskLabel = 'High Hole / Rim Fracture Risk';
            } else if (mB < 0.80 || rimAltRatio > 0.55 || rimFatigue.minSF < rootFatigue.minSF) {
                rimRiskLevel = 'high';
                rimRiskLabel = 'High Rim-Fracture Risk';
            } else if (mB < 1.20 || rimAltRatio > 0.30 || (holeFatigue && holeAltRatio > 0.35)) {
                rimRiskLevel = 'moderate';
                rimRiskLabel = holeFatigue && holeAltRatio > 0.35 ? 'Moderate Hole / Rim Risk' : 'Moderate Rim Risk (Thin Rim)';
            }

            // M4: Linear Elastic Fracture Mechanics (LEFM) Mode-I Crack-Propagation Screening
            const a0Mm = Math.max(0.05, Math.min(2.0, Number(params.starterCrackMm) || 0.25));
            const a0M = a0Mm * 1e-3;
            const matKeyStr = String(params.matKey || 'Eh');
            let KIcMpaSqrtM = 50.0;
            let deltaKthMpaSqrtM = 5.2;
            if (matKeyStr === 'GG') { KIcMpaSqrtM = 20.0; deltaKthMpaSqrtM = 4.2; }
            else if (matKeyStr === 'GGG' || matKeyStr === 'GTS_perl') { KIcMpaSqrtM = 36.0; deltaKthMpaSqrtM = 5.0; }
            else if (matKeyStr === 'V_alloy' || matKeyStr === 'V_carbon') { KIcMpaSqrtM = 68.0; deltaKthMpaSqrtM = 6.0; }

            const evalLefmSite = (fatObj, widthMm) => {
                if (!fatObj) return null;
                const W = Math.max(1.0, widthMm || 5.0);
                const r = Math.min(0.45, a0Mm / W);
                // Tada-Paris-Irwin single-edge-crack finite-width geometry factor Y(a/W)
                const Y = 1.12 - 0.231 * r + 10.55 * r * r - 21.72 * r * r * r + 30.39 * r * r * r * r;
                const sqrtPiA = Math.sqrt(Math.PI * a0M);
                const sMaxPos = Math.max(0, fatObj.worstMax);
                // Effective tensile stress range (crack closure suppresses full compression; 20% R<0 contribution)
                const sMinEff = fatObj.worstMin < 0 ? (0.20 * fatObj.worstMin) : fatObj.worstMin;
                const dSigEff = Math.max(0, sMaxPos - sMinEff);
                const KImax = Y * sMaxPos * sqrtPiA;
                const deltaKI = Y * dSigEff * sqrtPiA;
                return {
                    a0Mm,
                    Y,
                    KImax,
                    deltaKI,
                    thresholdSF: deltaKI > 1e-6 ? Math.min(99.9, deltaKthMpaSqrtM / deltaKI) : 99.9,
                    fractureSF: KImax > 1e-6 ? Math.min(99.9, KIcMpaSqrtM / KImax) : 99.9,
                    propagating: deltaKI > deltaKthMpaSqrtM
                };
            };

            const rootWidthMm = Math.max(1.0, mesh.geomMeta.rimThickness + 0.5 * mesh.geomMeta.mn);
            const rootLefm = evalLefmSite(rootFatigue, rootWidthMm);
            const holeLefm = holeFatigue ? evalLefmSite(holeFatigue, Math.max(1.0, minLig || mesh.geomMeta.rimThickness)) : null;

            // Lewicki / NASA Glenn crack-path prediction (Tooth-Through vs. Transitional vs. Catastrophic Rim/Hole Dive)
            let crackPathCode = 'tooth-through';
            let crackPathLabel = 'Tooth-Through (Benign Path)';
            if (mB < 0.70 || thinLigament || (holeFatigue && holeAltRatio > 0.65) || rimAltRatio > 0.65) {
                crackPathCode = 'rim-dive';
                crackPathLabel = (holeFatigue && (thinLigament || holeAltRatio > 0.65))
                    ? 'Rim / Hole Dive (Catastrophic Path)'
                    : 'Through-Rim Dive (Catastrophic Path)';
            } else if (mB < 1.20 || (minLig !== null && minLig !== undefined && minLig < 1.2 * mesh.geomMeta.mn) || rimAltRatio > 0.35) {
                crackPathCode = 'transitional';
                crackPathLabel = 'Transitional (Monitor Rim Path)';
            }

            const lefm = {
                a0Mm,
                KIcMpaSqrtM,
                deltaKthMpaSqrtM,
                root: rootLefm,
                hole: holeLefm,
                crackPathCode,
                crackPathLabel
            };

            cycleData = {
                nPhases: snapshots.length,
                worstRootPhaseIdx,
                worstRootPhaseStress,
                snapshots,
                envVonMises: envVmMax,
                envSigma1: envS1Max,
                envSigma3: envS3Min,
                sigmaEndurance,
                sigmaUts,
                rootFatigue,
                rimFatigue,
                holeFatigue,
                rimAltRatio,
                holeAltRatio,
                rimRiskLevel,
                rimRiskLabel,
                lefm
            };
        }

        // 10) Extract primary-load root-fillet & rim stress metrics
        let maxRootTensileMpa = 0;
        let maxRootCompMpa = 0;
        let maxRootNodeId = -1;
        for (let i = 0; i < mesh.rootFilletNodes.length; i++) {
            const rn = mesh.rootFilletNodes[i];
            const s1 = sigma1[rn.nodeId];
            const s3 = sigma3[rn.nodeId];
            if (s1 > maxRootTensileMpa) {
                maxRootTensileMpa = s1;
                maxRootNodeId = rn.nodeId;
            }
            if (s3 < maxRootCompMpa) {
                maxRootCompMpa = s3;
            }
        }

        let maxRimVonMisesMpa = 0;
        let maxRimTensileMpa = 0;
        for (let i = 0; i < mesh.supportNodes.length; i++) {
            const nid = mesh.supportNodes[i];
            if (vonMises[nid] > maxRimVonMisesMpa) maxRimVonMisesMpa = vonMises[nid];
            if (sigma1[nid] > maxRimTensileMpa) maxRimTensileMpa = sigma1[nid];
        }

        let maxHoleVonMisesMpa = 0;
        let maxHoleTensileMpa = 0;
        let maxHoleNodeId = -1;
        if (hasHoles) {
            for (let i = 0; i < mesh.holeBoundaryNodes.length; i++) {
                const nid = mesh.holeBoundaryNodes[i].nodeId;
                if (vonMises[nid] > maxHoleVonMisesMpa) maxHoleVonMisesMpa = vonMises[nid];
                if (sigma1[nid] > maxHoleTensileMpa) {
                    maxHoleTensileMpa = sigma1[nid];
                    maxHoleNodeId = nid;
                }
            }
        }

        let loadDeflUm = 0;
        for (let i = 0; i < appliedLoadNodes.length; i++) {
            const al = appliedLoadNodes[i];
            const uN = (disp[2 * al.nodeId] * al.nx + disp[2 * al.nodeId + 1] * al.ny) * 1000.0;
            loadDeflUm += (al.forceN / Fn) * uN;
        }

        // 10b) Compute Mesh Quality Metrics (Aspect Ratio, Mean-Ratio Quality q in [0,1], Min Angle, % Poor q<0.2)
        let worstAR = 1.0;
        let minQuality = 1.0;
        let sumQuality = 0;
        let minAngleDeg = 180;
        let poorCount = 0; // q < 0.20 (approx AR > 5)
        let arOver5Count = 0;

        for (let e = 0; e < nElems; e++) {
            const off = e * nodesPerElem;
            if (isT6) {
                const x0 = coords[2 * elems[off]],     y0 = coords[2 * elems[off] + 1];
                const x1 = coords[2 * elems[off + 1]], y1 = coords[2 * elems[off + 1] + 1];
                const x2 = coords[2 * elems[off + 2]], y2 = coords[2 * elems[off + 2] + 1];
                const a = Math.hypot(x1 - x0, y1 - y0);
                const b = Math.hypot(x2 - x1, y2 - y1);
                const c = Math.hypot(x0 - x2, y0 - y2);
                const area = 0.5 * Math.abs((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0));
                const s = 0.5 * (a + b + c);
                const rIn = s > 1e-12 ? (area / s) : 0;
                const lMax = Math.max(a, b, c);
                // Normalized Aspect Ratio: 1.0 for equilateral triangle (lMax / (2*sqrt(3)*rIn))
                const ar = rIn > 1e-12 ? (lMax / (3.4641016151377544 * rIn)) : 999;
                // Mean-Ratio Element Quality q in [0, 1] (1.0 for equilateral)
                const denom = a * a + b * b + c * c;
                const q = denom > 1e-12 ? Math.min(1.0, (6.928203230275509 * area) / denom) : 0;

                // Minimum interior angle (deg)
                const clampCos = (v) => Math.max(-1, Math.min(1, v));
                const ang0 = Math.acos(clampCos((a * a + c * c - b * b) / Math.max(1e-12, 2 * a * c))) * (180 / Math.PI);
                const ang1 = Math.acos(clampCos((a * a + b * b - c * c) / Math.max(1e-12, 2 * a * b))) * (180 / Math.PI);
                const ang2 = Math.max(0, 180 - ang0 - ang1);
                const eMinAng = Math.min(ang0, ang1, ang2);

                if (ar > worstAR) worstAR = ar;
                if (q < minQuality) minQuality = q;
                sumQuality += q;
                if (eMinAng < minAngleDeg) minAngleDeg = eMinAng;
                if (q < 0.20) poorCount++;
                if (ar > 5.0) arOver5Count++;
            } else {
                const x0 = coords[2 * elems[off]],     y0 = coords[2 * elems[off] + 1];
                const x1 = coords[2 * elems[off + 1]], y1 = coords[2 * elems[off + 1] + 1];
                const x2 = coords[2 * elems[off + 2]], y2 = coords[2 * elems[off + 2] + 1];
                const x3 = coords[2 * elems[off + 3]], y3 = coords[2 * elems[off + 3] + 1];
                const e0 = Math.hypot(x1 - x0, y1 - y0);
                const e1 = Math.hypot(x2 - x1, y2 - y1);
                const e2 = Math.hypot(x3 - x2, y3 - y2);
                const e3 = Math.hypot(x0 - x3, y0 - y3);
                const eMin = Math.max(1e-12, Math.min(e0, e1, e2, e3));
                const eMax = Math.max(e0, e1, e2, e3);
                const ar = eMax / eMin;
                const q = Math.min(1.0, 1.0 / Math.max(1.0, ar));
                if (ar > worstAR) worstAR = ar;
                if (q < minQuality) minQuality = q;
                sumQuality += q;
                if (q < 0.20) poorCount++;
                if (ar > 5.0) arOver5Count++;
                minAngleDeg = Math.min(minAngleDeg, 45);
            }
        }
        const poorPct = nElems > 0 ? (poorCount / nElems) * 100 : 0;
        const arOver5Pct = nElems > 0 ? (arOver5Count / nElems) * 100 : 0;
        const meanQuality = nElems > 0 ? (sumQuality / nElems) : 1.0;
        const meshQuality = {
            worstAspectRatio: worstAR,
            minQuality,
            meanQuality,
            minAngleDeg,
            poorCount,
            poorPct,
            arOver5Count,
            arOver5Pct,
            rating: (poorPct <= 0.5 && worstAR <= 6) ? 'Good' : ((poorPct <= 2.5 && worstAR <= 12) ? 'Acceptable' : 'Check Skewed Elements')
        };

        const tTotal = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - tStart;

        return {
            success: true,
            elemType: isT6 ? 'T6' : 'Q8',
            nNodes,
            nElems,
            nDof,
            maxHalfBw,
            skyLen,
            minDetJ,
            planeStrain,
            bcMode: useBoltedHolesBC ? 'bolted-holes' : bcMode,
            holeFunction,
            hasHoles,
            Fn,
            loadDiameterMm: 2 * flank[bestIdx].r,
            hertzHalfWidthMm: bH,
            appliedLoadNodes,
            disp,
            dispMagUm,
            vonMises,
            sigma1,
            sigma3,
            feaComplianceCurve,
            cycle: cycleData,
            meshQuality,
            summary: {
                maxRootTensileMpa,
                maxRootCompMpa,
                maxRootNodeId,
                maxRimVonMisesMpa,
                maxRimTensileMpa,
                maxHoleVonMisesMpa,
                maxHoleTensileMpa,
                maxHoleNodeId,
                maxVonMisesMpa: primaryRec.maxVm,
                maxSigma1Mpa: primaryRec.maxS1,
                minSigma3Mpa: primaryRec.minS3,
                maxDispUm: primaryRec.maxU,
                loadDeflUm,
                backupRatio: mesh.geomMeta.backupRatio,
                minLigamentMm: mesh.geomMeta.minLigamentMm,
                rimToRootRatio: maxRootTensileMpa > 1e-3 ? (maxRimTensileMpa / maxRootTensileMpa) : 0,
                holeToRootRatio: maxRootTensileMpa > 1e-3 ? (maxHoleTensileMpa / maxRootTensileMpa) : 0,
                rootGoodmanSF: cycleData ? cycleData.rootFatigue.minSF : null,
                rimGoodmanSF: cycleData ? cycleData.rimFatigue.minSF : null,
                holeGoodmanSF: (cycleData && cycleData.holeFatigue) ? cycleData.holeFatigue.minSF : null,
                rimRiskLevel: cycleData ? cycleData.rimRiskLevel : 'low',
                rimRiskLabel: cycleData ? cycleData.rimRiskLabel : 'Low Risk',
                lefm: cycleData ? cycleData.lefm : null,
                tAssembleMs: tAssemble,
                tFactorMs: tFactor,
                tTotalMs: tTotal
            }
        };
    }

    /**
     * Runs feaCoreSolve inside a Blob Web Worker (non-blocking UI) with automatic
     * async fallback when running on file:// origins that restrict Blob Workers.
     */
    function runFeaSolveAsync(mesh, params, onProgress) {
        return new Promise((resolve) => {
            const elTag = (mesh && (mesh.elemType === 'T6' || mesh.nodesPerElem === 6)) ? 'T6' : 'Q8';
            if (onProgress) onProgress(0.15, `Assembling ${elTag} stiffness matrix...`);

            const canTryWorker = (typeof Worker !== 'undefined') && (typeof Blob !== 'undefined') && (typeof URL !== 'undefined');
            if (canTryWorker) {
                try {
                    const workerSrc = `
                        const feaCoreSolve = ${feaCoreSolve.toString()};
                        self.onmessage = function(ev) {
                            try {
                                const res = feaCoreSolve(ev.data.mesh, ev.data.params);
                                self.postMessage({ ok: true, result: res });
                            } catch (err) {
                                self.postMessage({ ok: false, error: err && err.message ? err.message : String(err) });
                            }
                        };
                    `;
                    const blob = new Blob([workerSrc], { type: 'application/javascript' });
                    const url = URL.createObjectURL(blob);
                    const worker = new Worker(url);

                    let settled = false;
                    worker.onmessage = (ev) => {
                        if (settled) return;
                        settled = true;
                        worker.terminate();
                        URL.revokeObjectURL(url);
                        if (onProgress) onProgress(1.0, 'Done');
                        if (ev.data && ev.data.ok) {
                            resolve(ev.data.result);
                        } else {
                            resolve({ success: false, error: (ev.data && ev.data.error) || 'FEA worker error' });
                        }
                    };
                    worker.onerror = () => {
                        if (settled) return;
                        settled = true;
                        worker.terminate();
                        URL.revokeObjectURL(url);
                        // Seamless fallback to main-thread async execution (e.g. file:// origin)
                        setTimeout(() => {
                            try {
                                const res = feaCoreSolve(mesh, params);
                                if (onProgress) onProgress(1.0, 'Done');
                                resolve(res);
                            } catch (err) {
                                resolve({ success: false, error: err && err.message ? err.message : String(err) });
                            }
                        }, 10);
                    };

                    worker.postMessage({ mesh, params });
                    return;
                } catch (_err) {
                    // Fall through to async main-thread execution
                }
            }

            // Fallback: async main-thread execution
            setTimeout(() => {
                try {
                    const res = feaCoreSolve(mesh, params);
                    if (onProgress) onProgress(1.0, 'Done');
                    resolve(res);
                } catch (err) {
                    resolve({ success: false, error: err && err.message ? err.message : String(err) });
                }
            }, 15);
        });
    }

    /**
     * Renders the 2D FEA stress/displacement contour map onto an HTML5 Canvas.
     * Supports smooth per-element Q8 sub-quad shading, deformed shape exaggeration,
     * wireframe overlay, load-force arrows, and colorbar legend.
     */
    function renderFeaContourCanvas(canvas, mesh, result, viewOpts = {}) {
        if (!canvas || !mesh || !result || !result.success) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.max(1, Number(viewOpts.dpr) || 1);
        const W = canvas.width / dpr;
        const H = canvas.height / dpr;
        ctx.save();
        if (dpr !== 1) ctx.scale(dpr, dpr);
        const fieldKey = viewOpts.field || 'vonMises'; // 'vonMises' | 'sigma1' | 'sigma3' | 'dispMagUm'
        const showMesh = viewOpts.showMesh !== false;
        const deformScale = Number(viewOpts.deformScale) || 0;
        const isUS = Boolean(viewOpts.isUS);
        const stressScale = isUS ? (1 / 6.894757) : 1;
        const dispScale = isUS ? (1 / 25.4) : 1;

        // Resolve active source: 'primary' | 'envelope' | phase snapshot index
        let activeDisp = result.disp;
        let activeLoadNodes = result.appliedLoadNodes;
        let activeVM = result.vonMises;
        let activeS1 = result.sigma1;
        let activeS3 = result.sigma3;
        let activeU = result.dispMagUm;
        let modeBadge = '';

        if (viewOpts.viewMode === 'envelope' && result.cycle) {
            activeVM = result.cycle.envVonMises;
            activeS1 = result.cycle.envSigma1;
            activeS3 = result.cycle.envSigma3;
            activeLoadNodes = [];
            modeBadge = ' [Cycle Max Envelope]';
        } else if (viewOpts.viewMode === 'phase' && result.cycle && result.cycle.snapshots && result.cycle.snapshots.length > 0) {
            const pIdx = Math.max(0, Math.min(result.cycle.snapshots.length - 1, Math.round(viewOpts.phaseIdx || 0)));
            const snap = result.cycle.snapshots[pIdx];
            activeDisp = snap.disp;
            activeLoadNodes = snap.appliedLoadNodes;
            activeVM = snap.vonMises;
            activeS1 = snap.sigma1;
            activeS3 = snap.sigma3;
            activeU = snap.dispMagUm;
            modeBadge = ` [Phase ${(snap.phaseFrac * 100).toFixed(0)}%]`;
        }

        let rawField = activeVM;
        let fieldLabel = (isUS ? 'von Mises Stress (ksi)' : 'von Mises Stress (MPa)') + modeBadge;
        let valScale = stressScale;
        if (fieldKey === 'sigma1') {
            rawField = activeS1;
            fieldLabel = (isUS ? 'Max Principal \u03c31 (ksi)' : 'Max Principal \u03c31 (MPa)') + modeBadge;
        } else if (fieldKey === 'sigma3') {
            rawField = activeS3;
            fieldLabel = (isUS ? 'Min Principal \u03c33 (ksi)' : 'Min Principal \u03c33 (MPa)') + modeBadge;
        } else if (fieldKey === 'dispMagUm') {
            rawField = activeU;
            fieldLabel = (isUS ? 'Displacement |u| (mil)' : 'Displacement |u| (\u00b5m)') + modeBadge;
            valScale = dispScale;
        }

        // Compute min/max of selected field (cap flank singularity softly only if extreme)
        let fMin = Infinity, fMax = -Infinity;
        for (let i = 0; i < rawField.length; i++) {
            const v = rawField[i] * valScale;
            if (v < fMin) fMin = v;
            if (v > fMax) fMax = v;
        }
        if (fieldKey === 'vonMises' || fieldKey === 'dispMagUm') fMin = 0;
        if (Math.abs(fMax - fMin) < 1e-9) fMax = fMin + 1;

        // Compute bounding box of deformed/undeformed mesh
        const coords = mesh.coords;
        const disp = activeDisp;
        // Auto deformation scale: normalize so deformScale=1 means ~4% of tooth height visual exaggeration
        const maxDispMm = Math.max(1e-6, result.summary.maxDispUm * 1e-3);
        const autoDefFactor = (deformScale > 0 && viewOpts.viewMode !== 'envelope')
            ? (deformScale * 0.04 * mesh.geomMeta.hTooth / maxDispMm)
            : 0;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < mesh.nNodes; i++) {
            const x = coords[2 * i] + disp[2 * i] * autoDefFactor;
            const y = coords[2 * i + 1] + disp[2 * i + 1] * autoDefFactor;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }

        const padL = 26, padR = 148, padT = 46, padB = 38;
        const drawW = W - padL - padR;
        const drawH = H - padT - padB;
        const spanX = Math.max(1e-6, maxX - minX);
        const spanY = Math.max(1e-6, maxY - minY);
        const baseScale = Math.min(drawW / spanX, drawH / spanY) * 0.94;
        const zoom = Math.max(0.25, Math.min(40, Number(viewOpts.zoom) || 1.0));
        const panX = Number(viewOpts.panX) || 0;
        const panY = Number(viewOpts.panY) || 0;
        const scale = baseScale * zoom;
        const cx = 0.5 * (minX + maxX);
        const cy = 0.5 * (minY + maxY);

        const sx = (x) => padL + drawW * 0.5 + (x - cx) * scale + panX;
        const sy = (y) => padT + drawH * 0.5 - (y - cy) * scale + panY;

        // Clear background & clip mesh rendering to the plot viewport (so zoomed mesh never overlaps colorbar/title)
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, padT - 4, W - padR + 8, H - padT - padB + 8);
        ctx.clip();

        // Thermal colormap (Turbo/Jet-inspired engineering FEA ramp: Blue -> Cyan -> Green -> Yellow -> Orange -> Red)
        const colorForT = (t) => {
            const u = Math.max(0, Math.min(1, t));
            const stops = [
                [30, 58, 138],
                [14, 165, 233],
                [34, 197, 94],
                [250, 204, 21],
                [249, 115, 22],
                [220, 38, 38]
            ];
            const p = u * (stops.length - 1);
            const idx = Math.min(stops.length - 2, Math.floor(p));
            const f = p - idx;
            const r = Math.round(stops[idx][0] + (stops[idx + 1][0] - stops[idx][0]) * f);
            const g = Math.round(stops[idx][1] + (stops[idx + 1][1] - stops[idx][1]) * f);
            const b = Math.round(stops[idx][2] + (stops[idx + 1][2] - stops[idx][2]) * f);
            return `rgb(${r},${g},${b})`;
        };

        // Render each element (T6 as 4 sub-triangles, Q8 as 4 sub-quads)
        const elems = mesh.elems;
        const isT6 = (mesh.elemType === 'T6' || mesh.nodesPerElem === 6);
        const getXY = (nid) => [
            sx(coords[2 * nid] + disp[2 * nid] * autoDefFactor),
            sy(coords[2 * nid + 1] + disp[2 * nid + 1] * autoDefFactor)
        ];

        if (isT6) {
            for (let e = 0; e < mesh.nElems; e++) {
                const off = e * 6;
                const pts = [];
                const vals = [];
                for (let a = 0; a < 6; a++) {
                    const nid = elems[off + a];
                    pts.push(getXY(nid));
                    vals.push(rawField[nid] * valScale);
                }
                const subTris = [
                    [pts[0], pts[3], pts[5], (vals[0] + vals[3] + vals[5]) / 3],
                    [pts[3], pts[1], pts[4], (vals[3] + vals[1] + vals[4]) / 3],
                    [pts[5], pts[4], pts[2], (vals[5] + vals[4] + vals[2]) / 3],
                    [pts[3], pts[4], pts[5], (vals[3] + vals[4] + vals[5]) / 3]
                ];
                for (let st = 0; st < 4; st++) {
                    const tr = subTris[st];
                    const t = (tr[3] - fMin) / (fMax - fMin);
                    ctx.fillStyle = colorForT(t);
                    ctx.beginPath();
                    ctx.moveTo(tr[0][0], tr[0][1]);
                    ctx.lineTo(tr[1][0], tr[1][1]);
                    ctx.lineTo(tr[2][0], tr[2][1]);
                    ctx.closePath();
                    ctx.fill();
                }
                if (showMesh) {
                    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
                    ctx.lineWidth = 0.55;
                    ctx.beginPath();
                    ctx.moveTo(pts[0][0], pts[0][1]);
                    ctx.lineTo(pts[3][0], pts[3][1]);
                    ctx.lineTo(pts[1][0], pts[1][1]);
                    ctx.lineTo(pts[4][0], pts[4][1]);
                    ctx.lineTo(pts[2][0], pts[2][1]);
                    ctx.lineTo(pts[5][0], pts[5][1]);
                    ctx.closePath();
                    ctx.stroke();
                }
            }
        } else {
            for (let e = 0; e < mesh.nElems; e++) {
                const off = e * 8;
                const pts = [];
                const vals = [];
                for (let a = 0; a < 8; a++) {
                    const nid = elems[off + a];
                    pts.push(getXY(nid));
                    vals.push(rawField[nid] * valScale);
                }
                const cX = 0.5 * (pts[4][0] + pts[5][0] + pts[6][0] + pts[7][0]) - 0.25 * (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]);
                const cY = 0.5 * (pts[4][1] + pts[5][1] + pts[6][1] + pts[7][1]) - 0.25 * (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]);
                const cVal = 0.25 * (vals[4] + vals[5] + vals[6] + vals[7]);

                const subQuads = [
                    [pts[0], pts[4], [cX, cY], pts[7], 0.25 * (vals[0] + vals[4] + cVal + vals[7])],
                    [pts[4], pts[1], pts[5], [cX, cY], 0.25 * (vals[4] + vals[1] + vals[5] + cVal)],
                    [[cX, cY], pts[5], pts[2], pts[6], 0.25 * (cVal + vals[5] + vals[2] + vals[6])],
                    [pts[7], [cX, cY], pts[6], pts[3], 0.25 * (vals[7] + cVal + vals[6] + vals[3])]
                ];

                for (let sq = 0; sq < 4; sq++) {
                    const q = subQuads[sq];
                    const t = (q[4] - fMin) / (fMax - fMin);
                    ctx.fillStyle = colorForT(t);
                    ctx.beginPath();
                    ctx.moveTo(q[0][0], q[0][1]);
                    ctx.lineTo(q[1][0], q[1][1]);
                    ctx.lineTo(q[2][0], q[2][1]);
                    ctx.lineTo(q[3][0], q[3][1]);
                    ctx.closePath();
                    ctx.fill();
                }

                if (showMesh) {
                    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
                    ctx.lineWidth = 0.6;
                    ctx.beginPath();
                    ctx.moveTo(pts[0][0], pts[0][1]);
                    ctx.lineTo(pts[4][0], pts[4][1]);
                    ctx.lineTo(pts[1][0], pts[1][1]);
                    ctx.lineTo(pts[5][0], pts[5][1]);
                    ctx.lineTo(pts[2][0], pts[2][1]);
                    ctx.lineTo(pts[6][0], pts[6][1]);
                    ctx.lineTo(pts[3][0], pts[3][1]);
                    ctx.lineTo(pts[7][0], pts[7][1]);
                    ctx.closePath();
                    ctx.stroke();
                }
            }
        }

        // Highlight applied Hertzian contact load arrows
        if (activeLoadNodes && activeLoadNodes.length > 0) {
            ctx.strokeStyle = '#111827';
            ctx.fillStyle = '#111827';
            ctx.lineWidth = 2.0;
            const arrowLen = Math.min(34, Math.max(18, 0.06 * W));
            for (let i = 0; i < activeLoadNodes.length; i++) {
                const al = activeLoadNodes[i];
                const [tx, ty] = getXY(al.nodeId);
                // Force acts in (nx, ny) -> arrow tail is outside the flank
                const tailX = tx - al.nx * arrowLen;
                const tailY = ty + al.ny * arrowLen; // canvas Y is flipped
                ctx.beginPath();
                ctx.moveTo(tailX, tailY);
                ctx.lineTo(tx, ty);
                ctx.stroke();
                // Arrowhead at (tx, ty)
                const ang = Math.atan2(ty - tailY, tx - tailX);
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx - 7 * Math.cos(ang - 0.45), ty - 7 * Math.sin(ang - 0.45));
                ctx.lineTo(tx - 7 * Math.cos(ang + 0.45), ty - 7 * Math.sin(ang + 0.45));
                ctx.closePath();
                ctx.fill();
            }
        }

        // Draw circular hole outlines & mounting-bolt indicators (M3)
        if (mesh.holes && mesh.holes.length > 0) {
            for (let h = 0; h < mesh.holes.length; h++) {
                const hl = mesh.holes[h];
                const hcx = sx(hl.cx), hcy = sy(hl.cy);
                const hr = hl.r * scale;
                ctx.beginPath();
                ctx.arc(hcx, hcy, hr, 0, Math.PI * 2);
                ctx.strokeStyle = result.holeFunction === 'mounting' ? '#1d4ed8' : '#334155';
                ctx.lineWidth = result.holeFunction === 'mounting' ? 2.0 : 1.4;
                ctx.stroke();
                if (result.holeFunction === 'mounting') {
                    // Draw crosshair bolt symbol inside fixed mounting hole
                    ctx.beginPath();
                    ctx.moveTo(hcx - hr * 0.45, hcy);
                    ctx.lineTo(hcx + hr * 0.45, hcy);
                    ctx.moveTo(hcx, hcy - hr * 0.45);
                    ctx.lineTo(hcx, hcy + hr * 0.45);
                    ctx.strokeStyle = 'rgba(29, 78, 216, 0.75)';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();
                }
            }
        }

        // Highlight peak root tensile stress marker (red) & peak hole stress marker (purple)
        if (result.summary.maxRootNodeId >= 0) {
            const [rx, ry] = getXY(result.summary.maxRootNodeId);
            ctx.beginPath();
            ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.lineWidth = 2.0;
            ctx.strokeStyle = '#b91c1c';
            ctx.stroke();
        }
        if (result.summary.maxHoleNodeId >= 0) {
            const [hx, hy] = getXY(result.summary.maxHoleNodeId);
            ctx.beginPath();
            ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.lineWidth = 2.0;
            ctx.strokeStyle = '#7e22ce';
            ctx.stroke();
        }

        // End plot viewport clip before drawing Colorbar, Title Bar, Box-Zoom rect & Legend
        ctx.restore();

        // Draw active Box-Zoom selection rectangle if user is dragging a zoom box
        if (viewOpts.boxRect) {
            const br = viewOpts.boxRect;
            ctx.save();
            ctx.fillStyle = 'rgba(232, 112, 0, 0.14)';
            ctx.strokeStyle = '#e87000';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 3]);
            ctx.fillRect(br.x, br.y, br.w, br.h);
            ctx.strokeRect(br.x, br.y, br.w, br.h);
            ctx.restore();
        }

        // Draw Colorbar Legend on right
        const cbX = W - padR + 20;
        const cbY = padT + 18;
        const cbW = 26;
        const cbH = drawH - 36;
        for (let py = 0; py < cbH; py++) {
            const t = 1 - py / cbH;
            ctx.fillStyle = colorForT(t);
            ctx.fillRect(cbX, cbY + py, cbW, 1.5);
        }
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cbX, cbY, cbW, cbH);

        ctx.fillStyle = '#1e293b';
        ctx.font = '600 18px Roboto, sans-serif';
        ctx.textAlign = 'left';
        for (let k = 0; k <= 4; k++) {
            const frac = k / 4;
            const val = fMax - frac * (fMax - fMin);
            const yy = cbY + frac * cbH;
            ctx.fillText(val.toFixed(Math.abs(fMax) >= 100 ? 0 : 1), cbX + cbW + 10, yy + 6);
        }

        // Title bar
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 22px Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(fieldLabel, padL, 30);
        ctx.fillStyle = '#475569';
        ctx.font = '16px Roboto, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${isT6 ? 'T6' : 'Q8'} Mesh: ${mesh.nElems} elems, ${mesh.nNodes} nodes (${result.summary.tTotalMs.toFixed(0)} ms)`, W - 18, 29);

        // Marker legend in bottom-left corner
        const legendItems = [];
        if (result.summary.maxRootNodeId >= 0) {
            legendItems.push({ color: '#b91c1c', label: 'Peak Root \u03c31', bolt: false });
        }
        if (result.summary.maxHoleNodeId >= 0) {
            legendItems.push({ color: '#7e22ce', label: 'Peak Hole \u03c31', bolt: false });
        }
        if (result.holeFunction === 'mounting' && mesh.holes && mesh.holes.length > 0) {
            legendItems.push({ color: '#1d4ed8', label: 'Fixed Bolt Hole', bolt: true });
        }
        if (legendItems.length > 0) {
            ctx.font = '600 17px Roboto, sans-serif';
            ctx.textAlign = 'left';
            let lx = padL;
            const ly = H - 12;
            for (let i = 0; i < legendItems.length; i++) {
                const it = legendItems[i];
                ctx.beginPath();
                ctx.arc(lx + 8, ly - 6, 7, 0, Math.PI * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                ctx.lineWidth = 2.4;
                ctx.strokeStyle = it.color;
                ctx.stroke();
                if (it.bolt) {
                    ctx.beginPath();
                    ctx.moveTo(lx + 4, ly - 6);
                    ctx.lineTo(lx + 12, ly - 6);
                    ctx.moveTo(lx + 8, ly - 10);
                    ctx.lineTo(lx + 8, ly - 2);
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                }
                ctx.fillStyle = '#1e293b';
                ctx.fillText(it.label, lx + 21, ly);
                lx += ctx.measureText(it.label).width + 42;
            }
        }
        ctx.restore(); // matches top-level dpr scale save
        // Return viewport transform metadata for hover-probe & box-zoom math
        return { padL, padR, padT, padB, drawW, drawH, cx, cy, baseScale, scale, zoom, panX, panY, valScale, fieldKey };
    }

    const api = {
        feaCoreSolve,
        runFeaSolveAsync,
        renderFeaContourCanvas
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        globalScope.FeaSolver = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
