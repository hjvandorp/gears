/**
 * graphics3D.js
 * 3D Gear Visualization using Three.js
 */

'use strict';

const canvas3DStates = {};
window.canvas3DStates = canvas3DStates;

/**
 * Main 3D drawing function called from main.js
 * @param {HTMLCanvasElement} canvas - The target 3D canvas
 * @param {Array} points - 2D profile points from calculateGearProfile
 * @param {Object} geom - Gear geometry metadata {da, dFf}
 * @param {number} b - Facewidth (mm)
 * @param {number} beta - Helix angle (degrees)
 */
function _drawGear3D(canvas, points, geom, b, beta, di, holePattern) {
    if (!canvas || !points || points.length === 0) return;

    const id = canvas.id;

    // Ensure Three.js is loaded
    if (typeof THREE === 'undefined') {
        console.error('Three.js not loaded. Cannot render 3D.');
        return;
    }

    if (!canvas3DStates[id]) {
        _init3DScene(canvas);
    }

    const state = canvas3DStates[id];
    const { scene, camera, renderer, controls } = state;

    // Synchronize renderer size with canvas dimensions (handles dynamic resizing from 300 to 600)
    if (renderer.domElement.width !== canvas.width || renderer.domElement.height !== canvas.height) {
        renderer.setSize(canvas.width, canvas.height);
        camera.aspect = canvas.width / canvas.height;
        camera.updateProjectionMatrix();
    }

    // Remove old mesh
    if (state.gearMesh) {
        scene.remove(state.gearMesh);
        state.gearMesh.geometry.dispose();
        state.gearMesh.material.dispose();
    }

    // Create Gear Geometry (display quality for interactive viewport; full STL quality generated on demand)
    state.gearSource = { points, b, beta, geom, di, holePattern };
    const geometry = _generateGearGeometry(points, b, beta, geom, di, holePattern, { quality: 'display' });
    const gearColorMap = {
        1: 0x525b66,
        2: 0x525b66,
        3: 0x525b66,
        4: 0x525b66
    };
    const gearIdxMatch = id && id.match(/(\d+)$/);
    const gearIdx = gearIdxMatch ? parseInt(gearIdxMatch[1], 10) : 0;
    const gearColor = gearColorMap[gearIdx] || 0x525b66;

    const material = new THREE.MeshPhongMaterial({
        color: gearColor,
        specular: 0x222222,
        shininess: 35,
        side: THREE.DoubleSide,
        flatShading: false
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    state.gearMesh = mesh;

    // Adjust camera/controls to fit the new gear
    const boundingBox = new THREE.Box3().setFromObject(mesh);
    const center = boundingBox.getCenter(new THREE.Vector3());
    const size = boundingBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);

    const fitPos = new THREE.Vector3(center.x + maxDim, center.y + maxDim, center.z + maxDim);
    state.resetPos = fitPos.clone();
    state.resetTarget = center.clone();

    // Set initial camera position if it's the first time
    if (!state.initialized) {
        camera.position.copy(state.resetPos);
        controls.target.copy(state.resetTarget);
        state.initialized = true;
    }
    if (state.requestRender) state.requestRender();
}

/**
 * Initializes the Three.js environment for a specific canvas
 */
function _init3DScene(canvas) {
    const id = canvas.id;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd0d5dd);

    const camera = new THREE.PerspectiveCamera(45, canvas.width / canvas.height, 0.1, 10000);

    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    const maxDpr = (id === 'canvas-assembly-3d') ? 1.25 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    
    const width = canvas.width;
    const height = canvas.height;
    renderer.setSize(width, height);

    // OrbitControls initialization
    let controls;
    if (typeof THREE.OrbitControls === 'function') {
        controls = new THREE.OrbitControls(camera, renderer.domElement);
    } else if (typeof window.OrbitControls === 'function') {
        controls = new window.OrbitControls(camera, renderer.domElement);
    } else {
        // Fallback or simple mock if controls not found
        controls = { update: () => { }, target: new THREE.Vector3() };
    }

    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    // Zoom-to-cursor: intercept the wheel event before OrbitControls handles it.
    // Raycasts to a view-aligned plane through controls.target, then shifts both
    // camera and target toward the 3D world point under the mouse cursor.
    canvas.addEventListener('wheel', (event) => {
        event.preventDefault();
        event.stopImmediatePropagation(); // Prevents OrbitControls' bubble-phase listener

        const zoomFactor = event.deltaY > 0 ? 1.1 : 1 / 1.1;

        // Convert mouse position to normalized device coordinates (NDC)
        const rect = canvas.getBoundingClientRect();
        const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        // Build a ray from the camera through the cursor
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

        // Intersect a view-aligned plane through the current orbit target
        const cameraDir = new THREE.Vector3();
        camera.getWorldDirection(cameraDir);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cameraDir, controls.target);
        const worldPoint = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(plane, worldPoint)) return;

        // Shift camera and target: scale their distance to worldPoint by zoomFactor
        const scale = 1 - zoomFactor;
        camera.position.addScaledVector(
            new THREE.Vector3().subVectors(worldPoint, camera.position), scale
        );
        controls.target.addScaledVector(
            new THREE.Vector3().subVectors(worldPoint, controls.target), scale
        );
        controls.update();
        if (canvas3DStates[id] && canvas3DStates[id].requestRender) {
            canvas3DStates[id].requestRender();
        }
    }, { capture: true, passive: false });

    // Double-click to reset 3D view
    canvas.title = 'Left-drag to orbit, right-drag to pan, scroll to zoom, double-click to reset view';
    canvas.addEventListener('dblclick', (event) => {
        event.preventDefault();
        reset3DView(id);
    });

    // Lighting (balanced for matte drafting slate background)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambientLight);
    
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x475569, 0.45);
    hemiLight.position.set(0, 500, 0);
    scene.add(hemiLight);

    const mainLight = new THREE.DirectionalLight(0xffffff, 0.7);
    mainLight.position.set(200, 300, 200);
    scene.add(mainLight);

    const fillLight = new THREE.PointLight(0xffffff, 0.25);
    fillLight.position.set(-200, -100, 100);
    scene.add(fillLight);

    // On-demand WebGL render scheduler: renders only when visible and interacting/damping/updating
    const prevCamPos = new THREE.Vector3();
    const prevTarget = new THREE.Vector3();
    let rafPending = false;

    const renderFrame = () => {
        rafPending = false;
        const st = canvas3DStates[id];
        if (!st) return;
        // Skip rendering completely when the Graphics tab / canvas is hidden
        if (canvas.offsetParent === null || canvas.clientWidth === 0 || canvas.clientHeight === 0) return;

        prevCamPos.copy(camera.position);
        prevTarget.copy(controls.target);
        controls.update();
        renderer.render(scene, camera);

        const moved = prevCamPos.distanceToSquared(camera.position) + prevTarget.distanceToSquared(controls.target);
        if (moved > 1e-6) {
            rafPending = true;
            requestAnimationFrame(renderFrame);
        }
    };

    const requestRender = () => {
        if (rafPending) return;
        if (canvas.offsetParent === null || canvas.clientWidth === 0 || canvas.clientHeight === 0) return;
        rafPending = true;
        requestAnimationFrame(renderFrame);
    };

    if (typeof controls.addEventListener === 'function') {
        controls.addEventListener('change', requestRender);
    }

    canvas3DStates[id] = { scene, camera, renderer, controls, gearMesh: null, initialized: false, requestRender };
    requestRender();

    // Handle resize (pass updateStyle=false to prevent box-sizing border shrink feedback loops)
    const resizeObserver = new ResizeObserver(() => {
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        if (cw === 0 || ch === 0) return;
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch, false);
        requestRender();
    });
    resizeObserver.observe(canvas);
}

window._renderAllVisible3DScenes = function () {
    Object.values(canvas3DStates).forEach(st => {
        if (st && st.requestRender) st.requestRender();
    });
};

/**
 * Iterative Ramer-Douglas-Peucker simplification for a closed 2D polygon loop.
 * Preserves sharp corners while removing redundant near-colinear samples for fast 3D display.
 */
function _decimateClosedLoop(points, tol) {
    const n = points.length;
    if (!tol || tol <= 0 || n < 12) return points;
    const tolSq = tol * tol;
    const keep = new Uint8Array(n);
    const mid = Math.floor(n / 2);
    keep[0] = 1;
    keep[mid] = 1;

    const stack = [[0, mid], [mid, n]];
    while (stack.length > 0) {
        const [start, end] = stack.pop();
        if (end - start <= 1) continue;
        const a = points[start];
        const b = points[end % n];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy;

        let maxDistSq = -1;
        let maxIdx = -1;
        for (let i = start + 1; i < end; i++) {
            const p = points[i];
            let distSq;
            if (lenSq < 1e-16) {
                const ex = p.x - a.x, ey = p.y - a.y;
                distSq = ex * ex + ey * ey;
            } else {
                let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
                if (t < 0) t = 0; else if (t > 1) t = 1;
                const px = a.x + t * dx;
                const py = a.y + t * dy;
                const ex = p.x - px, ey = p.y - py;
                distSq = ex * ex + ey * ey;
            }
            if (distSq > maxDistSq) {
                maxDistSq = distSq;
                maxIdx = i;
            }
        }
        if (maxDistSq > tolSq && maxIdx !== -1) {
            keep[maxIdx] = 1;
            stack.push([start, maxIdx], [maxIdx, end]);
        }
    }

    const out = [];
    for (let i = 0; i < n; i++) {
        if (keep[i]) out.push(points[i]);
    }
    return out.length >= 3 ? out : points;
}

/**
 * Generates the 3D BufferGeometry for a gear by extruding and twisting a 2D profile.
 * @param {Object} [options] - { quality: 'assembly' | 'display' | 'stl' }
 */
function _generateGearGeometry(points, b, beta, geom, di, holePattern, options = {}) {
    const quality = options.quality || 'display';

    // 0. Deduplicate points to avoid triangulation and geometry issues
    let uniquePoints = [];
    let lastP = null;
    for (const p of points) {
        if (!lastP || Math.hypot(p.x - lastP.x, p.y - lastP.y) > 1e-4) {
            uniquePoints.push(p);
            lastP = p;
        }
    }
    // Ensure the loop doesn't have identical start/end points
    if (uniquePoints.length > 0) {
        const first = uniquePoints[0];
        const last = uniquePoints[uniquePoints.length - 1];
        if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) {
            uniquePoints.pop();
        }
    }

    // Simplify 2D profile with quality-appropriate chordal tolerance:
    // - 'stl': tight CAD-grade tolerance (~0.003*mn, >= 3 um) for compact, accurate STL files
    // - 'display': smooth single-gear viewport (~0.008*mn)
    // - 'assembly': fast multi-gear assembly viewport (~0.015*mn)
    const mnRef = Math.abs(geom && geom.mn) || 2;
    const decTol = (quality === 'stl')
        ? Math.max(0.003, 0.003 * mnRef)
        : ((quality === 'assembly')
            ? Math.max(0.012, 0.015 * mnRef)
            : Math.max(0.005, 0.008 * mnRef));
    uniquePoints = _decimateClosedLoop(uniquePoints, decTol);

    const n = uniquePoints.length;
    if (n < 3) return new THREE.BufferGeometry();

    // Adaptive slicing: spur gears (beta == 0) need only 2 slices.
    // Helical gears use quality-tiered chordal tolerance & twist caps to keep STL and viewport sizes fast.
    const absB = Math.abs(b) || 1;
    const betaRad = beta * Math.PI / 180;
    const refDia = (geom.da + geom.dFf) / 2;
    const isSpur = Math.abs(beta) < 1e-6;
    const pz = isSpur ? Infinity : (refDia * Math.PI) / Math.tan(betaRad);

    let numSlices = 2;
    if (!isSpur && isFinite(pz) && Math.abs(pz) > 1e-9) {
        const totalTwistRad = Math.abs((b / pz) * 2 * Math.PI);
        const rMax = Math.max(Math.abs(geom.da || refDia || 10), Math.abs(refDia || 10)) * 0.5;
        const chordTolMm = (quality === 'stl') ? 0.01 : ((quality === 'assembly') ? 0.04 : 0.015);
        const maxDeg = (quality === 'stl') ? 2.5 : ((quality === 'assembly') ? 4.0 : 2.5);
        const maxSlices = (quality === 'stl') ? 28 : ((quality === 'assembly') ? 18 : 32);
        const dThetaMax = Math.min(maxDeg * Math.PI / 180, Math.sqrt(8 * chordTolMm / Math.max(1, rMax)));
        numSlices = Math.max(4, Math.min(maxSlices, Math.ceil(totalTwistRad / dThetaMax) + 1));
    }
    const zStep = b / (numSlices - 1);

    const isInternal = geom.z < 0;
    const effectiveDi = (isInternal && (!di || di <= 0)) ? ((geom.da || 100) + 4 * (geom.mn || 2)) : di;
    const vertices = [];
    const indices = [];

    const gearPoints = uniquePoints; // CCW for external, CW for internal
    const holesPoints = []; // Array of arrays of points

    if (effectiveDi > 0) {
        const numBorePts = (quality === 'stl') ? 48 : ((quality === 'assembly') ? 36 : 48);
        const bPts = [];
        for (let i = 0; i < numBorePts; i++) {
            // If external, bore is a hole (CW). If internal, bore is outer rim (CCW).
            const isCW = !isInternal;
            const a = isCW ? (2 * Math.PI - (i / numBorePts) * 2 * Math.PI) : ((i / numBorePts) * 2 * Math.PI);
            bPts.push({ x: (effectiveDi / 2) * Math.cos(a), y: (effectiveDi / 2) * Math.sin(a) });
        }
        holesPoints.push(bPts);
    }

    if (holePattern) {
        const { holeCircle, holeDiameter, numHoles } = holePattern;
        if (holeCircle > 0 && holeDiameter > 0 && numHoles > 0) {
            const r_hc = holeCircle / 2;
            const r_h = holeDiameter / 2;
            const numHolePts = (quality === 'stl') ? 24 : ((quality === 'assembly') ? 20 : 24);
            const angleStep = 2 * Math.PI / numHoles;
            for (let j = 0; j < numHoles; j++) {
                const cx = r_hc * Math.cos(j * angleStep);
                const cy = r_hc * Math.sin(j * angleStep);
                const hPts = [];
                for (let i = 0; i < numHolePts; i++) {
                    const isCW = true; // All cut-out holes are CW
                    const a = isCW ? (2 * Math.PI - (i / numHolePts) * 2 * Math.PI) : ((i / numHolePts) * 2 * Math.PI);
                    hPts.push({ x: cx + r_h * Math.cos(a), y: cy + r_h * Math.sin(a) });
                }
                holesPoints.push(hPts);
            }
        }
    }

    const n_gear = gearPoints.length;
    const holeOffsets = [];
    let n_capTotal = n_gear;
    for (const hPts of holesPoints) {
        holeOffsets.push(n_capTotal);
        n_capTotal += hPts.length;
    }

    // 2. Generate Vertices for Gear Profile Side Walls (helically twisted across numSlices)
    for (let s = 0; s < numSlices; s++) {
        const z = s * zStep;
        const theta = (pz === Infinity) ? 0 : (z / pz) * 2 * Math.PI;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        for (const p of gearPoints) {
            vertices.push(p.x * cosT - p.y * sinT, p.x * sinT + p.y * cosT, z);
        }
    }

    // 2b. Generate Vertices & Indices for Straight-Through Holes / Bore / Outer Rim (unrotated, 2 rings: z = 0 and z = b)
    for (let k = 0; k < holesPoints.length; k++) {
        const hPts = holesPoints[k];
        const hLen = hPts.length;
        const ring0 = vertices.length / 3;
        for (const p of hPts) {
            vertices.push(p.x, p.y, 0);
        }
        const ring1 = vertices.length / 3;
        for (const p of hPts) {
            vertices.push(p.x, p.y, b);
        }
        for (let i = 0; i < hLen; i++) {
            const next = (i + 1) % hLen;
            const v1 = ring0 + i;
            const v2 = ring0 + next;
            const v3 = ring1 + next;
            const v4 = ring1 + i;
            indices.push(v1, v2, v3);
            indices.push(v1, v3, v4);
        }
    }

    // Add separate vertices for Front Cap (z = 0) to ensure flat shading
    const frontCapOffset = vertices.length / 3;
    for (const p of gearPoints) {
        vertices.push(p.x, p.y, 0);
    }
    for (const hPts of holesPoints) {
        for (const p of hPts) {
            vertices.push(p.x, p.y, 0);
        }
    }

    // Add separate vertices for Back Cap (z = b): gear teeth twisted by thetaBack, holes stay straight-through (unrotated)
    const backCapOffset = vertices.length / 3;
    const zBack = b;
    const thetaBack = (pz === Infinity) ? 0 : (zBack / pz) * 2 * Math.PI;
    const cosTBack = Math.cos(thetaBack);
    const sinTBack = Math.sin(thetaBack);
    const gearPointsBack = [];
    for (const p of gearPoints) {
        const bx = p.x * cosTBack - p.y * sinTBack;
        const by = p.x * sinTBack + p.y * cosTBack;
        gearPointsBack.push({ x: bx, y: by });
        vertices.push(bx, by, zBack);
    }
    for (const hPts of holesPoints) {
        for (const p of hPts) {
            vertices.push(p.x, p.y, zBack);
        }
    }

    // 3. Generate Indices for Gear Profile Side Faces (Quads)
    for (let s = 0; s < numSlices - 1; s++) {
        const offset1 = s * n_gear;
        const offset2 = (s + 1) * n_gear;

        // Gear Profile Walls (Main gear teeth)
        // Note: gearPoints is always generated in CCW order.
        for (let i = 0; i < n_gear; i++) {
            const next = (i + 1) % n_gear;
            const v1 = offset1 + i;
            const v2 = offset1 + next;
            const v3 = offset2 + next;
            const v4 = offset2 + i;

            if (!isInternal) {
                // External gear: solid is inside, empty is outside.
                // CCW path gives normal pointing away from origin (outward).
                indices.push(v1, v2, v3);
                indices.push(v1, v3, v4);
            } else {
                // Internal gear: solid is outside, empty is inside (center).
                // CCW path gives normal pointing away from origin (into the solid).
                // We MUST flip the winding so normals point towards origin (outward).
                indices.push(v1, v3, v2);
                indices.push(v1, v4, v3);
            }
        }
    }

    // 4. Triangulate Front Cap (z = 0) and Back Cap (z = b) independently when helical + holes are present
    const holesVec2 = holesPoints.map(hPts => hPts.map(p => new THREE.Vector2(p.x, p.y)));
    const triangulateCap = (gPts) => {
        const gVec2 = gPts.map(p => new THREE.Vector2(p.x, p.y));
        let contourPoints;
        const holeArrays = [];
        const indexMap = [];

        if (!isInternal) {
            contourPoints = gVec2;
            for (let i = 0; i < n_gear; i++) indexMap.push(i);

            for (let k = 0; k < holesPoints.length; k++) {
                holeArrays.push(holesVec2[k]);
                const start = holeOffsets[k];
                for (let i = 0; i < holesPoints[k].length; i++) {
                    indexMap.push(start + i);
                }
            }
        } else {
            if (effectiveDi > 0 && holesPoints.length > 0) {
                contourPoints = holesVec2[0];
                const rimStart = holeOffsets[0];
                for (let i = 0; i < holesPoints[0].length; i++) {
                    indexMap.push(rimStart + i);
                }

                holeArrays.push(gVec2);
                for (let i = 0; i < n_gear; i++) indexMap.push(i);

                for (let k = 1; k < holesPoints.length; k++) {
                    holeArrays.push(holesVec2[k]);
                    const start = holeOffsets[k];
                    for (let i = 0; i < holesPoints[k].length; i++) {
                        indexMap.push(start + i);
                    }
                }
            } else {
                contourPoints = [];
            }
        }

        if (!contourPoints || contourPoints.length < 3) return [];
        const rawTris = THREE.ShapeUtils.triangulateShape(contourPoints, holeArrays);
        if (!rawTris || rawTris.length === 0) return [];
        if (Array.isArray(rawTris[0])) {
            return rawTris.map(tri => tri.map(idx => indexMap[idx]));
        }
        return rawTris.map(idx => indexMap[idx]);
    };

    const frontTriangles = triangulateCap(gearPoints);
    const backTriangles = (!isSpur && Math.abs(thetaBack) > 1e-8 && holesPoints.length > 0)
        ? triangulateCap(gearPointsBack)
        : frontTriangles;

    const pushCapTriangles = (tris, capOffset, flipWinding) => {
        if (!tris || tris.length === 0) return;
        const isFlat = !Array.isArray(tris[0]);
        if (isFlat) {
            for (let j = 0; j < tris.length; j += 3) {
                const v1 = tris[j], v2 = tris[j + 1], v3 = tris[j + 2];
                if (flipWinding) indices.push(capOffset + v1, capOffset + v3, capOffset + v2);
                else indices.push(capOffset + v1, capOffset + v2, capOffset + v3);
            }
        } else {
            for (const tri of tris) {
                const v1 = tri[0], v2 = tri[1], v3 = tri[2];
                if (flipWinding) indices.push(capOffset + v1, capOffset + v3, capOffset + v2);
                else indices.push(capOffset + v1, capOffset + v2, capOffset + v3);
            }
        }
    };

    pushCapTriangles(frontTriangles, frontCapOffset, true);
    pushCapTriangles(backTriangles, backCapOffset, false);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    return geometry;
}

/**
 * Helper: Write an 80-byte binary STL header (must not start with "solid ").
 */
function _writeBinaryStlHeader(view, triCount, label) {
    const header = (label || 'Binary STL - Cylindrical Involute Gear').slice(0, 79);
    for (let i = 0; i < header.length; i++) {
        view.setUint8(i, header.charCodeAt(i) & 0x7f);
    }
    view.setUint32(80, triCount, true);
}

/**
 * Exports the current 3D mesh to a compact Binary STL file
 * @param {string} canvasId - The ID of the canvas whose gear to export
 * @param {string} filename - Desired filename
 */
function _exportGearSTL(canvasId, filename) {
    const state = canvas3DStates[canvasId];
    if (!state || !state.gearMesh) {
        alert("No 3D model available to export. Please calculate the gear first.");
        return;
    }

    // Generate CAD-grade STL geometry on demand so interactive viewport stays lightweight
    let tempStlGeom = null;
    if (state.gearSource) {
        const src = state.gearSource;
        tempStlGeom = _generateGearGeometry(src.points, src.b, src.beta, src.geom, src.di, src.holePattern, { quality: 'stl' });
    }
    const geometry = tempStlGeom || state.gearMesh.geometry;
    const position = geometry.attributes.position;
    const index = geometry.index;

    if (!index) {
        if (tempStlGeom) tempStlGeom.dispose();
        alert("Geometry is not indexed; cannot export STL.");
        return;
    }

    const isUSStl = (typeof Units !== 'undefined' && Units && Units.isUS());
    const stlScale = isUSStl ? (1 / 25.4) : 1;
    const triCount = Math.floor(index.count / 3);
    const buffer = new ArrayBuffer(84 + triCount * 50);
    const view = new DataView(buffer);
    _writeBinaryStlHeader(view, triCount, `Binary STL (${isUSStl ? 'in' : 'mm'})`);

    let offset = 84;
    for (let i = 0; i < triCount * 3; i += 3) {
        const i1 = index.getX(i);
        const i2 = index.getX(i + 1);
        const i3 = index.getX(i + 2);

        const x1 = position.getX(i1) * stlScale, y1 = position.getY(i1) * stlScale, z1 = position.getZ(i1) * stlScale;
        const x2 = position.getX(i2) * stlScale, y2 = position.getY(i2) * stlScale, z2 = position.getZ(i2) * stlScale;
        const x3 = position.getX(i3) * stlScale, y3 = position.getY(i3) * stlScale, z3 = position.getZ(i3) * stlScale;

        const cbx = x3 - x2, cby = y3 - y2, cbz = z3 - z2;
        const abx = x1 - x2, aby = y1 - y2, abz = z1 - z2;
        let nx = cby * abz - cbz * aby;
        let ny = cbz * abx - cbx * abz;
        let nz = cbx * aby - cby * abx;
        const len = Math.hypot(nx, ny, nz);
        if (len > 0) { nx /= len; ny /= len; nz /= len; }

        view.setFloat32(offset, nx, true); offset += 4;
        view.setFloat32(offset, ny, true); offset += 4;
        view.setFloat32(offset, nz, true); offset += 4;
        view.setFloat32(offset, x1, true); offset += 4;
        view.setFloat32(offset, y1, true); offset += 4;
        view.setFloat32(offset, z1, true); offset += 4;
        view.setFloat32(offset, x2, true); offset += 4;
        view.setFloat32(offset, y2, true); offset += 4;
        view.setFloat32(offset, z2, true); offset += 4;
        view.setFloat32(offset, x3, true); offset += 4;
        view.setFloat32(offset, y3, true); offset += 4;
        view.setFloat32(offset, z3, true); offset += 4;
        view.setUint16(offset, 0, true); offset += 2;
    }

    if (tempStlGeom) tempStlGeom.dispose();

    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || "gear.stl";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Draws the complete multi-gear 3D assembly meshing view
 * @param {HTMLCanvasElement} canvas - The target 3D canvas (e.g. canvas-assembly-3d)
 */
function _drawFullAssembly3D(canvas) {
    if (!canvas || !window.assemblyCache || window.assemblyCache.length === 0) return;

    if (typeof THREE === 'undefined') {
        console.error('Three.js not loaded. Cannot render 3D assembly.');
        return;
    }

    const id = canvas.id;
    if (!canvas3DStates[id]) {
        _init3DScene(canvas);
    }

    const state = canvas3DStates[id];
    const { scene, camera, renderer, controls } = state;

    if (renderer.domElement.width !== canvas.width || renderer.domElement.height !== canvas.height) {
        renderer.setSize(canvas.width, canvas.height);
        camera.aspect = canvas.width / canvas.height;
        camera.updateProjectionMatrix();
    }

    // Clean up previous assembly group
    if (state.assemblyGroup) {
        scene.remove(state.assemblyGroup);
        state.assemblyGroup.traverse(child => {
            if (child.isMesh) {
                if (child.geometry) child.geometry.dispose();
                if (child.material) {
                    if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                    else child.material.dispose();
                }
            }
        });
        state.assemblyGroup = null;
        state.assemblyMeshes = [];
    }

    const layout = typeof _computeAssemblyLayout === 'function' ? _computeAssemblyLayout(state.rollPhase || 0, state.alignMode) : null;
    if (!layout || !layout.gearInstances || layout.gearInstances.length === 0) return;

    const { gearInstances, z1, config } = layout;
    state.z1 = z1;
    state.assemblyMeshes = [];

    const assemblyGroup = new THREE.Group();

    // Cache lightweight assembly geometries by gear index so shared gears (e.g. planets) reuse one BufferGeometry
    const geomCacheByIndex = {};
    state.assemblyGearSources = {};

    const colorMap = {
        1: 0x525b66,
        2: 0x525b66,
        3: 0x525b66,
        4: 0x525b66
    };

    gearInstances.forEach(inst => {
        const idx = inst.idx;
        const d = inst.data;
        if (!d || !d.points || d.points.length === 0) return;

        let geom = geomCacheByIndex[idx];
        if (!geom) {
            const b = d.b || ((typeof Units !== 'undefined' && typeof Units.readInputMetric === 'function') ? Units.readInputMetric('b' + idx, 'length') : parseFloat(document.getElementById('b' + idx)?.value)) || 10;
            const beta = d.beta ?? 0;
            const di = d.di ?? (d.cache?.di || 0);
            const holePattern = d.holePattern ?? d.cache?.holePattern;
            state.assemblyGearSources[idx] = { points: d.points, b, beta, geom: d.geom, di, holePattern };
            geom = _generateGearGeometry(d.points, b, beta, d.geom, di, holePattern, { quality: 'assembly' });
            geomCacheByIndex[idx] = geom;
        }

        const colorHex = colorMap[idx] || 0x95a5a6;
        const material = new THREE.MeshPhongMaterial({
            color: colorHex,
            specular: 0x222222,
            shininess: 35,
            side: THREE.DoubleSide
        });

        const mesh = new THREE.Mesh(geom, material);
        mesh.position.set(inst.x, inst.y, 0);
        mesh.rotation.z = inst.rot;
        mesh.userData = {
            idx: inst.idx,
            rot_static: inst.rot_static,
            k_rot: inst.k_rot
        };

        assemblyGroup.add(mesh);
        state.assemblyMeshes.push(mesh);
    });

    scene.add(assemblyGroup);
    state.assemblyGroup = assemblyGroup;

    // Adjust camera/controls to fit assembly
    const boundingBox = new THREE.Box3().setFromObject(assemblyGroup);
    const center = boundingBox.getCenter(new THREE.Vector3());
    const size = boundingBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 50);

    // Position camera looking at assembly from an isometric angle
    const fitPos = new THREE.Vector3(center.x, center.y - maxDim * 0.45, center.z + maxDim * 1.5);
    state.resetPos = fitPos.clone();
    state.resetTarget = center.clone();

    if (!state.initialized || state.lastConfig !== config) {
        camera.position.copy(state.resetPos);
        controls.target.copy(state.resetTarget);
        controls.update();
        state.initialized = true;
        state.lastConfig = config;
    }
    if (state.requestRender) state.requestRender();
}
window._drawFullAssembly3D = _drawFullAssembly3D;

/**
 * Updates mesh rotations in the 3D assembly based on current rollPhase
 */
function _updateAssembly3DRotation(state) {
    if (!state || !state.assemblyMeshes || !state.z1) return;
    const phi = (state.rollPhase || 0) * (2 * Math.PI / state.z1);
    state.assemblyMeshes.forEach(mesh => {
        if (mesh.userData && typeof mesh.userData.rot_static === 'number') {
            mesh.rotation.z = mesh.userData.rot_static + phi * (mesh.userData.k_rot || 0);
        }
    });
    if (state.requestRender) state.requestRender();
}
window._updateAssembly3DRotation = _updateAssembly3DRotation;

/**
 * Synchronizes 3D assembly roll phase to 2D assembly
 */
function _syncAssemblyTo2D(rollPhase) {
    if (window.canvasStates && window.canvasStates['canvas-assembly']) {
        const state2D = window.canvasStates['canvas-assembly'];
        state2D.rollPhase = rollPhase;
        const slider2D = document.getElementById('roll-slider-assembly');
        if (slider2D) {
            let clamped = ((rollPhase % 2) + 2) % 2;
            if (clamped > 1) clamped -= 2;
            slider2D.value = clamped;
        }
        const canvas2D = document.getElementById('canvas-assembly');
        if (canvas2D && typeof _drawFullAssembly2D === 'function') {
            _drawFullAssembly2D(canvas2D, state2D);
        }
    }
}
window._syncAssemblyTo2D = _syncAssemblyTo2D;

/**
 * Exports all gears in the 3D assembly to a compact unified Binary STL file
 */
function _exportAssemblySTL(canvasId, filename) {
    const state = canvas3DStates[canvasId];
    if (!state || !state.assemblyMeshes || state.assemblyMeshes.length === 0) {
        alert("No 3D assembly model available to export. Please calculate the gears first.");
        return;
    }

    const isUSStl = (typeof Units !== 'undefined' && Units && Units.isUS());
    const stlScale = isUSStl ? (1 / 25.4) : 1;

    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const v3 = new THREE.Vector3();
    const cb = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const n = new THREE.Vector3();

    // Ensure world matrices are completely updated
    state.scene.updateMatrixWorld(true);

    // Build CAD-grade STL geometries on demand (cached per gear index) and dispose after export
    const stlGeomCache = {};
    const getStlGeometry = (mesh) => {
        const idx = mesh.userData && mesh.userData.idx;
        if (idx && state.assemblyGearSources && state.assemblyGearSources[idx]) {
            if (!stlGeomCache[idx]) {
                const src = state.assemblyGearSources[idx];
                stlGeomCache[idx] = _generateGearGeometry(src.points, src.b, src.beta, src.geom, src.di, src.holePattern, { quality: 'stl' });
            }
            return stlGeomCache[idx];
        }
        return mesh.geometry;
    };

    // Pass 1: count total triangles so we can allocate one flat ArrayBuffer (zero string allocations)
    const meshGeoms = [];
    let totalTriangles = 0;
    state.assemblyMeshes.forEach(mesh => {
        const geometry = getStlGeometry(mesh);
        if (!geometry || !geometry.attributes.position) return;
        const count = geometry.index ? Math.floor(geometry.index.count / 3) : Math.floor(geometry.attributes.position.count / 3);
        if (count > 0) {
            meshGeoms.push({ mesh, geometry, count });
            totalTriangles += count;
        }
    });

    const buffer = new ArrayBuffer(84 + totalTriangles * 50);
    const view = new DataView(buffer);
    _writeBinaryStlHeader(view, totalTriangles, `Binary STL Assembly (${isUSStl ? 'in' : 'mm'})`);

    // Pass 2: write binary facets directly into ArrayBuffer
    let offset = 84;
    meshGeoms.forEach(({ mesh, geometry, count }) => {
        const position = geometry.attributes.position;
        const index = geometry.index;
        const matrix = mesh.matrixWorld;

        for (let t = 0; t < count; t++) {
            const i = t * 3;
            const i1 = index ? index.getX(i) : i;
            const i2 = index ? index.getX(i + 1) : (i + 1);
            const i3 = index ? index.getX(i + 2) : (i + 2);

            v1.set(position.getX(i1), position.getY(i1), position.getZ(i1)).applyMatrix4(matrix).multiplyScalar(stlScale);
            v2.set(position.getX(i2), position.getY(i2), position.getZ(i2)).applyMatrix4(matrix).multiplyScalar(stlScale);
            v3.set(position.getX(i3), position.getY(i3), position.getZ(i3)).applyMatrix4(matrix).multiplyScalar(stlScale);

            cb.subVectors(v3, v2);
            ab.subVectors(v1, v2);
            n.crossVectors(cb, ab);
            const len = n.length();
            if (len > 0) n.divideScalar(len);

            view.setFloat32(offset, n.x, true); offset += 4;
            view.setFloat32(offset, n.y, true); offset += 4;
            view.setFloat32(offset, n.z, true); offset += 4;
            view.setFloat32(offset, v1.x, true); offset += 4;
            view.setFloat32(offset, v1.y, true); offset += 4;
            view.setFloat32(offset, v1.z, true); offset += 4;
            view.setFloat32(offset, v2.x, true); offset += 4;
            view.setFloat32(offset, v2.y, true); offset += 4;
            view.setFloat32(offset, v2.z, true); offset += 4;
            view.setFloat32(offset, v3.x, true); offset += 4;
            view.setFloat32(offset, v3.y, true); offset += 4;
            view.setFloat32(offset, v3.z, true); offset += 4;
            view.setUint16(offset, 0, true); offset += 2;
        }
    });

    Object.values(stlGeomCache).forEach(g => { if (g && g.dispose) g.dispose(); });

    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || "gear_assembly.stl";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
window._exportAssemblySTL = _exportAssemblySTL;

/**
 * Resets the camera (and assembly roll phase for canvas-assembly-3d) of a 3D canvas.
 * @param {string} canvasId
 */
function reset3DView(canvasId) {
    const state = canvas3DStates[canvasId];
    if (!state) return;
    if (state.resetPos && state.resetTarget) {
        state.camera.position.copy(state.resetPos);
        state.controls.target.copy(state.resetTarget);
        state.controls.update();
    }
    if (canvasId === 'canvas-assembly-3d') {
        const sliderAssembly3D = document.getElementById('roll-slider-assembly-3d');
        state.rollPhase = 0;
        if (sliderAssembly3D) sliderAssembly3D.value = 0;
        _updateAssembly3DRotation(state);
        _syncAssemblyTo2D(0);
    } else if (state.requestRender) {
        state.requestRender();
    }
}
window.reset3DView = reset3DView;

/**
 * Initializes global handlers for 3D graphics (Reset View, STL Export, Assembly Animation, etc.)
 */
function initGraphics3DHandlers() {
    const resetButtons = document.querySelectorAll('button[id^="reset-3d-"]');
    resetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const canvasId = btn.id.replace('reset-3d-', 'canvas-3d-');
            reset3DView(canvasId);
        });
    });

    // 3D Assembly Handlers
    const resetAssembly3DBtn = document.getElementById('reset-assembly-3d');
    const sliderAssembly3D = document.getElementById('roll-slider-assembly-3d');
    const ccwBtn3D = document.getElementById('rotate-ccw-assembly-3d');
    const cwBtn3D = document.getElementById('rotate-cw-assembly-3d');
    const speedInput3D = document.getElementById('rotate-speed-assembly-3d');
    const exportStlAssemblyBtn = document.getElementById('export-stl-assembly');

    if (resetAssembly3DBtn) {
        resetAssembly3DBtn.addEventListener('click', () => {
            reset3DView('canvas-assembly-3d');
        });
    }

    if (sliderAssembly3D) {
        sliderAssembly3D.addEventListener('input', (e) => {
            const state = canvas3DStates['canvas-assembly-3d'];
            if (state) {
                state.rollPhase = parseFloat(e.target.value);
                _updateAssembly3DRotation(state);
                _syncAssemblyTo2D(state.rollPhase);
            }
        });
    }

    // CCW & CW Continuous Animation for 3D Assembly
    let animFrameId3D = null;
    let lastTime3D = 0;
    let dir3D = 0;

    const startRotation3D = (direction) => {
        if (animFrameId3D) return;
        dir3D = direction;
        lastTime3D = performance.now();
        const loop = (currentTime) => {
            const dt = (currentTime - lastTime3D) / 1000;
            lastTime3D = currentTime;
            const speed = speedInput3D ? parseFloat(speedInput3D.value) || 1 : 1;
            const state = canvas3DStates['canvas-assembly-3d'];
            if (state) {
                state.rollPhase = (state.rollPhase || 0) + dir3D * speed * dt;
                let clamped = ((state.rollPhase % 2) + 2) % 2;
                if (clamped > 1) clamped -= 2;
                if (sliderAssembly3D) sliderAssembly3D.value = clamped;
                _updateAssembly3DRotation(state);
                _syncAssemblyTo2D(state.rollPhase);
            }
            animFrameId3D = requestAnimationFrame(loop);
        };
        animFrameId3D = requestAnimationFrame(loop);
    };

    const stopRotation3D = () => {
        if (animFrameId3D) {
            cancelAnimationFrame(animFrameId3D);
            animFrameId3D = null;
        }
    };

    if (ccwBtn3D) {
        ccwBtn3D.addEventListener('mousedown', () => startRotation3D(-1));
        ccwBtn3D.addEventListener('mouseup', stopRotation3D);
        ccwBtn3D.addEventListener('mouseleave', stopRotation3D);
        ccwBtn3D.addEventListener('touchstart', (e) => { e.preventDefault(); startRotation3D(-1); });
        ccwBtn3D.addEventListener('touchend', stopRotation3D);
    }

    if (cwBtn3D) {
        cwBtn3D.addEventListener('mousedown', () => startRotation3D(1));
        cwBtn3D.addEventListener('mouseup', stopRotation3D);
        cwBtn3D.addEventListener('mouseleave', stopRotation3D);
        cwBtn3D.addEventListener('touchstart', (e) => { e.preventDefault(); startRotation3D(1); });
        cwBtn3D.addEventListener('touchend', stopRotation3D);
    }

    // Align Backlash Buttons for 3D Assembly
    const alignCcwBtn3D = document.getElementById('align-ccw-assembly-3d');
    const alignCenterBtn3D = document.getElementById('align-center-assembly-3d');
    const alignCwBtn3D = document.getElementById('align-cw-assembly-3d');

    if (alignCcwBtn3D) {
        alignCcwBtn3D.addEventListener('click', () => {
            if (typeof _setAssemblyAlignment === 'function') _setAssemblyAlignment('ccw');
        });
    }

    if (alignCenterBtn3D) {
        alignCenterBtn3D.addEventListener('click', () => {
            if (typeof _setAssemblyAlignment === 'function') _setAssemblyAlignment('center');
        });
    }

    if (alignCwBtn3D) {
        alignCwBtn3D.addEventListener('click', () => {
            if (typeof _setAssemblyAlignment === 'function') _setAssemblyAlignment('cw');
        });
    }

    if (exportStlAssemblyBtn) {
        exportStlAssemblyBtn.addEventListener('click', () => {
            const projectName = document.getElementById('project-name')?.value || 'Project';
            const config = document.getElementById('gear-config')?.value || 'Assembly';
            const filename = `${projectName}_${config}_3D_Assembly.stl`.replace(/\s+/g, '_');
            _exportAssemblySTL('canvas-assembly-3d', filename);
        });
    }

    const exportStepAssemblyBtn = document.getElementById('export-step-assembly');
    if (exportStepAssemblyBtn) {
        exportStepAssemblyBtn.addEventListener('click', () => {
            if (typeof _exportAssemblySTEP !== 'function') return;
            const origText = exportStepAssemblyBtn.textContent;
            exportStepAssemblyBtn.textContent = 'Exporting…';
            exportStepAssemblyBtn.disabled = true;
            setTimeout(() => {
                try {
                    const projectName = document.getElementById('project-name')?.value || 'Project';
                    const config = document.getElementById('gear-config')?.value || 'Assembly';
                    const filename = `${projectName}_${config}_3D_Assembly.step`.replace(/\s+/g, '_');
                    _exportAssemblySTEP('canvas-assembly-3d', filename);
                } finally {
                    exportStepAssemblyBtn.textContent = origText;
                    exportStepAssemblyBtn.disabled = false;
                }
            }, 15);
        });
    }
}
