document.addEventListener('DOMContentLoaded', () => {
    // Tab switching logic
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            const tabId = btn.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
        });
    });

    // Cache of fully-resolved gear geometry, populated after each "Calculate All".
    // Consumed by graphics2D.js → calculateGearProfile() and manufacturing.js.
    const gearGeomCache = {};
    window.gearGeomCache = gearGeomCache;

    if (typeof initGraphicsHandlers === 'function') {
        initGraphicsHandlers();
    }
    if (typeof initGraphics3DHandlers === 'function') {
        initGraphics3DHandlers();
    }

    // Dynamic Center Distance & Gear Properties Setup
    const gearConfig = document.getElementById('gear-config');
    gearConfig.addEventListener('change', (e) => {
        const config = e.target.value;
        const cdLabel1 = document.getElementById('cd-label-1');
        const cgGroup2 = document.getElementById('cd-group-2');
        const cgGroup3 = document.getElementById('cd-group-3');

        const gearCol3 = document.getElementById('gear-col-3');
        const gearCol4 = document.getElementById('gear-col-4');
        const gearTitle3 = document.getElementById('gear-title-3');

        const profCol3 = document.getElementById('profile-col-3');
        const profCol4 = document.getElementById('profile-col-4');
        const profTitle3 = document.getElementById('profile-title-3');

        const mountingCol3 = document.getElementById('mounting-col-3');
        const mountingCol4 = document.getElementById('mounting-col-4');
        const mountingTitle3 = document.getElementById('mounting-title-3');

        const ratingCol3 = document.getElementById('rating-col-3');
        const ratingCol4 = document.getElementById('rating-col-4');
        const ratingTitle3 = document.getElementById('rating-title-3');

        const operatingCol3 = document.getElementById('operating-col-3');
        const operatingCol4 = document.getElementById('operating-col-4');
        const operatingTitle3 = document.getElementById('operating-title-3');

        const tolCol3 = document.getElementById('tolerance-col-3');
        const tolCol4 = document.getElementById('tolerance-col-4');
        const tolTitle3 = document.getElementById('tolerance-title-3');

        const calcCol3 = document.getElementById('mfg-res-col-3');
        const calcCol4 = document.getElementById('mfg-res-col-4');
        const calcTitle3 = document.getElementById('mfg-res-title-3');

        const basicCalcCol3 = document.getElementById('calc-col-3');
        const basicCalcCol4 = document.getElementById('calc-col-4');
        const basicCalcTitle3 = document.getElementById('calc-title-3');

        const tolCalcCol3 = document.getElementById('tol-calc-col-3');
        const tolCalcCol4 = document.getElementById('tol-calc-col-4');
        const tolCalcTitle3 = document.getElementById('tol-calc-title-3');
        const awTolGroup1 = document.getElementById('aw-tol-group-1');
        const awTolGroup2 = document.getElementById('aw-tol-group-2');
        const awTolGroup3 = document.getElementById('aw-tol-group-3');
        const awTolTitle1 = document.getElementById('aw-tol-title-1');
        const awTolTitle2 = document.getElementById('aw-tol-title-2');

        const dffDebugCol3 = document.getElementById('dff-debug-col-3');
        const dffDebugCol4 = document.getElementById('dff-debug-col-4');
        const dffDebugTitle3 = document.getElementById('dff-debug-title-3');

        const graphicsCol3 = document.getElementById('graphics-col-3');
        const graphicsCol4 = document.getElementById('graphics-col-4');
        const graphicsTitle3 = document.getElementById('graphics-title-3');

        const graphics3dCol3 = document.getElementById('graphics-3d-col-3');
        const graphics3dCol4 = document.getElementById('graphics-3d-col-4');
        const graphics3dTitle3 = document.getElementById('graphics-3d-title-3');

        const graphicsToolCol3 = document.getElementById('graphics-tool-col-3');
        const graphicsToolCol4 = document.getElementById('graphics-tool-col-4');
        const graphicsToolTitle3 = document.getElementById('graphics-tool-title-3');

        const graphicsInmeshCol3 = document.getElementById('graphics-inmesh-col-3');
        const graphicsInmeshCol4 = document.getElementById('graphics-inmesh-col-4');
        const graphicsInmeshTitle3 = document.getElementById('graphics-inmesh-title-3');

        const modCol3 = document.getElementById('mod-col-3');
        const modCol4 = document.getElementById('mod-col-4');
        const modTitle3 = document.getElementById('mod-title-3');
        const modHelixCol3 = document.getElementById('mod-helix-col-3');
        const modHelixCol4 = document.getElementById('mod-helix-col-4');
        const modHelixTitle3 = document.getElementById('mod-helix-title-3');
        const mfgProfCol3 = document.getElementById('mfg-prof-col-3');
        const mfgProfCol4 = document.getElementById('mfg-prof-col-4');
        const mfgProfTitle3 = document.getElementById('mfg-prof-title-3');
        const mfgHelixCol3 = document.getElementById('mfg-helix-col-3');
        const mfgHelixCol4 = document.getElementById('mfg-helix-col-4');
        const mfgHelixTitle3 = document.getElementById('mfg-helix-title-3');
        const modMeshSelect = document.getElementById('mod-mesh-select');

        const setModMeshOptions = (opts) => {
            if (!modMeshSelect) return;
            const prev = modMeshSelect.value;
            modMeshSelect.innerHTML = opts.map(o => `<option value="${o.val}">${o.label}</option>`).join('');
            if (opts.some(o => String(o.val) === String(prev))) {
                modMeshSelect.value = prev;
            }
        };

        const z1 = document.getElementById('z1');
        const z2 = document.getElementById('z2');
        const z3 = document.getElementById('z3');
        const z4 = document.getElementById('z4');
        const alphaWt23Container = document.getElementById('alpha-wt-23-container');
        const numPlanetsGroup = document.getElementById('num-planets-group');

        // Reset all to positive min=1 first
        [z1, z2, z3, z4].forEach(z => {
            if (z) z.setAttribute('min', '1');
        });

        // Reset operating parameter titles and labels to default gear names
        const refGearLabel1Reset = document.getElementById('ref-gear-label-1');
        if (refGearLabel1Reset) refGearLabel1Reset.textContent = 'Gear 1';
        const refGearLabel2Reset = document.getElementById('ref-gear-label-2');
        if (refGearLabel2Reset) refGearLabel2Reset.textContent = 'Gear 2';
        const refGearLabel3Reset = document.getElementById('ref-gear-label-3');
        if (refGearLabel3Reset) refGearLabel3Reset.textContent = 'Gear 3';

        const speedLabel2Reset = document.getElementById('speed-label-2');
        if (speedLabel2Reset) speedLabel2Reset.innerHTML = 'Speed, n<sub>2</sub> (RPM)';
        const torqueLabel2Reset = document.getElementById('torque-label-2');
        if (torqueLabel2Reset) torqueLabel2Reset.innerHTML = `Torque, T<sub>2</sub> (<span data-unit="torque">${Units.htmlLabel('torque')}</span>)`;
        const powerLabel2Reset = document.getElementById('power-label-2');
        if (powerLabel2Reset) powerLabel2Reset.innerHTML = `Power, P<sub>2</sub> (<span data-unit="power">${Units.htmlLabel('power')}</span>)`;

        const refGearRadio3Reset = document.getElementById('ref-gear-radio-3');
        if (refGearRadio3Reset) refGearRadio3Reset.disabled = false;
        if (operatingTitle3) {
            operatingTitle3.style.opacity = '';
            operatingTitle3.style.cursor = 'pointer';
            operatingTitle3.title = '';
        }

        if (alphaWt23Container) alphaWt23Container.classList.add('hidden');
        const awAlpha23Cont = document.getElementById('aw-alpha-23-container');
        if (awAlpha23Cont) awAlpha23Cont.classList.add('hidden');

        const aw2Input = document.getElementById('aw2');
        const aw3Input = document.getElementById('aw3');
        const cdLabel2 = document.querySelector('#cd-group-2 label');

        if (config === 'pair') {
            cdLabel1.innerHTML = `Working Center Distance (a<sub>w</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            cgGroup2.classList.add('hidden');
            cgGroup3.classList.add('hidden');
            if (numPlanetsGroup) numPlanetsGroup.classList.add('hidden');
            if (aw2Input) aw2Input.disabled = false;
            if (aw3Input) aw3Input.disabled = false;

            gearCol3.classList.add('hidden');
            gearCol4.classList.add('hidden');
            if (mountingCol3) mountingCol3.classList.add('hidden');
            if (mountingCol4) mountingCol4.classList.add('hidden');
            profCol3.classList.add('hidden');
            profCol4.classList.add('hidden');
            ratingCol3.classList.add('hidden');
            ratingCol4.classList.add('hidden');
            if (operatingCol3) operatingCol3.classList.add('hidden');
            if (operatingCol4) operatingCol4.classList.add('hidden');
            if (tolCol3) tolCol3.classList.add('hidden');
            if (tolCol4) tolCol4.classList.add('hidden');
            if (calcCol3) calcCol3.classList.add('hidden');
            if (calcCol4) calcCol4.classList.add('hidden');
            if (basicCalcCol3) basicCalcCol3.classList.add('hidden');
            if (basicCalcCol4) basicCalcCol4.classList.add('hidden');
            if (tolCalcCol3) tolCalcCol3.classList.add('hidden');
            if (tolCalcCol4) tolCalcCol4.classList.add('hidden');
            if (dffDebugCol3) dffDebugCol3.classList.add('hidden');
            if (dffDebugCol4) dffDebugCol4.classList.add('hidden');
            if (graphicsCol3) graphicsCol3.classList.add('hidden');
            if (graphicsCol4) graphicsCol4.classList.add('hidden');
            if (graphics3dCol3) graphics3dCol3.classList.add('hidden');
            if (graphics3dCol4) graphics3dCol4.classList.add('hidden');
            if (graphicsToolCol3) graphicsToolCol3.classList.add('hidden');
            if (graphicsToolCol4) graphicsToolCol4.classList.add('hidden');
            if (graphicsInmeshCol3) graphicsInmeshCol3.classList.add('hidden');
            if (graphicsInmeshCol4) graphicsInmeshCol4.classList.add('hidden');
            if (modCol3) modCol3.classList.add('hidden');
            if (modCol4) modCol4.classList.add('hidden');
            if (modHelixCol3) modHelixCol3.classList.add('hidden');
            if (modHelixCol4) modHelixCol4.classList.add('hidden');
            if (mfgProfCol3) mfgProfCol3.classList.add('hidden');
            if (mfgProfCol4) mfgProfCol4.classList.add('hidden');
            if (mfgHelixCol3) mfgHelixCol3.classList.add('hidden');
            if (mfgHelixCol4) mfgHelixCol4.classList.add('hidden');
            setModMeshOptions([{ val: 1, label: 'Mesh 1-2 (Pinion–Wheel)' }]);

            if (awTolGroup1) {
                awTolTitle1.innerHTML = 'Mesh 1-2';
                awTolGroup1.classList.remove('hidden');
            }
            if (awTolGroup2) awTolGroup2.classList.add('hidden');
            if (awTolGroup3) awTolGroup3.classList.add('hidden');

            const drawerMesh2 = document.getElementById('rating-drawer-mesh-2');
            const drawerMesh3 = document.getElementById('rating-drawer-mesh-3');
            if (drawerMesh2) drawerMesh2.classList.add('hidden');
            if (drawerMesh3) drawerMesh3.classList.add('hidden');

            if (z2) z2.removeAttribute('min');
        } else if (config === 'planetary') {
            cdLabel1.innerHTML = `Working Center Distance, Sun-Planet (a<sub>w,12</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            if (cdLabel2) cdLabel2.innerHTML = `Working Center Distance, Planet-Ring (a<sub>w,23</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            cgGroup2.classList.remove('hidden');
            cgGroup3.classList.add('hidden');
            if (numPlanetsGroup) numPlanetsGroup.classList.remove('hidden');
            if (aw2Input) aw2Input.disabled = true;
            if (aw3Input) aw3Input.disabled = false;

            gearTitle3.innerHTML = 'Gear 3 (Ring)';
            gearCol3.classList.remove('hidden');
            gearCol4.classList.add('hidden');
            if (mountingTitle3) mountingTitle3.innerHTML = 'Gear 3 (Ring)';
            if (mountingCol3) mountingCol3.classList.remove('hidden');
            if (mountingCol4) mountingCol4.classList.add('hidden');
            profTitle3.innerHTML = 'Gear 3 (Ring)';
            profCol3.classList.remove('hidden');
            profCol4.classList.add('hidden');
            ratingTitle3.innerHTML = 'Gear 3 (Ring)';
            ratingCol3.classList.remove('hidden');
            ratingCol4.classList.add('hidden');
            if (operatingCol3) operatingCol3.classList.remove('hidden');
            if (operatingCol4) operatingCol4.classList.add('hidden');
            // In planetary config: Gear 1 is Sun, Gear 2 is Carrier, Gear 3 is Ring
            const refGearLabel1 = document.getElementById('ref-gear-label-1');
            if (refGearLabel1) refGearLabel1.textContent = 'Gear 1 (Sun)';
            const refGearLabel2 = document.getElementById('ref-gear-label-2');
            if (refGearLabel2) refGearLabel2.textContent = 'Carrier';
            const refGearLabel3 = document.getElementById('ref-gear-label-3');
            if (refGearLabel3) refGearLabel3.textContent = 'Gear 3 (Ring)';

            const speedLabel2 = document.getElementById('speed-label-2');
            if (speedLabel2) speedLabel2.innerHTML = 'Speed, n<sub>c</sub> (RPM)';
            const torqueLabel2 = document.getElementById('torque-label-2');
            if (torqueLabel2) torqueLabel2.innerHTML = `Torque, T<sub>c</sub> (<span data-unit="torque">${Units.htmlLabel('torque')}</span>)`;
            const powerLabel2 = document.getElementById('power-label-2');
            if (powerLabel2) powerLabel2.innerHTML = `Power, P<sub>c</sub> (<span data-unit="power">${Units.htmlLabel('power')}</span>)`;

            // Ring gear speed is 0 (fixed/stationary), so ring gear cannot be reference
            const refGearRadio3 = document.getElementById('ref-gear-radio-3');
            if (refGearRadio3) {
                refGearRadio3.disabled = true;
                if (refGearRadio3.checked) {
                    const refGearRadio1 = document.getElementById('ref-gear-radio-1');
                    if (refGearRadio1) refGearRadio1.checked = true;
                }
            }
            if (operatingTitle3) {
                operatingTitle3.style.opacity = '0.6';
                operatingTitle3.style.cursor = 'default';
                operatingTitle3.title = 'Ring gear is fixed / stationary in this planetary configuration';
            }
            if (tolTitle3) tolTitle3.innerHTML = 'Gear 3 (Ring)';
            if (tolCol3) tolCol3.classList.remove('hidden');
            if (tolCol4) tolCol4.classList.add('hidden');
            if (calcTitle3) calcTitle3.innerHTML = 'Gear 3 (Ring)';
            if (calcCol3) calcCol3.classList.remove('hidden');
            if (calcCol4) calcCol4.classList.add('hidden');
            if (basicCalcTitle3) basicCalcTitle3.innerHTML = 'Gear 3 (Ring)';
            if (basicCalcCol3) basicCalcCol3.classList.remove('hidden');
            if (basicCalcCol4) basicCalcCol4.classList.add('hidden');
            if (tolCalcTitle3) tolCalcTitle3.innerHTML = 'Gear 3 (Ring)';
            if (tolCalcCol3) tolCalcCol3.classList.remove('hidden');
            if (tolCalcCol4) tolCalcCol4.classList.add('hidden');
            if (dffDebugTitle3) dffDebugTitle3.innerHTML = 'Gear 3 (Ring)';
            if (dffDebugCol3) dffDebugCol3.classList.remove('hidden');
            if (dffDebugCol4) dffDebugCol4.classList.add('hidden');
            if (graphicsTitle3) graphicsTitle3.innerHTML = 'Gear 3 (Ring)';
            if (graphicsCol3) graphicsCol3.classList.remove('hidden');
            if (graphicsCol4) graphicsCol4.classList.add('hidden');
            if (graphics3dTitle3) graphics3dTitle3.innerHTML = 'Gear 3 (Ring)';
            if (graphics3dCol3) graphics3dCol3.classList.remove('hidden');
            if (graphics3dCol4) graphics3dCol4.classList.add('hidden');

            if (graphicsToolTitle3) graphicsToolTitle3.innerHTML = 'Gear 3 (Ring) Tool';
            if (graphicsToolCol3) graphicsToolCol3.classList.remove('hidden');
            if (graphicsToolCol4) graphicsToolCol4.classList.add('hidden');

            if (graphicsInmeshTitle3) graphicsInmeshTitle3.innerHTML = 'Gear 3 (Ring) Mesh';
            if (graphicsInmeshCol3) graphicsInmeshCol3.classList.remove('hidden');
            if (graphicsInmeshCol4) graphicsInmeshCol4.classList.add('hidden');
            if (modTitle3) modTitle3.innerHTML = 'Gear 3 (Ring)';
            if (modCol3) modCol3.classList.remove('hidden');
            if (modCol4) modCol4.classList.add('hidden');
            if (modHelixTitle3) modHelixTitle3.innerHTML = 'Gear 3 (Ring)';
            if (modHelixCol3) modHelixCol3.classList.remove('hidden');
            if (modHelixCol4) modHelixCol4.classList.add('hidden');
            if (mfgProfTitle3) mfgProfTitle3.innerHTML = 'Gear 3 (Ring)';
            if (mfgProfCol3) mfgProfCol3.classList.remove('hidden');
            if (mfgProfCol4) mfgProfCol4.classList.add('hidden');
            if (mfgHelixTitle3) mfgHelixTitle3.innerHTML = 'Gear 3 (Ring)';
            if (mfgHelixCol3) mfgHelixCol3.classList.remove('hidden');
            if (mfgHelixCol4) mfgHelixCol4.classList.add('hidden');
            setModMeshOptions([
                { val: 1, label: 'Sun–Planet Mesh (1-2)' },
                { val: 2, label: 'Planet–Ring Mesh (2-3)' }
            ]);

            if (awTolGroup1) {
                awTolTitle1.innerHTML = 'Mesh Sun-Planet (1-2)';
                awTolGroup1.classList.remove('hidden');
            }
            if (awTolGroup2) {
                awTolTitle2.innerHTML = 'Mesh Planet-Ring (2-3)';
                awTolGroup2.classList.remove('hidden');
                const awTol2Input = document.getElementById('aw-tol-2');
                if (awTol2Input) awTol2Input.disabled = true;
            }
            if (awTolGroup3) awTolGroup3.classList.add('hidden');

            const drawerMesh2 = document.getElementById('rating-drawer-mesh-2');
            const drawerMesh3 = document.getElementById('rating-drawer-mesh-3');
            const summaryMesh2 = document.getElementById('summary-mesh-2');
            if (drawerMesh2) drawerMesh2.classList.remove('hidden');
            if (summaryMesh2) summaryMesh2.textContent = 'Intermediate ISO Factors: Planet-Ring Mesh (2-3)';
            if (drawerMesh3) drawerMesh3.classList.add('hidden');

            if (z3) z3.removeAttribute('min');
        } else if (config === '3-train') {
            cdLabel1.innerHTML = `Working Center Distance, Gear 1-2 (a<sub>w,12</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            if (cdLabel2) cdLabel2.innerHTML = `Working Center Distance, Gear 2-3 (a<sub>w,23</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            cgGroup2.classList.remove('hidden');
            cgGroup3.classList.add('hidden');
            if (numPlanetsGroup) numPlanetsGroup.classList.add('hidden');
            if (aw2Input) aw2Input.disabled = false;
            if (aw3Input) aw3Input.disabled = false;

            gearTitle3.innerHTML = 'Gear 3';
            gearCol3.classList.remove('hidden');
            gearCol4.classList.add('hidden');
            if (mountingTitle3) mountingTitle3.innerHTML = 'Gear 3';
            if (mountingCol3) mountingCol3.classList.remove('hidden');
            if (mountingCol4) mountingCol4.classList.add('hidden');
            profTitle3.innerHTML = 'Gear 3';
            profCol3.classList.remove('hidden');
            profCol4.classList.add('hidden');
            ratingTitle3.innerHTML = 'Gear 3';
            ratingCol3.classList.remove('hidden');
            ratingCol4.classList.add('hidden');
            const refGearLabel3_train = document.getElementById('ref-gear-label-3');
            if (refGearLabel3_train) refGearLabel3_train.textContent = 'Gear 3';
            if (operatingCol3) operatingCol3.classList.remove('hidden');
            if (operatingCol4) operatingCol4.classList.add('hidden');
            if (tolTitle3) tolTitle3.innerHTML = 'Gear 3';
            if (tolCol3) tolCol3.classList.remove('hidden');
            if (tolCol4) tolCol4.classList.add('hidden');
            if (calcTitle3) calcTitle3.innerHTML = 'Gear 3';
            if (calcCol3) calcCol3.classList.remove('hidden');
            if (calcCol4) calcCol4.classList.add('hidden');
            if (basicCalcTitle3) basicCalcTitle3.innerHTML = 'Gear 3';
            if (basicCalcCol3) basicCalcCol3.classList.remove('hidden');
            if (basicCalcCol4) basicCalcCol4.classList.add('hidden');
            if (tolCalcTitle3) tolCalcTitle3.innerHTML = 'Gear 3';
            if (tolCalcCol3) tolCalcCol3.classList.remove('hidden');
            if (tolCalcCol4) tolCalcCol4.classList.add('hidden');
            if (dffDebugTitle3) dffDebugTitle3.innerHTML = 'Gear 3';
            if (dffDebugCol3) dffDebugCol3.classList.remove('hidden');
            if (dffDebugCol4) dffDebugCol4.classList.add('hidden');
            if (graphicsTitle3) graphicsTitle3.innerHTML = 'Gear 3';
            if (graphicsCol3) graphicsCol3.classList.remove('hidden');
            if (graphicsCol4) graphicsCol4.classList.add('hidden');
            if (graphics3dTitle3) graphics3dTitle3.innerHTML = 'Gear 3';
            if (graphics3dCol3) graphics3dCol3.classList.remove('hidden');
            if (graphics3dCol4) graphics3dCol4.classList.add('hidden');

            if (graphicsToolTitle3) graphicsToolTitle3.innerHTML = 'Gear 3 Tool';
            if (graphicsToolCol3) graphicsToolCol3.classList.remove('hidden');
            if (graphicsToolCol4) graphicsToolCol4.classList.add('hidden');

            if (graphicsInmeshTitle3) graphicsInmeshTitle3.innerHTML = 'Gear 3 Mesh';
            if (graphicsInmeshCol3) graphicsInmeshCol3.classList.remove('hidden');
            if (graphicsInmeshCol4) graphicsInmeshCol4.classList.add('hidden');
            if (modTitle3) modTitle3.innerHTML = 'Gear 3';
            if (modCol3) modCol3.classList.remove('hidden');
            if (modCol4) modCol4.classList.add('hidden');
            if (modHelixTitle3) modHelixTitle3.innerHTML = 'Gear 3';
            if (modHelixCol3) modHelixCol3.classList.remove('hidden');
            if (modHelixCol4) modHelixCol4.classList.add('hidden');
            if (mfgProfTitle3) mfgProfTitle3.innerHTML = 'Gear 3';
            if (mfgProfCol3) mfgProfCol3.classList.remove('hidden');
            if (mfgProfCol4) mfgProfCol4.classList.add('hidden');
            if (mfgHelixTitle3) mfgHelixTitle3.innerHTML = 'Gear 3';
            if (mfgHelixCol3) mfgHelixCol3.classList.remove('hidden');
            if (mfgHelixCol4) mfgHelixCol4.classList.add('hidden');
            setModMeshOptions([
                { val: 1, label: 'Mesh 1-2 (Input–Idler)' },
                { val: 2, label: 'Mesh 2-3 (Idler–Output)' }
            ]);

            if (awTolGroup1) {
                awTolTitle1.innerHTML = 'Mesh 1-2';
                awTolGroup1.classList.remove('hidden');
            }
            if (awTolGroup2) {
                awTolTitle2.innerHTML = 'Mesh 2-3';
                awTolGroup2.classList.remove('hidden');
                const awTol2Input = document.getElementById('aw-tol-2');
                if (awTol2Input) awTol2Input.disabled = false;
            }
            if (awTolGroup3) awTolGroup3.classList.add('hidden');

            const drawerMesh2_3 = document.getElementById('rating-drawer-mesh-2');
            const drawerMesh3_3 = document.getElementById('rating-drawer-mesh-3');
            const summaryMesh2_3 = document.getElementById('summary-mesh-2');
            if (drawerMesh2_3) drawerMesh2_3.classList.remove('hidden');
            if (summaryMesh2_3) summaryMesh2_3.textContent = 'Intermediate ISO Factors: Mesh 2-3';
            if (drawerMesh3_3) drawerMesh3_3.classList.add('hidden');

            if (z3) z3.removeAttribute('min');
        } else if (config === '4-train') {
            cdLabel1.innerHTML = `Working Center Distance, Gear 1-2 (a<sub>w,12</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            if (cdLabel2) cdLabel2.innerHTML = `Working Center Distance, Gear 2-3 (a<sub>w,23</sub>, <span data-unit="length">${Units.htmlLabel('length')}</span>)`;
            cgGroup2.classList.remove('hidden');
            cgGroup3.classList.remove('hidden');
            if (numPlanetsGroup) numPlanetsGroup.classList.add('hidden');
            if (aw2Input) aw2Input.disabled = false;
            if (aw3Input) aw3Input.disabled = false;

            gearTitle3.innerHTML = 'Gear 3';
            gearCol3.classList.remove('hidden');
            gearCol4.classList.remove('hidden');
            if (mountingTitle3) mountingTitle3.innerHTML = 'Gear 3';
            if (mountingCol3) mountingCol3.classList.remove('hidden');
            if (mountingCol4) mountingCol4.classList.remove('hidden');
            profTitle3.innerHTML = 'Gear 3';
            profCol3.classList.remove('hidden');
            profCol4.classList.remove('hidden');
            ratingTitle3.innerHTML = 'Gear 3';
            ratingCol3.classList.remove('hidden');
            ratingCol4.classList.remove('hidden');
            const refGearLabel3_4train = document.getElementById('ref-gear-label-3');
            if (refGearLabel3_4train) refGearLabel3_4train.textContent = 'Gear 3';
            if (operatingCol3) operatingCol3.classList.remove('hidden');
            if (operatingCol4) operatingCol4.classList.remove('hidden');
            if (tolTitle3) tolTitle3.innerHTML = 'Gear 3';
            if (tolCol3) tolCol3.classList.remove('hidden');
            if (tolCol4) tolCol4.classList.remove('hidden');
            if (calcTitle3) calcTitle3.innerHTML = 'Gear 3';
            if (calcCol3) calcCol3.classList.remove('hidden');
            if (calcCol4) calcCol4.classList.remove('hidden');
            if (basicCalcTitle3) basicCalcTitle3.innerHTML = 'Gear 3';
            if (basicCalcCol3) basicCalcCol3.classList.remove('hidden');
            if (basicCalcCol4) basicCalcCol4.classList.remove('hidden');
            if (tolCalcTitle3) tolCalcTitle3.innerHTML = 'Gear 3';
            if (tolCalcCol3) tolCalcCol3.classList.remove('hidden');
            if (tolCalcCol4) tolCalcCol4.classList.remove('hidden');
            if (dffDebugTitle3) dffDebugTitle3.innerHTML = 'Gear 3';
            if (dffDebugCol3) dffDebugCol3.classList.remove('hidden');
            if (dffDebugCol4) dffDebugCol4.classList.remove('hidden');
            if (graphicsTitle3) graphicsTitle3.innerHTML = 'Gear 3';
            if (graphicsCol3) graphicsCol3.classList.remove('hidden');
            if (graphicsCol4) graphicsCol4.classList.remove('hidden');
            if (graphics3dTitle3) graphics3dTitle3.innerHTML = 'Gear 3';
            if (graphics3dCol3) graphics3dCol3.classList.remove('hidden');
            if (graphics3dCol4) graphics3dCol4.classList.remove('hidden');

            if (graphicsToolTitle3) graphicsToolTitle3.innerHTML = 'Gear 3 Tool';
            if (graphicsToolCol3) graphicsToolCol3.classList.remove('hidden');
            if (graphicsToolCol4) graphicsToolCol4.classList.remove('hidden');

            if (graphicsInmeshTitle3) graphicsInmeshTitle3.innerHTML = 'Gear 3 Mesh';
            if (graphicsInmeshCol3) graphicsInmeshCol3.classList.remove('hidden');
            if (graphicsInmeshCol4) graphicsInmeshCol4.classList.remove('hidden');
            if (modTitle3) modTitle3.innerHTML = 'Gear 3';
            if (modCol3) modCol3.classList.remove('hidden');
            if (modCol4) modCol4.classList.remove('hidden');
            if (modHelixTitle3) modHelixTitle3.innerHTML = 'Gear 3';
            if (modHelixCol3) modHelixCol3.classList.remove('hidden');
            if (modHelixCol4) modHelixCol4.classList.remove('hidden');
            if (mfgProfTitle3) mfgProfTitle3.innerHTML = 'Gear 3';
            if (mfgProfCol3) mfgProfCol3.classList.remove('hidden');
            if (mfgProfCol4) mfgProfCol4.classList.remove('hidden');
            if (mfgHelixTitle3) mfgHelixTitle3.innerHTML = 'Gear 3';
            if (mfgHelixCol3) mfgHelixCol3.classList.remove('hidden');
            if (mfgHelixCol4) mfgHelixCol4.classList.remove('hidden');
            setModMeshOptions([
                { val: 1, label: 'Mesh 1-2 (Input–Idler 1)' },
                { val: 2, label: 'Mesh 2-3 (Idler 1–Idler 2)' },
                { val: 3, label: 'Mesh 3-4 (Idler 2–Output)' }
            ]);

            if (awTolGroup1) {
                awTolTitle1.innerHTML = 'Mesh 1-2';
                awTolGroup1.classList.remove('hidden');
            }
            if (awTolGroup2) {
                awTolTitle2.innerHTML = 'Mesh 2-3';
                awTolGroup2.classList.remove('hidden');
                const awTol2Input = document.getElementById('aw-tol-2');
                if (awTol2Input) awTol2Input.disabled = false;
            }
            if (awTolGroup3) awTolGroup3.classList.remove('hidden');

            const drawerMesh2_4 = document.getElementById('rating-drawer-mesh-2');
            const drawerMesh3_4 = document.getElementById('rating-drawer-mesh-3');
            const summaryMesh2_4 = document.getElementById('summary-mesh-2');
            if (drawerMesh2_4) drawerMesh2_4.classList.remove('hidden');
            if (summaryMesh2_4) summaryMesh2_4.textContent = 'Intermediate ISO Factors: Mesh 2-3';
            if (drawerMesh3_4) drawerMesh3_4.classList.remove('hidden');

            if (z4) z4.removeAttribute('min');
        }
    });

    // Initial trigger to sync UI with default configuration
    gearConfig.dispatchEvent(new Event('change'));

    // Manufacturing Process Logic (Cutter Teeth & Cutter Profile Shift x0)
    for (let i = 1; i <= 4; i++) {
        const toolSelect = document.getElementById('tool-type-' + i);
        const cutterInput = document.getElementById('cutter-teeth-' + i);
        const cutterX0Input = document.getElementById('cutter-x0-' + i);
        const alphaP0Input = document.getElementById('alpha-p0-' + i);
        const zInput = document.getElementById('z' + i);

        if (toolSelect && cutterInput && alphaP0Input) {
            const updateCutter = () => {
                const cutterGroup = cutterInput.closest('.input-group');
                const cutterX0Group = cutterX0Input ? cutterX0Input.closest('.input-group') : null;
                const alphaGroup = alphaP0Input.closest('.input-group');
                if (toolSelect.value === 'hob') {
                    if (cutterGroup) cutterGroup.classList.add('hidden');
                    if (cutterX0Group) cutterX0Group.classList.add('hidden');
                    if (alphaGroup) alphaGroup.classList.remove('hidden');
                } else {
                    if (cutterGroup) cutterGroup.classList.remove('hidden');
                    if (cutterX0Group) cutterX0Group.classList.remove('hidden');
                    if (alphaGroup) alphaGroup.classList.add('hidden');
                }
            };

            toolSelect.addEventListener('change', updateCutter);

            if (cutterX0Input) {
                cutterX0Input.addEventListener('input', () => {
                    cutterX0Input.dataset.userModified = 'true';
                });
                cutterX0Input.addEventListener('change', () => {
                    if (cutterX0Input.value.trim() === '') {
                        cutterX0Input.dataset.userModified = 'false';
                    } else if (cutterX0Input.dataset.recValue !== undefined) {
                        const cur = parseFloat(cutterX0Input.value);
                        const rec = parseFloat(cutterX0Input.dataset.recValue);
                        if (!isNaN(cur) && (isNaN(rec) || Math.abs(cur - rec) > 1e-6)) {
                            cutterX0Input.dataset.userModified = 'true';
                        }
                    } else {
                        cutterX0Input.dataset.userModified = 'true';
                    }
                });
            }

            if (zInput) {
                const updateToolTypeOptions = () => {
                    const isInternal = parseFloat(zInput.value) < 0;
                    const hobOption = Array.from(toolSelect.options).find(opt => opt.value === 'hob');
                    if (hobOption) {
                        if (isInternal) {
                            hobOption.disabled = true;
                            if (toolSelect.value === 'hob') {
                                toolSelect.value = 'shaper';
                                updateCutter();
                            }
                        } else {
                            hobOption.disabled = false;
                        }
                    }
                };
                // Internal gears: shaper cutter must have strictly fewer teeth than the ring.
                const validateCutterTeeth = () => {
                    const zVal = parseFloat(zInput.value);
                    const z0Val = parseFloat(cutterInput.value);
                    const isInternal = zVal < 0;
                    if (isInternal) cutterInput.max = String(Math.abs(zVal) - 1);
                    else cutterInput.removeAttribute('max');
                    const invalid = isInternal && toolSelect.value === 'shaper' && z0Val >= Math.abs(zVal);
                    const msg = invalid ? `Cutter teeth must be fewer than the internal gear's tooth count (${Math.abs(zVal)}).` : '';
                    cutterInput.setCustomValidity(msg);
                    cutterInput.style.borderColor = invalid ? '#dc3545' : '';
                    cutterInput.style.outline = invalid ? '1px solid #dc3545' : '';
                    if (invalid) cutterInput.dataset.cutterWarning = msg; else delete cutterInput.dataset.cutterWarning;
                };
                zInput.addEventListener('input', updateToolTypeOptions);
                zInput.addEventListener('change', updateToolTypeOptions);
                zInput.addEventListener('input', validateCutterTeeth);
                zInput.addEventListener('change', validateCutterTeeth);
                cutterInput.addEventListener('input', validateCutterTeeth);
                cutterInput.addEventListener('change', validateCutterTeeth);
                toolSelect.addEventListener('change', validateCutterTeeth);
                validateCutterTeeth();

                // Trigger once on initialization
                updateToolTypeOptions();
            }

            // Sync on init
            updateCutter();
        }
    }

    // Reference Profile Autofill Logic (ISO 53 & Full Fillet)
    const REFERENCE_PROFILES = {
        'manual': { label: 'Manual Input', values: null },
        'iso-53a': { label: 'ISO 53 Profile A', requiredAlphaN: 20, values: { alphaP0: 20, dedendum: 1.25, rootRadius: 0.38, addendum: 1.00 } },
        'iso-53b': { label: 'ISO 53 Profile B', requiredAlphaN: 20, values: { alphaP0: 20, dedendum: 1.25, rootRadius: 0.30, addendum: 1.00 } },
        'iso-53c': { label: 'ISO 53 Profile C', requiredAlphaN: 20, values: { alphaP0: 20, dedendum: 1.25, rootRadius: 0.25, addendum: 1.00 } },
        'iso-53d': { label: 'ISO 53 Profile D', requiredAlphaN: 20, values: { alphaP0: 20, dedendum: 1.40, rootRadius: 0.39, addendum: 1.00 } },
        'ff-14.5': { label: 'FF14.5', requiredAlphaN: 14.5, values: { alphaP0: 14.5, dedendum: 1.335, rootRadius: 0.568, addendum: 1.000 } },
        'ff-20.0': { label: 'FF20.0', requiredAlphaN: 20, values: { alphaP0: 20, dedendum: 1.335, rootRadius: 0.427, addendum: 1.000 } },
        'agma-stub': { label: 'AGMA Stub', requiredAlphaN: 20, values: { alphaP0: 20, dedendum: 1.00, rootRadius: 0.20, addendum: 0.80 } },
        'ff-22.5': { label: 'FF22.5', requiredAlphaN: 22.5, values: { alphaP0: 22.5, dedendum: 1.335, rootRadius: 0.347, addendum: 1.000 } },
        'ff-25.0': { label: 'FF25.0', requiredAlphaN: 25, values: { alphaP0: 25, dedendum: 1.335, rootRadius: 0.255, addendum: 1.000 } },
    };

    const pressureAngleInput = document.getElementById('pressure-angle');
    const refProfileSelects = [];
    const alphaP0Inputs = [];

    const syncDefaultAlphaP0 = () => {
        if (!pressureAngleInput) return;
        const alphaNVal = pressureAngleInput.value;
        alphaP0Inputs.forEach(alphaP0Input => {
            if (alphaP0Input.dataset.userModified !== 'true') {
                alphaP0Input.value = alphaNVal;
            }
        });
    };

    const updateReferenceProfileAvailability = () => {
        const alphaN = pressureAngleInput ? parseFloat(pressureAngleInput.value) : NaN;
        refProfileSelects.forEach(refProfileSelect => {
            Array.from(refProfileSelect.options).forEach(opt => {
                const entry = REFERENCE_PROFILES[opt.value];
                if (entry && entry.requiredAlphaN !== undefined) {
                    const allowed = !isNaN(alphaN) && Math.abs(alphaN - entry.requiredAlphaN) < 1e-6;
                    opt.disabled = !allowed;
                }
            });
            const selectedEntry = REFERENCE_PROFILES[refProfileSelect.value];
            if (selectedEntry && selectedEntry.requiredAlphaN !== undefined) {
                const allowed = !isNaN(alphaN) && Math.abs(alphaN - selectedEntry.requiredAlphaN) < 1e-6;
                if (!allowed) {
                    refProfileSelect.value = 'manual';
                }
            }
        });
    };

    for (let i = 1; i <= 4; i++) {
        const refProfileSelect = document.getElementById('reference-profile-' + i);
        const alphaP0Input = document.getElementById('alpha-p0-' + i);
        const dedendumInput = document.getElementById('dedendum-coeff-' + i);
        const rootRadiusInput = document.getElementById('root-radius-coeff-' + i);
        const addendumInput = document.getElementById('addendum-coeff-' + i);

        if (!refProfileSelect || !dedendumInput || !rootRadiusInput || !addendumInput) continue;

        refProfileSelects.push(refProfileSelect);
        if (alphaP0Input) {
            alphaP0Inputs.push(alphaP0Input);
            alphaP0Input.addEventListener('input', () => {
                alphaP0Input.dataset.userModified = 'true';
            });
            alphaP0Input.addEventListener('change', () => {
                if (!pressureAngleInput) return;
                const p0Val = parseFloat(alphaP0Input.value);
                const nVal = parseFloat(pressureAngleInput.value);
                if (!isNaN(p0Val) && (isNaN(nVal) || Math.abs(p0Val - nVal) > 1e-6)) {
                    alphaP0Input.dataset.userModified = 'true';
                }
            });
        }

        // Populate options from REFERENCE_PROFILES so all 4 gears always stay in sync
        const currentVal = refProfileSelect.value;
        refProfileSelect.innerHTML = '';
        for (const [key, entry] of Object.entries(REFERENCE_PROFILES)) {
            const opt = document.createElement('option');
            opt.value = key;
            opt.textContent = entry.label;
            refProfileSelect.appendChild(opt);
        }
        if (currentVal in REFERENCE_PROFILES) {
            refProfileSelect.value = currentVal;
        }

        const applyProfile = () => {
            const profile = REFERENCE_PROFILES[refProfileSelect.value]?.values;
            dedendumInput.readOnly = false;
            rootRadiusInput.readOnly = false;
            addendumInput.readOnly = false;
            if (profile) {
                if (alphaP0Input && profile.alphaP0 !== undefined) {
                    alphaP0Input.value = profile.alphaP0;
                    alphaP0Input.dataset.userModified = 'false';
                }
                dedendumInput.value = profile.dedendum;
                rootRadiusInput.value = profile.rootRadius;
                addendumInput.value = profile.addendum;
            }
        };

        const switchToManualIfEdited = (e) => {
            if (refProfileSelect.value === 'manual') return;
            const profile = REFERENCE_PROFILES[refProfileSelect.value]?.values;
            if (!profile) return;
            if (alphaP0Input) {
                const alphaP0Val = parseFloat(alphaP0Input.value);
                if (profile.alphaP0 !== undefined) {
                    if (isNaN(alphaP0Val) || Math.abs(alphaP0Val - profile.alphaP0) > 1e-6) {
                        refProfileSelect.value = 'manual';
                        return;
                    }
                } else if (e && e.target === alphaP0Input) {
                    refProfileSelect.value = 'manual';
                    return;
                }
            }
            const dVal = parseFloat(dedendumInput.value);
            const rVal = parseFloat(rootRadiusInput.value);
            const aVal = parseFloat(addendumInput.value);
            if (Math.abs(dVal - profile.dedendum) > 1e-6 ||
                Math.abs(rVal - profile.rootRadius) > 1e-6 ||
                Math.abs(aVal - profile.addendum) > 1e-6 ||
                isNaN(dVal) || isNaN(rVal) || isNaN(aVal)) {
                refProfileSelect.value = 'manual';
            }
        };

        refProfileSelect.addEventListener('change', applyProfile);
        [alphaP0Input, dedendumInput, rootRadiusInput, addendumInput].filter(Boolean).forEach(inp => {
            inp.addEventListener('input', switchToManualIfEdited);
            inp.addEventListener('change', switchToManualIfEdited);
        });
        // Apply on page load
        applyProfile();
    }

    const onPressureAngleChange = () => {
        updateReferenceProfileAvailability();
        syncDefaultAlphaP0();
    };

    if (pressureAngleInput) {
        pressureAngleInput.addEventListener('input', onPressureAngleChange);
        pressureAngleInput.addEventListener('change', onPressureAngleChange);
    }
    onPressureAngleChange();

    // Dynamic Profile Tab Derived Values (Max Root Radius Coeff & Recommended Cutter Profile Shift x0)
    const formatRecX0 = (val) => {
        const rounded2 = Math.round(val * 100) / 100;
        return Math.abs(val - rounded2) > 1e-4 ? val.toFixed(4) : val.toFixed(2);
    };

    function updateProfileTabDerivedValues() {
        if (typeof equivalentGearAlphaN0 !== 'function' ||
            typeof calculateGeneratingProfileShift !== 'function' ||
            typeof calculateRootDiameter !== 'function' ||
            typeof calculateTipDiameter !== 'function') {
            return;
        }

        const config = gearConfig ? gearConfig.value : 'pair';
        const mn = Units.readInputMetric('module', 'pitch');
        const alphaN = parseFloat(document.getElementById('pressure-angle')?.value);
        const beta = parseFloat(document.getElementById('helix-angle')?.value) || 0;
        const gearZs = [1, 2, 3, 4].map(i => parseFloat(document.getElementById('z' + i)?.value));
        const x1Val = parseFloat(document.getElementById('x1')?.value);
        const aw1Val = Units.readInputMetric('aw1', 'length');
        const aw2Val = (config === 'planetary') ? aw1Val : Units.readInputMetric('aw2', 'length');
        const aw3Val = Units.readInputMetric('aw3', 'length');

        const canBase = !isNaN(mn) && mn > 0 && !isNaN(alphaN) && alphaN > 0;
        let alphaT = NaN;
        if (canBase) {
            const alphaNRad = alphaN * Math.PI / 180;
            const betaRad = beta * Math.PI / 180;
            alphaT = Math.atan(Math.tan(alphaNRad) / Math.cos(betaRad)) * 180 / Math.PI;
        }

        // Solve nominal profile shifts x1..x4
        const xNomArr = [x1Val, NaN, NaN, NaN];
        if (canBase && !isNaN(x1Val) && !isNaN(gearZs[0]) && !isNaN(gearZs[1]) && !isNaN(aw1Val) && aw1Val > 0) {
            const awRes1 = calculateWorkingTransversePressureAngle(gearZs[0], gearZs[1], mn, alphaT, aw1Val, beta);
            if (awRes1.success) {
                const x2Res = calculateProfileShiftCoefficient2(gearZs[0], gearZs[1], awRes1.value, alphaT, alphaN, x1Val);
                if (x2Res.success) xNomArr[1] = x2Res.value;
            }
        }
        if ((config === '3-train' || config === '4-train' || config === 'planetary') &&
            canBase && !isNaN(xNomArr[1]) && !isNaN(gearZs[1]) && !isNaN(gearZs[2]) && !isNaN(aw2Val) && aw2Val > 0) {
            const awRes2 = calculateWorkingTransversePressureAngle(gearZs[1], gearZs[2], mn, alphaT, aw2Val, beta);
            if (awRes2.success) {
                const x3Res = calculateProfileShiftCoefficient2(gearZs[1], gearZs[2], awRes2.value, alphaT, alphaN, xNomArr[1]);
                if (x3Res.success) xNomArr[2] = x3Res.value;
            }
        }
        if (config === '4-train' &&
            canBase && !isNaN(xNomArr[2]) && !isNaN(gearZs[2]) && !isNaN(gearZs[3]) && !isNaN(aw3Val) && aw3Val > 0) {
            const awRes3 = calculateWorkingTransversePressureAngle(gearZs[2], gearZs[3], mn, alphaT, aw3Val, beta);
            if (awRes3.success) {
                const x4Res = calculateProfileShiftCoefficient2(gearZs[2], gearZs[3], awRes3.value, alphaT, alphaN, xNomArr[2]);
                if (x4Res.success) xNomArr[3] = x4Res.value;
            }
        }

        const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);
        const tanAlphaN = canBase ? Math.tan(alphaN * Math.PI / 180) : NaN;

        for (let i = 1; i <= 4; i++) {
            const maxRootEl = document.getElementById('max-root-radius-coeff-' + i);
            const recX0El = document.getElementById('rec-cutter-x0-' + i);
            const cutterX0El = document.getElementById('cutter-x0-' + i);
            const toolTypeEl = document.getElementById('tool-type-' + i);
            const alphaP0El = document.getElementById('alpha-p0-' + i);
            const cutterTeethEl = document.getElementById('cutter-teeth-' + i);
            const hfPCoeffEl = document.getElementById('dedendum-coeff-' + i);
            const rhoFpCoeffEl = document.getElementById('root-radius-coeff-' + i);
            const haPCoeffEl = document.getElementById('addendum-coeff-' + i);

            const zVal = gearZs[i - 1];
            const xNom = xNomArr[i - 1];
            const toolType = toolTypeEl ? toolTypeEl.value : 'hob';
            const z0 = (toolType === 'hob') ? 1e6 : parseFloat(cutterTeethEl?.value);
            const alphaP0 = parseFloat(alphaP0El?.value) || alphaN || 20;
            const hfPCoeff = parseFloat(hfPCoeffEl?.value);
            const haPCoeff = parseFloat(haPCoeffEl?.value);
            const rhoFpCoeff = parseFloat(rhoFpCoeffEl?.value) || 0;

            if (!canBase || isNaN(zVal) || zVal === 0 || isNaN(xNom) || isNaN(z0) || z0 <= 0 ||
                isNaN(hfPCoeff) || isNaN(haPCoeff) || (zVal < 0 && z0 >= Math.abs(zVal))) {
                if (maxRootEl) maxRootEl.textContent = '--';
                if (recX0El) recX0El.textContent = '--';
                continue;
            }

            const snUpper = Units.readInputMetric('sn-tol-upper-' + i, 'length') || 0;
            const tipAltVal = Units.readInputMetric('tip-alteration-' + i, 'length') || 0;
            const kCoeff = tipAltVal / mn;

            const xEMaxRes = calculateGeneratingProfileShift(xNom, snUpper, mn, alphaN);
            if (!xEMaxRes.success) {
                if (maxRootEl) maxRootEl.textContent = '--';
                if (recX0El) recX0El.textContent = '--';
                continue;
            }

            const d = (Math.abs(zVal) * mn) / cosBeta;
            const dbRes = calculateBaseDiameter(d, alphaT);
            const dfRes = calculateRootDiameter(d, zVal, hfPCoeff, xEMaxRes.value, mn);
            const daRes = calculateTipDiameter(d, zVal, haPCoeff, xNom, kCoeff, mn);

            if (!dbRes.success || !dfRes.success || !daRes.success) {
                if (maxRootEl) maxRootEl.textContent = '--';
                if (recX0El) recX0El.textContent = '--';
                continue;
            }

            const snMax = mn * (Math.PI / 2 + 2 * xEMaxRes.value * tanAlphaN);
            const userX0 = (toolType === 'shaper' && cutterX0El && cutterX0El.dataset.userModified === 'true' &&
                cutterX0El.value.trim() !== '' && !isNaN(parseFloat(cutterX0El.value)))
                ? parseFloat(cutterX0El.value)
                : null;

            const eqRes = equivalentGearAlphaN0(
                zVal, mn, alphaN, beta, d, dbRes.value,
                snMax, dfRes.value, daRes.value,
                alphaP0, haPCoeff, hfPCoeff, rhoFpCoeff, z0, toolType, userX0
            );

            const maxRho = eqRes.success ? eqRes.value.rhoaP_coeff_max : eqRes.rhoaP_coeff_max;
            if (maxRootEl) {
                maxRootEl.textContent = (maxRho !== undefined && isFinite(maxRho)) ? maxRho.toFixed(4) : '--';
            }

            if (toolType === 'shaper') {
                const recX0 = eqRes.success ? eqRes.value.recommended_shaper_x0 : eqRes.recommended_shaper_x0;
                if (recX0 !== undefined && isFinite(recX0)) {
                    const recStr = formatRecX0(recX0);
                    if (recX0El) recX0El.textContent = recStr;
                    if (cutterX0El) {
                        cutterX0El.dataset.recValue = recStr;
                        if (cutterX0El.dataset.userModified !== 'true') {
                            cutterX0El.value = recStr;
                        }
                    }
                } else if (recX0El) {
                    recX0El.textContent = '--';
                }
            } else if (recX0El) {
                recX0El.textContent = '--';
            }
        }
    }

    // Direct Profile Shift Input vs. Center Distance Mode (Gears 2, 3, 4)
    function updateProfileShiftInputModes() {
        const config = gearConfig ? gearConfig.value : 'pair';
        const specs = [
            { g: 2, awId: 'aw1', allowInPlanetary: true },
            { g: 3, awId: 'aw2', allowInPlanetary: false },
            { g: 4, awId: 'aw3', allowInPlanetary: false },
        ];
        specs.forEach(({ g, awId, allowInPlanetary }) => {
            const cb = document.getElementById(`x${g}-input-mode`);
            const toggleWrap = document.getElementById(`x${g}-input-toggle-wrap`);
            const xInput = document.getElementById(`x${g}`);
            const xOutWrap = document.getElementById(`x${g}-out-wrap`);
            const xOut = document.getElementById(`x${g}-out`);
            const awEl = document.getElementById(awId);
            if (!cb || !xInput || !xOutWrap) return;

            if (config === 'planetary' && !allowInPlanetary) {
                if (toggleWrap) toggleWrap.classList.add('hidden');
                if (cb.checked) cb.checked = false;
            } else if (toggleWrap) {
                toggleWrap.classList.remove('hidden');
            }

            const direct = cb.checked;
            if (direct) {
                // Pre-fill direct input from current calculated output if empty
                if (xInput.value.trim() === '' && xOut) {
                    const parsed = parseFloat(xOut.textContent);
                    if (!isNaN(parsed)) xInput.value = parsed.toFixed(4);
                }
                xInput.classList.remove('hidden');
                xOutWrap.classList.add('hidden');
                if (awEl) {
                    awEl.readOnly = true;
                    awEl.style.backgroundColor = '#f1f5f9';
                }
            } else {
                xInput.classList.add('hidden');
                xOutWrap.classList.remove('hidden');
                if (awEl) {
                    awEl.readOnly = false;
                    awEl.style.backgroundColor = '';
                }
            }
        });
    }

    function syncCenterDistancesFromProfileShifts() {
        if (typeof calculateTightMeshCenterDistance !== 'function') return;
        const config = gearConfig ? gearConfig.value : 'pair';
        const mn = Units.readInputMetric('module', 'pitch');
        const alphaN = parseFloat(document.getElementById('pressure-angle')?.value);
        const beta = parseFloat(document.getElementById('helix-angle')?.value) || 0;
        const gearZs = [1, 2, 3, 4].map(i => parseFloat(document.getElementById('z' + i)?.value));
        const x1Val = parseFloat(document.getElementById('x1')?.value);

        const canBase = !isNaN(mn) && mn > 0 && !isNaN(alphaN) && alphaN > 0;
        const alphaT = canBase
            ? Math.atan(Math.tan(alphaN * Math.PI / 180) / Math.cos(beta * Math.PI / 180)) * 180 / Math.PI
            : NaN;

        const xArr = [x1Val, NaN, NaN, NaN];
        const meshes = [
            { active: true, a: 1, b: 2, awId: 'aw1' },
            { active: (config === '3-train' || config === '4-train' || config === 'planetary'), a: 2, b: 3, awId: 'aw2' },
            { active: (config === '4-train'), a: 3, b: 4, awId: 'aw3' },
        ];

        meshes.forEach(({ active, a, b, awId }) => {
            if (!active) return;
            const cb = document.getElementById(`x${b}-input-mode`);
            const xBEl = document.getElementById(`x${b}`);
            const awEl = document.getElementById(awId);
            const zA = gearZs[a - 1], zB = gearZs[b - 1];
            const xA = xArr[a - 1];

            if (cb && cb.checked && xBEl) {
                const xB = parseFloat(xBEl.value);
                xArr[b - 1] = xB;
                if (awEl) {
                    if (canBase && !isNaN(zA) && !isNaN(zB) && !isNaN(xA) && !isNaN(xB)) {
                        const res = calculateTightMeshCenterDistance(zA, zB, mn, alphaN, alphaT, beta, xA, xB);
                        if (res.success && isFinite(res.value)) {
                            Units.setInputMetric(awEl, res.value, 'length');
                        } else {
                            awEl.value = '';
                            Units.clearInputCache(awEl);
                        }
                    }
                }
            } else if (awEl) {
                const awVal = (config === 'planetary' && awId === 'aw2')
                    ? Units.readInputMetric('aw1', 'length')
                    : Units.readInputMetric(awId, 'length');
                if (canBase && !isNaN(zA) && !isNaN(zB) && !isNaN(xA) && !isNaN(awVal) && awVal > 0) {
                    const awRes = calculateWorkingTransversePressureAngle(zA, zB, mn, alphaT, awVal, beta);
                    if (awRes.success) {
                        const xBRes = calculateProfileShiftCoefficient2(zA, zB, awRes.value, alphaT, alphaN, xA);
                        if (xBRes.success) xArr[b - 1] = xBRes.value;
                    }
                }
            }
        });

        // In planetary mode, keep aw2 synced with aw1
        if (config === 'planetary') {
            const aw1El = document.getElementById('aw1');
            const aw2El = document.getElementById('aw2');
            if (aw1El && aw2El) {
                aw2El.value = aw1El.value;
                aw2El.dataset.metricVal = aw1El.dataset.metricVal || '';
                aw2El.dataset.displayStr = aw1El.dataset.displayStr || '';
            }
        }
    }

    ['x2-input-mode', 'x3-input-mode', 'x4-input-mode'].forEach(id => {
        const cb = document.getElementById(id);
        if (!cb) return;
        cb.addEventListener('change', () => {
            updateProfileShiftInputModes();
            syncCenterDistancesFromProfileShifts();
            updateProfileTabDerivedValues();
        });
    });
    if (gearConfig) {
        gearConfig.addEventListener('change', () => {
            updateProfileShiftInputModes();
            syncCenterDistancesFromProfileShifts();
        });
    }
    ['module', 'pressure-angle', 'helix-angle', 'z1', 'z2', 'z3', 'z4', 'x1', 'x2', 'x3', 'x4', 'aw1', 'aw2', 'aw3'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', syncCenterDistancesFromProfileShifts);
        el.addEventListener('change', syncCenterDistancesFromProfileShifts);
    });
    updateProfileShiftInputModes();

    const profileDerivedTriggerIds = [
        'gear-config', 'module', 'pressure-angle', 'helix-angle', 'aw1', 'aw2', 'aw3',
        'z1', 'z2', 'z3', 'z4', 'x1', 'x2', 'x3', 'x4',
        'tool-type-1', 'alpha-p0-1', 'cutter-teeth-1', 'cutter-x0-1', 'reference-profile-1', 'dedendum-coeff-1', 'root-radius-coeff-1', 'addendum-coeff-1', 'tip-alteration-1', 'sn-tol-upper-1',
        'tool-type-2', 'alpha-p0-2', 'cutter-teeth-2', 'cutter-x0-2', 'reference-profile-2', 'dedendum-coeff-2', 'root-radius-coeff-2', 'addendum-coeff-2', 'tip-alteration-2', 'sn-tol-upper-2',
        'tool-type-3', 'alpha-p0-3', 'cutter-teeth-3', 'cutter-x0-3', 'reference-profile-3', 'dedendum-coeff-3', 'root-radius-coeff-3', 'addendum-coeff-3', 'tip-alteration-3', 'sn-tol-upper-3',
        'tool-type-4', 'alpha-p0-4', 'cutter-teeth-4', 'cutter-x0-4', 'reference-profile-4', 'dedendum-coeff-4', 'root-radius-coeff-4', 'addendum-coeff-4', 'tip-alteration-4', 'sn-tol-upper-4',
    ];
    profileDerivedTriggerIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', updateProfileTabDerivedValues);
        el.addEventListener('change', updateProfileTabDerivedValues);
    });
    updateProfileTabDerivedValues();

    // ISO 6336-5 Material Configuration and Logic
    const ISO_MATERIALS = [
        { key: 'Eh', label: 'Eh - Case hardened wrought steels', defaultHardness: 730 },
        { key: 'V_alloy', label: 'V (alloy) - Through hardened wrought alloy steels', defaultHardness: 300 },
        { key: 'V_carbon', label: 'V (carbon) - Through hardened wrought carbon steels', defaultHardness: 175 },
        { key: 'St_wrought', label: 'St - Wrought normalized low carbon steels', defaultHardness: 160 },
        { key: 'St_cast', label: 'St (cast) - Cast normalized low carbon steels', defaultHardness: 175 },
        { key: 'V_cast_alloy', label: 'V (cast alloy) - Through hardened cast alloy steels', defaultHardness: 280 },
        { key: 'V_cast_carbon', label: 'V (cast carbon) - Through hardened cast carbon steels', defaultHardness: 170 },
        { key: 'IF', label: 'IF - Flame- or induction-hardened wrought/cast steels', defaultHardness: 550 },
        { key: 'NT_nitr', label: 'NT (nitr.) - Nitrided wrought nitriding steels', defaultHardness: 775 },
        { key: 'NV_nitr', label: 'NV (nitr.) - Through hardening steels, nitrided', defaultHardness: 550 },
        { key: 'NV_nitrocar', label: 'NV (nitrocar.) - Wrought steels nitrocarburized', defaultHardness: 475 },
        { key: 'GGG', label: 'GGG - Nodular cast iron', defaultHardness: 240 },
        { key: 'GTS_perl', label: 'GTS (perl.) - Black malleable cast iron (perlitic)', defaultHardness: 190 },
        { key: 'GG', label: 'GG - Grey cast iron', defaultHardness: 200 }
    ];

    function getQualityOptionsForMaterial(matKey) {
        if (matKey === 'Eh') {
            return [
                { value: 'ML', label: 'ML' },
                { value: 'MQ_lower', label: 'MQ (core \u2265 25 HRC, J12 < 28 HRC)' },
                { value: 'MQ', label: 'MQ (core \u2265 25 HRC, J12 \u2265 28 HRC)' },
                { value: 'MQ_high', label: 'MQ (core \u2265 30 HRC)' },
                { value: 'ME', label: 'ME' }
            ];
        }
        if (['St_wrought', 'St_cast', 'GTS_perl', 'GGG', 'GG', 'V_cast_carbon', 'V_cast_alloy'].includes(matKey)) {
            return [
                { value: 'ML_MQ', label: 'ML / MQ' },
                { value: 'ME', label: 'ME' }
            ];
        }
        return [
            { value: 'ML', label: 'ML' },
            { value: 'MQ', label: 'MQ' },
            { value: 'ME', label: 'ME' }
        ];
    }

    function updateMaterialStressLimits(gearIndex) {
        const matSelect = document.getElementById('mat' + gearIndex);
        const qualSelect = document.getElementById('mat-qual-' + gearIndex);
        const hardInput = document.getElementById('mat-hard-' + gearIndex);
        const sigHOut = document.getElementById('sigma-H-lim-' + gearIndex + '-out');
        const sigFOut = document.getElementById('sigma-F-lim-' + gearIndex + '-out');

        if (!matSelect || !qualSelect || !hardInput || !sigHOut || !sigFOut) return;

        const matKey = matSelect.value;
        const qualVal = qualSelect.value;
        const hardVal = parseFloat(hardInput.value);

        let actualQual = 'MQ';
        let coreCondition = undefined;

        if (matKey === 'Eh') {
            if (qualVal === 'ML') actualQual = 'ML';
            else if (qualVal === 'ME') actualQual = 'ME';
            else if (qualVal === 'MQ_lower') {
                actualQual = 'MQ';
                coreCondition = 'core_25HRC_lower';
            } else if (qualVal === 'MQ_high') {
                actualQual = 'MQ';
                coreCondition = 'core_30HRC';
            } else {
                actualQual = 'MQ';
                coreCondition = 'core_25HRC_upper';
            }
        } else if (qualVal === 'ML_MQ') {
            actualQual = 'MQ';
        } else {
            actualQual = qualVal || 'MQ';
        }

        const options = coreCondition ? { coreHardnessCondition: coreCondition } : {};

        if (typeof calculateAllowableContactStress_sigmaHlim === 'function' &&
            typeof calculateNominalBendingStress_sigmaFlim === 'function') {
            const resContact = calculateAllowableContactStress_sigmaHlim(matKey, actualQual, isNaN(hardVal) ? undefined : hardVal, options);
            const resBending = calculateNominalBendingStress_sigmaFlim(matKey, actualQual, isNaN(hardVal) ? undefined : hardVal, options);

            if (resContact && resContact.success) {
                const sUnit = Units.isUS() ? 'ksi' : 'N/mm\u00b2';
                sigHOut.innerHTML = `${Units.formatNum(resContact.value, 'stress', 1)} <span style="font-size: 0.85rem; color: #6c757d;">${sUnit}</span>`;
                sigHOut.style.color = '#1b1f26';
            } else {
                sigHOut.textContent = '--';
                sigHOut.style.color = '#6c757d';
            }

            if (resBending && resBending.success) {
                const sUnit = Units.isUS() ? 'ksi' : 'N/mm\u00b2';
                sigFOut.innerHTML = `${Units.formatNum(resBending.value, 'stress', 1)} <span style="font-size: 0.85rem; color: #6c757d;">${sUnit}</span>`;
                sigFOut.style.color = '#1b1f26';
            } else {
                sigFOut.textContent = '--';
                sigFOut.style.color = '#6c757d';
            }
        }
    }

    function initMaterialControls(gearIndex) {
        const matSelect = document.getElementById('mat' + gearIndex);
        const qualSelect = document.getElementById('mat-qual-' + gearIndex);
        const hardInput = document.getElementById('mat-hard-' + gearIndex);
        const hardLabel = document.getElementById('mat-hard-label-' + gearIndex);

        if (!matSelect || !qualSelect || !hardInput || !hardLabel) return;

        // Populate Material Types
        matSelect.innerHTML = '';
        ISO_MATERIALS.forEach(mat => {
            const opt = document.createElement('option');
            opt.value = mat.key;
            opt.textContent = mat.label;
            matSelect.appendChild(opt);
        });

        const updateQualAndHardness = (preserveHardness = false) => {
            const currentMatKey = matSelect.value;
            const matMeta = ISO_MATERIALS.find(m => m.key === currentMatKey) || ISO_MATERIALS[0];
            const matTableData = (typeof ISO_6336_5_TABLE_1 !== 'undefined') ? ISO_6336_5_TABLE_1[currentMatKey] : null;
            const unit = matTableData ? matTableData.hardnessUnit : 'HV';

            hardLabel.innerHTML = `Surface Hardness (${unit})`;

            const prevQual = qualSelect.value;
            const qualOpts = getQualityOptionsForMaterial(currentMatKey);
            qualSelect.innerHTML = '';
            qualOpts.forEach(q => {
                const opt = document.createElement('option');
                opt.value = q.value;
                opt.textContent = q.label;
                qualSelect.appendChild(opt);
            });

            // Restore previous quality if compatible, or select MQ / ML_MQ by default
            if (qualOpts.some(q => q.value === prevQual)) {
                qualSelect.value = prevQual;
            } else {
                const defaultQual = qualOpts.find(q => q.value === 'MQ' || q.value === 'ML_MQ') || qualOpts[0];
                qualSelect.value = defaultQual.value;
            }

            if (!preserveHardness || !hardInput.value) {
                hardInput.value = matMeta.defaultHardness;
            }

            updateMaterialStressLimits(gearIndex);
        };

        matSelect.addEventListener('change', () => {
            // If the user changed the material, update options and set default hardness for that material
            updateQualAndHardness(false);
        });
        qualSelect.addEventListener('change', () => updateMaterialStressLimits(gearIndex));
        hardInput.addEventListener('input', () => updateMaterialStressLimits(gearIndex));
        hardInput.addEventListener('change', () => updateMaterialStressLimits(gearIndex));

        // Default to Case hardened wrought steels (Eh)
        matSelect.value = 'Eh';
        updateQualAndHardness(false);
    }

    // Initialize Material controls for all 4 gears
    for (let i = 1; i <= 4; i++) {
        initMaterialControls(i);
    }

    // Viewport-clamped hover tooltip helper (prevents tooltips from clipping off narrow screens)
    function bindViewportClampedTooltip(triggerEl, tooltipEl) {
        if (!triggerEl || !tooltipEl) return;
        // Move to document.body so backdrop-filter / overflow ancestors never clip or offset position:fixed
        if (tooltipEl.parentElement !== document.body) {
            document.body.appendChild(tooltipEl);
        }
        tooltipEl.style.position = 'fixed';
        tooltipEl.style.pointerEvents = 'none';
        tooltipEl.style.zIndex = '10001';

        const positionTooltip = () => {
            tooltipEl.style.visibility = 'hidden';
            tooltipEl.style.display = 'block';
            const rect = triggerEl.getBoundingClientRect();
            const tipW = tooltipEl.offsetWidth || 400;
            const tipH = tooltipEl.offsetHeight || 200;
            const margin = 12;

            // Prefer right of trigger, flip left if it overflows, then clamp inside viewport
            let left = rect.right + 10;
            if (left + tipW > window.innerWidth - margin) {
                left = rect.left - tipW - 10;
            }
            left = Math.max(margin, Math.min(left, window.innerWidth - tipW - margin));

            let top = rect.top - 8;
            if (top + tipH > window.innerHeight - margin) {
                top = window.innerHeight - tipH - margin;
            }
            top = Math.max(margin, top);

            tooltipEl.style.left = `${left}px`;
            tooltipEl.style.top = `${top}px`;
            tooltipEl.style.right = 'auto';
            tooltipEl.style.visibility = 'visible';
        };

        triggerEl.addEventListener('mouseenter', positionTooltip);
        triggerEl.addEventListener('mouseleave', () => { tooltipEl.style.display = 'none'; });
    }

    bindViewportClampedTooltip(document.getElementById('kgamma-info-trigger'), document.getElementById('kgamma-agma-tooltip'));
    bindViewportClampedTooltip(document.getElementById('ka-info-trigger'), document.getElementById('ka-agma-tooltip'));
    bindViewportClampedTooltip(document.getElementById('mod-obj-info-trigger'), document.getElementById('mod-obj-tooltip'));

    // Click-to-open & pinned Sliding Conditions Plot Popover (ISO 21771 Section 5.6)
    window.slidingConditionsCache = { 1: [], 2: [], 3: [], 4: [] };
    const slidingPopover = document.getElementById('sliding-plots-popover');
    const slidingPopoverHeader = document.getElementById('sliding-popover-header');
    const slidingPopoverTitle = document.getElementById('sliding-popover-title');
    const slidingPopoverSubtitle = document.getElementById('sliding-popover-subtitle');
    const slidingPopoverTabs = document.getElementById('sliding-popover-tabs');
    const slidingPopoverBody = document.getElementById('sliding-popover-body');
    const slidingPopoverClose = document.getElementById('sliding-popover-close');
    let activeSlidingGear = null;
    let activeSlidingMeshIdx = 0;

    function renderSlidingPopoverContent(gearNum, meshIdx = 0) {
        if (!slidingPopover || !slidingPopoverBody) return;
        const entries = (window.slidingConditionsCache && window.slidingConditionsCache[gearNum]) || [];
        const gearTitleEl = document.getElementById('mfg-res-title-' + gearNum);
        const gearName = gearTitleEl ? gearTitleEl.textContent : ('Gear ' + gearNum);

        if (entries.length === 0) {
            if (slidingPopoverTitle) slidingPopoverTitle.textContent = `${gearName} — Sliding Conditions`;
            if (slidingPopoverSubtitle) slidingPopoverSubtitle.textContent = 'ISO 21771:2007 Section 5.6 (Nominal Geometry)';
            if (slidingPopoverTabs) slidingPopoverTabs.style.display = 'none';
            slidingPopoverBody.innerHTML = '<div style="padding: 14px 4px; color: #4b5563; font-style: italic;">Run "Calculate All" to generate sliding speed, sliding factor, and specific sliding plots.</div>';
            return;
        }

        const safeIdx = Math.min(Math.max(0, meshIdx), entries.length - 1);
        activeSlidingMeshIdx = safeIdx;
        const entry = entries[safeIdx];

        if (slidingPopoverTitle) {
            slidingPopoverTitle.textContent = `${entry.gearLabel} — Sliding Conditions (Mesh ${entry.meshTag})`;
        }
        if (slidingPopoverSubtitle) {
            slidingPopoverSubtitle.textContent = `ISO 21771:2007 Section 5.6 (Nominal) • Mating with ${entry.mateLabel} • Drag header to move`;
        }

        if (slidingPopoverTabs) {
            if (entries.length > 1) {
                slidingPopoverTabs.style.display = 'flex';
                slidingPopoverTabs.innerHTML = entries.map((e, idx) => {
                    const isActive = idx === safeIdx;
                    return `<button type="button" class="sliding-mesh-tab" data-idx="${idx}" style="
                        padding: 4px 10px; border-radius: 5px; font-size: 0.76rem; font-weight: 600; cursor: pointer;
                        border: 1px solid ${isActive ? '#ff800d' : '#aab2bd'};
                        background: ${isActive ? '#ff800d' : '#d2d7df'};
                        color: ${isActive ? '#141517' : '#1b1f26'};">Mesh ${e.meshTag} (${e.mateLabel})</button>`;
                }).join('');
                slidingPopoverTabs.querySelectorAll('.sliding-mesh-tab').forEach(btn => {
                    btn.addEventListener('click', () => {
                        renderSlidingPopoverContent(gearNum, parseInt(btn.dataset.idx, 10) || 0);
                    });
                });
            } else {
                slidingPopoverTabs.style.display = 'none';
            }
        }

        if (typeof buildSlidingPlotsHTML === 'function') {
            slidingPopoverBody.innerHTML = buildSlidingPlotsHTML(entry, { theme: 'drafting', width: 540 });
        }
    }

    function openSlidingPopover(gearNum, triggerBtn) {
        if (!slidingPopover) return;
        const isAlreadyOpenSame = slidingPopover.style.display === 'block' && activeSlidingGear === gearNum;
        if (isAlreadyOpenSame) {
            slidingPopover.style.display = 'none';
            activeSlidingGear = null;
            return;
        }
        activeSlidingGear = gearNum;
        activeSlidingMeshIdx = 0;
        renderSlidingPopoverContent(gearNum, 0);
        slidingPopover.style.display = 'block';

        // Position near trigger if it hasn't been manually dragged yet
        if (triggerBtn && !slidingPopover.dataset.dragged) {
            const rect = triggerBtn.getBoundingClientRect();
            const popW = slidingPopover.offsetWidth || 580;
            const popH = slidingPopover.offsetHeight || 560;
            let left = rect.right + 12;
            if (left + popW > window.innerWidth - 16) {
                left = Math.max(16, rect.left - popW - 12);
            }
            let top = Math.max(16, Math.min(rect.top - 40, window.innerHeight - popH - 16));
            slidingPopover.style.left = `${left}px`;
            slidingPopover.style.top = `${top}px`;
            slidingPopover.style.right = 'auto';
        }
    }

    document.querySelectorAll('.sliding-info-trigger').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const gearNum = parseInt(btn.dataset.gear, 10);
            if (!isNaN(gearNum)) openSlidingPopover(gearNum, btn);
        });
    });

    if (slidingPopoverClose && slidingPopover) {
        slidingPopoverClose.addEventListener('click', () => {
            slidingPopover.style.display = 'none';
            activeSlidingGear = null;
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && slidingPopover && slidingPopover.style.display === 'block') {
            slidingPopover.style.display = 'none';
            activeSlidingGear = null;
        }
    });

    // Drag-by-header support so the pinned popover can be repositioned freely
    if (slidingPopoverHeader && slidingPopover) {
        let isDraggingPop = false, dragStartX = 0, dragStartY = 0, startLeft = 0, startTop = 0;
        slidingPopoverHeader.addEventListener('mousedown', (e) => {
            if (e.target === slidingPopoverClose) return;
            isDraggingPop = true;
            const rect = slidingPopover.getBoundingClientRect();
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            startLeft = rect.left;
            startTop = rect.top;
            slidingPopover.style.left = `${startLeft}px`;
            slidingPopover.style.top = `${startTop}px`;
            slidingPopover.style.right = 'auto';
            slidingPopover.dataset.dragged = '1';
            e.preventDefault();
        });
        document.addEventListener('mousemove', (e) => {
            if (!isDraggingPop) return;
            const nextLeft = Math.max(8, Math.min(window.innerWidth - 120, startLeft + (e.clientX - dragStartX)));
            const nextTop = Math.max(8, Math.min(window.innerHeight - 60, startTop + (e.clientY - dragStartY)));
            slidingPopover.style.left = `${nextLeft}px`;
            slidingPopover.style.top = `${nextTop}px`;
        });
        document.addEventListener('mouseup', () => { isDraggingPop = false; });
    }

    // Load Spectrum UI Controller (ISO 6336-6)
    const useSpectrumCheck = document.getElementById('use-load-spectrum');
    const spectrumBody = document.getElementById('load-spectrum-body');
    const spectrumTbody = document.getElementById('load-spectrum-tbody');
    const addBinBtn = document.getElementById('add-spectrum-bin-btn');
    const clearSpectrumBtn = document.getElementById('clear-spectrum-btn');
    const freqSumEl = document.getElementById('spectrum-freq-sum');
    const kaFactorInput = document.getElementById('ka-factor');

    function updateSpectrumFreqSum() {
        if (!spectrumTbody || !freqSumEl) return;
        const rows = spectrumTbody.querySelectorAll('tr');
        let sum = 0;
        rows.forEach((tr, idx) => {
            const binCell = tr.querySelector('.spectrum-bin-num');
            if (binCell) binCell.textContent = idx + 1;
            const freqInput = tr.querySelector('.spectrum-freq');
            const fVal = parseFloat(freqInput?.value);
            if (!isNaN(fVal) && fVal > 0) sum += fVal;
        });

        const isValid = rows.length > 0 && Math.abs(sum - 1.0) <= 1e-4;
        if (isValid) {
            freqSumEl.textContent = `Frequency Sum: ${sum.toFixed(4)} ✓`;
            freqSumEl.style.background = 'rgba(21, 128, 61, 0.12)';
            freqSumEl.style.color = '#15803d';
        } else {
            freqSumEl.textContent = `Frequency Sum: ${sum.toFixed(4)} (must equal 1.0)`;
            freqSumEl.style.background = 'rgba(185, 28, 28, 0.12)';
            freqSumEl.style.color = '#b91c1c';
        }
    }

    function createSpectrumRow(freq = '', torqueFactor = '1.0', speedFactor = '1.0') {
        if (!spectrumTbody) return;
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid rgba(255, 255, 255, 0.06)';
        const inputStyle = 'width: 100%; box-sizing: border-box; padding: 4px 8px; font-size: 0.84rem; background: #d7dce2; border: 1px solid #aab2bd; color: #1b1f26; border-radius: 4px;';

        tr.innerHTML = `
            <td class="spectrum-bin-num" style="padding: 5px 10px; color: #4b5563; font-weight: 500;"></td>
            <td style="padding: 5px 8px;">
                <input type="number" class="spectrum-freq" min="0" max="1" step="0.01" value="${freq}" placeholder="0.0 - 1.0" style="${inputStyle}">
            </td>
            <td style="padding: 5px 8px;">
                <input type="number" class="spectrum-torque" min="0" step="0.1" value="${torqueFactor}" placeholder="e.g., 1.0" style="${inputStyle}">
            </td>
            <td style="padding: 5px 8px;">
                <input type="number" class="spectrum-speed" min="0" step="0.1" value="${speedFactor}" placeholder="e.g., 1.0" style="${inputStyle}">
            </td>
            <td style="padding: 5px 6px; text-align: center;">
                <button type="button" class="spectrum-del-btn" title="Remove bin"
                    style="background: transparent; border: none; color: #4b5563; cursor: pointer; font-size: 0.9rem; padding: 2px 6px; border-radius: 4px;">&#x2715;</button>
            </td>
        `;

        tr.querySelectorAll('input').forEach(inp => {
            inp.addEventListener('input', updateSpectrumFreqSum);
        });
        tr.querySelector('.spectrum-del-btn').addEventListener('click', () => {
            tr.remove();
            updateSpectrumFreqSum();
        });

        spectrumTbody.appendChild(tr);
        updateSpectrumFreqSum();
    }

    function setLoadSpectrumBins(bins) {
        if (!spectrumTbody) return;
        spectrumTbody.innerHTML = '';
        if (Array.isArray(bins) && bins.length > 0) {
            bins.forEach(b => createSpectrumRow(b.frequency, b.torqueFactor, b.speedFactor));
        } else {
            createSpectrumRow('1.0', '1.0', '1.0');
        }
        updateSpectrumFreqSum();
    }

    function getLoadSpectrumState() {
        const enabled = Boolean(useSpectrumCheck && useSpectrumCheck.checked);
        const bins = [];
        let freqSum = 0;

        if (spectrumTbody) {
            spectrumTbody.querySelectorAll('tr').forEach(tr => {
                const f = parseFloat(tr.querySelector('.spectrum-freq')?.value);
                const t = parseFloat(tr.querySelector('.spectrum-torque')?.value);
                const s = parseFloat(tr.querySelector('.spectrum-speed')?.value);
                if (!isNaN(f) && !isNaN(t) && !isNaN(s) && f >= 0 && t >= 0 && s >= 0) {
                    bins.push({ frequency: f, torqueFactor: t, speedFactor: s });
                    freqSum += f;
                }
            });
        }

        const isValid = bins.length > 0 && Math.abs(freqSum - 1.0) <= 1e-4;
        return { enabled, bins, freqSum, isValid };
    }

    function syncSpectrumToggleUI() {
        const enabled = Boolean(useSpectrumCheck && useSpectrumCheck.checked);
        if (spectrumBody) {
            spectrumBody.style.display = enabled ? 'block' : 'none';
        }
        if (kaFactorInput) {
            kaFactorInput.style.opacity = enabled ? '0.55' : '1';
            kaFactorInput.title = enabled
                ? 'Overridden to K_A = 1.0 while Load Spectrum (ISO 6336-6) is active'
                : 'Application Factor K_A';
        }
    }

    // Initialize with one default bin matching nominal load
    if (spectrumTbody && spectrumTbody.children.length === 0) {
        createSpectrumRow('1.0', '1.0', '1.0');
    }

    if (useSpectrumCheck) {
        useSpectrumCheck.addEventListener('change', () => {
            syncSpectrumToggleUI();
            const btn = document.getElementById('calc-all-btn');
            if (btn) btn.click();
        });
        syncSpectrumToggleUI();
    }

    if (addBinBtn) {
        addBinBtn.addEventListener('click', () => createSpectrumRow('0', '1.0', '1.0'));
    }

    if (clearSpectrumBtn) {
        clearSpectrumBtn.addEventListener('click', () => {
            if (!spectrumTbody) return;
            spectrumTbody.innerHTML = '';
            createSpectrumRow('', '1.0', '1.0');
        });
    }

    // Expose Load Spectrum UI helpers globally for import-export.js & report.js
    window.getLoadSpectrumState = getLoadSpectrumState;
    window.setLoadSpectrumBins = setLoadSpectrumBins;
    window.syncSpectrumToggleUI = syncSpectrumToggleUI;

    // Operating Parameters Controller
    function getSelectedReferenceGear() {
        const checked = document.querySelector('input[name="reference-gear"]:checked');
        return checked ? parseInt(checked.value, 10) : 1;
    }

    function getSelectedOperatingCalcMode() {
        // Read calc-mode from the reference gear's radio group
        const refGear = getSelectedReferenceGear();
        const checked = document.querySelector(`input[name="calc-mode-${refGear}"]:checked`);
        return checked ? checked.value : 'power';
    }

    function updateOperatingParametersEditability() {
        const config = document.getElementById('gear-config')?.value || 'pair';
        if (config === 'planetary') {
            const radio3 = document.getElementById('ref-gear-radio-3');
            if (radio3) {
                radio3.disabled = true;
                if (radio3.checked) {
                    const radio1 = document.getElementById('ref-gear-radio-1');
                    if (radio1) radio1.checked = true;
                }
            }
        }

        const refGear = getSelectedReferenceGear();
        const calcMode = getSelectedOperatingCalcMode();

        // Update hidden inputs for CSV export compatibility
        const refValInput = document.getElementById('reference-gear-val');
        if (refValInput) refValInput.value = refGear;
        const modeValInput = document.getElementById('calc-operating-mode-val');
        if (modeValInput) modeValInput.value = calcMode;

        for (let i = 1; i <= 4; i++) {
            const speedInput = document.getElementById('speed-' + i);
            const torqueInput = document.getElementById('torque-' + i);
            const powerInput = document.getElementById('power-' + i);

            // Enable/disable calc-mode radios for this gear (radio input has .calc-mode-label class)
            const calcModeRadios = document.querySelectorAll(`#operating-col-${i} input.calc-mode-label`);
            calcModeRadios.forEach(radio => {
                const parentLabel = radio.closest('label');
                if (i === refGear) {
                    radio.disabled = false;
                    if (parentLabel) {
                        parentLabel.style.opacity = '';
                        parentLabel.style.pointerEvents = '';
                        parentLabel.style.cursor = 'pointer';
                    }
                } else {
                    radio.disabled = true;
                    if (parentLabel) {
                        parentLabel.style.opacity = '0.35';
                        parentLabel.style.pointerEvents = 'none';
                        parentLabel.style.cursor = 'default';
                    }
                }
            });

            if (!speedInput || !torqueInput || !powerInput) continue;

            if (i === refGear) {
                // Reference gear: editable except the 1 chosen to be calculated
                speedInput.readOnly = (calcMode === 'speed');
                torqueInput.readOnly = (calcMode === 'torque');
                powerInput.readOnly = (calcMode === 'power');

                speedInput.style.backgroundColor = (calcMode === 'speed') ? 'rgba(255, 255, 255, 0.05)' : '';
                torqueInput.style.backgroundColor = (calcMode === 'torque') ? 'rgba(255, 255, 255, 0.05)' : '';
                powerInput.style.backgroundColor = (calcMode === 'power') ? 'rgba(255, 255, 255, 0.05)' : '';

                speedInput.style.color = (calcMode === 'speed') ? '#1b1f26' : '';
                torqueInput.style.color = (calcMode === 'torque') ? '#1b1f26' : '';
                powerInput.style.color = (calcMode === 'power') ? '#1b1f26' : '';
            } else {
                // Non-reference gears: filled by calculation, non-editable
                speedInput.readOnly = true;
                torqueInput.readOnly = true;
                powerInput.readOnly = true;

                speedInput.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                torqueInput.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                powerInput.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';

                speedInput.style.color = '#1b1f26';
                torqueInput.style.color = '#1b1f26';
                powerInput.style.color = '#1b1f26';
            }
        }
    }

    function initOperatingParametersControls() {
        const refRadios = document.querySelectorAll('input[name="reference-gear"]');
        refRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                updateOperatingParametersEditability();
            });
        });

        // Listen to all per-gear calc-mode radio groups
        for (let i = 1; i <= 4; i++) {
            const modeRadios = document.querySelectorAll(`input[name="calc-mode-${i}"]`);
            modeRadios.forEach(radio => {
                radio.addEventListener('change', () => {
                    updateOperatingParametersEditability();
                });
            });
        }

        // Set default values if empty
        const speed1 = document.getElementById('speed-1');
        const torque1 = document.getElementById('torque-1');
        if (speed1 && !speed1.value) speed1.value = 1440;
        if (torque1 && !torque1.value) torque1.value = 150;

        updateOperatingParametersEditability();
    }

    initOperatingParametersControls();

    // Result Helper
    function showResult(container, valueElement, defaultLabel, text, isError = false) {
        valueElement.textContent = text;
        const labelElement = container.querySelector('.result-label');

        if (isError) {
            container.classList.add('error-state');
            labelElement.textContent = 'Error';
        } else {
            container.classList.remove('error-state');
            labelElement.textContent = defaultLabel;
        }

        container.classList.add('show');
    }

    // Cache containers
    const resultContainer = document.getElementById('result-container');
    const resultValue = document.getElementById('result-value');

    const profileResultContainer = document.getElementById('profile-result-container');
    const profileResultValue = document.getElementById('profile-result-value');

    const ratingResultContainer = document.getElementById('rating-result-container');
    const ratingResultValue = document.getElementById('rating-result-value');

    // Values strictly for Report Generation
    let currentPower = null;

    // Calculate All Logic
    const calcAllBtn = document.getElementById('calc-all-btn');

    calcAllBtn.addEventListener('click', () => {
        window.assemblyCache = [];
        const config = document.getElementById('gear-config').value;
        const aw1Input = document.getElementById('aw1');
        const aw2Input = document.getElementById('aw2');

        // Force aw2 = aw1 in planetary mode
        if (config === 'planetary') {
            const aw1Input = document.getElementById('aw1');
            const aw2Input = document.getElementById('aw2');
            if (aw1Input && aw2Input) {
                aw2Input.value = aw1Input.value;
                aw2Input.dataset.metricVal = aw1Input.dataset.metricVal || '';
                aw2Input.dataset.displayStr = aw1Input.dataset.displayStr || '';
            }

            const awTol1Input = document.getElementById('aw-tol-1');
            const awTol2Input = document.getElementById('aw-tol-2');
            if (awTol1Input && awTol2Input) {
                awTol2Input.value = awTol1Input.value;
                awTol2Input.dataset.metricVal = awTol1Input.dataset.metricVal || '';
                awTol2Input.dataset.displayStr = awTol1Input.dataset.displayStr || '';
            }
        }

        // Refresh material stress limits in active unit system
        for (let gi = 1; gi <= 4; gi++) updateMaterialStressLimits(gi);

        // 1. Basic Data (Reference Diameter)
        const z1 = parseFloat(document.getElementById('z1') ? document.getElementById('z1').value : NaN);
        const z2 = parseFloat(document.getElementById('z2') ? document.getElementById('z2').value : NaN);
        const z3 = parseFloat(document.getElementById('z3') ? document.getElementById('z3').value : NaN);
        const z4 = parseFloat(document.getElementById('z4') ? document.getElementById('z4').value : NaN);
        const mn = Units.readInputMetric('module', 'pitch');

        const beta = parseFloat(document.getElementById('helix-angle').value) || 0;
        const alphaN = parseFloat(document.getElementById('pressure-angle').value);

        // Pre-calculate helix angles for each gear based on sequential mesh logic
        const gearZs = [z1, z2, z3, z4];
        const gearBetas = [beta];
        for (let j = 1; j < 4; j++) {
            // Rule: internal gears (z < 0) keep sign of preceding gear, external gears flip sign
            if (gearZs[j] < 0) {
                gearBetas[j] = gearBetas[j - 1];
            } else {
                gearBetas[j] = -gearBetas[j - 1];
            }
        }

        // 1.2 Hand of Helix Logic
        // 1.2 Hand of Helix Logic for each gear
        [1, 2, 3, 4].forEach(j => {
            const handOut = document.getElementById('gear' + j + '-helix-hand-out');
            if (handOut) {
                const b = gearBetas[j - 1];
                if (isNaN(b)) {
                    handOut.textContent = '--';
                    handOut.style.color = '#6c757d';
                } else if (b < 0) {
                    handOut.textContent = 'Left';
                    handOut.style.color = '#1b1f26';
                } else if (b > 0) {
                    handOut.textContent = 'Right';
                    handOut.style.color = '#1b1f26';
                } else {
                    handOut.textContent = 'Spur';
                    handOut.style.color = '#1b1f26';
                }
            }
        });


        // 1.5 Standard & Working Center Distance Calculations
        // Calculate transverse pressure angle (alpha_t)
        const alphaRadians = alphaN * Math.PI / 180;
        const betaRadiansForAlphaT = beta * Math.PI / 180;
        const alphaTRadians = Math.atan(Math.tan(alphaRadians) / Math.cos(betaRadiansForAlphaT));
        const alphaT = alphaTRadians * 180 / Math.PI;

        // Calculate Reference & Base Diameter for all gears
        [1, 2, 3, 4].forEach(i => {
            const zVal = parseFloat(document.getElementById('z' + i) ? document.getElementById('z' + i).value : NaN);
            const dOut = document.getElementById('d' + i + '-out');
            const dbOut = document.getElementById('db' + i + '-out');
            if (dOut) {
                if (isNaN(zVal) || isNaN(mn)) {
                    dOut.textContent = '--';
                    dOut.style.color = '#6c757d';
                    if (dbOut) {
                        dbOut.textContent = '--';
                        dbOut.style.color = '#6c757d';
                    }
                } else {
                    const pdRes = calculateReferenceDiameter(zVal, mn, Math.abs(beta));
                    if (pdRes.success) {
                        const dVal = pdRes.value;
                        dOut.textContent = Units.format(dVal, 'length', 3);
                        dOut.style.color = '#1b1f26';

                        if (dbOut) {
                            const dbRes = calculateBaseDiameter(dVal, alphaT);
                            if (dbRes.success) {
                                dbOut.textContent = Units.format(dbRes.value, 'length', 3);
                                dbOut.style.color = '#1b1f26';
                            } else {
                                dbOut.textContent = 'Error';
                                dbOut.style.color = '#dc3545';
                            }
                        }
                    } else {
                        dOut.textContent = 'Error';
                        dOut.style.color = '#dc3545';
                        if (dbOut) {
                            dbOut.textContent = 'Error';
                            dbOut.style.color = '#dc3545';
                        }
                    }
                }
            }
        });

        // If any gear uses direct profile shift input, compute its center distance before reading aw1..aw3
        syncCenterDistancesFromProfileShifts();

        const aw1 = Units.readInputMetric('aw1', 'length');
        const aw2 = Units.readInputMetric('aw2', 'length');
        const aw3 = Units.readInputMetric('aw3', 'length');

        const cdStd1 = document.getElementById('cd-std-1');
        const cdStd2 = document.getElementById('cd-std-2');
        const cdStd3 = document.getElementById('cd-std-3');
        const awAlpha1 = document.getElementById('aw-alpha-1');
        const awAlpha2 = document.getElementById('aw-alpha-2');
        const awAlpha3 = document.getElementById('aw-alpha-3');

        let awRes1 = { success: false };
        let awRes2 = { success: false };
        let awRes3 = { success: false };

        if (cdStd1 && awAlpha1) {
            const stdRes1 = calculateStandardCenterDistance(z1, z2, mn, beta);
            cdStd1.textContent = stdRes1.success ? Units.format(stdRes1.value, 'length', 3) : (stdRes1.error || '--');
            cdStd1.style.color = stdRes1.success ? '#1b1f26' : '#dc3545';

            awRes1 = calculateWorkingTransversePressureAngle(z1, z2, mn, alphaT, aw1, beta);
            awAlpha1.textContent = awRes1.success ? `${awRes1.value.toFixed(3)}°` : (awRes1.error || '--');
            awAlpha1.style.color = awRes1.success ? '#1b1f26' : '#dc3545';

            // Populate Expanded Results Grid
            const alphaTOut = document.getElementById('alpha-t-out');
            const alphaWtOut = document.getElementById('alpha-wt-out');
            const invAlphaTOut = document.getElementById('inv-alpha-t-out');
            const invAlphaWtOut = document.getElementById('inv-alpha-wt-out');
            const sumXOut = document.getElementById('sum-x-out');

            if (alphaTOut) alphaTOut.textContent = `${alphaT.toFixed(3)}°`;

            if (awRes1.success) {
                if (alphaWtOut) alphaWtOut.textContent = `${awRes1.value.toFixed(3)}°`;
                if (invAlphaTOut) invAlphaTOut.textContent = involute(alphaT).toFixed(5);
                if (invAlphaWtOut) invAlphaWtOut.textContent = involute(awRes1.value).toFixed(5);
            } else {
                if (alphaWtOut) alphaWtOut.textContent = '--';
                if (invAlphaTOut) invAlphaTOut.textContent = '--';
                if (invAlphaWtOut) invAlphaWtOut.textContent = '--';
            }
        }

        if (cdStd2 && awAlpha2) {
            if (config === '3-train' || config === '4-train' || config === 'planetary') {
                const stdRes2 = calculateStandardCenterDistance(z2, z3, mn, beta);
                cdStd2.textContent = stdRes2.success ? Units.format(stdRes2.value, 'length', 3) : (stdRes2.error || '--');
                cdStd2.style.color = stdRes2.success ? '#1b1f26' : '#dc3545';

                awRes2 = calculateWorkingTransversePressureAngle(z2, z3, mn, alphaT, aw2, beta);
                awAlpha2.textContent = awRes2.success ? `${awRes2.value.toFixed(3)}°` : (awRes2.error || '--');
                awAlpha2.style.color = awRes2.success ? '#1b1f26' : '#dc3545';
            } else {
                cdStd2.textContent = '--';
                cdStd2.style.color = '#6c757d';
                awAlpha2.textContent = '--';
                awAlpha2.style.color = '#6c757d';
            }
        }

        if (cdStd3 && awAlpha3) {
            if (config === '4-train') {
                const stdRes3 = calculateStandardCenterDistance(z3, z4, mn, beta);
                cdStd3.textContent = stdRes3.success ? Units.format(stdRes3.value, 'length', 3) : (stdRes3.error || '--');
                cdStd3.style.color = stdRes3.success ? '#1b1f26' : '#dc3545';

                awRes3 = calculateWorkingTransversePressureAngle(z3, z4, mn, alphaT, aw3, beta);
                awAlpha3.textContent = awRes3.success ? `${awRes3.value.toFixed(3)}°` : (awRes3.error || '--');
                awAlpha3.style.color = awRes3.success ? '#1b1f26' : '#dc3545';
            } else {
                cdStd3.textContent = '--';
                cdStd3.style.color = '#6c757d';
                awAlpha3.textContent = '--';
                awAlpha3.style.color = '#6c757d';
            }
        }

        // 1.6 Operating Pitch Diameter (d_w = d_b / cos(alpha_wt)) per gear
        (() => {
            const gearMeshes = {
                1: [{ tag: '1-2', res: awRes1 }],
                2: [{ tag: '1-2', res: awRes1 }],
                3: [],
                4: []
            };
            if (config === '3-train' || config === '4-train' || config === 'planetary') {
                gearMeshes[2].push({ tag: '2-3', res: awRes2 });
                gearMeshes[3].push({ tag: '2-3', res: awRes2 });
            }
            if (config === '4-train') {
                gearMeshes[3].push({ tag: '3-4', res: awRes3 });
                gearMeshes[4].push({ tag: '3-4', res: awRes3 });
            }

            [1, 2, 3, 4].forEach(i => {
                const dwOut = document.getElementById('dw' + i + '-out');
                if (!dwOut) return;
                const dbVal = Units.readOutputMetric('db' + i + '-out', 'length');
                const entries = [];
                if (!isNaN(dbVal) && dbVal > 0) {
                    gearMeshes[i].forEach(m => {
                        if (m.res && m.res.success) {
                            const cosAwt = Math.cos(m.res.value * Math.PI / 180);
                            if (cosAwt > 0) {
                                entries.push({ tag: m.tag, val: dbVal / cosAwt });
                            }
                        }
                    });
                }
                if (entries.length === 1) {
                    dwOut.textContent = Units.format(entries[0].val, 'length', 3);
                    dwOut.style.color = '#1b1f26';
                } else if (entries.length > 1) {
                    dwOut.innerHTML = entries
                        .map(e => `<div style="font-size: 0.95rem; line-height: 1.3; margin-top: 2px;">M${e.tag}: ${Units.format(e.val, 'length', 3)}</div>`)
                        .join('');
                    dwOut.style.color = '#1b1f26';
                } else {
                    dwOut.textContent = '--';
                    dwOut.style.color = '#6c757d';
                }
            });
        })();

        // 1.8 Dynamic Profile Shifts Cascades
        const x1 = parseFloat(document.getElementById('x1') ? document.getElementById('x1').value : NaN);
        const x2Out = document.getElementById('x2-out');
        const x3Out = document.getElementById('x3-out');
        const x4Out = document.getElementById('x4-out');

        let x2Val = NaN;
        if (x2Out && awRes1.success) {
            const x2Result = calculateProfileShiftCoefficient2(z1, z2, awRes1.value, alphaT, alphaN, x1);
            if (x2Result.success) {
                x2Val = x2Result.value;
                x2Out.textContent = x2Val.toFixed(4);
                x2Out.style.color = '#1b1f26';

                // Update Sum of Profile Shift
                const sumXOut = document.getElementById('sum-x-out');
                if (sumXOut) sumXOut.textContent = (x1 + x2Val).toFixed(4);
            } else {
                x2Out.textContent = '--';
                x2Out.style.color = '#dc3545';
                const sumXOut = document.getElementById('sum-x-out');
                if (sumXOut) sumXOut.textContent = '--';
            }
        } else if (x2Out) {
            x2Out.textContent = '--';
            x2Out.style.color = '#6c757d';
        }

        let x3Val = NaN;
        if (x3Out && awRes2.success && !isNaN(x2Val)) {
            const x3Result = calculateProfileShiftCoefficient2(z2, z3, awRes2.value, alphaT, alphaN, x2Val);
            if (x3Result.success) {
                x3Val = x3Result.value;
                x3Out.textContent = x3Val.toFixed(4);
                x3Out.style.color = '#1b1f26';
            } else {
                x3Out.textContent = '--';
                x3Out.style.color = '#dc3545';
            }
        } else if (x3Out) {
            x3Out.textContent = '--';
            x3Out.style.color = '#6c757d';
        }

        let x4Val = NaN;
        if (x4Out && awRes3.success && !isNaN(x3Val)) {
            const x4Result = calculateProfileShiftCoefficient2(z3, z4, awRes3.value, alphaT, alphaN, x3Val);
            if (x4Result.success) {
                x4Val = x4Result.value;
                x4Out.textContent = x4Val.toFixed(4);
                x4Out.style.color = '#1b1f26';
            } else {
                x4Out.textContent = '--';
                x4Out.style.color = '#dc3545';
            }
        } else if (x4Out) {
            x4Out.textContent = '--';
            x4Out.style.color = '#6c757d';
        }

        // 1.9 Number of Planets Options
        if (config === 'planetary') {
            const planetOptionsOut = document.getElementById('planet-options-out');
            if (planetOptionsOut) {
                if (!isNaN(z1) && !isNaN(z3) && !isNaN(z2) && awRes1.success && !isNaN(x2Val) && !isNaN(mn) && !isNaN(beta)) {
                    const haPCoeff2El = document.getElementById('addendum-coeff-2');
                    const haPCoeff2 = parseFloat(haPCoeff2El ? haPCoeff2El.value : NaN);

                    if (!isNaN(haPCoeff2)) {
                        const tipAlteration2El = document.getElementById('tip-alteration-2');
                        const tipAlteration2Mm = Units.readInputMetric(tipAlteration2El, 'length') || 0;
                        const kCoeff2 = (mn > 0) ? (tipAlteration2Mm / mn) : 0;
                        const daTol2El = document.getElementById('da-tol-2');
                        const daTol2 = daTol2El ? Math.abs(Units.readInputMetric(daTol2El, 'length') || 0) : 0;

                        const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);
                        const d2 = (Math.abs(z2) * mn) / cosBeta;
                        const daRes2 = calculateTipDiameter(d2, z2, haPCoeff2, x2Val, kCoeff2, mn);

                        if (daRes2.success) {
                            const baseTipDia = daRes2.value;
                            let da2Max;
                            if (z2 > 0) {
                                da2Max = baseTipDia;
                            } else {
                                da2Max = baseTipDia + daTol2;
                            }

                            const aw12 = !isNaN(aw1) ? aw1 : calculateStandardCenterDistance(z1, z2, mn, beta).value;

                            const validPlanets = [];
                            for (let N = 1; N <= 50; N++) {
                                if (Math.abs(z1 - z3) % N === 0) {
                                    const distance = 2 * aw12 * Math.sin(Math.PI / N);
                                    if (da2Max < distance) {
                                        validPlanets.push(N);
                                    }
                                }
                            }
                            if (validPlanets.length > 0) {
                                planetOptionsOut.textContent = validPlanets.join(', ');
                                planetOptionsOut.style.color = '#1b1f26';
                            } else {
                                planetOptionsOut.textContent = 'None';
                                planetOptionsOut.style.color = '#dc3545';
                            }
                        } else {
                            planetOptionsOut.textContent = '--';
                            planetOptionsOut.style.color = '#dc3545';
                        }
                    } else {
                        planetOptionsOut.textContent = '--';
                        planetOptionsOut.style.color = '#6c757d';
                    }
                } else {
                    planetOptionsOut.textContent = '--';
                    planetOptionsOut.style.color = '#6c757d';
                }
            }

            // 1.10 Planetary Phasing (k_phi = |z3| mod N for equally-spaced planets)
            const planetPhasingOut = document.getElementById('planet-phasing-out');
            if (planetPhasingOut) {
                const numPlanets = parseInt(document.getElementById('num-planets')?.value, 10);
                if (!isNaN(z1) && !isNaN(z3) && !isNaN(numPlanets) && numPlanets >= 2) {
                    const absZ3 = Math.abs(Math.round(z3));
                    const isEquallySpaced = (Math.abs(Math.round(z1) - Math.round(z3)) % numPlanets === 0);
                    if (!isEquallySpaced) {
                        planetPhasingOut.textContent = 'Unequally Spaced';
                        planetPhasingOut.style.color = '#d29922';
                        planetPhasingOut.title = `(|z₁| + |z₃|) is not divisible by N = ${numPlanets}; phasing classification applies to equally-spaced planets.`;
                    } else {
                        const kPhi = absZ3 % numPlanets;
                        if (kPhi === 0) {
                            planetPhasingOut.textContent = 'In-Phase';
                            planetPhasingOut.style.color = '#1b1f26';
                            planetPhasingOut.title = `k_φ = |z₃| mod N = ${absZ3} mod ${numPlanets} = 0: Reinforced torques and axial thrusts; cancelled radial forces.`;
                        } else if (kPhi === 1 || kPhi === numPlanets - 1) {
                            planetPhasingOut.textContent = 'Sequential-Phase';
                            planetPhasingOut.style.color = '#1b1f26';
                            planetPhasingOut.title = `k_φ = |z₃| mod N = ${absZ3} mod ${numPlanets} = ${kPhi}: Cancelled torques and axial thrusts; reinforced radial forces.`;
                        } else {
                            planetPhasingOut.textContent = 'Counter-Phase';
                            planetPhasingOut.style.color = '#1b1f26';
                            planetPhasingOut.title = `k_φ = |z₃| mod N = ${absZ3} mod ${numPlanets} = ${kPhi}: All summed gear mesh excitation components cancelled.`;
                        }
                    }
                } else {
                    planetPhasingOut.textContent = '--';
                    planetPhasingOut.style.color = '#6c757d';
                    planetPhasingOut.title = '';
                }
            }
        }

        // 3. Rating Data (Operating Parameters, Power & Material Strengths)
        const refGear = getSelectedReferenceGear();
        const calcMode = getSelectedOperatingCalcMode();

        const speedRefInput = document.getElementById('speed-' + refGear);
        const torqueRefInput = document.getElementById('torque-' + refGear);
        const powerRefInput = document.getElementById('power-' + refGear);

        let nRef = parseFloat(speedRefInput ? speedRefInput.value : NaN);
        let tRef = Units.readInputMetric(torqueRefInput, 'torque');
        let pRef = Units.readInputMetric(powerRefInput, 'power');

        let opError = null;

        // Calculate missing reference gear parameter (in canonical Metric: Nm, kW, RPM)
        if (calcMode === 'power') {
            if (isNaN(nRef) || isNaN(tRef)) {
                opError = 'Please enter valid speed and torque for reference gear.';
            } else {
                pRef = (tRef * nRef * 2 * Math.PI) / 60000;
                if (powerRefInput) Units.setInputMetric(powerRefInput, pRef, 'power', 3);
            }
        } else if (calcMode === 'torque') {
            if (isNaN(nRef) || isNaN(pRef)) {
                opError = 'Please enter valid speed and power for reference gear.';
            } else if (nRef === 0) {
                opError = 'Speed cannot be 0 to calculate torque.';
            } else {
                tRef = (pRef * 60000) / (nRef * 2 * Math.PI);
                if (torqueRefInput) Units.setInputMetric(torqueRefInput, tRef, 'torque', 3);
            }
        } else if (calcMode === 'speed') {
            if (isNaN(tRef) || isNaN(pRef)) {
                opError = 'Please enter valid torque and power for reference gear.';
            } else if (tRef === 0) {
                opError = 'Torque cannot be 0 to calculate speed.';
            } else {
                nRef = (pRef * 60000) / (tRef * 2 * Math.PI);
                if (speedRefInput) speedRefInput.value = nRef.toFixed(3);
            }
        }

        // Calculate and propagate speed, torque, and power to other gears
        const activeGearCount = (config === 'pair') ? 2 : (config === '4-train' ? 4 : 3);
        const zArr = [z1, z2, z3, z4];

        if (!opError && !isNaN(nRef) && !isNaN(tRef) && !isNaN(pRef)) {
            if (config === 'planetary') {
                const zS = Math.abs(z1);
                const zR = Math.abs(z3);

                if (!isNaN(zS) && !isNaN(zR) && zS > 0 && zR > 0) {
                    const uSR = zR / zS; // z3 / z1
                    const uCarrier = uSR + 1; // z3 / z1 + 1

                    let n1_val, t1_val, p1_val;
                    let nc_val, tc_val, pc_val;
                    let n3_val, t3_val, p3_val;

                    if (refGear === 2) {
                        // Carrier is reference
                        nc_val = nRef;
                        tc_val = tRef;
                        pc_val = pRef;

                        n1_val = nc_val * uCarrier;
                        t1_val = tc_val / uCarrier;
                        p1_val = pc_val;

                        n3_val = 0;
                        t3_val = t1_val * uSR;
                        p3_val = 0;
                    } else {
                        // Sun is reference (refGear === 1 or fallback)
                        n1_val = nRef;
                        t1_val = tRef;
                        p1_val = pRef;

                        nc_val = n1_val / uCarrier;
                        tc_val = t1_val * uCarrier;
                        pc_val = p1_val;

                        n3_val = 0;
                        t3_val = t1_val * uSR;
                        p3_val = 0;
                    }

                    const speedInputs = [
                        document.getElementById('speed-1'),
                        document.getElementById('speed-2'),
                        document.getElementById('speed-3')
                    ];
                    const torqueInputs = [
                        document.getElementById('torque-1'),
                        document.getElementById('torque-2'),
                        document.getElementById('torque-3')
                    ];
                    const powerInputs = [
                        document.getElementById('power-1'),
                        document.getElementById('power-2'),
                        document.getElementById('power-3')
                    ];

                    const speeds = [n1_val, nc_val, n3_val];
                    const torques = [t1_val, tc_val, t3_val];
                    const powers = [p1_val, pc_val, p3_val];

                    for (let i = 1; i <= 3; i++) {
                        if (i !== refGear) {
                            if (speedInputs[i - 1]) speedInputs[i - 1].value = Math.abs(speeds[i - 1]).toFixed(2);
                            if (torqueInputs[i - 1]) Units.setInputMetric(torqueInputs[i - 1], Math.abs(torques[i - 1]), 'torque', 2);
                            if (powerInputs[i - 1]) Units.setInputMetric(powerInputs[i - 1], powers[i - 1], 'power', 3);
                        }
                    }

                    currentPower = Units.format(pRef, 'power', 3);
                    showResult(ratingResultContainer, ratingResultValue, 'Operating Power', currentPower);

                    // Backward compatibility for hidden torque & speed
                    const tHidden = document.getElementById('torque');
                    const sHidden = document.getElementById('speed');
                    if (tHidden) tHidden.value = Math.abs(tRef);
                    if (sHidden) sHidden.value = Math.abs(nRef);
                } else {
                    currentPower = null;
                    showResult(ratingResultContainer, ratingResultValue, 'Operating Power', 'Invalid tooth numbers for planetary gear train.', true);
                }
            } else {
                // Standard sequential external meshes
                const ratioToG1 = [1];
                for (let k = 1; k < 4; k++) {
                    const zPrev = Math.abs(zArr[k - 1]);
                    const zCurr = Math.abs(zArr[k]);
                    if (!isNaN(zPrev) && !isNaN(zCurr) && zCurr > 0) {
                        ratioToG1[k] = ratioToG1[k - 1] * (-zPrev / zCurr);
                    } else {
                        ratioToG1[k] = 1;
                    }
                }

                const refRatio = ratioToG1[refGear - 1] || 1;

                for (let i = 1; i <= activeGearCount; i++) {
                    const sInput = document.getElementById('speed-' + i);
                    const tInput = document.getElementById('torque-' + i);
                    const pInput = document.getElementById('power-' + i);

                    const gearRatioFromRef = (ratioToG1[i - 1] || 1) / refRatio;
                    const ni = nRef * gearRatioFromRef;
                    const ti = gearRatioFromRef !== 0 ? (tRef / gearRatioFromRef) : 0;
                    const pi = pRef; // Transmitted power conserved across stages

                    if (i !== refGear) {
                        if (sInput) sInput.value = Math.abs(ni).toFixed(2);
                        if (tInput) Units.setInputMetric(tInput, Math.abs(ti), 'torque', 2);
                        if (pInput) Units.setInputMetric(pInput, pi, 'power', 3);
                    }
                }

                currentPower = Units.format(pRef, 'power', 3);
                showResult(ratingResultContainer, ratingResultValue, 'Operating Power', currentPower);

                // Backward compatibility for hidden torque & speed
                const tHidden = document.getElementById('torque');
                const sHidden = document.getElementById('speed');
                if (tHidden) tHidden.value = Math.abs(tRef);
                if (sHidden) sHidden.value = Math.abs(nRef);
            }
        } else {
            currentPower = null;
            showResult(ratingResultContainer, ratingResultValue, 'Operating Power', opError || 'Invalid operating data.', true);
        }

        for (let i = 1; i <= 4; i++) {
            updateMaterialStressLimits(i);
        }

        // 4. Tolerances Data (Single Pitch Tolerance)
        const frtValues = [NaN, NaN, NaN, NaN];
        [1, 2, 3, 4].forEach(i => {
            const zVal = parseFloat(document.getElementById('z' + i) ? document.getElementById('z' + i).value : NaN);
            const aVal = parseInt(document.getElementById('quality-grade-' + i) ? document.getElementById('quality-grade-' + i).value : NaN, 10);
            const fpTOut = document.getElementById('fpt-' + i + '-out');
            const bigFpTOut = document.getElementById('Fpt-' + i + '-out');
            const bigFrtOut = document.getElementById('Frt-' + i + '-out');
            const fHalphaOut = document.getElementById('fHalpha-' + i + '-out');
            const fHalphaPm = document.getElementById('fHalpha-' + i + '-pm');
            const ffalphaOut = document.getElementById('ffalpha-' + i + '-out');
            const FalphaOut = document.getElementById('Falpha-' + i + '-out');
            const fHbetaOut = document.getElementById('fHbeta-' + i + '-out');
            const fHbetaPm = document.getElementById('fHbeta-' + i + '-pm');
            const ffbetaOut = document.getElementById('ffbeta-' + i + '-out');
            const FbetaOut = document.getElementById('Fbeta-' + i + '-out');

            const bVal = Units.readInputMetric('b' + i, 'length');

            const allOuts = [fpTOut, bigFpTOut, bigFrtOut, fHalphaOut, ffalphaOut, FalphaOut, fHbetaOut, ffbetaOut, FbetaOut];

            // Update suggested tip diameter tolerance hint (only needs z and mn, not quality grade)
            const daTolSuggestedSpan = document.getElementById('da-tol-suggested-' + i);
            if (daTolSuggestedSpan) {
                if (!isNaN(zVal) && !isNaN(mn)) {
                    const pdResForHint = calculateReferenceDiameter(zVal, mn, Math.abs(beta));
                    if (pdResForHint.success) {
                        const suggestedTol = 0.05 + 0.001 * pdResForHint.value;
                        daTolSuggestedSpan.textContent = Units.format(suggestedTol, 'length', 3);
                    } else {
                        daTolSuggestedSpan.textContent = '--';
                    }
                } else {
                    daTolSuggestedSpan.textContent = '--';
                }
            }

            if (allOuts.some(out => out !== null)) {
                if (isNaN(zVal) || isNaN(mn) || isNaN(aVal)) {
                    allOuts.forEach(out => {
                        if (out) { out.textContent = '--'; out.style.color = '#6c757d'; }
                    });
                } else {
                    const pdRes = calculateReferenceDiameter(zVal, mn, Math.abs(beta));
                    if (pdRes.success) {
                        const d = pdRes.value;

                        let FpTVal = NaN;
                        let fHalphaT_unrounded = NaN;
                        let ffalphaT_unrounded = NaN;
                        let fHbetaT_unrounded = NaN;
                        let ffbetaT_unrounded = NaN;

                        if (fpTOut) {
                            const fptRes = calculateSinglePitchTolerance(d, mn, aVal);
                            if (fptRes.success) {
                                fpTOut.textContent = Units.formatNum(fptRes.value, 'micro', 1);
                                fpTOut.style.color = '#1b1f26';
                            } else {
                                fpTOut.textContent = 'Error';
                                fpTOut.style.color = '#dc3545';
                            }
                        }

                        if (bigFpTOut) {
                            const FptRes = calculateCumulativePitchTolerance(d, mn, aVal);
                            if (FptRes.success) {
                                FpTVal = FptRes.value;
                                bigFpTOut.textContent = Units.formatNum(FpTVal, 'micro', 1);
                                bigFpTOut.style.color = '#1b1f26';
                            } else {
                                bigFpTOut.textContent = 'Error';
                                bigFpTOut.style.color = '#dc3545';
                            }
                        }

                        if (bigFrtOut) {
                            if (!isNaN(FpTVal)) {
                                const FrtRes = calculateRunoutTolerance(FpTVal);
                                if (FrtRes.success) {
                                    const frtVal = FrtRes.value;
                                    bigFrtOut.textContent = Units.formatNum(frtVal, 'micro', 1);
                                    bigFrtOut.style.color = '#1b1f26';
                                    frtValues[i - 1] = frtVal;
                                } else {
                                    bigFrtOut.textContent = 'Error';
                                    bigFrtOut.style.color = '#dc3545';
                                }
                            } else {
                                bigFrtOut.textContent = '--';
                                bigFrtOut.style.color = '#6c757d';
                            }
                        }

                        if (fHalphaOut || FalphaOut) {
                            const fHalphaRes = calculateProfileSlopeTolerance(d, mn, aVal);
                            if (fHalphaRes.success) {
                                fHalphaT_unrounded = fHalphaRes.value;
                                if (fHalphaOut) {
                                    fHalphaOut.textContent = Units.formatNum(fHalphaT_unrounded, 'micro', 1);
                                    fHalphaOut.style.color = '#1b1f26';
                                }
                            } else {
                                if (fHalphaOut) { fHalphaOut.textContent = 'Error'; fHalphaOut.style.color = '#dc3545'; }
                            }
                        }

                        if (ffalphaOut || FalphaOut) {
                            const ffalphaRes = calculateProfileFormTolerance(mn, aVal);
                            if (ffalphaRes.success) {
                                ffalphaT_unrounded = ffalphaRes.value;
                                if (ffalphaOut) {
                                    ffalphaOut.textContent = Units.formatNum(ffalphaT_unrounded, 'micro', 1);
                                    ffalphaOut.style.color = '#1b1f26';
                                }
                            } else {
                                if (ffalphaOut) { ffalphaOut.textContent = 'Error'; ffalphaOut.style.color = '#dc3545'; }
                            }
                        }

                        if (FalphaOut) {
                            if (!isNaN(fHalphaT_unrounded) && !isNaN(ffalphaT_unrounded)) {
                                const FalphaRes = calculateTotalProfileTolerance(fHalphaT_unrounded, ffalphaT_unrounded);
                                if (FalphaRes.success) {
                                    FalphaOut.textContent = Units.formatNum(FalphaRes.value, 'micro', 1);
                                    FalphaOut.style.color = '#1b1f26';
                                } else {
                                    FalphaOut.textContent = 'Error';
                                    FalphaOut.style.color = '#dc3545';
                                }
                            } else {
                                FalphaOut.textContent = '--';
                                FalphaOut.style.color = '#6c757d';
                            }
                        }

                        if (!isNaN(bVal)) {
                            if (fHbetaOut || FbetaOut) {
                                const fHbetaRes = calculateHelixSlopeTolerance(d, bVal, aVal);
                                if (fHbetaRes.success) {
                                    fHbetaT_unrounded = fHbetaRes.value;
                                    if (fHbetaOut) {
                                        fHbetaOut.textContent = Units.formatNum(fHbetaT_unrounded, 'micro', 1);
                                        fHbetaOut.style.color = '#1b1f26';
                                    }
                                } else {
                                    if (fHbetaOut) { fHbetaOut.textContent = 'Error'; fHbetaOut.style.color = '#dc3545'; }
                                }
                            }

                            if (ffbetaOut || FbetaOut) {
                                const ffbetaRes = calculateHelixFormTolerance(d, bVal, aVal);
                                if (ffbetaRes.success) {
                                    ffbetaT_unrounded = ffbetaRes.value;
                                    if (ffbetaOut) {
                                        ffbetaOut.textContent = Units.formatNum(ffbetaT_unrounded, 'micro', 1);
                                        ffbetaOut.style.color = '#1b1f26';
                                    }
                                } else {
                                    if (ffbetaOut) { ffbetaOut.textContent = 'Error'; ffbetaOut.style.color = '#dc3545'; }
                                }
                            }

                            if (FbetaOut) {
                                if (!isNaN(fHbetaT_unrounded) && !isNaN(ffbetaT_unrounded)) {
                                    const FbetaRes = calculateTotalHelixTolerance(fHbetaT_unrounded, ffbetaT_unrounded);
                                    if (FbetaRes.success) {
                                        FbetaOut.textContent = Units.formatNum(FbetaRes.value, 'micro', 1);
                                        FbetaOut.style.color = '#1b1f26';
                                    } else {
                                        FbetaOut.textContent = 'Error';
                                        FbetaOut.style.color = '#dc3545';
                                    }
                                } else {
                                    FbetaOut.textContent = '--';
                                    FbetaOut.style.color = '#6c757d';
                                }
                            }
                        } else {
                            if (fHbetaOut) { fHbetaOut.textContent = '--'; fHbetaOut.style.color = '#6c757d'; }
                            if (ffbetaOut) { ffbetaOut.textContent = '--'; ffbetaOut.style.color = '#6c757d'; }
                            if (FbetaOut) { FbetaOut.textContent = '--'; FbetaOut.style.color = '#6c757d'; }
                        }

                    } else {
                        allOuts.forEach(out => {
                            if (out) { out.textContent = '--'; out.style.color = '#6c757d'; }
                        });
                    }
                }
                if (fHalphaPm && fHalphaOut) fHalphaPm.style.color = fHalphaOut.style.color;
                if (fHbetaPm && fHbetaOut) fHbetaPm.style.color = fHbetaOut.style.color;
            }
        });

        // 5. Center Distance Range Calculations
        [1, 2, 3].forEach(i => {
            const awInput = document.getElementById('aw' + i);
            const awVal = Units.readInputMetric(awInput, 'length');
            const tolInput = document.getElementById('aw-tol-' + i);
            const awMaxSpan = document.getElementById('aw-max-' + i);
            const awMinSpan = document.getElementById('aw-min-' + i);

            if (awMaxSpan && awMinSpan) {
                const tol = Units.readInputMetric(tolInput, 'length');
                if (!isNaN(awVal) && !isNaN(tol)) {
                    awMaxSpan.textContent = Units.format(awVal + tol, 'length', 3);
                    awMinSpan.textContent = Units.format(awVal - tol, 'length', 3);
                    awMaxSpan.style.color = '#1b1f26';
                    awMinSpan.style.color = '#1b1f26';
                } else {
                    awMaxSpan.textContent = '--';
                    awMinSpan.textContent = '--';
                    awMaxSpan.style.color = '#6c757d';
                    awMinSpan.style.color = '#6c757d';
                }
            }
        });

        // 6. Backlash Compensation Calculations
        const requiredReductions = [0, 0, 0, 0];
        const backlashDetails = [null, null, null, null];
        const meshConfigs = [
            { id: 1, gA: 1, gB: 2, zA: z1, zB: z2 },
            { id: 2, gA: 2, gB: 3, zA: z2, zB: z3 },
            { id: 3, gA: 3, gB: 4, zA: z3, zB: z4 }
        ];

        meshConfigs.forEach(m => {
            const awInput = document.getElementById('aw' + m.id);
            const tolInput = document.getElementById('aw-tol-' + m.id);
            if (!awInput || !tolInput) return;

            const aw = Units.readInputMetric(awInput, 'length');
            const tol = Units.readInputMetric(tolInput, 'length');

            // Check if mesh is active based on config and group visibility
            const group = document.getElementById('aw-tol-group-' + m.id);
            if (!group || group.classList.contains('hidden')) return;

            if (!isNaN(aw) && !isNaN(tol) && !isNaN(m.zA) && !isNaN(m.zB)) {
                // For internal gears (Planet-Ring mesh in planetary mode), 
                // the worst-case for backlash occurs at the maximum center distance.
                const awWork = (config === 'planetary' && m.id === 2) ? (aw + tol) : (aw - tol);

                const stdRes = calculateStandardCenterDistance(m.zA, m.zB, mn, beta);

                if (stdRes.success && awWork > 0) {
                    const stdValue = stdRes.value;
                    const cosAlphaT = Math.cos(alphaTRadians);
                    const cosAlphaWt = (stdValue * cosAlphaT) / awWork;

                    if (cosAlphaWt <= 1 && cosAlphaWt > 0) {
                        const alphaWtRad = Math.acos(cosAlphaWt);
                        const tanAlphaWt = Math.tan(alphaWtRad);

                        const frtA = frtValues[m.gA - 1];
                        const frtB = frtValues[m.gB - 1];

                        if (!isNaN(frtA) && !isNaN(frtB)) {
                            const sumFrtMM = (frtA + frtB) / 1000;
                            const dsT = 0.5 * sumFrtMM * tanAlphaWt;
                            const dsN = dsT * Math.cos(betaRadiansForAlphaT);

                            const detail = {
                                alphaWt: alphaWtRad * 180 / Math.PI,
                                sumFrt: frtA + frtB,
                                dsT: dsT,
                                dsN: dsN
                            };

                            if (dsN > requiredReductions[m.gA - 1]) {
                                requiredReductions[m.gA - 1] = dsN;
                                backlashDetails[m.gA - 1] = detail;
                            }
                            if (dsN > requiredReductions[m.gB - 1]) {
                                requiredReductions[m.gB - 1] = dsN;
                                backlashDetails[m.gB - 1] = detail;
                            }
                        }
                    }
                }
            }
        });

        // Update UI
        [1, 2, 3, 4].forEach(i => {
            const spanMain = document.getElementById('sn-min-backlash-' + i);
            if (spanMain) {
                const val = requiredReductions[i - 1];
                spanMain.textContent = val > 0 ? Units.format(val, 'length', 4) : '--';
            }
        });

        // 7. Generating Profile Shift Calculations (xE)
        const xValues = [
            parseFloat(document.getElementById('x1').value),
            x2Val,
            x3Val,
            x4Val
        ];

        [1, 2, 3, 4].forEach(i => {
            const xNom = xValues[i - 1];
            const snUpperEl = document.getElementById('sn-tol-upper-' + i);
            const snLowerEl = document.getElementById('sn-tol-lower-' + i);
            const snUpper = Units.readInputMetric(snUpperEl, 'length');
            const snLower = Units.readInputMetric(snLowerEl, 'length');
            const xeMaxDisplay = document.getElementById('xe-max-' + i + '-out');
            const xeMinDisplay = document.getElementById('xe-min-' + i + '-out');
            const stMaxDisplay = document.getElementById('st-max-' + i + '-out');
            const stMinDisplay = document.getElementById('st-min-' + i + '-out');
            const snMaxDisplay = document.getElementById('sn-max-' + i + '-out');
            const snMinDisplay = document.getElementById('sn-min-' + i + '-out');
            const dvMaxDisplay = document.getElementById('dv-max-' + i + '-out');

            if (xeMaxDisplay && xeMinDisplay) {
                let currentDb = NaN;
                let currentDa = NaN;
                let currentDff = NaN;
                const zVal = parseFloat(document.getElementById('z' + i) ? document.getElementById('z' + i).value : NaN);
                const cutterEl = document.getElementById('cutter-teeth-' + i);
                const toolTypeEl = document.getElementById('tool-type-' + i);
                const isHob = toolTypeEl && toolTypeEl.value === 'hob';
                const z0 = isHob ? 10000 : (cutterEl && cutterEl.value && !isNaN(parseFloat(cutterEl.value))) ? parseFloat(cutterEl.value) : 10000;
                if (!isNaN(xNom) && !isNaN(mn) && !isNaN(alphaN) && !isNaN(zVal)) {
                    // xE_max corresponds to MIN reduction (snUpper)
                    const resMax = calculateGeneratingProfileShift(xNom, isNaN(snUpper) ? 0 : snUpper, mn, alphaN);
                    // xE_min corresponds to MAX reduction (snLower)
                    const resMin = calculateGeneratingProfileShift(xNom, isNaN(snLower) ? 0 : snLower, mn, alphaN);

                    const dfMaxDisplay = document.getElementById('df-max-' + i + '-out');
                    const dfMinDisplay = document.getElementById('df-min-' + i + '-out');
                    const hfPCoeff = parseFloat(document.getElementById('dedendum-coeff-' + i).value);

                    if (dfMaxDisplay && dfMinDisplay) {
                        if (resMax.success && resMin.success && !isNaN(hfPCoeff) && !isNaN(zVal) && !isNaN(beta)) {
                            const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);
                            const d = (Math.abs(zVal) * mn) / cosBeta;

                            const dfRes1 = calculateRootDiameter(d, zVal, hfPCoeff, resMax.value, mn);
                            const dfRes2 = calculateRootDiameter(d, zVal, hfPCoeff, resMin.value, mn);

                            if (dfRes1.success && dfRes2.success) {
                                const val1 = dfRes1.value;
                                const val2 = dfRes2.value;
                                const dfAllowance = Units.readInputMetric('df-allowance-' + i, 'length') || 0;
                                const baseMax = Math.max(val1, val2);
                                const baseMin = Math.min(val1, val2);
                                //the next two lines add the additional root diameter tolerance to the theoretical generated root diameters.
                                dfMaxDisplay.textContent = Units.formatNum(baseMax + 0.5 * dfAllowance, 'length', 3);
                                dfMinDisplay.textContent = Units.formatNum(baseMin - 0.5 * dfAllowance, 'length', 3);
                                dfMaxDisplay.style.color = '#1b1f26';
                                dfMinDisplay.style.color = '#1b1f26';
                            } else {
                                dfMaxDisplay.textContent = '--';
                                dfMinDisplay.textContent = '--';
                                dfMaxDisplay.style.color = '#dc3545';
                                dfMinDisplay.style.color = '#dc3545';
                            }
                        } else {
                            dfMaxDisplay.textContent = '--';
                            dfMinDisplay.textContent = '--';
                            dfMaxDisplay.style.color = '#6c757d';
                            dfMinDisplay.style.color = '#6c757d';
                        }
                    }

                    const daMaxDisplay = document.getElementById('da-max-' + i + '-out');
                    const daMinDisplay = document.getElementById('da-min-' + i + '-out');
                    const haPCoeff = parseFloat(document.getElementById('addendum-coeff-' + i).value);
                    const tipAlterationInputEl = document.getElementById('tip-alteration-' + i);
                    const tipAlterationVal = Units.readInputMetric(tipAlterationInputEl, 'length');
                    const tipAlterationMm = !isNaN(tipAlterationVal) ? tipAlterationVal : 0;
                    const kCoeff = (mn > 0) ? (tipAlterationMm / mn) : 0;

                    const tipAlterationCoeffDisplay = document.getElementById('tip-alteration-coeff-' + i);
                    if (tipAlterationCoeffDisplay) {
                        if (!isNaN(tipAlterationVal) && mn > 0) {
                            tipAlterationCoeffDisplay.textContent = kCoeff.toFixed(4);
                        } else {
                            tipAlterationCoeffDisplay.textContent = (0).toFixed(4);
                        }
                    }

                    const daTolEl = document.getElementById('da-tol-' + i);
                    const daTol = daTolEl ? Math.abs(Units.readInputMetric(daTolEl, 'length') || 0) : 0;

                    if (daMaxDisplay && daMinDisplay) {
                        if (resMax.success && resMin.success && !isNaN(haPCoeff) && !isNaN(zVal) && !isNaN(beta)) {
                            const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);
                            const d = (Math.abs(zVal) * mn) / cosBeta;

                            const daRes = calculateTipDiameter(d, zVal, haPCoeff, xNom, kCoeff, mn);

                            if (daRes.success) {
                                const baseTipDia = daRes.value;
                                let daMax, daMin;

                                if (zVal > 0) {
                                    daMax = baseTipDia;
                                    daMin = baseTipDia - daTol;
                                } else {
                                    daMin = baseTipDia;
                                    daMax = baseTipDia + daTol;
                                }

                                daMaxDisplay.textContent = Units.formatNum(daMax, 'length', 3);
                                daMinDisplay.textContent = Units.formatNum(daMin, 'length', 3);
                                daMaxDisplay.style.color = '#1b1f26';
                                daMinDisplay.style.color = '#1b1f26';
                            } else {
                                daMaxDisplay.textContent = '--';
                                daMinDisplay.textContent = '--';
                                daMaxDisplay.style.color = '#dc3545';
                                daMinDisplay.style.color = '#dc3545';
                            }
                        } else {
                            daMaxDisplay.textContent = '--';
                            daMinDisplay.textContent = '--';
                            daMaxDisplay.style.color = '#6c757d';
                            daMinDisplay.style.color = '#6c757d';
                        }
                    }

                    // dFf (Root Form Diameter)
                    const alphaP0El = document.getElementById('alpha-p0-' + i);
                    const rhoFpCoeffEl = document.getElementById('root-radius-coeff-' + i);
                    const hfPCoeffEl = document.getElementById('dedendum-coeff-' + i);
                    const haPCoeffEl = document.getElementById('addendum-coeff-' + i);
                    const toolTypeEl = document.getElementById('tool-type-' + i);
                    const dffDisplay = document.getElementById('dff-' + i + '-out');

                    if (dffDisplay && alphaP0El && rhoFpCoeffEl && hfPCoeffEl && haPCoeffEl && toolTypeEl) {
                        const alphaP0 = parseFloat(alphaP0El.value) || 20;
                        const rhoFpCoeff = parseFloat(rhoFpCoeffEl.value) || 0;
                        const hfPCoeff = parseFloat(hfPCoeffEl.value) || 0;
                        const haPCoeff = parseFloat(haPCoeffEl.value) || 0;
                        const toolType = toolTypeEl.value;

                        if (resMax.success && resMin.success && !isNaN(alphaP0) && !isNaN(z0)) {
                            const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);
                            const d = (Math.abs(zVal) * mn) / cosBeta;
                            const dbRes = calculateBaseDiameter(d, alphaT);
                            if (dbRes.success) currentDb = dbRes.value;
                            const dfMaxRes = calculateRootDiameter(d, zVal, hfPCoeff, resMax.value, mn);
                            const daRes = calculateTipDiameter(d, zVal, haPCoeff, xNom, kCoeff, mn);
                            let dA = NaN;
                            if (daRes.success) {
                                dA = daRes.value; // For both external (positive zVal where daMax = baseTipDia) and internal (negative zVal where daMin = baseTipDia)
                                currentDa = dA;
                            }

                            const tanAlphaN = Math.tan(alphaN * Math.PI / 180);
                            const snMax = mn * (Math.PI / 2 + 2 * resMax.value * tanAlphaN);
                            const snMin = mn * (Math.PI / 2 + 2 * resMin.value * tanAlphaN);

                            if (dbRes.success && dfMaxRes.success && !isNaN(dA)) {
                                const db = dbRes.value;
                                const dF = dfMaxRes.value;

                                // Recommended diameter to avoid thin rim
                                const wholeDepth = Math.abs(dA - dF) / 2;
                                let diRec;
                                if (zVal > 0) { // External
                                    diRec = dF - 2.5 * wholeDepth;
                                } else { // Internal
                                    diRec = dF + 2.5 * wholeDepth;
                                }
                                const diRecEl = document.getElementById('di-rec-' + i);
                                if (diRecEl) {
                                    diRecEl.textContent = Units.format(diRec, 'length', 3);
                                }

                                const cutterX0El = document.getElementById('cutter-x0-' + i);
                                const recX0El = document.getElementById('rec-cutter-x0-' + i);
                                const userX0 = (toolType === 'shaper' && cutterX0El && cutterX0El.value.trim() !== '' && !isNaN(parseFloat(cutterX0El.value)))
                                    ? parseFloat(cutterX0El.value)
                                    : null;

                                const dffRes1 = calculateRootFormDiameterPinionCutter(zVal, mn, alphaN, beta, d, db, snMax, dF, dA, alphaP0, haPCoeff, hfPCoeff, rhoFpCoeff, z0, toolType, userX0);
                                const dffRes2 = calculateRootFormDiameterPinionCutter(zVal, mn, alphaN, beta, d, db, snMin, dF, dA, alphaP0, haPCoeff, hfPCoeff, rhoFpCoeff, z0, toolType, userX0);

                                if (dffRes1.success && dffRes2.success) {
                                    const v1 = dffRes1.value;
                                    const v2 = dffRes2.value;
                                    const maxDff = Math.max(v1, v2);
                                    currentDff = maxDff;
                                    dffDisplay.innerHTML = Units.formatNum(maxDff, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${Units.label('length')}</span>`;
                                    dffDisplay.style.color = '#1b1f26';

                                    const stepsContainer = document.getElementById('dff-steps-' + i);
                                    if (stepsContainer && dffRes1.steps) {
                                        stepsContainer.innerHTML = '';
                                        Object.keys(dffRes1.steps).forEach(key => {
                                            const stepRow = document.createElement('div');
                                            stepRow.className = 'debug-step';
                                            const numSpan = document.createElement('span');
                                            numSpan.className = 'debug-step-num';
                                            numSpan.textContent = key + '.';
                                            const valSpan = document.createElement('span');
                                            valSpan.className = 'debug-step-val';
                                            valSpan.textContent = dffRes1.steps[key];
                                            stepRow.appendChild(numSpan);
                                            stepRow.appendChild(valSpan);
                                            stepsContainer.appendChild(stepRow);
                                        });
                                    }

                                    // 2D Graphics: populate cache and compute profile
                                    const cosBetaG = Math.cos(Math.abs(beta) * Math.PI / 180);
                                    const eqResult = equivalentGearAlphaN0(
                                        zVal, mn, alphaN, beta, d, db,
                                        snMax, dF, dA,
                                        alphaP0, haPCoeff, hfPCoeff, rhoFpCoeff, z0, toolType, userX0
                                    );
                                    if (eqResult.success) {
                                        const maxRootRadiusCoeffEl = document.getElementById('max-root-radius-coeff-' + i);
                                        if (maxRootRadiusCoeffEl) {
                                            maxRootRadiusCoeffEl.textContent = eqResult.value.rhoaP_coeff_max.toFixed(4);
                                        }
                                        if (toolType === 'shaper' && isFinite(eqResult.value.recommended_shaper_x0)) {
                                            const recStr = formatRecX0(eqResult.value.recommended_shaper_x0);
                                            if (recX0El) recX0El.textContent = recStr;
                                            if (cutterX0El) {
                                                cutterX0El.dataset.recValue = recStr;
                                                if (cutterX0El.dataset.userModified !== 'true') {
                                                    cutterX0El.value = recStr;
                                                }
                                            }
                                        } else if (recX0El) {
                                            recX0El.textContent = '--';
                                        }
                                        const diVal = Units.readInputMetric('di' + i, 'length') || 0;
                                        const holeCircle = Units.readInputMetric('hole-circle-' + i, 'length') || 0;
                                        const holeDiameter = Units.readInputMetric('hole-diameter-' + i, 'length') || 0;
                                        const numHoles = parseInt(document.getElementById('num-holes-' + i)?.value, 10) || 0;
                                        const holePattern = { holeCircle, holeDiameter, numHoles };

                                        const stMax = snMax / cosBetaG;
                                        const dmVal = Units.readInputMetric('dm-' + i, 'length') || 0;
                                        const bVal = Units.readInputMetric('b' + i, 'length') || 10;
                                        const gBeta = gearBetas[i - 1] || 0;

                                        // Calculate Measurement Diameter for Span Measurement (dM)
                                        let dMSpan = null;
                                        const kSpannedInputEarly = document.getElementById('k-spanned-' + i);
                                        const kValEarly = kSpannedInputEarly ? parseInt(kSpannedInputEarly.value, 10) : NaN;
                                        if (!isNaN(kValEarly) && kValEarly >= 2 && kValEarly <= Math.floor(0.5 * Math.abs(zVal))) {
                                            const wkRes1Early = calculateSpanMeasurement(mn, alphaN, alphaT, zVal, resMax.value, kValEarly);
                                            const wkRes2Early = calculateSpanMeasurement(mn, alphaN, alphaT, zVal, resMin.value, kValEarly);
                                            if (wkRes1Early.success && wkRes2Early.success) {
                                                const wkMaxE = Math.max(wkRes1Early.value, wkRes2Early.value);
                                                const wkMinE = Math.min(wkRes1Early.value, wkRes2Early.value);
                                                const Wkm = (wkMaxE + wkMinE) / 2;
                                                const dMSpanRes = calculateSpanMeasurementDiameter(db, Wkm, Math.abs(beta), alphaT);
                                                if (dMSpanRes.success) {
                                                    dMSpan = dMSpanRes.value;
                                                }
                                            }
                                        }
                                        const dmSpanLegend = document.getElementById('dm-span-' + i + '-val');
                                        if (dmSpanLegend) {
                                            dmSpanLegend.textContent = dMSpan !== null ? Units.format(dMSpan, 'length', 3) : '--';
                                        }

                                        gearGeomCache[i] = {
                                            z: zVal,
                                            mn: mn,
                                            alpha_t: alphaT,
                                            d: d,
                                            db: db,
                                            st: stMax,
                                            dFf: maxDff,
                                            da: dA,
                                            df: dF,
                                            rhoaP_coeff: rhoFpCoeff,
                                            eqResult: eqResult,
                                            di: diVal,
                                            holePattern: holePattern,
                                            beta: beta,
                                            alphaN: alphaN,
                                            dmVal: dmVal,
                                            dM_span: dMSpan,
                                            kVal: kValEarly
                                        };

                                        if (typeof calculateGearProfile === 'function') {
                                            const profileRes = calculateGearProfile(gearGeomCache[i]);
                                            if (profileRes.success) {
                                                const canvas2d = document.getElementById('canvas-2d-' + i);

                                                if (canvas2d) {
                                                    // Store drawing data in canvasStates so pop-out windows and zoom/pan redraws can access it
                                                    if (!window.canvasStates) window.canvasStates = {};
                                                    if (!window.canvasStates['canvas-2d-' + i]) window.canvasStates['canvas-2d-' + i] = { zoom: 1, offsetX: 0, offsetY: 0 };
                                                    const state2d = window.canvasStates['canvas-2d-' + i];
                                                    state2d.points = profileRes.points;
                                                    state2d.geom = profileRes.geom;
                                                    state2d.di = diVal;
                                                    state2d.holePattern = holePattern;
                                                    _drawGear2D(canvas2d, profileRes.points, profileRes.geom, diVal, holePattern);
                                                }
                                                const canvas3d = document.getElementById('canvas-3d-' + i);
                                                if (canvas3d && typeof _drawGear3D === 'function') {
                                                    const isGraphicsActive = document.getElementById('graphics')?.classList.contains('active');
                                                    if (isGraphicsActive) {
                                                        _drawGear3D(canvas3d, profileRes.points, profileRes.geom, bVal, gBeta, diVal, holePattern);
                                                        if (window.pending3DGears) delete window.pending3DGears[i];
                                                    } else {
                                                        if (!window.pending3DGears) window.pending3DGears = {};
                                                        window.pending3DGears[i] = { canvas3d, points: profileRes.points, geom: profileRes.geom, bVal, gBeta, diVal, holePattern };
                                                    }
                                                }

                                                // Calculate and render cutting tool 2D profiles
                                                gearGeomCache[i].toolType = toolType;
                                                gearGeomCache[i].z0 = z0;
                                                if (typeof calculateToolProfile === 'function') {
                                                    const toolRes = calculateToolProfile(gearGeomCache[i]);
                                                    if (toolRes && toolRes.success) {
                                                        const canvasTool = document.getElementById('canvas-tool-' + i);
                                                        const canvasInMesh = document.getElementById('canvas-inmesh-' + i);

                                                        if (canvasTool) {
                                                            if (!window.canvasStates) window.canvasStates = {};
                                                            if (!window.canvasStates['canvas-tool-' + i]) window.canvasStates['canvas-tool-' + i] = { zoom: 1, offsetX: 0, offsetY: 0 };
                                                            const stateT = window.canvasStates['canvas-tool-' + i];
                                                            stateT.toolPts = toolRes.points;
                                                            stateT.toolRes = toolRes;
                                                            _drawTool2D(canvasTool, toolRes.points, toolRes);
                                                        }

                                                        if (canvasInMesh) {
                                                            if (!window.canvasStates) window.canvasStates = {};
                                                            if (!window.canvasStates['canvas-inmesh-' + i]) window.canvasStates['canvas-inmesh-' + i] = { zoom: 1, offsetX: 0, offsetY: 0, rollPhase: 0 };
                                                            const stateM = window.canvasStates['canvas-inmesh-' + i];
                                                            stateM.gearPts = profileRes.points;
                                                            stateM.toolPts = toolRes.points;
                                                            stateM.gearCache = gearGeomCache[i];
                                                            stateM.toolRes = toolRes;
                                                            _drawInMesh2D(canvasInMesh, profileRes.points, toolRes.points, gearGeomCache[i], toolRes, stateM.rollPhase || 0);
                                                        }

                                                        window.assemblyCache[i] = {
                                                            points: profileRes.points,
                                                            geom: profileRes.geom,
                                                            cache: gearGeomCache[i],
                                                            toolRes: toolRes,
                                                            b: bVal,
                                                            beta: gBeta,
                                                            di: diVal,
                                                            holePattern: holePattern
                                                        };
                                                    }
                                                }
                                            } else {
                                                console.warn('calculateGearProfile gear ' + i + ':', profileRes.error);
                                            }
                                        }
                                    }
                                } else {
                                    dffDisplay.textContent = '--';
                                    dffDisplay.style.color = '#dc3545';
                                    const maxRootRadiusCoeffEl = document.getElementById('max-root-radius-coeff-' + i);
                                    if (maxRootRadiusCoeffEl) maxRootRadiusCoeffEl.textContent = '--';
                                    const stepsContainer = document.getElementById('dff-steps-' + i);
                                    if (stepsContainer) stepsContainer.innerHTML = 'Error in calculation';
                                }
                            } else {
                                dffDisplay.textContent = '--';
                                dffDisplay.style.color = '#6c757d';
                            }
                        } else {
                            dffDisplay.textContent = '--';
                            dffDisplay.style.color = '#6c757d';
                            const maxRootRadiusCoeffEl = document.getElementById('max-root-radius-coeff-' + i);
                            if (maxRootRadiusCoeffEl) maxRootRadiusCoeffEl.textContent = '--';
                            const diRecEl = document.getElementById('di-rec-' + i);
                            if (diRecEl) diRecEl.textContent = '--';
                        }
                    }

                    if (resMax.success) {
                        xeMaxDisplay.textContent = resMax.value.toFixed(4);
                        xeMaxDisplay.style.color = '#1b1f26';
                    } else {
                        xeMaxDisplay.textContent = '--';
                        xeMaxDisplay.style.color = '#dc3545';
                    }

                    if (resMin.success) {
                        xeMinDisplay.textContent = resMin.value.toFixed(4);
                        xeMinDisplay.style.color = '#1b1f26';
                    } else {
                        xeMinDisplay.textContent = '--';
                        xeMinDisplay.style.color = '#dc3545';
                    }

                    // Calculate transverse and normal tooth thickness using xE values
                    if (stMaxDisplay && stMinDisplay && !isNaN(beta)) {
                        const cosBeta = Math.cos(Math.abs(beta) * Math.PI / 180);

                        if (resMax.success) {
                            const stMaxRes = calculateTransverseToothThickness(mn, Math.abs(beta), resMax.value, alphaN);
                            if (stMaxRes.success) {
                                stMaxDisplay.textContent = Units.formatNum(stMaxRes.value, 'length', 3);
                                stMaxDisplay.dataset.metricVal = String(stMaxRes.value);
                                stMaxDisplay.style.color = '#1b1f26';
                                // sn = st * cos(beta)
                                if (snMaxDisplay) {
                                    const snMaxVal = stMaxRes.value * cosBeta;
                                    snMaxDisplay.textContent = Units.formatNum(snMaxVal, 'length', 3);
                                    snMaxDisplay.dataset.metricVal = String(snMaxVal);
                                    snMaxDisplay.style.color = '#1b1f26';
                                }
                            } else {
                                stMaxDisplay.textContent = '--';
                                stMaxDisplay.style.color = '#dc3545';
                                if (snMaxDisplay) { snMaxDisplay.textContent = '--'; snMaxDisplay.style.color = '#dc3545'; }
                            }

                            // V-Circle at Max Tooth Thickness (always uses xE_max)
                            if (dvMaxDisplay) {
                                const d = (Math.abs(zVal) * mn) / cosBeta;
                                const dvRes = calculateVCircleDiameter(d, zVal, resMax.value, mn);
                                if (dvRes.success) {
                                    dvMaxDisplay.textContent = Units.formatNum(dvRes.value, 'length', 3);
                                    dvMaxDisplay.dataset.metricVal = String(dvRes.value);
                                    dvMaxDisplay.style.color = '#1b1f26';
                                } else {
                                    dvMaxDisplay.textContent = '--';
                                    dvMaxDisplay.style.color = '#dc3545';
                                }
                            }
                        } else {
                            stMaxDisplay.textContent = '--';
                            stMaxDisplay.style.color = '#6c757d';
                            if (snMaxDisplay) { snMaxDisplay.textContent = '--'; snMaxDisplay.style.color = '#6c757d'; }
                            if (dvMaxDisplay) { dvMaxDisplay.textContent = '--'; dvMaxDisplay.style.color = '#6c757d'; }
                        }

                        if (resMin.success) {
                            const stMinRes = calculateTransverseToothThickness(mn, Math.abs(beta), resMin.value, alphaN);
                            if (stMinRes.success) {
                                stMinDisplay.textContent = Units.formatNum(stMinRes.value, 'length', 3);
                                stMinDisplay.dataset.metricVal = String(stMinRes.value);
                                stMinDisplay.style.color = '#1b1f26';
                                // sn = st * cos(beta)
                                if (snMinDisplay) {
                                    const snMinVal = stMinRes.value * cosBeta;
                                    snMinDisplay.textContent = Units.formatNum(snMinVal, 'length', 3);
                                    snMinDisplay.dataset.metricVal = String(snMinVal);
                                    snMinDisplay.style.color = '#1b1f26';
                                }
                            } else {
                                stMinDisplay.textContent = '--';
                                stMinDisplay.style.color = '#dc3545';
                                if (snMinDisplay) { snMinDisplay.textContent = '--'; snMinDisplay.style.color = '#dc3545'; }
                            }
                        } else {
                            stMinDisplay.textContent = '--';
                            stMinDisplay.style.color = '#6c757d';
                            if (snMinDisplay) { snMinDisplay.textContent = '--'; snMinDisplay.style.color = '#6c757d'; }
                        }

                        // 7.1. Ball Dimension Calculations
                        const dmInput = document.getElementById('dm-' + i);
                        const dmVal = Units.readInputMetric(dmInput, 'length');
                        const mdMaxDisplay = document.getElementById('md-max-' + i + '-out');
                        const mdMinDisplay = document.getElementById('md-min-' + i + '-out');
                        const mdLabel = document.getElementById('md-' + i + '-label');

                        if (mdMaxDisplay && mdMinDisplay && !isNaN(dmVal) && !isNaN(zVal)) {
                            const isInternal = zVal < 0;
                            const labelBase = isInternal ? 'Dimension Between Balls' : 'Dimension Over Balls';
                            if (mdLabel) mdLabel.innerHTML = `${labelBase} (M<sub>dK</sub>)`;

                            const d = (Math.abs(zVal) * mn) / cosBeta;

                            let mdMaxResult = { success: false };
                            let mdMinResult = { success: false };

                            if (resMax.success && resMin.success) {
                                const stMaxRes = calculateTransverseToothThickness(mn, Math.abs(beta), resMax.value, alphaN);
                                const stMinRes = calculateTransverseToothThickness(mn, Math.abs(beta), resMin.value, alphaN);

                                if (stMaxRes.success && stMinRes.success) {
                                    if (!isInternal) {
                                        mdMaxResult = calculateDimensionOverBalls(zVal, d, Math.abs(beta), alphaN, stMaxRes.value, dmVal);
                                        mdMinResult = calculateDimensionOverBalls(zVal, d, Math.abs(beta), alphaN, stMinRes.value, dmVal);
                                    } else {
                                        // Internal: st_min gives max dimension, st_max gives min dimension
                                        mdMaxResult = calculateDimensionBetweenBalls(zVal, d, Math.abs(beta), alphaN, stMinRes.value, dmVal);
                                        mdMinResult = calculateDimensionBetweenBalls(zVal, d, Math.abs(beta), alphaN, stMaxRes.value, dmVal);
                                    }
                                }
                            }

                            if (mdMaxResult.success) {
                                mdMaxDisplay.textContent = Units.formatNum(mdMaxResult.value, 'length', 3);
                                mdMaxDisplay.style.color = '#1b1f26';
                            } else {
                                mdMaxDisplay.textContent = '--';
                                mdMaxDisplay.style.color = '#dc3545';
                            }

                            if (mdMinResult.success) {
                                mdMinDisplay.textContent = Units.formatNum(mdMinResult.value, 'length', 3);
                                mdMinDisplay.style.color = '#1b1f26';
                            } else {
                                mdMinDisplay.textContent = '--';
                                mdMinDisplay.style.color = '#dc3545';
                            }
                        } else if (mdMaxDisplay && mdMinDisplay) {
                            mdMaxDisplay.textContent = '--';
                            mdMinDisplay.textContent = '--';
                            mdMaxDisplay.style.color = '#6c757d';
                            mdMinDisplay.style.color = '#6c757d';
                        }

                        // 7.2. Span Measurement (Wk) & Usable Teeth Spanned (k_min, k_max)
                        const kMinDisplay = document.getElementById('k-min-' + i + '-out');
                        const kMaxDisplay = document.getElementById('k-max-' + i + '-out');
                        const wkMinDisplay = document.getElementById('wk-min-' + i + '-out');
                        const wkMaxDisplay = document.getElementById('wk-max-' + i + '-out');
                        const kSpannedInput = document.getElementById('k-spanned-' + i);
                        const spanWarnEl = document.getElementById('span-facewidth-warn-' + i);
                        if (!window.spanFeasibilityCache) window.spanFeasibilityCache = {};
                        window.spanFeasibilityCache[i] = null;
                        if (spanWarnEl) { spanWarnEl.style.display = 'none'; spanWarnEl.textContent = ''; }

                        const bNomForSpan = Units.readInputMetric('b' + i, 'length');
                        const bTolForSpanRaw = Units.readInputMetric('b-tol-' + i, 'length');
                        const bTolForSpan = !isNaN(bTolForSpanRaw) ? Math.abs(bTolForSpanRaw) : 0;
                        const bMinForSpan = (!isNaN(bNomForSpan) && bNomForSpan > 0) ? Math.max(0, bNomForSpan - bTolForSpan) : NaN;

                        const absZ = Math.abs(zVal);
                        const kAllowedMin = 2;
                        const kAllowedMax = Math.floor(0.5 * absZ);

                        if (kSpannedInput) {
                            kSpannedInput.min = kAllowedMin;
                            kSpannedInput.max = kAllowedMax;
                        }

                        // Calculate ISO 21771 recommended span tooth count range (capped by helical facewidth)
                        if (!isNaN(zVal) && !isNaN(mn) && !isNaN(alphaN) && !isNaN(alphaT) && !isNaN(xNom) &&
                            !isNaN(currentDff) && !isNaN(currentDa) && !isNaN(currentDb)) {
                            const kRangeRes = calculateSpanToothCountRange(zVal, mn, alphaN, alphaT, Math.abs(beta), xNom, currentDff, currentDa, currentDb, bMinForSpan);
                            if (kRangeRes.success && !kRangeRes.impossible) {
                                if (kMinDisplay) {
                                    kMinDisplay.textContent = kRangeRes.kMin;
                                    kMinDisplay.style.color = '#6c757d';
                                }
                                if (kMaxDisplay) {
                                    kMaxDisplay.textContent = kRangeRes.kMax;
                                    kMaxDisplay.style.color = '#6c757d';
                                }
                            } else if (kRangeRes.success && kRangeRes.impossible) {
                                if (kMinDisplay) { kMinDisplay.textContent = 'N/A'; kMinDisplay.style.color = '#b91c1c'; }
                                if (kMaxDisplay) { kMaxDisplay.textContent = 'N/A'; kMaxDisplay.style.color = '#b91c1c'; }
                            } else {
                                if (kMinDisplay) { kMinDisplay.textContent = '--'; kMinDisplay.style.color = '#6c757d'; }
                                if (kMaxDisplay) { kMaxDisplay.textContent = '--'; kMaxDisplay.style.color = '#6c757d'; }
                            }
                        } else {
                            if (kMinDisplay) { kMinDisplay.textContent = '--'; kMinDisplay.style.color = '#6c757d'; }
                            if (kMaxDisplay) { kMaxDisplay.textContent = '--'; kMaxDisplay.style.color = '#6c757d'; }
                        }

                        // Calculate base tangent length (Wk)
                        const kVal = kSpannedInput ? parseInt(kSpannedInput.value, 10) : NaN;

                        if (!isNaN(kVal) && wkMinDisplay && wkMaxDisplay) {
                            if (kVal < kAllowedMin || kVal > kAllowedMax) {
                                wkMinDisplay.textContent = 'Invalid k';
                                wkMaxDisplay.textContent = `(2-${kAllowedMax})`;
                                wkMinDisplay.style.color = '#dc3545';
                                wkMaxDisplay.style.color = '#dc3545';
                            } else if (resMax.success && resMin.success && !isNaN(alphaT) && !isNaN(mn) && !isNaN(alphaN) && !isNaN(zVal)) {
                                const wkRes1 = calculateSpanMeasurement(mn, alphaN, alphaT, zVal, resMax.value, kVal);
                                const wkRes2 = calculateSpanMeasurement(mn, alphaN, alphaT, zVal, resMin.value, kVal);

                                if (wkRes1.success && wkRes2.success) {
                                    const wkMax = Math.max(wkRes1.value, wkRes2.value);
                                    const wkMin = Math.min(wkRes1.value, wkRes2.value);

                                    wkMinDisplay.textContent = Units.formatNum(wkMin, 'length', 3);
                                    wkMaxDisplay.textContent = Units.formatNum(wkMax, 'length', 3);
                                    wkMinDisplay.style.color = '#1b1f26';
                                    wkMaxDisplay.style.color = '#1b1f26';

                                    // Check helical facewidth feasibility (0.5 * mn per side caution margin)
                                    if (typeof checkSpanFacewidthFeasibility === 'function' && isFinite(bMinForSpan) && bMinForSpan > 0) {
                                        const feas = checkSpanFacewidthFeasibility(wkMax, Math.abs(beta), alphaT, bMinForSpan, 0.5 * mn);
                                        if (feas.success) {
                                            window.spanFeasibilityCache[i] = feas;
                                            if (!feas.isPossible) {
                                                wkMinDisplay.style.color = '#b91c1c';
                                                wkMaxDisplay.style.color = '#b91c1c';
                                                if (spanWarnEl) {
                                                    spanWarnEl.style.display = 'block';
                                                    spanWarnEl.style.color = '#b91c1c';
                                                    spanWarnEl.textContent = `⚠ Span impossible: requires b > ${Units.format(feas.requiredWidth, 'length', 3)} (b_min = ${Units.format(bMinForSpan, 'length', 3)}). Use Dimension Over Balls.`;
                                                }
                                            } else if (feas.isTightEdge) {
                                                if (spanWarnEl) {
                                                    spanWarnEl.style.display = 'block';
                                                    spanWarnEl.style.color = '#b34d00';
                                                    spanWarnEl.textContent = `⚠ Tight edge clearance: ${(Units.format(feas.clearance / 2, 'length', 3))} per side (recommended ≥ ${Units.format(0.5 * mn, 'length', 3)}).`;
                                                }
                                            }
                                        }
                                    }

                                    const Wkm = (wkMax + wkMin) / 2;
                                    const dMSpanRes = calculateSpanMeasurementDiameter(currentDb, Wkm, Math.abs(beta), alphaT);
                                    const dmSpanLegendEl = document.getElementById('dm-span-' + i + '-val');
                                    if (dMSpanRes.success) {
                                        const dmValSpan = dMSpanRes.value;
                                        if (dmSpanLegendEl) dmSpanLegendEl.textContent = Units.format(dmValSpan, 'length', 3);
                                        if (window.canvasStates && window.canvasStates['canvas-2d-' + i] && window.canvasStates['canvas-2d-' + i].geom) {
                                            window.canvasStates['canvas-2d-' + i].geom.dM_span = dmValSpan;
                                            window.canvasStates['canvas-2d-' + i].geom.kVal = kVal;
                                            const c2d = document.getElementById('canvas-2d-' + i);
                                            if (c2d) {
                                                const s2d = window.canvasStates['canvas-2d-' + i];
                                                _drawGear2D(c2d, s2d.points, s2d.geom, s2d.di, s2d.holePattern);
                                            }
                                        }
                                    } else {
                                        if (dmSpanLegendEl) dmSpanLegendEl.textContent = '--';
                                    }
                                } else {
                                    wkMinDisplay.textContent = '--';
                                    wkMaxDisplay.textContent = '--';
                                    wkMinDisplay.style.color = '#dc3545';
                                    wkMaxDisplay.style.color = '#dc3545';
                                    const dmSpanLegendEl = document.getElementById('dm-span-' + i + '-val');
                                    if (dmSpanLegendEl) dmSpanLegendEl.textContent = '--';
                                }
                            } else {
                                wkMinDisplay.textContent = '--';
                                wkMaxDisplay.textContent = '--';
                                wkMinDisplay.style.color = '#6c757d';
                                wkMaxDisplay.style.color = '#6c757d';
                                const dmSpanLegendEl = document.getElementById('dm-span-' + i + '-val');
                                if (dmSpanLegendEl) dmSpanLegendEl.textContent = '--';
                            }
                        } else if (wkMinDisplay && wkMaxDisplay) {
                            wkMinDisplay.textContent = '--';
                            wkMaxDisplay.textContent = '--';
                            wkMinDisplay.style.color = '#6c757d';
                            wkMaxDisplay.style.color = '#6c757d';
                            const dmSpanLegendEl = document.getElementById('dm-span-' + i + '-val');
                            if (dmSpanLegendEl) dmSpanLegendEl.textContent = '--';
                        }
                    }
                } else {
                    xeMaxDisplay.textContent = '--';
                    xeMinDisplay.textContent = '--';
                    xeMaxDisplay.style.color = '#6c757d';
                    xeMinDisplay.style.color = '#6c757d';
                    const dfMaxD = document.getElementById('df-max-' + i + '-out');
                    const dfMinD = document.getElementById('df-min-' + i + '-out');
                    const daMaxD = document.getElementById('da-max-' + i + '-out');
                    const daMinD = document.getElementById('da-min-' + i + '-out');
                    const dffD = document.getElementById('dff-' + i + '-out');
                    const mdMaxD = document.getElementById('md-max-' + i + '-out');
                    const mdMinD = document.getElementById('md-min-' + i + '-out');
                    if (dfMaxD) { dfMaxD.textContent = '--'; dfMaxD.style.color = '#6c757d'; }
                    if (dfMinD) { dfMinD.textContent = '--'; dfMinD.style.color = '#6c757d'; }
                    if (daMaxD) { daMaxD.textContent = '--'; daMaxD.style.color = '#6c757d'; }
                    if (daMinD) { daMinD.textContent = '--'; daMinD.style.color = '#6c757d'; }
                    if (dffD) { dffD.textContent = '--'; dffD.style.color = '#6c757d'; }
                    if (mdMaxD) { mdMaxD.textContent = '--'; mdMaxD.style.color = '#6c757d'; }
                    if (mdMinD) { mdMinD.textContent = '--'; mdMinD.style.color = '#6c757d'; }
                    if (stMaxDisplay) { stMaxDisplay.textContent = '--'; stMaxDisplay.style.color = '#6c757d'; }
                    if (stMinDisplay) { stMinDisplay.textContent = '--'; stMinDisplay.style.color = '#6c757d'; }
                    if (snMaxDisplay) { snMaxDisplay.textContent = '--'; snMaxDisplay.style.color = '#6c757d'; }
                    if (snMinDisplay) { snMinDisplay.textContent = '--'; snMinDisplay.style.color = '#6c757d'; }
                    if (dvMaxDisplay) { dvMaxDisplay.textContent = '--'; dvMaxDisplay.style.color = '#6c757d'; }
                    const kMinD = document.getElementById('k-min-' + i + '-out');
                    const kMaxD = document.getElementById('k-max-' + i + '-out');
                    const wkMinD = document.getElementById('wk-min-' + i + '-out');
                    const wkMaxD = document.getElementById('wk-max-' + i + '-out');
                    const dmSpanLegendD = document.getElementById('dm-span-' + i + '-val');
                    if (kMinD) { kMinD.textContent = '--'; kMinD.style.color = '#6c757d'; }
                    if (kMaxD) { kMaxD.textContent = '--'; kMaxD.style.color = '#6c757d'; }
                    if (wkMinD) { wkMinD.textContent = '--'; wkMinD.style.color = '#6c757d'; }
                    if (wkMaxD) { wkMaxD.textContent = '--'; wkMaxD.style.color = '#6c757d'; }
                    if (dmSpanLegendD) { dmSpanLegendD.textContent = '--'; }
                }
            }
        });
        // 8. Active Root Diameter (dNf), HPSTC/LPSTC (or HPDTC/LPDTC), and Contact Ratios (eps_alpha, eps_beta, eps_gamma) Calculations
        // First calculate min/max facewidth per gear
        const bMinValues = [NaN, NaN, NaN, NaN];
        const bMaxValues = [NaN, NaN, NaN, NaN];
        [1, 2, 3, 4].forEach(i => {
            const bNomEl = document.getElementById('b' + i);
            const bTolEl = document.getElementById('b-tol-' + i);
            const bMinOut = document.getElementById('b-min-' + i + '-out');
            const bMaxOut = document.getElementById('b-max-' + i + '-out');

            const bNom = Units.readInputMetric(bNomEl, 'length');
            const bTolRaw = Units.readInputMetric(bTolEl, 'length');
            const bTol = !isNaN(bTolRaw) ? Math.abs(bTolRaw) : 0;

            if (!isNaN(bNom) && bNom > 0) {
                const bMin = Math.max(0, bNom - bTol);
                const bMax = bNom + bTol;
                bMinValues[i - 1] = bMin;
                bMaxValues[i - 1] = bMax;
                if (bMinOut) {
                    bMinOut.textContent = Units.formatNum(bMin, 'length', 3);
                    bMinOut.style.color = '';
                }
                if (bMaxOut) {
                    bMaxOut.textContent = Units.format(bMax, 'length', 3);
                    bMaxOut.style.color = '';
                }
            } else {
                if (bMinOut) {
                    bMinOut.textContent = '--';
                    bMinOut.style.color = '';
                }
                if (bMaxOut) {
                    bMaxOut.textContent = '--';
                    bMaxOut.style.color = '';
                }
            }
        });

        const dNfResults = [[], [], [], []];
        const hpstcResults = [[], [], [], []];
        const lpstcResults = [[], [], [], []];
        const epsAlphaResults = [[], [], [], []];
        const epsBetaResults = [[], [], [], []];
        const epsGammaResults = [[], [], [], []];
        const awTightResults = [[], [], [], []];
        const dNfTightResults = [[], [], [], []];
        const rootClearanceResults = [[], [], [], []];
        const rootClearanceTightResults = [[], [], [], []];
        const maxSlidingResults = [[], [], [], []];
        window.slidingConditionsCache = { 1: [], 2: [], 3: [], 4: [] };
        const meshContactById = {};

        meshConfigs.forEach(m => {
            const group = document.getElementById('aw-tol-group-' + m.id);
            if (!group || group.classList.contains('hidden')) return;

            const awInput = document.getElementById('aw' + m.id);
            const tolInput = document.getElementById('aw-tol-' + m.id);
            if (!awInput || !tolInput) return;
            const awNom = Units.readInputMetric(awInput, 'length');
            const awTol = Units.readInputMetric(tolInput, 'length') || 0;
            const awValues = [awNom - awTol, awNom + awTol];

            const parseOut = (id) => Units.readOutputMetric(id, 'length');

            const dbA = parseOut('db' + m.gA + '-out');
            const daMinA = parseOut('da-min-' + m.gA + '-out');
            const daMaxA = parseOut('da-max-' + m.gA + '-out');
            const dfMinA = parseOut('df-min-' + m.gA + '-out');
            const dfMaxA = parseOut('df-max-' + m.gA + '-out');
            const zA = parseFloat(document.getElementById('z' + m.gA) ? document.getElementById('z' + m.gA).value : NaN);

            const dbB = parseOut('db' + m.gB + '-out');
            const daMinB = parseOut('da-min-' + m.gB + '-out');
            const daMaxB = parseOut('da-max-' + m.gB + '-out');
            const dfMinB = parseOut('df-min-' + m.gB + '-out');
            const dfMaxB = parseOut('df-max-' + m.gB + '-out');
            const zB = parseFloat(document.getElementById('z' + m.gB) ? document.getElementById('z' + m.gB).value : NaN);

            if (isNaN(daMinA) || isNaN(daMaxA) || isNaN(dbA) || isNaN(zA) ||
                isNaN(daMinB) || isNaN(daMaxB) || isNaN(dbB) || isNaN(zB) || isNaN(awNom)) {
                return;
            }

            const calcDeepest = (awMin, awMax, dbSelf, dbMate, daMinMate, daMaxMate, zSelf, zMate) => {
                let currentAw, currentDaMate;

                if (zSelf > 0 && zMate > 0) {
                    currentAw = awMin;
                    currentDaMate = daMaxMate;
                } else {
                    currentAw = awMax;
                    if (zMate < 0) {
                        currentDaMate = daMinMate;
                    } else {
                        currentDaMate = daMaxMate;
                    }
                }

                if (currentAw <= 0) return null;
                const awRes = calculateWorkingTransversePressureAngle(zSelf, zMate, mn, alphaT, currentAw, beta);
                if (awRes.success) {
                    const res = calculateActiveRootDiameter(currentAw, awRes.value, dbSelf, dbMate, currentDaMate, zSelf);
                    if (res.success) {
                        return res.value;
                    }
                }
                return null;
            };

            const valA = calcDeepest(awValues[0], awValues[1], dbA, dbB, daMinB, daMaxB, zA, zB);
            if (valA !== null) dNfResults[m.gA - 1].push({ mesh: `${m.gA}-${m.gB}`, val: valA });

            const valB = calcDeepest(awValues[0], awValues[1], dbB, dbA, daMinA, daMaxA, zB, zA);
            if (valB !== null) dNfResults[m.gB - 1].push({ mesh: `${m.gA}-${m.gB}`, val: valB });

            // Worst-case (minimum) root clearance at gear Self's root vs mating gear Mate's tip
            const calcWorstRootClearance = (awVal, dfMinSelf, dfMaxSelf, daMinMate, daMaxMate, zSelf, zMate) => {
                if (isNaN(awVal) || isNaN(dfMinSelf) || isNaN(dfMaxSelf) || isNaN(daMinMate) || isNaN(daMaxMate)) return null;
                if (zSelf > 0 && zMate > 0) {
                    // External-External: aw_min - df_max_self/2 - da_max_mate/2
                    return awVal - 0.5 * dfMaxSelf - 0.5 * daMaxMate;
                } else if (zSelf > 0 && zMate < 0) {
                    // External gear root vs Internal ring tip: da_min_int/2 - aw_max - df_max_ext/2
                    return 0.5 * daMinMate - awVal - 0.5 * dfMaxSelf;
                } else if (zSelf < 0 && zMate > 0) {
                    // Internal ring root vs External gear tip: df_min_int/2 - aw_max - da_max_ext/2
                    return 0.5 * dfMinSelf - awVal - 0.5 * daMaxMate;
                }
                return null;
            };

            const awWorstForClearance = (zA > 0 && zB > 0) ? awValues[0] : awValues[1];
            const rcA = calcWorstRootClearance(awWorstForClearance, dfMinA, dfMaxA, daMinB, daMaxB, zA, zB);
            if (rcA !== null) rootClearanceResults[m.gA - 1].push({ mesh: `${m.gA}-${m.gB}`, val: rcA });
            const rcB = calcWorstRootClearance(awWorstForClearance, dfMinB, dfMaxB, daMinA, daMaxA, zB, zA);
            if (rcB !== null) rootClearanceResults[m.gB - 1].push({ mesh: `${m.gA}-${m.gB}`, val: rcB });

            // Calculate Tight Mesh Center Distance and Tight Mesh Active Root Diameter (using minimum tooth thicknesses xE_min, dimensionless)
            const parseDimlessOut = (id) => {
                const el = document.getElementById(id);
                return el && el.textContent !== '--' ? parseFloat(el.textContent) : NaN;
            };
            const xEMinA = parseDimlessOut('xe-min-' + m.gA + '-out');
            const xEMinB = parseDimlessOut('xe-min-' + m.gB + '-out');
            if (!isNaN(xEMinA) && !isNaN(xEMinB) && typeof calculateTightMeshCenterDistance === 'function') {
                const tightRes = calculateTightMeshCenterDistance(zA, zB, mn, alphaN, alphaT, Math.abs(beta), xEMinA, xEMinB);
                if (tightRes && tightRes.success) {
                    const awTight = tightRes.value;
                    const alphaWtTight = tightRes.alpha_wt_tight;
                    const meshTag = `${m.gA}-${m.gB}`;

                    awTightResults[m.gA - 1].push({ mesh: meshTag, val: awTight });
                    awTightResults[m.gB - 1].push({ mesh: meshTag, val: awTight });

                    const daMateForA = (zB < 0) ? daMinB : daMaxB;
                    const dNfTightResA = calculateActiveRootDiameter(awTight, alphaWtTight, dbA, dbB, daMateForA, zA);
                    if (dNfTightResA && dNfTightResA.success) {
                        dNfTightResults[m.gA - 1].push({ mesh: meshTag, val: dNfTightResA.value });
                    }

                    const daMateForB = (zA < 0) ? daMinA : daMaxA;
                    const dNfTightResB = calculateActiveRootDiameter(awTight, alphaWtTight, dbB, dbA, daMateForB, zB);
                    if (dNfTightResB && dNfTightResB.success) {
                        dNfTightResults[m.gB - 1].push({ mesh: meshTag, val: dNfTightResB.value });
                    }

                    const rcTightA = calcWorstRootClearance(awTight, dfMinA, dfMaxA, daMinB, daMaxB, zA, zB);
                    if (rcTightA !== null) rootClearanceTightResults[m.gA - 1].push({ mesh: meshTag, val: rcTightA });
                    const rcTightB = calcWorstRootClearance(awTight, dfMinB, dfMaxB, daMinA, daMaxA, zB, zA);
                    if (rcTightB !== null) rootClearanceTightResults[m.gB - 1].push({ mesh: meshTag, val: rcTightB });
                }
            }

            // Calculate HPSTC/LPSTC (or HPDTC/LPDTC), Transverse Contact Ratio, Overlap Ratio, and Total Contact Ratio across tolerances
            if (typeof calculateMeshContactParameters === 'function') {
                const contactRes = calculateMeshContactParameters(
                    awValues[0], awValues[1],
                    mn, alphaT, beta,
                    dbA, dbB,
                    daMinA, daMaxA,
                    daMinB, daMaxB,
                    zA, zB,
                    bMinValues[m.gA - 1], bMaxValues[m.gA - 1],
                    bMinValues[m.gB - 1], bMaxValues[m.gB - 1]
                );
                if (contactRes && contactRes.success) {
                    meshContactById[m.id] = contactRes;
                    const meshTag = `${m.gA}-${m.gB}`;

                    hpstcResults[m.gA - 1].push({
                        mesh: meshTag,
                        min: contactRes.gear1.hpstcMin,
                        nom: contactRes.gear1.hpstcNom ?? contactRes.gear1.hpstcMean,
                        mean: contactRes.gear1.hpstcMean,
                        max: contactRes.gear1.hpstcMax,
                        isDoubleTooth: contactRes.isDoubleToothContact
                    });
                    lpstcResults[m.gA - 1].push({
                        mesh: meshTag,
                        min: contactRes.gear1.lpstcMin,
                        nom: contactRes.gear1.lpstcNom ?? contactRes.gear1.lpstcMean,
                        mean: contactRes.gear1.lpstcMean,
                        max: contactRes.gear1.lpstcMax,
                        isDoubleTooth: contactRes.isDoubleToothContact
                    });
                    epsAlphaResults[m.gA - 1].push({
                        mesh: meshTag,
                        min: contactRes.epsAlphaMin,
                        max: contactRes.epsAlphaMax,
                        mean: contactRes.epsAlphaMean,
                        isLow: contactRes.isLowContactRatio
                    });
                    epsBetaResults[m.gA - 1].push({
                        mesh: meshTag,
                        min: contactRes.epsBetaMin,
                        max: contactRes.epsBetaMax,
                        mean: contactRes.epsBetaMean
                    });
                    epsGammaResults[m.gA - 1].push({
                        mesh: meshTag,
                        min: contactRes.epsGammaMin,
                        max: contactRes.epsGammaMax,
                        mean: contactRes.epsGammaMean,
                        isLow: contactRes.isLowTotalContactRatio
                    });

                    hpstcResults[m.gB - 1].push({
                        mesh: meshTag,
                        min: contactRes.gear2.hpstcMin,
                        nom: contactRes.gear2.hpstcNom ?? contactRes.gear2.hpstcMean,
                        mean: contactRes.gear2.hpstcMean,
                        max: contactRes.gear2.hpstcMax,
                        isDoubleTooth: contactRes.isDoubleToothContact
                    });
                    lpstcResults[m.gB - 1].push({
                        mesh: meshTag,
                        min: contactRes.gear2.lpstcMin,
                        nom: contactRes.gear2.lpstcNom ?? contactRes.gear2.lpstcMean,
                        mean: contactRes.gear2.lpstcMean,
                        max: contactRes.gear2.lpstcMax,
                        isDoubleTooth: contactRes.isDoubleToothContact
                    });
                    epsAlphaResults[m.gB - 1].push({
                        mesh: meshTag,
                        min: contactRes.epsAlphaMin,
                        max: contactRes.epsAlphaMax,
                        mean: contactRes.epsAlphaMean,
                        isLow: contactRes.isLowContactRatio
                    });
                    epsBetaResults[m.gB - 1].push({
                        mesh: meshTag,
                        min: contactRes.epsBetaMin,
                        max: contactRes.epsBetaMax,
                        mean: contactRes.epsBetaMean
                    });
                    epsGammaResults[m.gB - 1].push({
                        mesh: meshTag,
                        min: contactRes.epsGammaMin,
                        max: contactRes.epsGammaMax,
                        mean: contactRes.epsGammaMean,
                        isLow: contactRes.isLowTotalContactRatio
                    });
                }
            }

            // Calculate Nominal Sliding Conditions (ISO 21771:2007 Section 5.6: v_g, K_g, zeta)
            if (typeof calculateSlidingConditions === 'function' && awNom > 0) {
                const awNomRes = calculateWorkingTransversePressureAngle(zA, zB, mn, alphaT, awNom, Math.abs(beta));
                const cosBetaAbs = Math.cos(Math.abs(beta) * Math.PI / 180);
                const p_btNom = (cosBetaAbs > 0) ? (Math.PI * mn * Math.cos(alphaT * Math.PI / 180)) / cosBetaAbs : NaN;
                const daNomA = (zA > 0) ? daMaxA : daMinA;
                const daNomB = (zB > 0) ? daMaxB : daMinB;

                // Determine effective rotational speed of gear A in the mesh frame (carrier-relative for planetary)
                const configVal = document.getElementById('gear-config')?.value || 'pair';
                let nA_eff = Math.abs(parseFloat(document.getElementById('speed-' + m.gA)?.value) || 0);
                if (configVal === 'planetary') {
                    const nSun = Math.abs(parseFloat(document.getElementById('speed-1')?.value) || 0);
                    const nCarrier = Math.abs(parseFloat(document.getElementById('speed-2')?.value) || 0);
                    const nRelSun = Math.abs(nSun - nCarrier);
                    if (m.gA === 1 && m.gB === 2) {
                        nA_eff = nRelSun;
                    } else if (m.gA === 2 && m.gB === 3) {
                        const zSunAbs = Math.abs(parseFloat(document.getElementById('z1')?.value) || 0);
                        const zPlanetAbs = Math.abs(parseFloat(document.getElementById('z2')?.value) || 0);
                        nA_eff = (zPlanetAbs > 0) ? (nRelSun * zSunAbs / zPlanetAbs) : 0;
                    }
                }

                if (awNomRes && awNomRes.success && !isNaN(p_btNom) && p_btNom > 0) {
                    const slideRes = calculateSlidingConditions(
                        awNom, awNomRes.value,
                        dbA, dbB,
                        daNomA, daNomB,
                        p_btNom,
                        zA, zB,
                        nA_eff
                    );
                    if (slideRes && slideRes.success) {
                        const meshTag = `${m.gA}-${m.gB}`;
                        const labelA = document.getElementById('mfg-res-title-' + m.gA)?.textContent || ('Gear ' + m.gA);
                        const labelB = document.getElementById('mfg-res-title-' + m.gB)?.textContent || ('Gear ' + m.gB);

                        maxSlidingResults[m.gA - 1].push({
                            mesh: meshTag,
                            val: slideRes.gear1.maxAbsZeta,
                            interference: slideRes.gear1.interference
                        });
                        maxSlidingResults[m.gB - 1].push({
                            mesh: meshTag,
                            val: slideRes.gear2.maxAbsZeta,
                            interference: slideRes.gear2.interference
                        });

                        window.slidingConditionsCache[m.gA].push({
                            meshTag,
                            gearNum: m.gA,
                            mateNum: m.gB,
                            gearLabel: labelA,
                            mateLabel: labelB,
                            role: 'gear1',
                            data: slideRes
                        });
                        window.slidingConditionsCache[m.gB].push({
                            meshTag,
                            gearNum: m.gB,
                            mateNum: m.gA,
                            gearLabel: labelB,
                            mateLabel: labelA,
                            role: 'gear2',
                            data: slideRes
                        });
                    }
                }
            }
        });

        [1, 2, 3, 4].forEach(i => {
            const out = document.getElementById('dnf-' + i + '-out');
            const reserveOut = document.getElementById('reserve-' + i + '-out');
            const dffEl = document.getElementById('dff-' + i + '-out');
            const dffVal = Units.readOutputMetric(dffEl, 'length');
            const zInput = document.getElementById('z' + i);
            const zVal = zInput ? parseFloat(zInput.value) : NaN;
            const isActive = !isNaN(zVal);
            const lenUnit = Units.label('length');

            if (out) {
                const resArray = dNfResults[i - 1];
                if (resArray.length > 0) {
                    if (resArray.length === 1) {
                        out.innerHTML = Units.formatNum(resArray[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        out.innerHTML = resArray.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    out.style.color = '#1b1f26';
                } else {
                    out.textContent = '--';
                    out.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Update 2D Gear Profile canvas with minimum active root diameter (dNf)
            if (window.canvasStates && window.canvasStates['canvas-2d-' + i] && window.canvasStates['canvas-2d-' + i].geom) {
                const resArray = dNfResults[i - 1];
                const minDNf = (resArray && resArray.length > 0)
                    ? Math.min(...resArray.map(r => r.val))
                    : null;
                window.canvasStates['canvas-2d-' + i].geom.dNf = minDNf;
                const c2d = document.getElementById('canvas-2d-' + i);
                if (c2d && typeof _drawGear2D === 'function') {
                    const s2d = window.canvasStates['canvas-2d-' + i];
                    _drawGear2D(c2d, s2d.points, s2d.geom, s2d.di, s2d.holePattern);
                }
            }

            if (reserveOut) {
                const resArray = dNfResults[i - 1];
                if (resArray.length > 0 && !isNaN(dffVal) && !isNaN(zVal) && zVal !== 0) {
                    const reserves = resArray.map(r => {
                        const rRes = (typeof calculateReserve === 'function')
                            ? calculateReserve(r.val, dffVal, zVal)
                            : { success: true, value: (zVal > 0 ? (r.val - dffVal) : (dffVal - r.val)) / 2 };
                        return { mesh: r.mesh, val: rRes.value };
                    });
                    const anyNegative = reserves.some(r => r.val < 0);
                    if (reserves.length === 1) {
                        reserveOut.innerHTML = Units.formatNum(reserves[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        reserveOut.innerHTML = reserves.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px; color:${r.val < 0 ? '#dc3545' : '#1b1f26'};">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    reserveOut.style.color = anyNegative ? '#dc3545' : '#1b1f26';
                } else {
                    reserveOut.textContent = '--';
                    reserveOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Root Clearance (worst-case operating)
            const rootClearanceOut = document.getElementById('root-clearance-' + i + '-out');
            if (rootClearanceOut) {
                const rcArr = rootClearanceResults[i - 1];
                if (rcArr.length > 0) {
                    const anyNegative = rcArr.some(r => r.val < 0);
                    if (rcArr.length === 1) {
                        rootClearanceOut.innerHTML = Units.formatNum(rcArr[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        rootClearanceOut.innerHTML = rcArr.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px; color:${r.val < 0 ? '#dc3545' : '#1b1f26'};">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    rootClearanceOut.style.color = anyNegative ? '#dc3545' : '#1b1f26';
                } else {
                    rootClearanceOut.textContent = '--';
                    rootClearanceOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate HPSTC / HPDTC
            const hpstcOut = document.getElementById('hpstc-' + i + '-out');
            const hpstcLabel = document.getElementById('hpstc-' + i + '-label');
            const hpstcArr = hpstcResults[i - 1];
            if (hpstcOut) {
                if (hpstcArr.length > 0) {
                    const allDouble = hpstcArr.every(r => r.isDoubleTooth);
                    const anyDouble = hpstcArr.some(r => r.isDoubleTooth);
                    if (hpstcLabel) {
                        if (allDouble) {
                            hpstcLabel.textContent = 'HPDTC';
                            hpstcLabel.title = 'Highest Point of Double Tooth Contact (nominal)';
                        } else if (anyDouble) {
                            hpstcLabel.textContent = 'HPSTC / HPDTC';
                            hpstcLabel.title = 'Highest Point of Single / Double Tooth Contact (nominal)';
                        } else {
                            hpstcLabel.textContent = 'HPSTC';
                            hpstcLabel.title = 'Highest Point of Single Tooth Contact (nominal)';
                        }
                    }

                    if (hpstcArr.length === 1) {
                        const r = hpstcArr[0];
                        hpstcOut.innerHTML = `${Units.formatNum(r.nom, 'length', 3)} <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        hpstcOut.innerHTML = hpstcArr.map(r => {
                            const tag = (!allDouble && anyDouble) ? ` (${r.isDoubleTooth ? 'HPDTC' : 'HPSTC'})` : '';
                            return `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}${tag}: ${Units.formatNum(r.nom, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`;
                        }).join('');
                    }
                    hpstcOut.style.color = '#1b1f26';
                } else {
                    if (hpstcLabel) {
                        hpstcLabel.textContent = 'HPSTC';
                        hpstcLabel.title = 'Highest Point of Single Tooth Contact (nominal)';
                    }
                    hpstcOut.textContent = '--';
                    hpstcOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate LPSTC / LPDTC
            const lpstcOut = document.getElementById('lpstc-' + i + '-out');
            const lpstcLabel = document.getElementById('lpstc-' + i + '-label');
            const lpstcArr = lpstcResults[i - 1];
            if (lpstcOut) {
                if (lpstcArr.length > 0) {
                    const allDouble = lpstcArr.every(r => r.isDoubleTooth);
                    const anyDouble = lpstcArr.some(r => r.isDoubleTooth);
                    if (lpstcLabel) {
                        if (allDouble) {
                            lpstcLabel.textContent = 'LPDTC';
                            lpstcLabel.title = 'Lowest Point of Double Tooth Contact (nominal)';
                        } else if (anyDouble) {
                            lpstcLabel.textContent = 'LPSTC / LPDTC';
                            lpstcLabel.title = 'Lowest Point of Single / Double Tooth Contact (nominal)';
                        } else {
                            lpstcLabel.textContent = 'LPSTC';
                            lpstcLabel.title = 'Lowest Point of Single Tooth Contact (nominal)';
                        }
                    }

                    if (lpstcArr.length === 1) {
                        const r = lpstcArr[0];
                        lpstcOut.innerHTML = `${Units.formatNum(r.nom, 'length', 3)} <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        lpstcOut.innerHTML = lpstcArr.map(r => {
                            const tag = (!allDouble && anyDouble) ? ` (${r.isDoubleTooth ? 'LPDTC' : 'LPSTC'})` : '';
                            return `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}${tag}: ${Units.formatNum(r.nom, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`;
                        }).join('');
                    }
                    lpstcOut.style.color = '#1b1f26';
                } else {
                    if (lpstcLabel) {
                        lpstcLabel.textContent = 'LPSTC';
                        lpstcLabel.title = 'Lowest Point of Single Tooth Contact (nominal)';
                    }
                    lpstcOut.textContent = '--';
                    lpstcOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Transverse Contact Ratio (eps_alpha, 3 decimal places)
            const epsOut = document.getElementById('eps-alpha-' + i + '-out');
            const epsArr = epsAlphaResults[i - 1];
            if (epsOut) {
                if (epsArr.length > 0) {
                    if (epsArr.length === 1) {
                        const r = epsArr[0];
                        const warnHTML = r.isLow
                            ? `<div style="color: #dc3545; font-size: 0.85rem; font-weight: 600; margin-top: 2px;">&#9888; &epsilon;<sub>&alpha;</sub> &lt; 1.0</div>`
                            : '';
                        epsOut.innerHTML = `${r.min.toFixed(3)} <span style="color: #6c757d; margin: 0 6px;">/</span> ${r.max.toFixed(3)}${warnHTML}`;
                    } else {
                        epsOut.innerHTML = epsArr.map(r => {
                            const warnHTML = r.isLow
                                ? ` <span style="color: #dc3545; font-size: 0.85rem; font-weight: 600;">(&#9888; &epsilon;<sub>&alpha;</sub> &lt; 1.0)</span>`
                                : '';
                            return `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${r.min.toFixed(3)} <span style="color:#6c757d;">/</span> ${r.max.toFixed(3)}${warnHTML}</div>`;
                        }).join('');
                    }
                    epsOut.style.color = epsArr.some(r => r.isLow) ? '#dc3545' : '#1b1f26';
                } else {
                    epsOut.textContent = '--';
                    epsOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Overlap Ratio (eps_beta, 3 decimal places)
            const epsBetaOut = document.getElementById('eps-beta-' + i + '-out');
            const epsBetaArr = epsBetaResults[i - 1];
            if (epsBetaOut) {
                if (epsBetaArr.length > 0) {
                    if (epsBetaArr.length === 1) {
                        const r = epsBetaArr[0];
                        epsBetaOut.innerHTML = `${r.min.toFixed(3)} <span style="color: #6c757d; margin: 0 6px;">/</span> ${r.max.toFixed(3)}`;
                    } else {
                        epsBetaOut.innerHTML = epsBetaArr.map(r => {
                            return `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${r.min.toFixed(3)} <span style="color:#6c757d;">/</span> ${r.max.toFixed(3)}</div>`;
                        }).join('');
                    }
                    epsBetaOut.style.color = '#1b1f26';
                } else {
                    epsBetaOut.textContent = '--';
                    epsBetaOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Total Contact Ratio (eps_gamma, 3 decimal places, warning if < 1.0)
            const epsGammaOut = document.getElementById('eps-gamma-' + i + '-out');
            const epsGammaArr = epsGammaResults[i - 1];
            if (epsGammaOut) {
                if (epsGammaArr.length > 0) {
                    if (epsGammaArr.length === 1) {
                        const r = epsGammaArr[0];
                        const warnHTML = r.isLow
                            ? `<div style="color: #dc3545; font-size: 0.85rem; font-weight: 600; margin-top: 2px;">&#9888; &epsilon;<sub>&gamma;</sub> &lt; 1.0</div>`
                            : '';
                        epsGammaOut.innerHTML = `${r.min.toFixed(3)} <span style="color: #6c757d; margin: 0 6px;">/</span> ${r.max.toFixed(3)}${warnHTML}`;
                    } else {
                        epsGammaOut.innerHTML = epsGammaArr.map(r => {
                            const warnHTML = r.isLow
                                ? ` <span style="color: #dc3545; font-size: 0.85rem; font-weight: 600;">(&#9888; &epsilon;<sub>&gamma;</sub> &lt; 1.0)</span>`
                                : '';
                            return `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${r.min.toFixed(3)} <span style="color:#6c757d;">/</span> ${r.max.toFixed(3)}${warnHTML}</div>`;
                        }).join('');
                    }
                    epsGammaOut.style.color = epsGammaArr.some(r => r.isLow) ? '#dc3545' : '#1b1f26';
                } else {
                    epsGammaOut.textContent = '--';
                    epsGammaOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Tight Mesh Center Distance
            const awTightOut = document.getElementById('aw-tight-' + i + '-out');
            const awTightArr = awTightResults[i - 1];
            if (awTightOut) {
                if (awTightArr.length > 0) {
                    if (awTightArr.length === 1) {
                        awTightOut.innerHTML = Units.formatNum(awTightArr[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        awTightOut.innerHTML = awTightArr.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    awTightOut.style.color = '#1b1f26';
                } else {
                    awTightOut.textContent = '--';
                    awTightOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Tight Mesh Active Root Diameter and Tight Mesh Reserve
            const dnfTightOut = document.getElementById('dnf-tight-' + i + '-out');
            const reserveTightOut = document.getElementById('reserve-tight-' + i + '-out');
            const dnfTightArr = dNfTightResults[i - 1];
            if (gearGeomCache[i]) {
                // Store minimum dNf from Calculated Manufacturing Results (across all meshes)
                const nomArr = dNfResults[i - 1] || [];
                const vals = nomArr.map(r => r.val).filter(v => isFinite(v) && v > 0);
                if (vals.length > 0) {
                    gearGeomCache[i].dNfMin = Math.min(...vals);
                }
            }
            if (dnfTightOut) {
                if (dnfTightArr.length > 0) {
                    if (dnfTightArr.length === 1) {
                        dnfTightOut.innerHTML = Units.formatNum(dnfTightArr[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        dnfTightOut.innerHTML = dnfTightArr.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    dnfTightOut.style.color = '#1b1f26';
                } else {
                    dnfTightOut.textContent = '--';
                    dnfTightOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            if (reserveTightOut) {
                if (dnfTightArr.length > 0 && !isNaN(dffVal) && !isNaN(zVal) && zVal !== 0) {
                    const reservesTight = dnfTightArr.map(r => {
                        const rRes = (typeof calculateReserve === 'function')
                            ? calculateReserve(r.val, dffVal, zVal)
                            : { success: true, value: (zVal > 0 ? (r.val - dffVal) : (dffVal - r.val)) / 2 };
                        return { mesh: r.mesh, val: rRes.value };
                    });
                    const anyNegative = reservesTight.some(r => r.val < 0);
                    if (reservesTight.length === 1) {
                        reserveTightOut.innerHTML = Units.formatNum(reservesTight[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        reserveTightOut.innerHTML = reservesTight.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px; color:${r.val < 0 ? '#dc3545' : '#1b1f26'};">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    reserveTightOut.style.color = anyNegative ? '#dc3545' : '#1b1f26';
                } else {
                    reserveTightOut.textContent = '--';
                    reserveTightOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Tight Mesh Root Clearance
            const rootClearanceTightOut = document.getElementById('root-clearance-tight-' + i + '-out');
            if (rootClearanceTightOut) {
                const rcTightArr = rootClearanceTightResults[i - 1];
                if (rcTightArr.length > 0) {
                    const anyNegative = rcTightArr.some(r => r.val < 0);
                    if (rcTightArr.length === 1) {
                        rootClearanceTightOut.innerHTML = Units.formatNum(rcTightArr[0].val, 'length', 3) + ` <span style="font-size: 0.9rem; color: #6c757d; margin-left: 3px;">${lenUnit}</span>`;
                    } else {
                        rootClearanceTightOut.innerHTML = rcTightArr.map(r => `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px; color:${r.val < 0 ? '#dc3545' : '#1b1f26'};">M${r.mesh}: ${Units.formatNum(r.val, 'length', 3)} <span style="font-size: 0.85rem; color: #6c757d;">${lenUnit}</span></div>`).join('');
                    }
                    rootClearanceTightOut.style.color = anyNegative ? '#dc3545' : '#1b1f26';
                } else {
                    rootClearanceTightOut.textContent = '--';
                    rootClearanceTightOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }

            // Populate Max Specific Sliding (|zeta|max, nominal, ISO 21771 Section 5.6.3)
            const maxSlidingOut = document.getElementById('max-sliding-' + i + '-out');
            const slidingArr = maxSlidingResults[i - 1];
            if (maxSlidingOut) {
                if (slidingArr.length > 0) {
                    const anyInterf = slidingArr.some(r => r.interference || !isFinite(r.val));
                    const fmtSlide = (r) => (r.interference || !isFinite(r.val))
                        ? `<span style="color: #dc3545;">&infin; (&#9888; Base Circle)</span>`
                        : r.val.toFixed(3);
                    if (slidingArr.length === 1) {
                        maxSlidingOut.innerHTML = fmtSlide(slidingArr[0]);
                    } else {
                        maxSlidingOut.innerHTML = slidingArr.map(r =>
                            `<div style="font-size:0.95rem; line-height:1.3; margin-top:2px;">M${r.mesh}: ${fmtSlide(r)}</div>`
                        ).join('');
                    }
                    maxSlidingOut.style.color = anyInterf ? '#dc3545' : '#1b1f26';
                } else {
                    maxSlidingOut.textContent = '--';
                    maxSlidingOut.style.color = isActive ? '#dc3545' : '#6c757d';
                }
            }
        });

        // If the pinned sliding plots popover is open, refresh it with updated data
        if (slidingPopover && slidingPopover.style.display === 'block' && activeSlidingGear !== null) {
            renderSlidingPopoverContent(activeSlidingGear, activeSlidingMeshIdx);
        }

        const canvasAssembly = document.getElementById('canvas-assembly');
        if (canvasAssembly && window.assemblyCache && window.canvasStates) {
            if (!window.canvasStates['canvas-assembly']) window.canvasStates['canvas-assembly'] = { zoom: 1, offsetX: 0, offsetY: 0, rollPhase: 0 };
            const stateA = window.canvasStates['canvas-assembly'];
            if (typeof _drawFullAssembly2D === 'function') {
                _drawFullAssembly2D(canvasAssembly, stateA);
            }
        }

        const canvasAssembly3D = document.getElementById('canvas-assembly-3d');
        if (canvasAssembly3D && window.assemblyCache) {
            const isGraphicsActive = document.getElementById('graphics')?.classList.contains('active');
            if (isGraphicsActive) {
                if (typeof _drawFullAssembly3D === 'function') {
                    _drawFullAssembly3D(canvasAssembly3D);
                }
                window.pending3DAssembly = false;
            } else {
                window.pending3DAssembly = true;
            }
        }
        window.mfgNeedsRefresh = true;
        if (document.getElementById('manufacturing')?.classList.contains('active') && typeof renderManufacturingTab === 'function') {
            renderManufacturingTab();
            window.mfgNeedsRefresh = false;
        }
        window.inspNeedsRefresh = true;
        if (typeof markInspectionTEStale === 'function') markInspectionTEStale();
        if (document.getElementById('inspection')?.classList.contains('active') && typeof renderInspectionTab === 'function') {
            renderInspectionTab();
            window.inspNeedsRefresh = false;
        }

        // Notify any open pop-out windows that new data is available
        if (typeof window.notifyPopouts === 'function') {
            window.notifyPopouts();
        }

        // ==========================================
        // 8. ISO 6336 RATING CALCULATION PIPELINE
        // ==========================================
        window.isoRatingResults = [];
        window.meshAnalysisCache = {};
        const ratingSummaryCardsEl = document.getElementById('rating-summary-cards');

        try {
            // Read Operating Parameters
            const targetLifeHours = parseFloat(document.getElementById('target-life-hours')?.value) || 20000;
            const KA_user = Math.max(1.0, parseFloat(document.getElementById('ka-factor')?.value) || 1.25);
            const Kgamma_user = Math.max(1.0, parseFloat(document.getElementById('k-gamma-factor')?.value) || 1.0);
            const isReversedBendingGlobal = Boolean(document.getElementById('reversed-bending-check')?.checked);

            // Read Lubrication Parameters
            const lubeType = document.getElementById('lube-type')?.value || 'mineral';
            const v40 = parseFloat(document.getElementById('viscosity-grade')?.value) || 220;
            const oilTempRaw = Units.readInputMetric('oil-temp', 'temp');
            const oilTemp = isFinite(oilTempRaw) ? oilTempRaw : 70;
            const lubeMethod = document.getElementById('lube-method')?.value || 'splash';

            // Active mesh definitions based on gear configuration
            const ratingMeshDefs = [];
            if (config === 'pair') {
                ratingMeshDefs.push({
                    id: 1,
                    meshTitle: 'Mesh 1-2 (Pinion–Wheel)',
                    g1: 1,
                    g2: 2,
                    isInternal: false,
                    isPlanetary: false,
                    drawerId: 'rating-drawer-mesh-1',
                    contentId: 'drawer-content-mesh-1'
                });
            } else if (config === '3-train') {
                ratingMeshDefs.push({
                    id: 1,
                    meshTitle: 'Mesh 1-2 (Input–Idler)',
                    g1: 1,
                    g2: 2,
                    isInternal: false,
                    isPlanetary: false,
                    drawerId: 'rating-drawer-mesh-1',
                    contentId: 'drawer-content-mesh-1'
                });
                ratingMeshDefs.push({
                    id: 2,
                    meshTitle: 'Mesh 2-3 (Idler–Output)',
                    g1: 2,
                    g2: 3,
                    isInternal: false,
                    isPlanetary: false,
                    drawerId: 'rating-drawer-mesh-2',
                    contentId: 'drawer-content-mesh-2'
                });
            } else if (config === '4-train') {
                ratingMeshDefs.push({
                    id: 1,
                    meshTitle: 'Mesh 1-2 (Input–Idler 1)',
                    g1: 1,
                    g2: 2,
                    isInternal: false,
                    isPlanetary: false,
                    drawerId: 'rating-drawer-mesh-1',
                    contentId: 'drawer-content-mesh-1'
                });
                ratingMeshDefs.push({
                    id: 2,
                    meshTitle: 'Mesh 2-3 (Idler 1–Idler 2)',
                    g1: 2,
                    g2: 3,
                    isInternal: false,
                    isPlanetary: false,
                    drawerId: 'rating-drawer-mesh-2',
                    contentId: 'drawer-content-mesh-2'
                });
                ratingMeshDefs.push({
                    id: 3,
                    meshTitle: 'Mesh 3-4 (Idler 2–Output)',
                    g1: 3,
                    g2: 4,
                    isInternal: false,
                    isPlanetary: false,
                    drawerId: 'rating-drawer-mesh-3',
                    contentId: 'drawer-content-mesh-3'
                });
            } else if (config === 'planetary') {
                ratingMeshDefs.push({
                    id: 1,
                    meshTitle: 'Sun–Planet Mesh (1-2)',
                    g1: 1,
                    g2: 2,
                    isInternal: false,
                    isPlanetary: true,
                    isSunPlanet: true,
                    drawerId: 'rating-drawer-mesh-1',
                    contentId: 'drawer-content-mesh-1'
                });
                ratingMeshDefs.push({
                    id: 2,
                    meshTitle: 'Planet–Ring Mesh (2-3)',
                    g1: 2,
                    g2: 3,
                    isInternal: true,
                    isPlanetary: true,
                    isPlanetRing: true,
                    drawerId: 'rating-drawer-mesh-2',
                    contentId: 'drawer-content-mesh-2'
                });
            }

            let summaryCardsHTML = '';

            // Calculate each mesh
            ratingMeshDefs.forEach(mesh => {
                const gA = mesh.g1;
                const gB = mesh.g2;

                const zA_raw = parseFloat(document.getElementById('z' + gA)?.value);
                const zB_raw = parseFloat(document.getElementById('z' + gB)?.value);
                const bA = Units.readInputMetric('b' + gA, 'length') || 30;
                const bB = Units.readInputMetric('b' + gB, 'length') || 30;
                const bMesh = Math.min(bA, bB);

                const speedA = Math.abs(parseFloat(document.getElementById('speed-' + gA)?.value) || 0);
                const torqueA = Math.abs(Units.readInputMetric('torque-' + gA, 'torque') || 0);
                const speedB = Math.abs(parseFloat(document.getElementById('speed-' + gB)?.value) || 0);

                const zA = Math.abs(zA_raw);
                const zB = Math.abs(zB_raw);

                if (isNaN(zA) || isNaN(zB) || zA <= 0 || zB <= 0 || isNaN(mn) || mn <= 0) {
                    const drawerContentEl = document.getElementById(mesh.contentId);
                    if (drawerContentEl) {
                        drawerContentEl.innerHTML = '<span style="color:#6c757d; font-style: italic;">Enter module (m<sub>n</sub>) and teeth numbers (z) in Basic Data, then click Calculate All to compute ISO rating factors.</span>';
                    }
                    return;
                }

                // Base & reference pitch diameters
                const cosBetaRef = Math.cos(Math.abs(beta) * Math.PI / 180);
                const d1 = (zA * mn) / cosBetaRef;
                const d2 = (zB * mn) / cosBetaRef;
                const alphaTRad = alphaT * (Math.PI / 180);
                const db1 = d1 * Math.cos(alphaTRad);
                const db2 = d2 * Math.cos(alphaTRad);

                // Tip diameters
                const da1 = Units.readOutputMetric('da-max-' + gA + '-out', 'length') || (d1 + 2 * mn);
                const da2 = Units.readOutputMetric('da-max-' + gB + '-out', 'length') || (d2 + (mesh.isInternal ? -2 * mn : 2 * mn));

                // Working transverse pressure angle & center distance
                let alpha_wt = alphaT;
                let awMesh = (mesh.isInternal ? Math.abs(d2 - d1) : (d1 + d2)) / 2;
                if (mesh.id === 1) {
                    const awVal = Units.readInputMetric('aw1', 'length');
                    if (!isNaN(awVal) && awVal > 0) awMesh = awVal;
                    if (awRes1 && awRes1.success) alpha_wt = awRes1.value;
                } else if (mesh.id === 2) {
                    const awVal = Units.readInputMetric('aw2', 'length');
                    if (!isNaN(awVal) && awVal > 0) awMesh = awVal;
                    if (awRes2 && awRes2.success) alpha_wt = awRes2.value;
                } else if (mesh.id === 3) {
                    const awVal = Units.readInputMetric('aw3', 'length');
                    if (!isNaN(awVal) && awVal > 0) awMesh = awVal;
                    if (awRes3 && awRes3.success) alpha_wt = awRes3.value;
                }

                // Transverse contact ratio eps_alpha
                let eps_alpha = 1.5;
                if (meshContactById[mesh.id] && meshContactById[mesh.id].success) {
                    eps_alpha = Math.max(1.05, meshContactById[mesh.id].epsAlphaMean);
                } else {
                    const pbt = Math.PI * mn * Math.cos(alphaTRad) / cosBetaRef;
                    const awtRad = alpha_wt * (Math.PI / 180);
                    try {
                        const gB_sign = zB_raw / Math.abs(zB_raw);
                        const t1Term = Math.max(0, Math.pow(da1, 2) - Math.pow(db1, 2));
                        const t2Term = Math.max(0, Math.pow(da2, 2) - Math.pow(db2, 2));
                        const gAction = 0.5 * Math.sqrt(t1Term) + 0.5 * gB_sign * Math.sqrt(t2Term) - gB_sign * awMesh * Math.sin(awtRad);
                        if (pbt > 0 && gAction > 0) {
                            eps_alpha = Math.max(1.05, gAction / pbt);
                        }
                    } catch (e) {
                        eps_alpha = 1.5;
                    }
                }

                // Overlap ratio eps_beta = b * sin(|beta|) / (pi * mn)
                const eps_beta = (meshContactById[mesh.id] && meshContactById[mesh.id].success)
                    ? meshContactById[mesh.id].epsBetaMean
                    : ((Math.abs(beta) > 0) ? (bMesh * Math.sin(Math.abs(beta) * Math.PI / 180)) / (Math.PI * mn) : 0);

                // Tangential load Ft (N) at reference diameter d1
                // For planetary meshes with N_p planets, load splits across planets:
                const numPlanetsVal = (config === 'planetary') ? (parseInt(document.getElementById('num-planets')?.value, 10) || 3) : 1;
                let FtMesh;
                let vPitch;
                let effSpeedA = speedA;
                let effSpeedB = speedB;

                if (mesh.isPlanetary) {
                    const zS = Math.abs(parseFloat(document.getElementById('z1')?.value) || 1);
                    const zP = Math.abs(parseFloat(document.getElementById('z2')?.value) || 1);
                    const zR = Math.abs(parseFloat(document.getElementById('z3')?.value) || 1);
                    const nSun = Math.abs(parseFloat(document.getElementById('speed-1')?.value) || 0);
                    const tSun = Math.abs(Units.readInputMetric('torque-1', 'torque') || 0);
                    const nCarrier = Math.abs(parseFloat(document.getElementById('speed-2')?.value) || 0);
                    const dSun = (zS * mn) / cosBetaRef;

                    // Tangential force transmitted per planet mesh:
                    FtMesh = (tSun > 0 && dSun > 0) ? (2000.0 * tSun) / (dSun * numPlanetsVal) : 1000.0;

                    // Pitch line velocity relative to carrier:
                    const nRelSun = Math.abs(nSun - nCarrier);
                    vPitch = (Math.PI * dSun * nRelSun) / 60000.0;

                    const nPlanetRel = zP > 0 ? (nRelSun * zS / zP) : 0;

                    if (mesh.isSunPlanet) {
                        effSpeedA = nRelSun;
                        effSpeedB = nPlanetRel;
                    } else if (mesh.isPlanetRing) {
                        effSpeedA = nPlanetRel;
                        effSpeedB = nCarrier;
                    }
                } else {
                    FtMesh = (torqueA > 0 && d1 > 0) ? (2000.0 * torqueA) / d1 : 1000.0;
                    vPitch = (Math.PI * d1 * speedA) / 60000.0;
                }

                // Flank tolerance class
                const qClassA = parseInt(document.getElementById('quality-grade-' + gA)?.value, 10) || 6;
                const qClassB = parseInt(document.getElementById('quality-grade-' + gB)?.value, 10) || 6;
                const tolClass = Math.round((qClassA + qClassB) / 2);

                // Material limits from ISO-6336-5 outputs
                const matA = document.getElementById('mat' + gA)?.value || 'Eh';
                const matB = document.getElementById('mat' + gB)?.value || 'Eh';
                const sigHlimA = Units.readOutputMetric('sigma-H-lim-' + gA + '-out', 'stress') || 1500;
                const sigHlimB = Units.readOutputMetric('sigma-H-lim-' + gB + '-out', 'stress') || 1500;
                const sigFlimA = Units.readOutputMetric('sigma-F-lim-' + gA + '-out', 'stress') || 430;
                const sigFlimB = Units.readOutputMetric('sigma-F-lim-' + gB + '-out', 'stress') || 430;

                // Shaft and mounting defaults / inputs
                const dshInputA = Units.readInputMetric('dsh-' + gA, 'length');
                const lSpanInputA = Units.readInputMetric('l-span-' + gA, 'length');
                const sOffsetInputA = Units.readInputMetric('s-offset-' + gA, 'length');
                const mountTypeA = document.getElementById('mount-type-' + gA)?.value || 'symmetric';

                const dshA = (!isNaN(dshInputA) && dshInputA > 0) ? dshInputA : (0.85 * d1);
                const lSpanA = (!isNaN(lSpanInputA) && lSpanInputA > 0) ? lSpanInputA : (2.0 * bA + 40.0);
                const sOffsetA = (!isNaN(sOffsetInputA)) ? sOffsetInputA : (0.1 * lSpanA);
                const KprimeA = (mountTypeA === 'cantilever') ? 0.95 : 0.48;

                // Tooth root tool profile parameters for Gear A and Gear B
                const hfpCoeffA = parseFloat(document.getElementById('dedendum-coeff-' + gA)?.value) || 1.25;
                const hfpCoeffB = parseFloat(document.getElementById('dedendum-coeff-' + gB)?.value) || 1.25;
                const rhofpCoeffA = parseFloat(document.getElementById('root-radius-coeff-' + gA)?.value) || 0.38;
                const rhofpCoeffB = parseFloat(document.getElementById('root-radius-coeff-' + gB)?.value) || 0.38;

                // ISO 6336-1: Mesh stiffness
                const resStiff = calculateToothStiffness_B({
                    z1: zA,
                    z2: zB,
                    beta: Math.abs(beta),
                    x1: parseFloat(document.getElementById('x' + gA)?.value) || 0,
                    x2: parseFloat(document.getElementById('x' + gB)?.value) || 0,
                    eps_alpha: eps_alpha,
                    b: bMesh,
                    Ft: FtMesh,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    hfp_mn: hfpCoeffA,
                    alpha_Pn: alphaN
                });
                const c_gamma_alpha = resStiff.success ? resStiff.c_gamma_alpha : 20.0;
                const c_gamma_beta = resStiff.success ? resStiff.c_gamma_beta : 17.0;

                // Lightweight snapshot for on-demand Modifications & STE tab (does NOT run STE solver here)
                const g1Cache = gearGeomCache[gA] || {};
                const g2Cache = gearGeomCache[gB] || {};
                const xValA = (gA === 1)
                    ? (parseFloat(document.getElementById('x1')?.value) || 0)
                    : (parseFloat(document.getElementById('x' + gA + '-out')?.textContent) || 0);
                const xValB = (gB === 1)
                    ? (parseFloat(document.getElementById('x1')?.value) || 0)
                    : (parseFloat(document.getElementById('x' + gB + '-out')?.textContent) || 0);
                const df1Val = g1Cache.df || Units.readOutputMetric('df-max-' + gA + '-out', 'length') || (d1 - 2.5 * mn);
                const df2Val = g2Cache.df || Units.readOutputMetric('df-max-' + gB + '-out', 'length') || (d2 + (mesh.isInternal ? 2.5 * mn : -2.5 * mn));
                const di1Val = Units.readInputMetric('di' + gA, 'length') || 0;
                const di2Val = Units.readInputMetric('di' + gB, 'length') || 0;
                const g1LabelMod = (config === 'planetary' && gA === 1) ? 'Gear 1 (Sun)'
                    : ((config === 'planetary' && gA === 2) ? 'Gear 2 (Planet)' : `Gear ${gA}`);
                const g2LabelMod = (config === 'planetary' && gB === 2) ? 'Gear 2 (Planet)'
                    : ((config === 'planetary' && gB === 3) ? 'Gear 3 (Ring)' : `Gear ${gB}`);

                window.meshAnalysisCache[mesh.id] = {
                    id: mesh.id,
                    meshTitle: mesh.meshTitle,
                    gA,
                    gB,
                    gear1Label: g1LabelMod,
                    gear2Label: g2LabelMod,
                    mn,
                    alpha_n: alphaN,
                    alpha_t: alphaT,
                    beta: Math.abs(beta),
                    aw: awMesh,
                    alpha_wt,
                    FtNominal: FtMesh,
                    isoCPrime: resStiff.success ? resStiff.c_prime : null,
                    isoCGammaAlpha: resStiff.success ? resStiff.c_gamma_alpha : null,
                    gear1: { z: zA_raw, d: d1, db: db1, da: da1, df: df1Val, b: bA, x: xValA, st: g1Cache.st || 0, di: di1Val, matKey: matA, qualityGrade: qClassA },
                    gear2: { z: zB_raw, d: d2, db: db2, da: da2, df: df2Val, b: bB, x: xValB, st: g2Cache.st || 0, di: di2Val, matKey: matB, qualityGrade: qClassB }
                };

                // ISO 6336-1: Dynamic factor Kv
                const resKv = calculateDynamicFactor_C({
                    v: Math.max(0.1, vPitch),
                    z1: zA,
                    u: Math.max(1.0, zB / zA),
                    toleranceClass: tolClass,
                    Ft: FtMesh,
                    b: bMesh,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    beta: Math.abs(beta),
                    eps_beta: eps_beta
                });
                const Kv = resKv.success ? resKv.value : 1.15;

                // ISO 6336-1: Face load factors KHbeta and KFbeta
                const resFace = calculateFaceLoadFactors_C({
                    Ft: FtMesh,
                    b: bMesh,
                    d1: d1,
                    dsh: dshA,
                    l: lSpanA,
                    s: sOffsetA,
                    h: 2.25 * mn,
                    c_gamma_beta: c_gamma_beta,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    Kv: Kv,
                    toleranceClass: tolClass,
                    material: matA,
                    sigmaHlim: Math.min(sigHlimA, sigHlimB),
                    v: Math.max(0.1, vPitch),
                    K_prime: KprimeA
                });
                const KHbeta = resFace.success ? resFace.K_Hbeta : 1.15;
                const KFbeta = resFace.success ? resFace.K_Fbeta : 1.12;
                if (window.meshAnalysisCache && window.meshAnalysisCache[mesh.id]) {
                    window.meshAnalysisCache[mesh.id].fsh = resFace.success ? (resFace.fsh || 0) : 0;
                    window.meshAnalysisCache[mesh.id].fma = resFace.success ? (resFace.fma || 0) : 0;
                    window.meshAnalysisCache[mesh.id].ybeta = resFace.success ? (resFace.ybeta || 0) : 0;
                    window.meshAnalysisCache[mesh.id].isoKHbeta = KHbeta;
                }

                // ISO 6336-1: Transverse load factors KHalpha and KFalpha
                const resTrans = calculateTransverseLoadFactors_B({
                    d1: d1,
                    mn: mn,
                    alpha_t: alphaT,
                    eps_alpha: eps_alpha,
                    eps_beta: eps_beta,
                    b: bMesh,
                    Ft: FtMesh,
                    c_gamma_alpha: c_gamma_alpha,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    Kv: Kv,
                    KHbeta: KHbeta,
                    toleranceClass: tolClass,
                    material: matA,
                    sigmaHlim: Math.min(sigHlimA, sigHlimB),
                    v: Math.max(0.1, vPitch)
                });
                const KHalpha = resTrans.success ? resTrans.K_Halpha : 1.05;
                const KFalpha = resTrans.success ? resTrans.K_Falpha : 1.05;

                // Contacts per rev: planets contact both sun and ring => 1 per mesh
                // For sun or ring in planetary with N_p planets: contacts per rev = numPlanetsVal
                const contactsPerRevA = (mesh.isPlanetary && !mesh.isPlanetRing && gA === 1) ? numPlanetsVal : 1;
                const contactsPerRevB = (mesh.isPlanetary && mesh.isPlanetRing && gB === 3) ? numPlanetsVal : 1;

                // Number of load cycles NL1 & NL2 based on target life hours
                const NL1 = Math.max(1e4, effSpeedA * contactsPerRevA * 60.0 * targetLifeHours);
                const NL2 = Math.max(1e4, effSpeedB * contactsPerRevB * 60.0 * targetLifeHours);

                // Reversed Bending Factor YM determination:
                // Rule: If idler (gear 2 for 3-gear train, gear 2 & 3 for 4-gear train, or planet), derate once with YM = 0.7.
                // If global reversed-bending is checked, all gears get YM = 0.7. Do not double-derate (0.7^2).
                const isIdlerA = (config === '3-train' && gA === 2) ||
                    (config === '4-train' && (gA === 2 || gA === 3)) ||
                    (config === 'planetary' && gA === 2);
                const isIdlerB = (config === '3-train' && gB === 2) ||
                    (config === '4-train' && (gB === 2 || gB === 3)) ||
                    (config === 'planetary' && gB === 2);

                const YM1 = (isReversedBendingGlobal || isIdlerA) ? 0.7 : 1.0;
                const YM2 = (isReversedBendingGlobal || isIdlerB) ? 0.7 : 1.0;

                // ISO 6336-2: Surface Durability / Pitting (SH)
                const resPitting = calculateSurfaceDurability({
                    z1: zA,
                    z2: zB,
                    mn: mn,
                    b: bMesh,
                    beta: Math.abs(beta),
                    alpha_n: alphaN,
                    alpha_t: alphaT,
                    alpha_wt: alpha_wt,
                    beta_b: Math.asin(Math.sin(Math.abs(beta) * Math.PI / 180) * Math.cos(alphaN * Math.PI / 180)) * (180 / Math.PI),
                    d1: d1,
                    d2: d2,
                    db1: db1,
                    db2: db2,
                    da1: da1,
                    da2: da2,
                    eps_alpha: eps_alpha,
                    eps_beta: eps_beta,
                    Ft: FtMesh,
                    v: Math.max(0.1, vPitch),
                    NL1: NL1,
                    NL2: NL2,
                    material1: matA,
                    material2: matB,
                    sigmaHlim1: sigHlimA,
                    sigmaHlim2: sigHlimB,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    Kv: Kv,
                    KHbeta: KHbeta,
                    KHalpha: KHalpha,
                    v40: v40,
                    Rz1: 4.0,
                    Rz2: 4.0,
                    isInternal: mesh.isInternal
                });

                // Rim thickness sR and tooth height ht from Mounting Geometry (di)
                const diInputA = Units.readInputMetric('di' + gA, 'length');
                const diInputB = Units.readInputMetric('di' + gB, 'length');
                const dfA = Units.readOutputMetric('df-max-' + gA + '-out', 'length') || (d1 - 2.5 * mn);
                const dfB = Units.readOutputMetric('df-max-' + gB + '-out', 'length') || (d2 + (mesh.isInternal ? 2.5 * mn : -2.5 * mn));

                const ht1 = Math.abs(da1 - dfA) / 2.0;
                const ht2 = Math.abs(da2 - dfB) / 2.0;

                // For external gears (z > 0), sR = (df - di) / 2
                // For internal gears (z < 0), sR = (di - df) / 2
                let sR1 = undefined;
                if (!isNaN(diInputA) && diInputA > 0) {
                    sR1 = (zA_raw > 0) ? (dfA - diInputA) / 2.0 : (diInputA - dfA) / 2.0;
                }
                let sR2 = undefined;
                if (!isNaN(diInputB) && diInputB > 0) {
                    sR2 = (zB_raw > 0) ? (dfB - diInputB) / 2.0 : (diInputB - dfB) / 2.0;
                }

                // ISO 6336-3: Tooth Root Bending Strength (SF)
                const resBending = calculateToothBendingStrength({
                    z1: zA,
                    z2: zB,
                    mn: mn,
                    b: bMesh,
                    beta: Math.abs(beta),
                    alpha_n: alphaN,
                    x1: parseFloat(document.getElementById('x' + gA)?.value) || 0,
                    x2: parseFloat(document.getElementById('x' + gB)?.value) || 0,
                    eps_alpha: eps_alpha,
                    eps_beta: eps_beta,
                    Ft: FtMesh,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    Kv: Kv,
                    KFbeta: KFbeta,
                    KFalpha: KFalpha,
                    material1: matA,
                    material2: matB,
                    sigmaFlim1: sigFlimA,
                    sigmaFlim2: sigFlimB,
                    NL1: NL1,
                    NL2: NL2,
                    hfp_mn1: hfpCoeffA,
                    hfp_mn2: hfpCoeffB,
                    rhofp_mn1: rhofpCoeffA,
                    rhofp_mn2: rhofpCoeffB,
                    sR1: sR1,
                    sR2: sR2,
                    ht1: ht1,
                    ht2: ht2,
                    toleranceClass: tolClass,
                    isInternal: mesh.isInternal,
                    YM1: YM1,
                    YM2: YM2
                });

                // ISO 6336-4: Tooth Flank Fracture Load Capacity (SFF1 and SFF2)
                const hardA = parseFloat(document.getElementById('mat-hard-' + gA)?.value) || 700;
                const hardB = parseFloat(document.getElementById('mat-hard-' + gB)?.value) || 700;
                const coreHardInputA = parseFloat(document.getElementById('core-hard-' + gA)?.value);
                const coreHardInputB = parseFloat(document.getElementById('core-hard-' + gB)?.value);
                const coreHardA = (!isNaN(coreHardInputA) && coreHardInputA > 0) ? coreHardInputA : 350;
                const coreHardB = (!isNaN(coreHardInputB) && coreHardInputB > 0) ? coreHardInputB : 350;

                const chdInputA = Units.readInputMetric('chd-' + gA, 'length');
                const chdInputB = Units.readInputMetric('chd-' + gB, 'length');
                const chdA = (!isNaN(chdInputA) && chdInputA > 0) ? chdInputA : (0.2 * mn);
                const chdB = (!isNaN(chdInputB) && chdInputB > 0) ? chdInputB : (0.2 * mn);

                const tffFunc = (typeof calculateToothFlankFracture === 'function')
                    ? calculateToothFlankFracture
                    : (typeof calculateFlankFractureLoad === 'function'
                        ? calculateFlankFractureLoad
                        : (typeof window !== 'undefined' ? (window.calculateToothFlankFracture || window.calculateFlankFractureLoad) : null));

                const resTFF1 = (typeof tffFunc === 'function') ? tffFunc({
                    z1: zA,
                    z2: zB,
                    mn: mn,
                    b: bMesh,
                    alpha_t: alphaT,
                    beta: Math.abs(beta),
                    Ft: FtMesh,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    Kv: Kv,
                    KHalpha: KHalpha,
                    KHbeta: KHbeta,
                    HVsurface: hardA,
                    HVcore: coreHardA,
                    CHD: chdA
                }) : { success: false, S_FF: 1.5 };

                const resTFF2 = (typeof tffFunc === 'function') ? tffFunc({
                    z1: zA,
                    z2: zB,
                    mn: mn,
                    b: bMesh,
                    alpha_t: alphaT,
                    beta: Math.abs(beta),
                    Ft: FtMesh,
                    KA: KA_user,
                    Kgamma: Kgamma_user,
                    Kv: Kv,
                    KHalpha: KHalpha,
                    KHbeta: KHbeta,
                    HVsurface: hardB,
                    HVcore: coreHardB,
                    CHD: chdB
                }) : { success: false, S_FF: 1.5 };

                // Extract final safety factors (nominal single-stage baseline)
                let SH1 = resPitting.success ? resPitting.SH1 : 1.0;
                let SH2 = resPitting.success ? resPitting.SH2 : 1.0;
                let SF1 = resBending.success ? resBending.SF1 : 1.4;
                let SF2 = resBending.success ? resBending.SF2 : 1.4;
                const SFF1 = resTFF1.success ? resTFF1.S_FF : 1.5;
                const SFF2 = resTFF2.success ? resTFF2.S_FF : 1.5;

                // ISO/TS 6336-20 (Flash Temp), -21 (Integral Temp), and -22 (Micropitting Method B)
                const raAVal = Units.readInputMetric('ra-' + gA, 'roughness');
                const raBVal = Units.readInputMetric('ra-' + gB, 'roughness');
                const RaA = (isFinite(raAVal) && raAVal > 0) ? raAVal : 0.8;
                const RaB = (isFinite(raBVal) && raBVal > 0) ? raBVal : 0.8;
                const fzgStage = Math.max(1, parseFloat(document.getElementById('fzg-scuffing-stage')?.value) || 12);
                const mpGrade = document.getElementById('mp-oil-grade')?.value || 'MP-Q';
                const v100Raw = parseFloat(document.getElementById('viscosity-100')?.value);
                const v100Val = (isFinite(v100Raw) && v100Raw > 0) ? v100Raw : undefined;
                const lubeLib = window.ISO6336Lube;
                const matScuffA = lubeLib ? lubeLib.getMaterialScuffingMPFactors(matA) : { XW: 1.0, WW: 1.0 };
                const matScuffB = lubeLib ? lubeLib.getMaterialScuffingMPFactors(matB) : { XW: 1.0, WW: 1.0 };
                const XW_mesh = Math.min(matScuffA.XW, matScuffB.XW);
                const WW_mesh = Math.min(matScuffA.WW, matScuffB.WW);

                // Infer profile modification mode & tip reliefs from Tab 5 Modifications
                const pTypeA = document.getElementById('mod-type-' + gA)?.value || 'none';
                const pTypeB = document.getElementById('mod-type-' + gB)?.value || 'none';
                const hasModA = pTypeA !== 'none';
                const hasModB = pTypeB !== 'none';
                const modModeMesh = (hasModA && hasModB) ? 'both' : (hasModA ? 'pinion_addendum' : (hasModB ? 'wheel_addendum' : 'unmodified'));
                const CaA_um = hasModA ? Math.max(0, Units.readInputMetric('mod-ca-' + gA, 'micro') || Units.readInputMetric('mod-crown-' + gA, 'micro') || 0) : 0;
                const CaB_um = hasModB ? Math.max(0, Units.readInputMetric('mod-ca-' + gB, 'micro') || Units.readInputMetric('mod-crown-' + gB, 'micro') || 0) : 0;

                const commonTriboParams = {
                    z1: zA, z2: mesh.isInternal ? -Math.abs(zB) : zB,
                    isInternal: mesh.isInternal,
                    isPlanetary: mesh.isPlanetary,
                    numPlanets: mesh.isPlanetary ? (parseInt(document.getElementById('num-planets')?.value, 10) || 3) : 1,
                    mn, alpha_n: alphaN, alpha_t: alphaT, alpha_wt: alpha_wt, beta: Math.abs(beta),
                    aw: awMesh, b: bMesh,
                    d1, d2, db1, db2, da1, da2,
                    eps_alpha, eps_beta,
                    Ft: FtMesh, v: Math.max(0.1, vPitch), n1: Math.max(1, effSpeedA),
                    KA: KA_user, Kgamma: Kgamma_user, Kv, KHbeta, KHalpha,
                    c_gamma: c_gamma_alpha,
                    toleranceClass: tolClass,
                    lubeType, lubeMethod, v40, v100: v100Val, oilTemp,
                    Ra1: RaA, Ra2: RaB,
                    fzgStage, mpGrade,
                    XW: XW_mesh, WW: WW_mesh,
                    modMode: modModeMesh, Ca1: CaA_um, Ca2: CaB_um,
                    pinionDrives: true
                };

                const resScuffFlash = (typeof calculateScuffingFlashTemp === 'function')
                    ? calculateScuffingFlashTemp(commonTriboParams)
                    : { success: false };
                const resScuffInt = (typeof calculateScuffingIntegralTemp === 'function')
                    ? calculateScuffingIntegralTemp(commonTriboParams)
                    : { success: false };
                const resMicropit = (typeof calculateMicropitting === 'function')
                    ? calculateMicropitting(commonTriboParams)
                    : { success: false };

                // Expected lifetimes before failure (ISO 6336-6 / S-N curve inversion)
                const fpFactors = resPitting.factors || {};
                const fbFactors = resBending.factors || {};

                // Contact reference permissible stress at ZNT = 1.0
                const znt1_val = fpFactors.ZNT1 || 1.0;
                const znt2_val = fpFactors.ZNT2 || 1.0;
                const sigHP1_ref = znt1_val > 0 ? (resPitting.sigma_HP1 / znt1_val) : (resPitting.sigma_HP1 || 1000);
                const sigHP2_ref = znt2_val > 0 ? (resPitting.sigma_HP2 / znt2_val) : (resPitting.sigma_HP2 || 1000);

                let lifePittingA = (typeof calculateExpectedLifetimePitting === 'function')
                    ? calculateExpectedLifetimePitting({
                        sigma_H: resPitting.sigma_H1,
                        sigma_HP_ref: sigHP1_ref,
                        material: matA,
                        speedRpm: effSpeedA,
                        meshCyclesPerRev: contactsPerRevA
                    })
                    : { formatted: '--' };

                let lifePittingB = (typeof calculateExpectedLifetimePitting === 'function')
                    ? calculateExpectedLifetimePitting({
                        sigma_H: resPitting.sigma_H2,
                        sigma_HP_ref: sigHP2_ref,
                        material: matB,
                        speedRpm: effSpeedB,
                        meshCyclesPerRev: contactsPerRevB
                    })
                    : { formatted: '--' };

                // Bending reference permissible stress at YNT = 1.0
                const ynt1_val = fbFactors.YNT1 || 1.0;
                const ynt2_val = fbFactors.YNT2 || 1.0;
                const sigFP1_ref = ynt1_val > 0 ? (resBending.sigma_FP1 / ynt1_val) : (resBending.sigma_FP1 || 400);
                const sigFP2_ref = ynt2_val > 0 ? (resBending.sigma_FP2 / ynt2_val) : (resBending.sigma_FP2 || 400);

                let lifeBendingA = (typeof calculateExpectedLifetimeBending === 'function')
                    ? calculateExpectedLifetimeBending({
                        sigma_F: resBending.sigma_F1,
                        sigma_FP_ref: sigFP1_ref,
                        material: matA,
                        speedRpm: effSpeedA,
                        meshCyclesPerRev: contactsPerRevA
                    })
                    : { formatted: '--' };

                let lifeBendingB = (typeof calculateExpectedLifetimeBending === 'function')
                    ? calculateExpectedLifetimeBending({
                        sigma_F: resBending.sigma_F2,
                        sigma_FP_ref: sigFP2_ref,
                        material: matB,
                        speedRpm: effSpeedB,
                        meshCyclesPerRev: contactsPerRevB
                    })
                    : { formatted: '--' };

                // ==========================================
                // ISO 6336-6:2019 VARIABLE-LOAD SPECTRUM RATING
                // ==========================================
                const spectrumState = (typeof window.getLoadSpectrumState === 'function')
                    ? window.getLoadSpectrumState()
                    : { enabled: false, bins: [], freqSum: 0, isValid: false };
                let isVariableLoadActive = false;
                let spectrumSummary = null;

                if (spectrumState.enabled && spectrumState.isValid && typeof calculateVariableLoadRatingISO6336_6 === 'function') {
                    isVariableLoadActive = true;
                    const KA_spec = 1.0; // ISO 6336-6 Clause 5.2: KA = 1.0 for load spectrum
                    const xA_val = parseFloat(document.getElementById('x' + gA)?.value) || 0;
                    const xB_val = parseFloat(document.getElementById('x' + gB)?.value) || 0;
                    const beta_b_deg = Math.asin(Math.sin(Math.abs(beta) * Math.PI / 180) * Math.cos(alphaN * Math.PI / 180)) * (180 / Math.PI);

                    const pittingBinsA = [];
                    const pittingBinsB = [];
                    const bendingBinsA = [];
                    const bendingBinsB = [];

                    spectrumState.bins.forEach(bin => {
                        const f = bin.frequency;
                        const kT = bin.torqueFactor;
                        const kN = bin.speedFactor;
                        const cyclesA = f * targetLifeHours * 60.0 * (effSpeedA * kN) * contactsPerRevA;
                        const cyclesB = f * targetLifeHours * 60.0 * (effSpeedB * kN) * contactsPerRevB;

                        if (f <= 0 || kT <= 0 || kN <= 0) {
                            pittingBinsA.push({ stress: 0, refStress: sigHP1_ref, cycles: cyclesA });
                            pittingBinsB.push({ stress: 0, refStress: sigHP2_ref, cycles: cyclesB });
                            bendingBinsA.push({ stress: 0, refStress: sigFP1_ref, cycles: cyclesA });
                            bendingBinsB.push({ stress: 0, refStress: sigFP2_ref, cycles: cyclesB });
                            return;
                        }

                        const Ft_bin = FtMesh * kT;
                        const v_bin = Math.max(0.1, vPitch * kN);

                        // Per-bin ISO 6336-1 load- and speed-dependent K-factors (Clause 5.1 & 5.2)
                        const resStiff_b = calculateToothStiffness_B({
                            z1: zA, z2: zB, beta: Math.abs(beta),
                            x1: xA_val, x2: xB_val, eps_alpha: eps_alpha,
                            b: bMesh, Ft: Ft_bin, KA: KA_spec, Kgamma: Kgamma_user,
                            hfp_mn: hfpCoeffA, alpha_Pn: alphaN
                        });
                        const cg_a_b = resStiff_b.success ? resStiff_b.c_gamma_alpha : c_gamma_alpha;
                        const cg_b_b = resStiff_b.success ? resStiff_b.c_gamma_beta : c_gamma_beta;

                        const resKv_b = calculateDynamicFactor_C({
                            v: v_bin, z1: zA, u: Math.max(1.0, zB / zA),
                            toleranceClass: tolClass, Ft: Ft_bin, b: bMesh,
                            KA: KA_spec, Kgamma: Kgamma_user, beta: Math.abs(beta), eps_beta: eps_beta
                        });
                        const Kv_b = resKv_b.success ? resKv_b.value : Kv;

                        const resFace_b = calculateFaceLoadFactors_C({
                            Ft: Ft_bin, b: bMesh, d1: d1, dsh: dshA, l: lSpanA, s: sOffsetA,
                            h: 2.25 * mn, c_gamma_beta: cg_b_b, KA: KA_spec, Kgamma: Kgamma_user,
                            Kv: Kv_b, toleranceClass: tolClass, material: matA,
                            sigmaHlim: Math.min(sigHlimA, sigHlimB), v: v_bin, K_prime: KprimeA
                        });
                        const KHbeta_b = resFace_b.success ? resFace_b.K_Hbeta : KHbeta;
                        const KFbeta_b = resFace_b.success ? resFace_b.K_Fbeta : KFbeta;

                        const resTrans_b = calculateTransverseLoadFactors_B({
                            d1: d1, mn: mn, alpha_t: alphaT, eps_alpha: eps_alpha, eps_beta: eps_beta,
                            b: bMesh, Ft: Ft_bin, c_gamma_alpha: cg_a_b, KA: KA_spec, Kgamma: Kgamma_user,
                            Kv: Kv_b, KHbeta: KHbeta_b, toleranceClass: tolClass, material: matA,
                            sigmaHlim: Math.min(sigHlimA, sigHlimB), v: v_bin
                        });
                        const KHalpha_b = resTrans_b.success ? resTrans_b.K_Halpha : KHalpha;
                        const KFalpha_b = resTrans_b.success ? resTrans_b.K_Falpha : KFalpha;

                        // Per-bin contact stresses & reference permissible stresses (at ZNT = 1.0, SHmin = 1.0)
                        const resP_b = calculateSurfaceDurability({
                            z1: zA, z2: zB, mn: mn, b: bMesh, beta: Math.abs(beta),
                            alpha_n: alphaN, alpha_t: alphaT, alpha_wt: alpha_wt, beta_b: beta_b_deg,
                            d1: d1, d2: d2, db1: db1, db2: db2, da1: da1, da2: da2,
                            eps_alpha: eps_alpha, eps_beta: eps_beta,
                            Ft: Ft_bin, v: v_bin, NL1: 5e7, NL2: 5e7,
                            material1: matA, material2: matB,
                            sigmaHlim1: sigHlimA, sigmaHlim2: sigHlimB,
                            KA: KA_spec, Kgamma: Kgamma_user, Kv: Kv_b, KHbeta: KHbeta_b, KHalpha: KHalpha_b,
                            v40: v40, Rz1: 4.0, Rz2: 4.0, SHmin: 1.0, isInternal: mesh.isInternal
                        });

                        const znt1_b = (resP_b.success && resP_b.factors?.ZNT1 > 0) ? resP_b.factors.ZNT1 : 1.0;
                        const znt2_b = (resP_b.success && resP_b.factors?.ZNT2 > 0) ? resP_b.factors.ZNT2 : 1.0;
                        const refH1_b = resP_b.success ? (resP_b.sigma_HP1 / znt1_b) : sigHP1_ref;
                        const refH2_b = resP_b.success ? (resP_b.sigma_HP2 / znt2_b) : sigHP2_ref;

                        pittingBinsA.push({ stress: resP_b.success ? resP_b.sigma_H1 : 0, refStress: refH1_b, cycles: cyclesA });
                        pittingBinsB.push({ stress: resP_b.success ? resP_b.sigma_H2 : 0, refStress: refH2_b, cycles: cyclesB });

                        // Per-bin bending stresses & reference permissible stresses (at YNT = 1.0, SFmin = 1.0)
                        const resB_b = calculateToothBendingStrength({
                            z1: zA, z2: zB, mn: mn, b: bMesh, beta: Math.abs(beta), alpha_n: alphaN,
                            x1: xA_val, x2: xB_val, eps_alpha: eps_alpha, eps_beta: eps_beta,
                            Ft: Ft_bin, KA: KA_spec, Kgamma: Kgamma_user, Kv: Kv_b, KFbeta: KFbeta_b, KFalpha: KFalpha_b,
                            material1: matA, material2: matB, sigmaFlim1: sigFlimA, sigmaFlim2: sigFlimB,
                            NL1: 3e6, NL2: 3e6, hfp_mn1: hfpCoeffA, hfp_mn2: hfpCoeffB,
                            rhofp_mn1: rhofpCoeffA, rhofp_mn2: rhofpCoeffB,
                            sR1: sR1, sR2: sR2, ht1: ht1, ht2: ht2,
                            toleranceClass: tolClass, SFmin: 1.0, isInternal: mesh.isInternal, YM1: YM1, YM2: YM2
                        });

                        const ynt1_b = (resB_b.success && resB_b.factors?.YNT1 > 0) ? resB_b.factors.YNT1 : 1.0;
                        const ynt2_b = (resB_b.success && resB_b.factors?.YNT2 > 0) ? resB_b.factors.YNT2 : 1.0;
                        const refF1_b = resB_b.success ? (resB_b.sigma_FP1 / ynt1_b) : sigFP1_ref;
                        const refF2_b = resB_b.success ? (resB_b.sigma_FP2 / ynt2_b) : sigFP2_ref;

                        bendingBinsA.push({ stress: resB_b.success ? resB_b.sigma_F1 : 0, refStress: refF1_b, cycles: cyclesA });
                        bendingBinsB.push({ stress: resB_b.success ? resB_b.sigma_F2 : 0, refStress: refF2_b, cycles: cyclesB });
                    });

                    const varPittingA = calculateVariableLoadRatingISO6336_6({
                        bins: pittingBinsA, mode: 'pitting', material: matA, targetLifeHours
                    });
                    const varPittingB = calculateVariableLoadRatingISO6336_6({
                        bins: pittingBinsB, mode: 'pitting', material: matB, targetLifeHours
                    });
                    const varBendingA = calculateVariableLoadRatingISO6336_6({
                        bins: bendingBinsA, mode: 'bending', material: matA, targetLifeHours
                    });
                    const varBendingB = calculateVariableLoadRatingISO6336_6({
                        bins: bendingBinsB, mode: 'bending', material: matB, targetLifeHours
                    });

                    SH1 = varPittingA.safetyFactor;
                    SH2 = varPittingB.safetyFactor;
                    SF1 = varBendingA.safetyFactor;
                    SF2 = varBendingB.safetyFactor;
                    lifePittingA = varPittingA;
                    lifePittingB = varPittingB;
                    lifeBendingA = varBendingA;
                    lifeBendingB = varBendingB;

                    spectrumSummary = {
                        binCount: spectrumState.bins.length,
                        minerH1: varPittingA.minerSumAt1,
                        minerH2: varPittingB.minerSumAt1,
                        minerF1: varBendingA.minerSumAt1,
                        minerF2: varBendingB.minerSumAt1,
                        staticSH1: varPittingA.staticSafety,
                        staticSH2: varPittingB.staticSafety,
                        staticSF1: varBendingA.staticSafety,
                        staticSF2: varBendingB.staticSafety
                    };
                }

                // Save result for report generation
                window.isoRatingResults.push({
                    meshTitle: mesh.meshTitle,
                    isVariableLoad: isVariableLoadActive,
                    spectrumSummary,
                    SH1, SH2, SF1, SF2, SFF1, SFF2,
                    SB: resScuffFlash.success ? resScuffFlash.SB : null,
                    SintS: resScuffInt.success ? resScuffInt.SintS : null,
                    S_lambda: resMicropit.success ? resMicropit.S_lambda : null,
                    scuffFlash: resScuffFlash.success ? resScuffFlash : null,
                    scuffInt: resScuffInt.success ? resScuffInt : null,
                    micropit: resMicropit.success ? resMicropit : null,
                    Kv, KHbeta, KFbeta, KHalpha, KFalpha,
                    sigma_H1: resPitting.sigma_H1,
                    sigma_H2: resPitting.sigma_H2,
                    sigma_HP1: resPitting.sigma_HP1,
                    sigma_HP2: resPitting.sigma_HP2,
                    sigma_F1: resBending.sigma_F1,
                    sigma_F2: resBending.sigma_F2,
                    sigma_FP1: resBending.sigma_FP1,
                    sigma_FP2: resBending.sigma_FP2,
                    factorsPitting: fpFactors,
                    factorsBending: fbFactors,
                    lifePitting1: lifePittingA.formatted,
                    lifePitting2: lifePittingB.formatted,
                    lifeBending1: lifeBendingA.formatted,
                    lifeBending2: lifeBendingB.formatted
                });

                // Format summary cards
                const shPass = (SH1 >= 1.0 && SH2 >= 1.0);
                const sfPass = (SF1 >= 1.4 && SF2 >= 1.4);
                const sffPass = (SFF1 >= 1.2 && SFF2 >= 1.2);
                const sbPass = resScuffFlash.success ? (resScuffFlash.SB >= 1.5) : true;
                const sintPass = resScuffInt.success ? (resScuffInt.SintS >= 1.5) : true;
                const mpPass = resMicropit.success ? (resMicropit.S_lambda >= 1.0) : true;

                const formatMiner = (u) => {
                    if (!isFinite(u)) return '> 100';
                    if (u === 0) return '0';
                    if (u < 0.001 || u >= 1000) return u.toExponential(2);
                    return u.toFixed(4);
                };

                const hasStaticWarning = spectrumSummary && (
                    spectrumSummary.staticSH1 < 1.0 || spectrumSummary.staticSH2 < 1.0 ||
                    spectrumSummary.staticSF1 < 1.0 || spectrumSummary.staticSF2 < 1.0
                );

                const spectrumBadgeHTML = isVariableLoadActive
                    ? `<span style="font-size: 0.72rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #edf0f3; color: #1b1f26; border: 1px solid #1b1f26;">ISO 6336-6 (${spectrumSummary.binCount} bins)</span>`
                    : (spectrumState.enabled && !spectrumState.isValid
                        ? `<span style="font-size: 0.72rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #f0e4cd; color: #1b1f26; border: 1px solid #c48420;" title="Frequency sum must equal 1.0 to run variable-load calculation">Spectrum Sum ≠ 1.0 (Nominal)</span>`
                        : '');

                const staticWarnHTML = hasStaticWarning
                    ? `<div style="font-size: 0.78rem; color: #b91c1c; background: rgba(248, 81, 73, 0.12); border: 1px solid rgba(248, 81, 73, 0.35); border-radius: 6px; padding: 5px 8px;">⚠ Peak bin exceeds static yield limit (S<sub>H,stat</sub>=${Math.min(spectrumSummary.staticSH1, spectrumSummary.staticSH2).toFixed(2)}, S<sub>F,stat</sub>=${Math.min(spectrumSummary.staticSF1, spectrumSummary.staticSF2).toFixed(2)})</div>`
                    : '';

                summaryCardsHTML += `
                    <div style="background: #e2e6eb; border: 1px solid var(--card-border); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 8px;">
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-weight: 600; font-size: 1.05rem; color: var(--text-main); border-bottom: 1px solid var(--card-border); padding-bottom: 6px;">
                            <span>${mesh.meshTitle}</span>
                            ${spectrumBadgeHTML}
                        </div>
                        ${staticWarnHTML}
                        <div style="display: flex; justify-content: space-between; font-size: 0.95rem;">
                            <span style="color: #4b5563;">Pitting Safety S<sub>H</sub> (G${gA}/G${gB}):</span>
                            <span style="font-weight: 600; color: ${shPass ? '#15803d' : '#b91c1c'};">
                                ${SH1.toFixed(2)} / ${SH2.toFixed(2)}
                            </span>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 0.95rem;">
                            <span style="color: #4b5563;">Tooth Bending S<sub>F</sub> (G${gA}/G${gB}):</span>
                            <span style="font-weight: 600; color: ${sfPass ? '#15803d' : '#b91c1c'};">
                                ${SF1.toFixed(2)} / ${SF2.toFixed(2)}
                            </span>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 0.95rem;">
                            <span style="color: #4b5563;">Flank Fracture S<sub>FF</sub> (G${gA}/G${gB}):</span>
                            <span style="font-weight: 600; color: ${sffPass ? '#15803d' : '#b91c1c'};">
                                ${SFF1.toFixed(2)} / ${SFF2.toFixed(2)}
                            </span>
                        </div>
                        ${resScuffFlash.success ? `
                        <div style="display: flex; justify-content: space-between; font-size: 0.95rem;">
                            <span style="color: #4b5563;">Scuffing Flash S<sub>B</sub> (ISO 6336-20):</span>
                            <span style="font-weight: 600; color: ${sbPass ? '#15803d' : '#b91c1c'};">
                                ${resScuffFlash.SB.toFixed(2)}
                            </span>
                        </div>` : ''}
                        ${resScuffInt.success ? `
                        <div style="display: flex; justify-content: space-between; font-size: 0.95rem;">
                            <span style="color: #4b5563;">Scuffing Integral S<sub>intS</sub> (ISO 6336-21):</span>
                            <span style="font-weight: 600; color: ${sintPass ? '#15803d' : '#b91c1c'};">
                                ${resScuffInt.SintS.toFixed(2)}
                            </span>
                        </div>` : ''}
                        ${resMicropit.success ? `
                        <div style="display: flex; justify-content: space-between; font-size: 0.95rem;">
                            <span style="color: #4b5563;">Micropitting S<sub>&lambda;</sub> (ISO 6336-22):</span>
                            <span style="font-weight: 600; color: ${mpPass ? '#15803d' : '#b91c1c'};">
                                ${resMicropit.S_lambda.toFixed(2)}${resMicropit.wearWarning ? ' <span style="font-size:0.75rem;color:#b34d00;" title="Pitch-point film thickness h_C <= 0.1 µm: wear may dominate">(⚠ Wear)</span>' : ''}
                            </span>
                        </div>` : ''}
                        <div style="border-top: 1px dashed var(--card-border); padding-top: 6px; font-size: 0.85rem; display: flex; flex-direction: column; gap: 3px;">
                            <div style="display: flex; justify-content: space-between;">
                                <span style="color: #4b5563;">Pitting Life (G${gA}/G${gB}):</span>
                                <span style="font-weight: 500; color: var(--text-main);">${lifePittingA.formatted} / ${lifePittingB.formatted}</span>
                            </div>
                            <div style="display: flex; justify-content: space-between;">
                                <span style="color: #4b5563;">Bending Life (G${gA}/G${gB}):</span>
                                <span style="font-weight: 500; color: var(--text-main);">${lifeBendingA.formatted} / ${lifeBendingB.formatted}</span>
                            </div>
                            ${isVariableLoadActive ? `
                            <div style="display: flex; justify-content: space-between; font-size: 0.8rem;">
                                <span style="color: #4b5563;">Miner Sum U<sub>H</sub> / U<sub>F</sub> (S=1):</span>
                                <span style="font-weight: 500; color: #1b1f26;">${formatMiner(Math.max(spectrumSummary.minerH1, spectrumSummary.minerH2))} / ${formatMiner(Math.max(spectrumSummary.minerF1, spectrumSummary.minerF2))}</span>
                            </div>` : ''}
                        </div>
                        <div style="font-size: 0.8rem; color: #6c757d; margin-top: 2px; display: flex; justify-content: space-between;">
                            <span>K<sub>v</sub> = ${Kv.toFixed(3)}</span>
                            <span>K<sub>H&beta;</sub> = ${KHbeta.toFixed(3)}</span>
                            <span>K<sub>H&alpha;</sub> = ${KHalpha.toFixed(3)}</span>
                        </div>
                    </div>
                `;

                // Populate Factor Drawer
                const drawerContentEl = document.getElementById(mesh.contentId);
                if (drawerContentEl) {
                    const fp = fpFactors;
                    const fb = fbFactors;
                    const kaDisplay = isVariableLoadActive ? `1.000 <span style="color: #1b1f26; font-size:0.75rem;">(ISO 6336-6)</span>` : KA_user.toFixed(3);
                    drawerContentEl.innerHTML = `
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
                            <div>
                                <div style="font-weight: 600; color: var(--text-main); margin-bottom: 6px; border-bottom: 1px dotted rgba(255,255,255,0.1);">
                                    Load Factors (ISO 6336-1${isVariableLoadActive ? ', Nominal Ref.' : ''})
                                </div>
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Application Factor (K<sub>A</sub>):</td><td style="font-weight:500; text-align:right;">${kaDisplay}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Mesh Load Factor (K<sub>&gamma;</sub>):</td><td style="font-weight:500; text-align:right; ${Kgamma_user > 1.0 ? 'color: #a16207;' : ''}">${Kgamma_user.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Dynamic Factor (K<sub>v</sub>):</td><td style="font-weight:500; text-align:right;">${Kv.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Face Load Factor Contact (K<sub>H&beta;</sub>):</td><td style="font-weight:500; text-align:right;">${KHbeta.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Face Load Factor Bending (K<sub>F&beta;</sub>):</td><td style="font-weight:500; text-align:right;">${KFbeta.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Transverse Factor Contact (K<sub>H&alpha;</sub>):</td><td style="font-weight:500; text-align:right;">${KHalpha.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Transverse Factor Bending (K<sub>F&alpha;</sub>):</td><td style="font-weight:500; text-align:right;">${KFalpha.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Mesh Stiffness c<sub>&gamma;&alpha;</sub> / c<sub>&gamma;&beta;</sub>:</td><td style="font-weight:500; text-align:right;">${Units.formatNum(c_gamma_alpha, 'stiffness', 2)} / ${Units.formatNum(c_gamma_beta, 'stiffness', 2)} ${Units.htmlLabel('stiffness')}</td></tr>
                                </table>
                            </div>
                            <div>
                                <div style="font-weight: 600; color: var(--text-main); margin-bottom: 6px; border-bottom: 1px dotted rgba(255,255,255,0.1);">
                                    Contact Stress &amp; Expected Life (ISO 6336-2${isVariableLoadActive ? ' / 6' : ''})
                                </div>
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Zone Factor (Z<sub>H</sub>):</td><td style="font-weight:500; text-align:right;">${fp.ZH ? fp.ZH.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Elasticity Factor (Z<sub>E</sub>):</td><td style="font-weight:500; text-align:right;">${fp.ZE ? (Units.isUS() ? (fp.ZE / Math.sqrt(Units.MPA_PER_KSI)).toFixed(2) + ' &radic;ksi' : fp.ZE.toFixed(1) + ' &radic;MPa') : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Contact Ratio Factor (Z<sub>&epsilon;</sub>):</td><td style="font-weight:500; text-align:right;">${fp.Zeps ? fp.Zeps.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Helix Angle Factor (Z<sub>&beta;</sub>):</td><td style="font-weight:500; text-align:right;">${fp.Zbeta ? fp.Zbeta.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Lubricant Influence Z<sub>L</sub> &middot; Z<sub>v</sub> &middot; Z<sub>R</sub>:</td><td style="font-weight:500; text-align:right;">${(fp.ZL1 && fp.ZV1 && fp.ZR1) ? (fp.ZL1 * fp.ZV1 * fp.ZR1).toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Life Factor (Z<sub>NT1</sub> / Z<sub>NT2</sub>):</td><td style="font-weight:500; text-align:right;">${fp.ZNT1 ? fp.ZNT1.toFixed(3) : '-'} / ${fp.ZNT2 ? fp.ZNT2.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Contact Stress &sigma;<sub>H1</sub> / &sigma;<sub>H2</sub>:</td><td style="font-weight:500; text-align:right;">${resPitting.sigma_H1 ? Units.formatNum(resPitting.sigma_H1, 'stress', 1) : '-'} / ${resPitting.sigma_H2 ? Units.formatNum(resPitting.sigma_H2, 'stress', 1) : '-'} ${Units.label('stress')}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Permissible Stress &sigma;<sub>HP1</sub> / &sigma;<sub>HP2</sub>:</td><td style="font-weight:500; text-align:right;">${resPitting.sigma_HP1 ? Units.formatNum(resPitting.sigma_HP1, 'stress', 1) : '-'} / ${resPitting.sigma_HP2 ? Units.formatNum(resPitting.sigma_HP2, 'stress', 1) : '-'} ${Units.label('stress')}</td></tr>
                                    ${isVariableLoadActive ? `
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Miner Sum U<sub>H1</sub> / U<sub>H2</sub> (S=1):</td><td style="font-weight:500; text-align:right;">${formatMiner(spectrumSummary.minerH1)} / ${formatMiner(spectrumSummary.minerH2)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Static Safety S<sub>H,stat</sub> (Peak):</td><td style="font-weight:500; text-align:right;">${spectrumSummary.staticSH1.toFixed(2)} / ${spectrumSummary.staticSH2.toFixed(2)}</td></tr>` : ''}
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Expected Pitting Life (G${gA}/G${gB}):</td><td style="font-weight:600; text-align:right; color: #1b1f26;">${lifePittingA.formatted} / ${lifePittingB.formatted}</td></tr>
                                </table>
                            </div>
                            <div>
                                <div style="font-weight: 600; color: var(--text-main); margin-bottom: 6px; border-bottom: 1px dotted rgba(255,255,255,0.1);">
                                    Tooth Root Bending &amp; Life (ISO 6336-3${isVariableLoadActive ? ' / 6' : ''})
                                </div>
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Form Factor (Y<sub>F1</sub> / Y<sub>F2</sub>):</td><td style="font-weight:500; text-align:right;">${fb.YF1 ? fb.YF1.toFixed(3) : '-'} / ${fb.YF2 ? fb.YF2.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Stress Correction (Y<sub>S1</sub> / Y<sub>S2</sub>):</td><td style="font-weight:500; text-align:right;">${fb.YS1 ? fb.YS1.toFixed(3) : '-'} / ${fb.YS2 ? fb.YS2.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Helix Angle Factor (Y<sub>&beta;</sub>):</td><td style="font-weight:500; text-align:right;">${fb.Ybeta ? fb.Ybeta.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Rim Thickness Factor (Y<sub>B1</sub> / Y<sub>B2</sub>):</td><td style="font-weight:500; text-align:right;">${fb.YB1 ? fb.YB1.toFixed(3) : '-'} / ${fb.YB2 ? fb.YB2.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Reversed Bending Factor (Y<sub>M1</sub> / Y<sub>M2</sub>):</td><td style="font-weight:500; text-align:right; color: ${(YM1 < 1.0 || YM2 < 1.0) ? '#b34d00' : 'inherit'};">${YM1.toFixed(2)} / ${YM2.toFixed(2)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Life Factor (Y<sub>NT1</sub> / Y<sub>NT2</sub>):</td><td style="font-weight:500; text-align:right;">${fb.YNT1 ? fb.YNT1.toFixed(3) : '-'} / ${fb.YNT2 ? fb.YNT2.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Bending Stress &sigma;<sub>F1</sub> / &sigma;<sub>F2</sub>:</td><td style="font-weight:500; text-align:right;">${resBending.sigma_F1 ? Units.formatNum(resBending.sigma_F1, 'stress', 1) : '-'} / ${resBending.sigma_F2 ? Units.formatNum(resBending.sigma_F2, 'stress', 1) : '-'} ${Units.label('stress')}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Permissible Stress &sigma;<sub>FP1</sub> / &sigma;<sub>FP2</sub>:</td><td style="font-weight:500; text-align:right;">${resBending.sigma_FP1 ? Units.formatNum(resBending.sigma_FP1, 'stress', 1) : '-'} / ${resBending.sigma_FP2 ? Units.formatNum(resBending.sigma_FP2, 'stress', 1) : '-'} ${Units.label('stress')}</td></tr>
                                    ${isVariableLoadActive ? `
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Miner Sum U<sub>F1</sub> / U<sub>F2</sub> (S=1):</td><td style="font-weight:500; text-align:right;">${formatMiner(spectrumSummary.minerF1)} / ${formatMiner(spectrumSummary.minerF2)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Static Safety S<sub>F,stat</sub> (Peak):</td><td style="font-weight:500; text-align:right;">${spectrumSummary.staticSF1.toFixed(2)} / ${spectrumSummary.staticSF2.toFixed(2)}</td></tr>` : ''}
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Expected Bending Life (G${gA}/G${gB}):</td><td style="font-weight:600; text-align:right; color: #1b1f26;">${lifeBendingA.formatted} / ${lifeBendingB.formatted}</td></tr>
                                </table>
                            </div>
                            <div>
                                <div style="font-weight: 600; color: var(--text-main); margin-bottom: 6px; border-bottom: 1px dotted rgba(255,255,255,0.1);">
                                    Flank Fracture (ISO/TS 6336-4)
                                </div>
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Case Depth CHD<sub>550</sub> (G${gA}/G${gB}):</td><td style="font-weight:500; text-align:right;">${Units.formatNum(chdA, 'length', 2)} / ${Units.formatNum(chdB, 'length', 2)} ${Units.label('length')}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Surface Hardness (G${gA}/G${gB}):</td><td style="font-weight:500; text-align:right;">${hardA.toFixed(0)} / ${hardB.toFixed(0)} HV</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Core Hardness (G${gA}/G${gB}):</td><td style="font-weight:500; text-align:right;">${coreHardA.toFixed(0)} / ${coreHardB.toFixed(0)} HV</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Hertzian Half-Width b<sub>H</sub>:</td><td style="font-weight:500; text-align:right;">${resTFF1.bH ? Units.format(resTFF1.bH, 'length', 3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Dynamic Contact Stress p<sub>dyn</sub>:</td><td style="font-weight:500; text-align:right;">${resTFF1.pdyn_CP ? Units.format(resTFF1.pdyn_CP, 'stress', 1) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Max Exposure A<sub>FF,max</sub> (G${gA}/G${gB}):</td><td style="font-weight:500; text-align:right;">${resTFF1.AFF_max ? resTFF1.AFF_max.toFixed(3) : '-'} / ${resTFF2.AFF_max ? resTFF2.AFF_max.toFixed(3) : '-'}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Safety Factor S<sub>FF</sub> (G${gA}/G${gB}):</td><td style="font-weight:600; text-align:right; color: ${sffPass ? '#15803d' : '#b91c1c'};">${SFF1.toFixed(2)} / ${SFF2.toFixed(2)}</td></tr>
                                </table>
                            </div>
                            ${(resScuffFlash.success || resScuffInt.success) ? `
                            <div>
                                <div style="font-weight: 600; color: var(--text-main); margin-bottom: 6px; border-bottom: 1px dotted var(--card-border);">
                                    Scuffing (ISO/TS 6336-20 &amp; -21)
                                </div>
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                                    ${resScuffFlash.success ? `
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Flash Friction &mu;<sub>m</sub> / Bulk &Theta;<sub>M</sub>:</td><td style="font-weight:500; text-align:right;">${resScuffFlash.mu_m.toFixed(3)} / ${Units.format(resScuffFlash.thetaM, 'temp', 1)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Max Flash &Theta;<sub>fl,max</sub> / Contact &Theta;<sub>B,max</sub>:</td><td style="font-weight:500; text-align:right;">${Units.format(resScuffFlash.thetaFlMax, 'tempDelta', 1)} / ${Units.format(resScuffFlash.thetaBmax, 'temp', 1)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Scuffing Limit &Theta;<sub>S</sub> (FZG LS ${fzgStage}):</td><td style="font-weight:500; text-align:right;">${Units.format(resScuffFlash.thetaS, 'temp', 1)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Flash Safety Factor S<sub>B</sub>:</td><td style="font-weight:600; text-align:right; color: ${sbPass ? '#15803d' : '#b91c1c'};">${resScuffFlash.SB.toFixed(2)}</td></tr>` : ''}
                                    ${resScuffInt.success ? `
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Integral Friction &mu;<sub>mC</sub> / Bulk &vartheta;<sub>M</sub>:</td><td style="font-weight:500; text-align:right;">${resScuffInt.mu_mC.toFixed(3)} / ${Units.format(resScuffInt.thetaM, 'temp', 1)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Integral &vartheta;<sub>int</sub> / Limit &vartheta;<sub>intS</sub>:</td><td style="font-weight:500; text-align:right;">${Units.format(resScuffInt.thetaInt, 'temp', 1)} / ${Units.format(resScuffInt.thetaIntS, 'temp', 1)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Integral Safety Factor S<sub>intS</sub>:</td><td style="font-weight:600; text-align:right; color: ${sintPass ? '#15803d' : '#b91c1c'};">${resScuffInt.SintS.toFixed(2)}</td></tr>` : ''}
                                </table>
                            </div>` : ''}
                            ${resMicropit.success ? `
                            <div>
                                <div style="font-weight: 600; color: var(--text-main); margin-bottom: 6px; border-bottom: 1px dotted var(--card-border);">
                                    Micropitting (ISO/TS 6336-22 Method B)
                                </div>
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Effective Roughness R<sub>a</sub>:</td><td style="font-weight:500; text-align:right;">${Units.format(resMicropit.Ra, 'roughness', 2)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Bulk Temp &theta;<sub>M</sub> / &nu;(&theta;<sub>M</sub>):</td><td style="font-weight:500; text-align:right;">${Units.format(resMicropit.thetaM, 'temp', 1)} / ${resMicropit.nuM.toFixed(2)} cSt</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Min Film h<sub>min</sub> (at Pt ${resMicropit.critPoint}) / h<sub>C</sub>:</td><td style="font-weight:500; text-align:right;">${resMicropit.hMin.toFixed(3)} / ${isFinite(resMicropit.hAtC) ? resMicropit.hAtC.toFixed(3) : '-'} &mu;m</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Specific Film &lambda;<sub>GF,min</sub> / &lambda;<sub>GFP</sub>:</td><td style="font-weight:500; text-align:right;">${resMicropit.lambdaMin.toFixed(3)} / ${resMicropit.lambdaGFP.toFixed(3)}</td></tr>
                                    <tr><td style="color:#4b5563; padding: 2px 0;">Micropitting Safety S<sub>&lambda;</sub>:</td><td style="font-weight:600; text-align:right; color: ${mpPass ? '#15803d' : '#b91c1c'};">${resMicropit.S_lambda.toFixed(2)}</td></tr>
                                </table>
                            </div>` : ''}
                        </div>
                    `;
                }
            });

            if (ratingSummaryCardsEl) {
                if (summaryCardsHTML) {
                    ratingSummaryCardsEl.innerHTML = summaryCardsHTML;
                } else {
                    ratingSummaryCardsEl.innerHTML = `
                        <div style="grid-column: 1 / -1; padding: 20px; text-align: center; color: #4b5563; background: rgba(255,255,255,0.02); border: 1px dashed rgba(255,255,255,0.15); border-radius: 8px;">
                            Enter gear parameters (module and teeth numbers) on the Basic Data tab and click <strong>Calculate All</strong> to generate rating safety factors.
                        </div>
                    `;
                }
            }
        } catch (err) {
            console.error('Rating calculation error:', err);
            if (ratingSummaryCardsEl) {
                ratingSummaryCardsEl.innerHTML = `<div style="color: #b91c1c; padding: 10px;">Error calculating ISO 6336 rating: ${err.message}</div>`;
            }
        }

        if (typeof calculateBacklashTab === 'function') {
            calculateBacklashTab();
        }

        if (typeof updateModHintsAndStaleState === 'function') {
            updateModHintsAndStaleState(true);
        }
    });

    // ==========================================
    // BACKLASH TAB CONTROLLER (THERMAL + RSS GEOMETRIC ERRORS)
    // ==========================================
    const HOUSING_CTE_METRIC = {
        aluminum: 23.0,
        ductile_iron: 11.5,
        gray_iron: 10.5,
        magnesium: 26.0,
        steel: 11.5
    };

    function getGearCteMetric(gearIdx) {
        const matKey = document.getElementById('mat' + gearIdx)?.value || 'Eh';
        if (matKey === 'GG') return 10.5;
        if (matKey === 'GTS') return 11.0;
        if (matKey === 'GGG') return 11.5;
        return 11.5; // Steels
    }

    const backlashHousingMatEl = document.getElementById('backlash-housing-mat');
    const backlashHousingCteEl = document.getElementById('backlash-housing-cte');
    const backlashTempRefEl = document.getElementById('backlash-temp-ref');
    const backlashTempMinEl = document.getElementById('backlash-temp-min');
    const backlashTempMaxEl = document.getElementById('backlash-temp-max');
    const backlashTempDeltaEl = document.getElementById('backlash-temp-delta');
    const backlashResultsEl = document.getElementById('backlash-results-container');

    if (backlashHousingMatEl && backlashHousingCteEl) {
        backlashHousingMatEl.addEventListener('change', () => {
            const key = backlashHousingMatEl.value;
            if (key !== 'manual' && HOUSING_CTE_METRIC[key] !== undefined) {
                Units.setInputMetric(backlashHousingCteEl, HOUSING_CTE_METRIC[key], 'cte');
            }
            calculateBacklashTab();
        });
        backlashHousingCteEl.addEventListener('input', () => {
            if (backlashHousingMatEl.value !== 'manual') {
                const curCte = Units.readInputMetric(backlashHousingCteEl, 'cte');
                const expected = HOUSING_CTE_METRIC[backlashHousingMatEl.value];
                if (!isFinite(curCte) || Math.abs(curCte - expected) > 0.05) {
                    backlashHousingMatEl.value = 'manual';
                }
            }
            calculateBacklashTab();
        });
    }
    [backlashTempRefEl, backlashTempMinEl, backlashTempMaxEl, backlashTempDeltaEl].forEach(el => {
        if (el) {
            el.addEventListener('input', () => calculateBacklashTab());
            el.addEventListener('change', () => calculateBacklashTab());
        }
    });

    function calculateBacklashTab() {
        window.backlashResults = [];
        if (!backlashResultsEl) return;

        const config = document.getElementById('gear-config')?.value || 'pair';
        const mn = Units.readInputMetric('module', 'pitch');
        const alphaN = parseFloat(document.getElementById('pressure-angle')?.value);
        const beta = Math.abs(parseFloat(document.getElementById('helix-angle')?.value) || 0);

        if (isNaN(mn) || mn <= 0 || isNaN(alphaN)) {
            backlashResultsEl.innerHTML = `<div style="padding: 18px; text-align: center; color: #4b5563; background: var(--panel-bg); border: 1px dashed var(--card-border); border-radius: 6px;">Enter gear parameters and click <strong>Calculate All</strong> to compute operating backlash.</div>`;
            return;
        }

        const alphaNRad = alphaN * Math.PI / 180;
        const betaRad = beta * Math.PI / 180;
        const cosBeta = Math.cos(betaRad);
        if (cosBeta <= 0) return;
        const alphaTRad = Math.atan(Math.tan(alphaNRad) / cosBeta);
        const alphaT = alphaTRad * 180 / Math.PI;
        const cosAlphaT = Math.cos(alphaTRad);
        const cosBetaB = Math.sqrt(Math.max(1e-9, 1 - Math.pow(Math.sin(betaRad) * Math.cos(alphaNRad), 2)));

        const cteHMetric = Units.readInputMetric(backlashHousingCteEl, 'cte');
        const cteH = isFinite(cteHMetric) ? cteHMetric : 11.5; // x10^-6 /°C
        const tRefMetric = Units.readInputMetric(backlashTempRefEl, 'temp');
        const tMinMetric = Units.readInputMetric(backlashTempMinEl, 'temp');
        const tMaxMetric = Units.readInputMetric(backlashTempMaxEl, 'temp');
        const dTMetric = Units.readInputMetric(backlashTempDeltaEl, 'tempDelta');
        const tRef = isFinite(tRefMetric) ? tRefMetric : 20;
        const tMin = isFinite(tMinMetric) ? tMinMetric : -20;
        const tMax = isFinite(tMaxMetric) ? tMaxMetric : 85;
        const dTgh = isFinite(dTMetric) ? dTMetric : 10;

        const meshDefs = [];
        if (config === 'pair') {
            meshDefs.push({ id: 1, gA: 1, gB: 2, title: 'Mesh 1-2 (Pinion–Wheel)', isInternal: false });
        } else if (config === '3-train') {
            meshDefs.push({ id: 1, gA: 1, gB: 2, title: 'Mesh 1-2 (Gear 1–Gear 2)', isInternal: false });
            meshDefs.push({ id: 2, gA: 2, gB: 3, title: 'Mesh 2-3 (Gear 2–Gear 3)', isInternal: false });
        } else if (config === '4-train') {
            meshDefs.push({ id: 1, gA: 1, gB: 2, title: 'Mesh 1-2 (Gear 1–Gear 2)', isInternal: false });
            meshDefs.push({ id: 2, gA: 2, gB: 3, title: 'Mesh 2-3 (Gear 2–Gear 3)', isInternal: false });
            meshDefs.push({ id: 3, gA: 3, gB: 4, title: 'Mesh 3-4 (Gear 3–Gear 4)', isInternal: false });
        } else if (config === 'planetary') {
            meshDefs.push({ id: 1, gA: 1, gB: 2, title: 'Sun–Planet Mesh (1-2)', isInternal: false });
            meshDefs.push({ id: 2, gA: 2, gB: 3, title: 'Planet–Ring Mesh (2-3)', isInternal: true });
        }

        const microUnit = Units.htmlLabel('micro');
        const tempUnit = Units.htmlLabel('temp');
        const fmtMicro = (um) => Units.formatNum(um, 'micro', 1);
        const fmtSignedMicro = (um) => `${um >= 0 ? '+' : ''}${fmtMicro(um)}`;
        const fmtTemp = (c) => `${Units.formatNum(c, 'temp', 1)}${tempUnit}`;

        let cardsHTML = '';
        meshDefs.forEach(m => {
            const zA = parseFloat(document.getElementById('z' + m.gA)?.value);
            const zB = parseFloat(document.getElementById('z' + m.gB)?.value);
            const aw = Units.readInputMetric('aw' + m.id, 'length');
            if (isNaN(zA) || isNaN(zB) || isNaN(aw) || aw <= 0) return;

            const isInt = m.isInternal || zA < 0 || zB < 0;
            const awTolRaw = Units.readInputMetric('aw-tol-' + m.id, 'length');
            const awTol = (!isNaN(awTolRaw) && awTolRaw > 0) ? Math.abs(awTolRaw) : 0;

            const awtRes = calculateWorkingTransversePressureAngle(zA, zB, mn, alphaT, aw, beta);
            if (!awtRes || !awtRes.success) return;
            const alphaWt = awtRes.value;
            const alphaWtRad = alphaWt * Math.PI / 180;
            const cosAlphaWt = Math.cos(alphaWtRad);
            const tanAlphaWt = Math.tan(alphaWtRad);

            // Operating pitch radii (mm)
            const dA = (Math.abs(zA) * mn) / cosBeta;
            const dB = (Math.abs(zB) * mn) / cosBeta;
            const rwA = 0.5 * dA * (cosAlphaT / cosAlphaWt);
            const rwB = 0.5 * dB * (cosAlphaT / cosAlphaWt);

            // Tooth thickness reductions (mm -> convert to circumferential backlash at operating pitch dia in µm)
            const snMinA = Math.max(0, Units.readInputMetric('sn-tol-upper-' + m.gA, 'length') || 0);
            const snMaxA = Math.max(snMinA, Units.readInputMetric('sn-tol-lower-' + m.gA, 'length') || 0);
            const snMinB = Math.max(0, Units.readInputMetric('sn-tol-upper-' + m.gB, 'length') || 0);
            const snMaxB = Math.max(snMinB, Units.readInputMetric('sn-tol-lower-' + m.gB, 'length') || 0);

            const toothFactor = (cosAlphaT / (cosBeta * cosAlphaWt)) * 1000.0; // mm -> µm
            const jtToothMin = (snMinA + snMinB) * toothFactor;
            const jtToothMax = (snMaxA + snMaxB) * toothFactor;
            const jtToothNom = 0.5 * (jtToothMin + jtToothMax);

            // Center distance tolerance contribution (µm)
            const jtCdTol = 2.0 * (awTol * 1000.0) * tanAlphaWt;

            // Thermal expansion across all 4 (Th, Tg) corners (µm)
            const cteA = getGearCteMetric(m.gA);
            const cteB = getGearCteMetric(m.gB);
            const corners = [
                { th: tMin, tg: tMin, tag: 'Cold soak' },
                { th: tMin, tg: tMin + dTgh, tag: 'Cold housing / warm gears' },
                { th: tMax, tg: tMax, tag: 'Hot soak' },
                { th: tMax, tg: tMax + dTgh, tag: 'Hot housing / warm gears' }
            ];
            let minTh = null, maxTh = null;
            corners.forEach(cn => {
                const dTh = cn.th - tRef;
                const dTg = cn.tg - tRef;
                // Net radial clearance change in mm (positive = opens backlash, negative = closes backlash)
                let daThMm;
                if (isInt) {
                    const rInt = (zB < 0) ? rwB : rwA;
                    const rExt = (zB < 0) ? rwA : rwB;
                    const cteInt = (zB < 0) ? cteB : cteA;
                    const cteExt = (zB < 0) ? cteA : cteB;
                    daThMm = ((rInt * cteInt - rExt * cteExt) * dTg - aw * cteH * dTh) * 1e-6;
                } else {
                    daThMm = (aw * cteH * dTh - (rwA * cteA + rwB * cteB) * dTg) * 1e-6;
                }
                const jtThUm = 2.0 * (daThMm * 1000.0) * tanAlphaWt;
                const rec = { jtUm: jtThUm, th: cn.th, tg: cn.tg, tag: cn.tag };
                if (!minTh || rec.jtUm < minTh.jtUm) minTh = rec;
                if (!maxTh || rec.jtUm > maxTh.jtUm) maxTh = rec;
            });

            // Geometric errors (ISO 1328-1, in µm) combined via Option B: ISO/TR 10064-2 RSS
            const readMicroOut = (id) => {
                const v = Units.readOutputMetric(id, 'micro');
                return (isFinite(v) && v > 0) ? v : 0;
            };
            const FrA = readMicroOut('Frt-' + m.gA + '-out');
            const FrB = readMicroOut('Frt-' + m.gB + '-out');
            const fpA = readMicroOut('fpt-' + m.gA + '-out');
            const fpB = readMicroOut('fpt-' + m.gB + '-out');
            const FaA = readMicroOut('Falpha-' + m.gA + '-out');
            const FaB = readMicroOut('Falpha-' + m.gB + '-out');

            const denomFlank = Math.max(1e-6, cosAlphaWt * cosBetaB);
            const jtFr = (FrA + FrB) * tanAlphaWt;
            const jtFpA = fpA / denomFlank;
            const jtFpB = fpB / denomFlank;
            const jtFaA = FaA / denomFlank;
            const jtFaB = FaB / denomFlank;
            const jtErrRss = Math.sqrt(jtFr * jtFr + jtFpA * jtFpA + jtFpB * jtFpB + jtFaA * jtFaA + jtFaB * jtFaB);

            // Final Circumferential Backlash at operating pitch diameter (µm)
            const jtNom = jtToothNom;
            const jtMin = jtToothMin - jtCdTol + minTh.jtUm - jtErrRss;
            const jtMax = jtToothMax + jtCdTol + maxTh.jtUm + jtErrRss;

            // Angular Backlash (degrees) on Gear A and Gear B
            const toDegA = (um) => ((um / 1000.0) / rwA) * (180 / Math.PI);
            const toDegB = (um) => ((um / 1000.0) / rwB) * (180 / Math.PI);

            const resObj = {
                meshId: m.id,
                meshTitle: m.title,
                gA: m.gA,
                gB: m.gB,
                isInternal: isInt,
                alphaWt,
                jtNom, jtMin, jtMax,
                angNomA: toDegA(jtNom), angMinA: toDegA(jtMin), angMaxA: toDegA(jtMax),
                angNomB: toDegB(jtNom), angMinB: toDegB(jtMin), angMaxB: toDegB(jtMax),
                jtToothMin, jtToothNom, jtToothMax,
                jtCdTol,
                minTh, maxTh,
                jtFr, jtFpA, jtFpB, jtFaA, jtFaB, jtErrRss,
                FrA, FrB, fpA, fpB, FaA, FaB
            };
            window.backlashResults.push(resObj);

            const hasInterference = jtMin <= 0;
            const statusBadge = hasInterference
                ? `<span style="font-size: 0.75rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: rgba(185, 28, 28, 0.14); color: #b91c1c; border: 1px solid #b91c1c;">⚠ Interference / Zero Backlash</span>`
                : `<span style="font-size: 0.75rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: rgba(21, 128, 61, 0.12); color: #15803d; border: 1px solid #15803d;">Positive Clearance</span>`;

            cardsHTML += `
                <div style="background: var(--panel-bg); border: 1px solid var(--card-border); border-radius: 8px; padding: 14px; margin-bottom: 14px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; border-bottom: 1px solid var(--card-border); padding-bottom: 8px; margin-bottom: 10px;">
                        <strong style="font-size: 1rem; color: var(--text-main);">${m.title}</strong>
                        ${statusBadge}
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 0.88rem; margin-bottom: 10px;">
                        <thead>
                            <tr style="border-bottom: 1.5px solid var(--card-border); color: var(--text-muted); text-align: right;">
                                <th style="text-align: left; padding: 5px 6px;">Backlash Metric</th>
                                <th style="padding: 5px 6px;">Min Operating</th>
                                <th style="padding: 5px 6px;">Nominal (T<sub>ref</sub>)</th>
                                <th style="padding: 5px 6px;">Max Operating</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr style="border-bottom: 1px solid var(--card-border);">
                                <td style="padding: 5px 6px; font-weight: 500; color: var(--text-main);">Circumferential Backlash at d<sub>w</sub> (${microUnit})</td>
                                <td style="padding: 5px 6px; text-align: right; font-weight: 700; color: ${hasInterference ? '#b91c1c' : '#15803d'};">${fmtMicro(jtMin)}</td>
                                <td style="padding: 5px 6px; text-align: right; font-weight: 600; color: var(--text-main);">${fmtMicro(jtNom)}</td>
                                <td style="padding: 5px 6px; text-align: right; font-weight: 600; color: var(--text-main);">${fmtMicro(jtMax)}</td>
                            </tr>
                            <tr style="border-bottom: 1px solid var(--card-border);">
                                <td style="padding: 5px 6px; color: var(--text-muted);">Angular Backlash — Gear ${m.gA} (&deg;)</td>
                                <td style="padding: 5px 6px; text-align: right; color: ${hasInterference ? '#b91c1c' : 'var(--text-main)'};">${resObj.angMinA.toFixed(3)}&deg;</td>
                                <td style="padding: 5px 6px; text-align: right;">${resObj.angNomA.toFixed(3)}&deg;</td>
                                <td style="padding: 5px 6px; text-align: right;">${resObj.angMaxA.toFixed(3)}&deg;</td>
                            </tr>
                            <tr>
                                <td style="padding: 5px 6px; color: var(--text-muted);">Angular Backlash — Gear ${m.gB} (&deg;)</td>
                                <td style="padding: 5px 6px; text-align: right; color: ${hasInterference ? '#b91c1c' : 'var(--text-main)'};">${resObj.angMinB.toFixed(3)}&deg;</td>
                                <td style="padding: 5px 6px; text-align: right;">${resObj.angNomB.toFixed(3)}&deg;</td>
                                <td style="padding: 5px 6px; text-align: right;">${resObj.angMaxB.toFixed(3)}&deg;</td>
                            </tr>
                        </tbody>
                    </table>
                    <details class="rating-drawer" style="padding: 8px 10px;">
                        <summary style="cursor: pointer; font-weight: 600; font-size: 0.84rem;">Contribution Breakdown (Circumferential at d<sub>w</sub>, ${microUnit})</summary>
                        <table style="width: 100%; border-collapse: collapse; font-size: 0.83rem; margin-top: 8px;">
                            <tr style="border-bottom: 1px dotted var(--card-border);">
                                <td style="padding: 3px 4px; color: var(--text-muted);">Tooth Thickness Reduction (Min / Max):</td>
                                <td style="padding: 3px 4px; text-align: right; font-weight: 500;">${fmtMicro(jtToothMin)} / ${fmtMicro(jtToothMax)} ${microUnit}</td>
                            </tr>
                            <tr style="border-bottom: 1px dotted var(--card-border);">
                                <td style="padding: 3px 4px; color: var(--text-muted);">Center Distance Tolerance (&plusmn;2&middot;T<sub>a</sub>&middot;tan&alpha;<sub>wt</sub>):</td>
                                <td style="padding: 3px 4px; text-align: right; font-weight: 500;">&plusmn;${fmtMicro(jtCdTol)} ${microUnit}</td>
                            </tr>
                            <tr style="border-bottom: 1px dotted var(--card-border);">
                                <td style="padding: 3px 4px; color: var(--text-muted);">Thermal — Tightest (${minTh.tag}: T<sub>h</sub>=${fmtTemp(minTh.th)}, T<sub>g</sub>=${fmtTemp(minTh.tg)}):</td>
                                <td style="padding: 3px 4px; text-align: right; font-weight: 500; color: ${minTh.jtUm < 0 ? '#b34d00' : 'var(--text-main)'};">${fmtSignedMicro(minTh.jtUm)} ${microUnit}</td>
                            </tr>
                            <tr style="border-bottom: 1px dotted var(--card-border);">
                                <td style="padding: 3px 4px; color: var(--text-muted);">Thermal — Loosest (${maxTh.tag}: T<sub>h</sub>=${fmtTemp(maxTh.th)}, T<sub>g</sub>=${fmtTemp(maxTh.tg)}):</td>
                                <td style="padding: 3px 4px; text-align: right; font-weight: 500;">${fmtSignedMicro(maxTh.jtUm)} ${microUnit}</td>
                            </tr>
                            <tr style="border-bottom: 1px dotted var(--card-border);">
                                <td style="padding: 3px 4px; color: var(--text-muted);">Geometric Errors (ISO/TR 10064-2 RSS: F<sub>rT</sub>, f<sub>pT</sub>, F<sub>&alpha;T</sub>):</td>
                                <td style="padding: 3px 4px; text-align: right; font-weight: 500;">&plusmn;${fmtMicro(jtErrRss)} ${microUnit}</td>
                            </tr>
                            <tr>
                                <td style="padding: 3px 4px; color: var(--text-muted); font-size: 0.78rem;" colspan="2">
                                    Components: Runout &Delta;j<sub>t,Fr</sub> = ${fmtMicro(jtFr)} ${microUnit} | Pitch &Delta;j<sub>t,fp</sub> = ${fmtMicro(jtFpA)} / ${fmtMicro(jtFpB)} ${microUnit} | Profile &Delta;j<sub>t,F&alpha;</sub> = ${fmtMicro(jtFaA)} / ${fmtMicro(jtFaB)} ${microUnit}
                                </td>
                            </tr>
                        </table>
                    </details>
                </div>
            `;
        });

        backlashResultsEl.innerHTML = cardsHTML || `<div style="padding: 18px; text-align: center; color: #4b5563; background: var(--panel-bg); border: 1px dashed var(--card-border); border-radius: 6px;">Enter gear parameters and click <strong>Calculate All</strong> to compute operating backlash.</div>`;
    }
    window.calculateBacklashTab = calculateBacklashTab;

    // ==========================================
    // MODIFICATIONS & STE TAB CONTROLLER (ON-DEMAND)
    // ==========================================
    window.modificationsResults = {};
    window.systemModificationsResult = null;
    const modMeshSelectEl = document.getElementById('mod-mesh-select');
    const modLoadPctEl = document.getElementById('mod-load-percent');
    const modInputSpeedEl = document.getElementById('mod-input-speed-rpm');
    const modMeshFreqOutEl = document.getElementById('mod-mesh-freq-out');
    const modOptObjectiveEl = document.getElementById('mod-opt-objective');

    function updateModMeshFreqDisplay() {
        if (!modMeshFreqOutEl) return;
        const config = document.getElementById('gear-config')?.value || 'pair';
        const rawSpeedIn = parseFloat(modInputSpeedEl?.value);
        const defaultSpeed1 = Math.abs(parseFloat(document.getElementById('speed-1')?.value) || 0);
        const rpm = (!isNaN(rawSpeedIn) && rawSpeedIn >= 0) ? rawSpeedIn : defaultSpeed1;
        const z1Abs = Math.abs(parseFloat(document.getElementById('z1')?.value) || 0);
        const z3Abs = Math.abs(parseFloat(document.getElementById('z3')?.value) || 0);
        if (!(rpm > 0) || !(z1Abs > 0)) {
            modMeshFreqOutEl.textContent = '--';
            return;
        }
        const fm = (config === 'planetary' && z3Abs > 0)
            ? ((z1Abs * z3Abs) / (z1Abs + z3Abs)) * (rpm / 60)
            : (z1Abs * rpm) / 60;
        modMeshFreqOutEl.textContent = `${fm.toFixed(1)} Hz`;
    }
    if (modInputSpeedEl) {
        modInputSpeedEl.addEventListener('input', updateModMeshFreqDisplay);
        modInputSpeedEl.addEventListener('change', updateModMeshFreqDisplay);
    }
    const modSensManualCheckEl = document.getElementById('mod-sens-manual-check');
    const modSensManualValEl = document.getElementById('mod-sens-manual-val');
    const modHelixSensManualCheckEl = document.getElementById('mod-helix-sens-manual-check');
    const modHelixSensManualValEl = document.getElementById('mod-helix-sens-manual-val');
    const modMisalignManualCheckEl = document.getElementById('mod-misalign-manual-check');
    const modMisalignManualValEl = document.getElementById('mod-misalign-manual-val');
    const modStatusBannerEl = document.getElementById('mod-status-banner');
    const modSystemOverviewEl = document.getElementById('mod-system-overview');
    const modFeedbackEl = document.getElementById('mod-feedback-container');
    const modSensitivityEl = document.getElementById('mod-sensitivity-container');
    const modSummaryEl = document.getElementById('mod-summary-container');
    const modPlotsEl = document.getElementById('mod-plots-container');
    const modPlotMeshBtnsEl = document.getElementById('mod-plot-mesh-btns');
    const calcModBtn = document.getElementById('calc-modifications-btn');
    const modProgressEl = document.getElementById('mod-progress-text');
    const applyOptBtn = document.getElementById('apply-optimal-relief-btn');
    const resetReliefBtn = document.getElementById('reset-relief-btn');

    function updateModSuggestedHints(sysRes) {
        const setHint = (inputId, valUm, show) => {
            const inp = document.getElementById(inputId);
            if (!inp || !inp.parentElement) return;
            const hintId = inputId + '-sugg';
            let hintEl = document.getElementById(hintId);
            if (!hintEl) {
                hintEl = document.createElement('div');
                hintEl.id = hintId;
                hintEl.className = 'mod-sugg-hint';
                hintEl.style.cssText = 'font-size:0.78rem;color:#15803d;margin-top:2px;font-weight:500;';
                inp.insertAdjacentElement('afterend', hintEl);
            }
            if (!show || valUm === undefined || valUm === null || isNaN(valUm)) {
                hintEl.textContent = '';
                return;
            }
            const fmtVal = (typeof Units !== 'undefined' && typeof Units.format === 'function')
                ? Units.format(Number(valUm), 'micro', 1)
                : `${Number(valUm).toFixed(1)} \u00b5m`;
            hintEl.textContent = `Suggested: ${fmtVal}`;
        };

        if (!sysRes || !sysRes.success) return;
        for (let gIdx = 1; gIdx <= 4; gIdx++) {
            const gm = sysRes.optGearMods && sysRes.optGearMods[gIdx];
            const isTipRoot = Boolean(gm && (gm.type === 'tip-root-linear' || gm.type === 'tip-root-parabolic'));
            const tipEn = document.getElementById('mod-tip-en-' + gIdx)?.checked !== false;
            const rootEn = document.getElementById('mod-root-en-' + gIdx)?.checked !== false;
            setHint('mod-ca-' + gIdx, gm ? gm.Ca : null, isTipRoot && tipEn);
            setHint('mod-cf-' + gIdx, gm ? gm.Cf : null, isTipRoot && rootEn);
            setHint('mod-crown-' + gIdx, gm ? gm.crown : null, Boolean(gm && (gm.type === 'crown-roll' || gm.type === 'crown-diam')));

            const hm = sysRes.optHelixMods && sysRes.optHelixMods[gIdx];
            setHint('mod-cbeta-' + gIdx, hm ? hm.crown : null, Boolean(hm && (hm.type === 'crown' || hm.type === 'crown-slope')));
            setHint('mod-chbeta-' + gIdx, hm ? hm.slope : null, Boolean(hm && (hm.type === 'slope' || hm.type === 'crown-slope')));
            setHint('mod-cend-' + gIdx, hm ? hm.endRelief : null, Boolean(hm && hm.type === 'end-relief'));
        }
    }

    function syncSensManualUI() {
        if (!modSensManualCheckEl || !modSensManualValEl) return;
        const isManual = Boolean(modSensManualCheckEl.checked);
        modSensManualValEl.disabled = !isManual;
        modSensManualValEl.style.opacity = isManual ? '1' : '0.6';
    }
    if (modSensManualCheckEl) {
        modSensManualCheckEl.addEventListener('change', syncSensManualUI);
        syncSensManualUI();
    }

    function syncHelixSensManualUI() {
        if (!modHelixSensManualCheckEl || !modHelixSensManualValEl) return;
        const isManual = Boolean(modHelixSensManualCheckEl.checked);
        modHelixSensManualValEl.disabled = !isManual;
        modHelixSensManualValEl.style.opacity = isManual ? '1' : '0.6';
    }
    if (modHelixSensManualCheckEl) {
        modHelixSensManualCheckEl.addEventListener('change', syncHelixSensManualUI);
        syncHelixSensManualUI();
    }

    function syncMisalignManualUI() {
        if (!modMisalignManualCheckEl || !modMisalignManualValEl) return;
        const isManual = Boolean(modMisalignManualCheckEl.checked);
        modMisalignManualValEl.disabled = !isManual;
        modMisalignManualValEl.style.opacity = isManual ? '1' : '0.6';
    }
    if (modMisalignManualCheckEl) {
        modMisalignManualCheckEl.addEventListener('change', syncMisalignManualUI);
        syncMisalignManualUI();
    }

    function syncHelixTypeUI(gearIdx) {
        const sel = document.getElementById('mod-helix-type-' + gearIdx);
        if (!sel) return;
        if (!sel.value) sel.value = 'none';
        const val = sel.value;
        const noneNote = document.getElementById('mod-helix-none-note-' + gearIdx);
        const crownGrp = document.getElementById('mod-helix-crown-group-' + gearIdx);
        const slopeGrp = document.getElementById('mod-helix-slope-group-' + gearIdx);
        const endGrp = document.getElementById('mod-helix-end-group-' + gearIdx);

        if (noneNote) noneNote.classList.toggle('hidden', val !== 'none');
        if (crownGrp) crownGrp.classList.toggle('hidden', !(val === 'crown' || val === 'crown-slope'));
        if (slopeGrp) slopeGrp.classList.toggle('hidden', !(val === 'slope' || val === 'crown-slope'));
        if (endGrp) endGrp.classList.toggle('hidden', val !== 'end-relief');
    }

    for (let i = 1; i <= 4; i++) {
        const hSel = document.getElementById('mod-helix-type-' + i);
        if (hSel) {
            hSel.addEventListener('change', () => syncHelixTypeUI(i));
            syncHelixTypeUI(i);
        }
    }

    function syncTipRootEnableUI(gearIdx) {
        const tipEn = document.getElementById('mod-tip-en-' + gearIdx);
        const rootEn = document.getElementById('mod-root-en-' + gearIdx);
        const caIn = document.getElementById('mod-ca-' + gearIdx);
        const dcaIn = document.getElementById('mod-dca-' + gearIdx);
        const cfIn = document.getElementById('mod-cf-' + gearIdx);
        const dcfIn = document.getElementById('mod-dcf-' + gearIdx);

        if (tipEn && caIn) {
            const on = Boolean(tipEn.checked);
            if (!on) caIn.value = '0';
            caIn.disabled = !on;
            caIn.style.opacity = on ? '1' : '0.55';
            if (dcaIn) { dcaIn.disabled = !on; dcaIn.style.opacity = on ? '1' : '0.55'; }
        }
        if (rootEn && cfIn) {
            const on = Boolean(rootEn.checked);
            if (!on) cfIn.value = '0';
            cfIn.disabled = !on;
            cfIn.style.opacity = on ? '1' : '0.55';
            if (dcfIn) { dcfIn.disabled = !on; dcfIn.style.opacity = on ? '1' : '0.55'; }
        }
    }

    function syncModTypeUI(gearIdx) {
        const sel = document.getElementById('mod-type-' + gearIdx);
        if (!sel) return;
        if (!sel.value) sel.value = 'tip-root-linear';
        const val = sel.value;
        const isTR = (val === 'tip-root-linear' || val === 'tip-root-parabolic');
        const isCrown = (val === 'crown-roll' || val === 'crown-diam');
        const noneNote = document.getElementById('mod-none-note-' + gearIdx);
        const tipGrp = document.getElementById('mod-tip-group-' + gearIdx);
        const rootGrp = document.getElementById('mod-root-group-' + gearIdx);
        const crownGrp = document.getElementById('mod-crown-group-' + gearIdx);

        if (noneNote) noneNote.classList.toggle('hidden', val !== 'none');
        if (tipGrp) tipGrp.classList.toggle('hidden', !isTR);
        if (rootGrp) rootGrp.classList.toggle('hidden', !isTR);
        if (crownGrp) crownGrp.classList.toggle('hidden', !isCrown);
        syncTipRootEnableUI(gearIdx);
    }

    for (let i = 1; i <= 4; i++) {
        const sel = document.getElementById('mod-type-' + i);
        if (sel) {
            sel.addEventListener('change', () => {
                syncModTypeUI(i);
                updateModHintsAndStaleState(false);
            });
            syncModTypeUI(i);
        }
        const tipEn = document.getElementById('mod-tip-en-' + i);
        if (tipEn) tipEn.addEventListener('change', () => syncTipRootEnableUI(i));
        const rootEn = document.getElementById('mod-root-en-' + i);
        if (rootEn) rootEn.addEventListener('change', () => syncTipRootEnableUI(i));
    }

    function updateModHintsAndStaleState(fromCalcAll = false) {
        updateModMeshFreqDisplay();
        const meshId = parseInt(modMeshSelectEl?.value || '1', 10) || 1;
        const cached = window.meshAnalysisCache && window.meshAnalysisCache[meshId];

        for (let i = 1; i <= 4; i++) {
            const hHint = document.getElementById('mod-hpstc-hint-' + i);
            const lHint = document.getElementById('mod-lpstc-hint-' + i);
            const cHint = document.getElementById('mod-crown-hint-' + i);
            const tSel = document.getElementById('mod-type-' + i);
            if (hHint) hHint.textContent = '(Default: HPSTC)';
            if (lHint) lHint.textContent = '(Default: LPSTC)';
            if (cHint) cHint.textContent = (tSel && tSel.value === 'crown-diam') ? '(Default: Mid-Dia)' : '(Default: Mid-Roll)';
        }

        if (cached && typeof calculateLineOfActionDistances === 'function') {
            const cosBeta = Math.cos((cached.beta || 0) * Math.PI / 180);
            const p_bt = Math.PI * (cached.mn / cosBeta) * Math.cos((cached.alpha_t || 20) * Math.PI / 180);
            const loa = calculateLineOfActionDistances(
                cached.aw, cached.alpha_wt,
                cached.gear1.db, cached.gear2.db,
                cached.gear1.da, cached.gear2.da,
                p_bt, cached.gear2.z
            );
            if (loa && loa.success) {
                const h1 = document.getElementById('mod-hpstc-hint-' + cached.gA);
                const l1 = document.getElementById('mod-lpstc-hint-' + cached.gA);
                const h2 = document.getElementById('mod-hpstc-hint-' + cached.gB);
                const l2 = document.getElementById('mod-lpstc-hint-' + cached.gB);
                if (h1) h1.textContent = `(HPSTC: ${Units.format(loa.diameters.hpstc1, 'length', 3)})`;
                if (l1) l1.textContent = `(LPSTC: ${Units.format(loa.diameters.lpstc1, 'length', 3)})`;
                if (h2) h2.textContent = `(HPSTC: ${Units.format(loa.diameters.hpstc2, 'length', 3)})`;
                if (l2) l2.textContent = `(LPSTC: ${Units.format(loa.diameters.lpstc2, 'length', 3)})`;

                // Crown apex hints (Roll-Angle Centered vs Diameter Centered)
                const sMid = 0.5 * (loa.distances.rho_A1 + loa.distances.rho_E1);
                const dMidRoll1 = Math.sqrt(cached.gear1.db * cached.gear1.db + 4 * sMid * sMid);
                const rollMid1Deg = (2 * sMid / cached.gear1.db) * (180 / Math.PI);
                const dA1 = Math.sqrt(cached.gear1.db * cached.gear1.db + 4 * loa.distances.rho_A1 * loa.distances.rho_A1);
                const dMidDiam1 = 0.5 * (dA1 + cached.gear1.da);

                const rho2Mid = loa.distances.T1T2 - sMid;
                const dMidRoll2 = Math.sqrt(cached.gear2.db * cached.gear2.db + 4 * rho2Mid * rho2Mid);
                const rollMid2Deg = (2 * Math.abs(rho2Mid) / cached.gear2.db) * (180 / Math.PI);
                const dE2 = Math.sqrt(cached.gear2.db * cached.gear2.db + 4 * loa.distances.rho_E2 * loa.distances.rho_E2);
                const dMidDiam2 = 0.5 * (cached.gear2.da + dE2);

                const c1 = document.getElementById('mod-crown-hint-' + cached.gA);
                const c2 = document.getElementById('mod-crown-hint-' + cached.gB);
                const t1Val = document.getElementById('mod-type-' + cached.gA)?.value;
                const t2Val = document.getElementById('mod-type-' + cached.gB)?.value;
                if (c1) {
                    c1.textContent = (t1Val === 'crown-diam')
                        ? `(Mid-Dia: ${Units.format(dMidDiam1, 'length', 3)})`
                        : `(Mid-Roll: ${rollMid1Deg.toFixed(1)}\u00b0 / ${Units.format(dMidRoll1, 'length', 3)})`;
                }
                if (c2) {
                    c2.textContent = (t2Val === 'crown-diam')
                        ? `(Mid-Dia: ${Units.format(dMidDiam2, 'length', 3)})`
                        : `(Mid-Roll: ${rollMid2Deg.toFixed(1)}\u00b0 / ${Units.format(dMidRoll2, 'length', 3)})`;
                }
            }
        }

        if (fromCalcAll) {
            window.modNeedsRefresh = true;
            if (modStatusBannerEl && cached) {
                modStatusBannerEl.className = 'mod-status-banner stale';
                modStatusBannerEl.innerHTML = 'Geometry &amp; loads updated &mdash; click <strong>Calculate Modifications &amp; TE</strong> to update analysis.';
            }
        }

        if (modStatusBannerEl) {
            if (!cached) {
                modStatusBannerEl.className = 'mod-status-banner';
                modStatusBannerEl.innerHTML = 'Run <strong>Calculate All</strong> first to resolve gear geometry and nominal loads.';
            } else if (fromCalcAll && !document.getElementById('modifications')?.classList.contains('active')) {
                modStatusBannerEl.className = 'mod-status-banner stale';
                modStatusBannerEl.innerHTML = `Geometry/loads updated for <strong>${cached.meshTitle}</strong> — refreshing automatically...`;
            } else if (!window.modificationsResults[meshId]) {
                modStatusBannerEl.className = 'mod-status-banner';
                modStatusBannerEl.innerHTML = `Analyzing <strong>${cached.meshTitle}</strong> (Nominal F<sub>t</sub> = ${Units.format(cached.FtNominal, 'force', 1)})...`;
            }
        }
    }

    function renderModificationsResults(res) {
        if (!res || !res.success) {
            if (modStatusBannerEl) {
                modStatusBannerEl.className = 'mod-status-banner error';
                modStatusBannerEl.textContent = (res && res.error) ? res.error : 'Transmission error analysis failed.';
            }
            return;
        }

        const mi = res.modelInfo;
        const s = res.summary;
        const fbA = res.feedback.approach;
        const fbR = res.feedback.recess;
        const sens = res.sensitivity;
        const muLbl = Units.htmlLabel('micro');
        const fmtMu1 = v => `${Units.formatNum(v, 'micro', 1)} ${muLbl}`;
        const fmtMu2 = fmtMu1;

        if (modStatusBannerEl) {
            modStatusBannerEl.className = 'mod-status-banner ready';
            modStatusBannerEl.innerHTML = `Completed <strong>${res.meshTitle}</strong> &bull; ${mi.isHelical ? `Helical Multi-Slice (${mi.numSlices} slices)` : 'Spur (1 slice)'}${mi.isInternal ? ' &bull; Internal Ring' : ''} &bull; ${res.gear1Label}: <strong>${mi.type1Label}</strong>, ${res.gear2Label}: <strong>${mi.type2Label}</strong> @ ${res.load.loadPercent}% nominal load (F<sub>n</sub> = ${Units.format(res.load.Fn, 'force', 1)})`;
        }

        if (modFeedbackEl) {
            const renderFbCard = (fb) => `
                <div class="mod-feedback-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong style="color:#1b1f26;font-size:0.95rem;">${fb.zoneLabel}</strong>
                        <span class="mod-badge ${fb.status}">${fb.statusText}</span>
                    </div>
                    <div style="font-size:0.86rem;color:#1b1f26;">
                        Recommended Total Relief: <strong style="color: #15803d;">${fmtMu1(fb.recommendedUm)}</strong>
                    </div>
                    <div style="font-size:0.84rem;color:#4b5563;">
                        Currently Applied: <strong style="color: #1b1f26;">${fmtMu1(fb.appliedUm)}</strong>
                        (${fb.g1Role}: ${fmtMu1(fb.appliedG1Um)} + ${fb.g2Role}: ${fmtMu1(fb.appliedG2Um)})
                    </div>
                </div>
            `;
            const renderHelixFbCard = (fl) => {
                if (!fl) return '';
                const fmtH = (h, label) => {
                    if (!h || h.type === 'none') return `${label}: None`;
                    if (h.type === 'crown') return `${label}: C<sub>&beta;</sub>=${fmtMu1(h.crown)}`;
                    if (h.type === 'slope') return `${label}: C<sub>H&beta;</sub>=${fmtMu1(h.slope)}`;
                    if (h.type === 'crown-slope') return `${label}: C<sub>&beta;</sub>=${Units.formatNum(h.crown, 'micro', 1)}, C<sub>H&beta;</sub>=${fmtMu1(h.slope)}`;
                    if (h.type === 'end-relief') return `${label}: C<sub>end</sub>=${fmtMu1(h.endRelief)} (l=${Units.format(h.endLength, 'length', 1)})`;
                    return `${label}: None`;
                };
                const badgeCls = fl.statusCode || ((fl.modContactPct < 75 || /Over-Crowned/i.test(fl.statusText || '')) ? 'over' : (fl.modKHbeta > 1.35 ? 'under' : 'optimal'));
                const optKH = (fl.optKHbeta !== undefined) ? ` &rarr; Opt K<sub>H&beta;</sub>=${fl.optKHbeta.toFixed(2)}` : '';
                return `
                <div class="mod-feedback-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong style="color:#1b1f26;font-size:0.95rem;">Helix / Lead Distribution (Misalign: ${fmtMu1(fl.misalignUm)})</strong>
                        <span class="mod-badge ${badgeCls}">${fl.statusText}</span>
                    </div>
                    <div style="font-size:0.86rem;color:#1b1f26;">
                        Recommended: <strong style="color: #15803d;">${fmtH(fl.optHelix1, res.gear1Label)} | ${fmtH(fl.optHelix2, res.gear2Label)}</strong>
                    </div>
                    <div style="font-size:0.84rem;color:#4b5563;">
                        Applied: <strong style="color: #1b1f26;">${fmtH(fl.helix1, res.gear1Label)} | ${fmtH(fl.helix2, res.gear2Label)}</strong> (K<sub>H&beta;</sub>=${fl.modKHbeta.toFixed(2)}${optKH})
                    </div>
                </div>`;
            };
            modFeedbackEl.innerHTML = renderFbCard(fbA) + renderFbCard(fbR) + renderHelixFbCard(res.faceLoad);
        }

        if (modSensitivityEl && sens) {
            const minFloorStr = Units.isUS() ? '0.10 mil' : '2.5 &mu;m';
            const profRule = sens.manualEnabled ? `Manual &plusmn;${fmtMu1(sens.manualTolUm)}` : `Auto max(40% f<sub>f&alpha;T</sub>, ${minFloorStr})`;
            const helixRule = sens.helixManualEnabled ? `Manual &plusmn;${fmtMu1(sens.helixManualTolUm || 0)}` : `Auto max(40% f<sub>f&beta;T</sub>, ${minFloorStr})`;
            const tolDesc = `Profile: ${profRule} | Helix: ${helixRule}`;
            const zeroMuStr = fmtMu1(0);
            const g1TolStr = sens.deltaC1 > 0
                ? `&plusmn;${fmtMu2(sens.deltaC1)}`
                : zeroMuStr;
            const g2TolStr = sens.deltaC2 > 0
                ? `&plusmn;${fmtMu2(sens.deltaC2)}`
                : zeroMuStr;
            const h1TolStr = sens.deltaH1 > 0
                ? `&plusmn;${fmtMu2(sens.deltaH1)}`
                : zeroMuStr;
            const h2TolStr = sens.deltaH2 > 0
                ? `&plusmn;${fmtMu2(sens.deltaH2)}`
                : zeroMuStr;

            const khBox = sens.helixActive ? `
                        <div class="mod-sens-box">
                            <span class="mod-metric-label">Face Load K<sub>H&beta;</sub> (Min / Mean / Max)</span>
                            <span class="mod-metric-value" style="color:${sens.khBetaMax <= 1.35 ? '#15803d' : '#b34d00'};">${sens.khBetaMin.toFixed(2)} / ${sens.khBetaMean.toFixed(2)} / ${sens.khBetaMax.toFixed(2)}</span>
                            <span class="mod-metric-sub">Worst: ${sens.khBetaMaxCaseLabel}</span>
                        </div>` : '';

            modSensitivityEl.innerHTML = `
                <div class="mod-sens-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <strong style="color:#1b1f26;font-size:0.95rem;">Profile &amp; Helix Modification Sensitivity Analysis (Min / Mean / Max)</strong>
                        <span style="font-size:0.8rem;color:#4b5563;">Rule: ${tolDesc} &bull; Profile &Delta;C: ${res.gear1Label} ${g1TolStr}, ${res.gear2Label} ${g2TolStr} | Helix &Delta;C<sub>&beta;</sub>: ${res.gear1Label} ${h1TolStr}, ${res.gear2Label} ${h2TolStr}</span>
                    </div>
                    <div class="mod-sens-grid">
                        <div class="mod-sens-box">
                            <span class="mod-metric-label">Min Peak-to-Peak STE (Best Case)</span>
                            <span class="mod-metric-value" style="color: #15803d;">${fmtMu2(sens.stePPMin)}</span>
                            <span class="mod-metric-sub">${sens.stePPMinArcsec.toFixed(1)} arcsec &bull; ${sens.minCaseLabel}</span>
                        </div>
                        <div class="mod-sens-box">
                            <span class="mod-metric-label">Mean / Nominal Peak-to-Peak STE</span>
                            <span class="mod-metric-value">${fmtMu2(sens.stePPMean)}</span>
                            <span class="mod-metric-sub">${sens.stePPMeanArcsec.toFixed(1)} arcsec &bull; At Nominal Inputs</span>
                        </div>
                        <div class="mod-sens-box">
                            <span class="mod-metric-label">Max Peak-to-Peak STE (Worst Case)</span>
                            <span class="mod-metric-value" style="color: #a16207;">${fmtMu2(sens.stePPMax)}</span>
                            <span class="mod-metric-sub">${sens.stePPMaxArcsec.toFixed(1)} arcsec &bull; ${sens.maxCaseLabel}</span>
                        </div>
                        ${khBox}
                    </div>
                </div>
            `;
        }

        if (modSummaryEl) {
            const isoRef = mi.isoCGammaAlpha ? `ISO 6336-1 c<sub>&gamma;&alpha;</sub>: ${Units.formatNum(mi.isoCGammaAlpha, 'stiffness', 2)}` : 'Potential Energy Method';
            const ac = res.acoustics;
            let acCard = '';
            if (ac) {
                const dbVal = ac.nvhChangeDb || 0;
                const dbStr = `${dbVal > 0.05 ? '+' : ''}${dbVal.toFixed(1)} dB(A)`;
                const dbColor = dbVal <= -0.1 ? '#15803d' : (dbVal >= 0.1 ? '#b91c1c' : '#1b1f26');
                const h1 = ac.harmonics && ac.harmonics[0] ? Units.formatNum(ac.harmonics[0].ampUm, 'micro', 1) : '--';
                const h2 = ac.harmonics && ac.harmonics[1] ? Units.formatNum(ac.harmonics[1].ampUm, 'micro', 1) : '--';
                const h3 = ac.harmonics && ac.harmonics[2] ? Units.formatNum(ac.harmonics[2].ampUm, 'micro', 1) : '--';
                acCard = `
                <div class="mod-metric-card">
                    <span class="mod-metric-label">NVH Whine Change (vs. Unmod.)</span>
                    <span class="mod-metric-value" style="color:${dbColor};">${dbStr}</span>
                    <span class="mod-metric-sub">f<sub>m</sub>=${ac.meshFreqHz.toFixed(1)} Hz &bull; Orders 1/2/3: ${h1} / ${h2} / ${h3} ${muLbl}</span>
                </div>`;
            }
            modSummaryEl.innerHTML = `
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Peak-to-Peak STE (Unmodified)</span>
                    <span class="mod-metric-value">${fmtMu2(s.baseStePP)}</span>
                    <span class="mod-metric-sub">${s.baseStePPArcsec.toFixed(1)} arcsec &bull; Mean: ${fmtMu2(s.baseSteMean)}</span>
                </div>
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Peak-to-Peak STE (Current Modified)</span>
                    <span class="mod-metric-value" style="color:${s.steReductionPct >= 0 ? '#15803d' : '#b91c1c'};">${fmtMu2(s.modStePP)}</span>
                    <span class="mod-metric-sub">${s.modStePPArcsec.toFixed(1)} arcsec (${s.steReductionPct >= 0 ? '-' : '+'}${Math.abs(s.steReductionPct).toFixed(1)}% vs. unmod.)</span>
                </div>
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Peak-to-Peak STE (Coupled Optimal)</span>
                    <span class="mod-metric-value" style="color: #15803d;">${fmtMu2(s.optStePP)}</span>
                    <span class="mod-metric-sub">${s.optStePPArcsec.toFixed(1)} arcsec (-${s.optReductionPct.toFixed(1)}% possible)</span>
                </div>
                ${acCard}
                ${res.dynamics ? `
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Dynamic TE &amp; Resonance (DTE)</span>
                    <span class="mod-metric-value" style="color:${res.dynamics.dteReductionPct >= 0 ? '#15803d' : '#b91c1c'};">${fmtMu2(res.dynamics.modDtePP)} <span style="font-size:0.8rem;font-weight:400;color:#4b5563;">(K<sub>v</sub>=${res.dynamics.modKv.toFixed(2)})</span></span>
                    <span class="mod-metric-sub">Unmod: ${fmtMu2(res.dynamics.baseDtePP)} &bull; f<sub>n</sub>=${res.dynamics.fnHz.toFixed(0)} Hz (${res.dynamics.freqRatio > 0 ? `f<sub>m</sub>/f<sub>n</sub>=${res.dynamics.freqRatio.toFixed(2)}` : 'static'})</span>
                </div>` : ''}
                ${res.ltca ? `
                <div class="mod-metric-card">
                    <span class="mod-metric-label">LTCA Peak Contact Stress (&sigma;<sub>H,max</sub>)</span>
                    <span class="mod-metric-value">${Units.formatNum(res.ltca.sigmaHMaxMpa, 'stress', 0)} ${Units.htmlLabel('stress')}</span>
                    <span class="mod-metric-sub">&epsilon;<sub>eff</sub>=${res.ltca.loadedContactRatio.toFixed(2)} &bull; ${res.ltca.coupledSlices ? 'Coupled 2.5D' : '1D'} &bull; ${res.ltca.cornerContactDetected ? 'Tip-corner contact active' : 'No corner contact'}</span>
                </div>` : ''}
                ${res.faceLoad ? `
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Face Load Factor K<sub>H&beta;</sub> (2.5D Slice)</span>
                    <span class="mod-metric-value" style="color:${res.faceLoad.modKHbeta <= 1.25 ? '#15803d' : (res.faceLoad.modKHbeta <= 1.45 ? '#b34d00' : '#b91c1c')};">${res.faceLoad.modKHbeta.toFixed(2)} <span style="font-size:0.8rem;font-weight:400;color:#4b5563;">(${res.faceLoad.modContactPct.toFixed(0)}% contact)</span></span>
                    <span class="mod-metric-sub">Unmod: ${res.faceLoad.baseKHbeta.toFixed(2)} &bull; Misalign: ${fmtMu1(res.faceLoad.misalignUm)} &bull; Rec Slope/Crown: ${Units.formatNum(res.faceLoad.recHelixSlopeUm, 'micro', 1)} / ${fmtMu1(res.faceLoad.recHelixCrownUm)}</span>
                </div>` : ''}
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Continuous Tooth Deflection</span>
                    <span class="mod-metric-value">${fmtMu2(s.maxToothDeflUm)} max</span>
                    <span class="mod-metric-sub">Mean: ${fmtMu2(s.meanToothDeflUm)} &bull; Unmod max: ${fmtMu2(s.baseMaxToothDeflUm)}</span>
                </div>
                <div class="mod-metric-card">
                    <span class="mod-metric-label">Effective Mesh Stiffness</span>
                    <span class="mod-metric-value">${Units.formatNum(s.kEffMean, 'stiffness', 2)} ${Units.htmlLabel('stiffness')}</span>
                    <span class="mod-metric-sub">Range: ${Units.formatNum(s.kEffMin, 'stiffness', 1)}&ndash;${Units.formatNum(s.kEffMax, 'stiffness', 1)} &bull; ${isoRef}</span>
                </div>
            `;
        }

        if (modPlotsEl && typeof buildModificationsPlotsHTML === 'function') {
            modPlotsEl.innerHTML = buildModificationsPlotsHTML(res, { theme: 'drafting', width: 720, height: 340 });
            modPlotsEl.querySelectorAll('.mod-plot-svg-wrap').forEach(w => attachMfgSvgZoomPan(w));
        }
    }

    function renderPlotMeshButtons(sysRes, selectedMeshId) {
        if (!modPlotMeshBtnsEl) return;
        if (!sysRes || !sysRes.success || !sysRes.meshList || sysRes.meshList.length <= 1) {
            modPlotMeshBtnsEl.innerHTML = '';
            return;
        }
        modPlotMeshBtnsEl.innerHTML = sysRes.meshList.map(r => {
            const isSel = String(r.meshId) === String(selectedMeshId);
            return `<button type="button" class="mod-plot-mesh-btn ${isSel ? 'active' : ''}" data-mesh-id="${r.meshId}">${r.meshTitle}</button>`;
        }).join('');

        modPlotMeshBtnsEl.querySelectorAll('.mod-plot-mesh-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const mId = parseInt(btn.dataset.meshId, 10);
                if (modMeshSelectEl && !isNaN(mId)) {
                    modMeshSelectEl.value = String(mId);
                    updateModHintsAndStaleState(false);
                    renderSystemOverview(window.systemModificationsResult, mId);
                    if (window.modificationsResults[mId]) {
                        renderModificationsResults(window.modificationsResults[mId]);
                    }
                }
            });
        });
    }

    function renderSystemOverview(sysRes, selectedMeshId) {
        renderPlotMeshButtons(sysRes, selectedMeshId);
        if (!modSystemOverviewEl) return;
        if (!sysRes || !sysRes.success) {
            modSystemOverviewEl.innerHTML = '';
            return;
        }
        const ss = sysRes.systemSummary;
        const muLbl = Units.htmlLabel('micro');
        const fmtMu2 = v => `${Units.formatNum(v, 'micro', 1)} ${muLbl}`;
        const rowsHTML = sysRes.meshList.map(r => {
            const isSel = String(r.meshId) === String(selectedMeshId);
            const ac = r.acoustics || { meshFreqHz: 0, nvhChangeDb: 0 };
            const dbVal = ac.nvhChangeDb || 0;
            const dbStr = `${dbVal > 0.05 ? '+' : ''}${dbVal.toFixed(1)} dB(A)`;
            const dbColor = dbVal <= -0.1 ? '#15803d' : (dbVal >= 0.1 ? '#b91c1c' : '#1b1f26');
            const sens = r.sensitivity;
            const sensStr = sens ? `${Units.formatNum(sens.stePPMin, 'micro', 1)}&ndash;${Units.formatNum(sens.stePPMax, 'micro', 1)} ${muLbl}` : '--';
            return `
                <tr class="mod-sys-row ${isSel ? 'active' : ''}" data-mesh-id="${r.meshId}">
                    <td><strong style="color:${isSel ? '#b34d00' : '#1b1f26'};">${r.meshTitle}</strong></td>
                    <td>${ac.meshFreqHz > 0 ? `${ac.meshFreqHz.toFixed(1)} Hz` : '--'}</td>
                    <td>${fmtMu2(r.summary.baseStePP)}</td>
                    <td style="color:${r.summary.steReductionPct >= 0 ? '#15803d' : '#b91c1c'};font-weight:600;">${fmtMu2(r.summary.modStePP)}</td>
                    <td style="color: #15803d;">${fmtMu2(r.summary.optStePP)}</td>
                    <td style="color:${dbColor};font-weight:600;">${dbStr}</td>
                    <td>${sensStr}</td>
                </tr>
            `;
        }).join('');

        const notesHTML = (sysRes.couplingNotes || []).map(n => `<div class="mod-coupling-note">&#9888; ${n}</div>`).join('');

        modSystemOverviewEl.innerHTML = `
            <div class="mod-sys-card">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                    <strong style="color:#1b1f26;font-size:0.95rem;">${sysRes.isMultiMesh ? 'Coupled Multi-Mesh System Summary' : 'System NVH &amp; STE Summary'}</strong>
                    <span style="font-size:0.8rem;color:#4b5563;">Objective: <strong style="color: #1b1f26;">${sysRes.objectiveLabel}</strong> &bull; Input Speed: ${sysRes.inputSpeedRpm.toFixed(0)} RPM &bull; System RMS STE: ${fmtMu2(ss.rmsModStePP)} (Opt: ${fmtMu2(ss.rmsOptStePP)})</span>
                </div>
                <table class="mod-sys-table">
                    <thead>
                        <tr>
                            <th>Mesh (Click to inspect plots)</th>
                            <th>Mesh Freq. f<sub>m</sub></th>
                            <th>Unmod P-P STE</th>
                            <th>Current P-P STE</th>
                            <th>Coupled Opt STE</th>
                            <th>NVH Change (vs. Unmod.)</th>
                            <th>Sensitivity Range</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHTML}</tbody>
                </table>
                ${notesHTML}
            </div>
        `;

        modSystemOverviewEl.querySelectorAll('.mod-sys-row').forEach(tr => {
            tr.addEventListener('click', () => {
                const mId = parseInt(tr.dataset.meshId, 10);
                if (modMeshSelectEl && !isNaN(mId)) {
                    modMeshSelectEl.value = String(mId);
                    updateModHintsAndStaleState(false);
                    renderSystemOverview(window.systemModificationsResult, mId);
                    if (window.modificationsResults[mId]) {
                        renderModificationsResults(window.modificationsResults[mId]);
                    }
                }
            });
        });
    }

    function runModificationsForSelectedMesh() {
        const allMeshes = window.meshAnalysisCache ? Object.values(window.meshAnalysisCache) : [];
        if (allMeshes.length === 0) {
            renderModificationsResults({ success: false, error: 'Please click "Calculate All" first to compute gear geometry and loads.' });
            return null;
        }
        if (typeof runSystemModificationsAnalysis !== 'function') {
            renderModificationsResults({ success: false, error: 'modifications.js coupled solver is not loaded.' });
            return null;
        }

        const config = document.getElementById('gear-config')?.value || 'pair';
        const rawSpeedIn = parseFloat(modInputSpeedEl?.value);
        const defaultSpeed1 = Math.abs(parseFloat(document.getElementById('speed-1')?.value) || 0);
        const inputSpeedRpm = (!isNaN(rawSpeedIn) && rawSpeedIn >= 0) ? rawSpeedIn : defaultSpeed1;

        const z1Abs = Math.abs(parseFloat(document.getElementById('z1')?.value) || 0);
        const z3Abs = Math.abs(parseFloat(document.getElementById('z3')?.value) || 0);
        const computeMeshFreq = () => {
            if (!(inputSpeedRpm > 0) || !(z1Abs > 0)) return 0;
            if (config === 'planetary' && z3Abs > 0) {
                return ((z1Abs * z3Abs) / (z1Abs + z3Abs)) * (inputSpeedRpm / 60);
            }
            return (z1Abs * inputSpeedRpm) / 60;
        };
        const meshFreqHz = computeMeshFreq();

        const gearMods = {};
        const helixMods = {};
        for (let i = 1; i <= 4; i++) {
            const tipEnEl = document.getElementById('mod-tip-en-' + i);
            const rootEnEl = document.getElementById('mod-root-en-' + i);
            const tipEnabled = tipEnEl ? Boolean(tipEnEl.checked) : true;
            const rootEnabled = rootEnEl ? Boolean(rootEnEl.checked) : true;
            const dcaMm = Units.readInputMetric('mod-dca-' + i, 'length');
            const dcfMm = Units.readInputMetric('mod-dcf-' + i, 'length');
            const dcrownMm = Units.readInputMetric('mod-dcrown-' + i, 'length');
            gearMods[i] = {
                type: document.getElementById('mod-type-' + i)?.value || 'tip-root-linear',
                tipEnabled,
                rootEnabled,
                Ca: tipEnabled ? (Units.readInputMetric('mod-ca-' + i, 'micro') || 0) : 0,
                Cf: rootEnabled ? (Units.readInputMetric('mod-cf-' + i, 'micro') || 0) : 0,
                crown: Units.readInputMetric('mod-crown-' + i, 'micro') || 0,
                dStartCa: isFinite(dcaMm) ? String(dcaMm) : '',
                dStartCf: isFinite(dcfMm) ? String(dcfMm) : '',
                dCrown: isFinite(dcrownMm) ? String(dcrownMm) : ''
            };
            helixMods[i] = {
                type: document.getElementById('mod-helix-type-' + i)?.value || 'none',
                crown: Units.readInputMetric('mod-cbeta-' + i, 'micro') || 0,
                slope: Units.readInputMetric('mod-chbeta-' + i, 'micro') || 0,
                endRelief: Units.readInputMetric('mod-cend-' + i, 'micro') || 0,
                endLength: Units.readInputMetric('mod-lend-' + i, 'length') || 0
            };
        }

        const enrichedMeshes = allMeshes.map(m => {
            const ffA = (typeof calculateProfileFormTolerance === 'function')
                ? (calculateProfileFormTolerance(m.mn, m.gear1.qualityGrade || 6)?.value || 0)
                : 0;
            const ffB = (typeof calculateProfileFormTolerance === 'function')
                ? (calculateProfileFormTolerance(m.mn, m.gear2.qualityGrade || 6)?.value || 0)
                : 0;
            const ffBetaA = (typeof calculateHelixFormTolerance === 'function')
                ? (calculateHelixFormTolerance(m.gear1.d, m.gear1.b, m.gear1.qualityGrade || 6)?.value || 0)
                : 0;
            const ffBetaB = (typeof calculateHelixFormTolerance === 'function')
                ? (calculateHelixFormTolerance(m.gear2.d, m.gear2.b, m.gear2.qualityGrade || 6)?.value || 0)
                : 0;
            const useFeaComp = Boolean(document.getElementById('mod-use-fea-compliance')?.checked);
            const feaCompMap = (useFeaComp && window.feaComplianceByGear) ? window.feaComplianceByGear : null;
            return Object.assign({}, m, {
                meshFreqHz, ffAlphaT1: ffA, ffAlphaT2: ffB, ffBetaT1: ffBetaA, ffBetaT2: ffBetaB,
                feaCompliance1: feaCompMap ? (feaCompMap[m.gA] || null) : null,
                feaCompliance2: feaCompMap ? (feaCompMap[m.gB] || null) : null
            });
        });

        const rawLoadPct = parseFloat(modLoadPctEl?.value);

        const sysRes = runSystemModificationsAnalysis({
            meshes: enrichedMeshes,
            gearMods,
            helixMods,
            misalignment: {
                manualEnabled: Boolean(modMisalignManualCheckEl && modMisalignManualCheckEl.checked),
                manualUm: Units.readInputMetric(modMisalignManualValEl, 'micro') || 0
            },
            loadPercent: Math.max(1, Math.min(300, isNaN(rawLoadPct) ? 100 : rawLoadPct)),
            tipSplitRatio: 0.5,
            inputSpeedRpm,
            objective: modOptObjectiveEl?.value || 'rms',
            sensitivity: {
                manualEnabled: Boolean(modSensManualCheckEl && modSensManualCheckEl.checked),
                manualTolUm: Units.readInputMetric(modSensManualValEl, 'micro') || 0,
                helixManualEnabled: Boolean(modHelixSensManualCheckEl && modHelixSensManualCheckEl.checked),
                helixManualTolUm: Units.readInputMetric(modHelixSensManualValEl, 'micro') || 0
            }
        });

        if (!sysRes || !sysRes.success) {
            renderModificationsResults(sysRes);
            return null;
        }

        window.systemModificationsResult = sysRes;
        window.modificationsResults = sysRes.meshResultsById;
        window.modNeedsRefresh = false;

        const meshId = parseInt(modMeshSelectEl?.value || '1', 10) || 1;
        const activeRes = sysRes.meshResultsById[meshId] || sysRes.meshList[0];
        updateModSuggestedHints(sysRes);
        renderSystemOverview(sysRes, activeRes.meshId);
        renderModificationsResults(activeRes);
        return sysRes;
    }

    async function runModificationsForSelectedMeshAsync() {
        if (calcModBtn) calcModBtn.disabled = true;
        if (applyOptBtn) applyOptBtn.disabled = true;
        if (modProgressEl) modProgressEl.textContent = 'Running coupled LTCA, DTE & optimal relief solver...';
        await new Promise(r => setTimeout(r, 16));
        const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const sysRes = runModificationsForSelectedMesh();
        const dt = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
        if (calcModBtn) calcModBtn.disabled = false;
        if (applyOptBtn) applyOptBtn.disabled = false;
        if (modProgressEl) {
            modProgressEl.textContent = (sysRes && sysRes.success) ? `Calculated in ${dt.toFixed(0)} ms` : '';
        }
        return sysRes;
    }

    if (calcModBtn) {
        calcModBtn.addEventListener('click', () => {
            runModificationsForSelectedMeshAsync();
        });
    }

    if (applyOptBtn) {
        applyOptBtn.addEventListener('click', async () => {
            let sysRes = (!window.modNeedsRefresh && window.systemModificationsResult && window.systemModificationsResult.success)
                ? window.systemModificationsResult
                : await runModificationsForSelectedMeshAsync();
            if (!sysRes || !sysRes.success) return;
            if (!sysRes.anyModifiable && !sysRes.anyHelixModifiable) {
                if (modStatusBannerEl) {
                    modStatusBannerEl.className = 'mod-status-banner stale';
                    modStatusBannerEl.textContent = 'All active gears have Profile and Helix types set to "None". Select a modification type on at least one gear to apply optimal values.';
                }
                return;
            }

            const setVal = (id, val) => {
                const el = document.getElementById(id);
                if (el) Units.setInputMetric(el, Number(val || 0), 'micro');
            };
            Object.entries(sysRes.optGearMods || {}).forEach(([gIdx, gm]) => {
                setVal('mod-ca-' + gIdx, gm.Ca);
                setVal('mod-cf-' + gIdx, gm.Cf);
                setVal('mod-crown-' + gIdx, gm.crown);
            });
            Object.entries(sysRes.optHelixMods || {}).forEach(([gIdx, hm]) => {
                if (!hm || hm.type === 'none') return;
                if (hm.type === 'crown' || hm.type === 'crown-slope') setVal('mod-cbeta-' + gIdx, hm.crown);
                if (hm.type === 'slope' || hm.type === 'crown-slope') setVal('mod-chbeta-' + gIdx, hm.slope);
                if (hm.type === 'end-relief') {
                    setVal('mod-cend-' + gIdx, hm.endRelief);
                    const lendEl = document.getElementById('mod-lend-' + gIdx);
                    if (lendEl && !lendEl.value && hm.endLength > 0) Units.setInputMetric(lendEl, hm.endLength, 'length');
                }
            });

            window.mfgNeedsRefresh = true;
            await runModificationsForSelectedMeshAsync();
        });
    }

    if (resetReliefBtn) {
        resetReliefBtn.addEventListener('click', () => {
            for (let gIdx = 1; gIdx <= 4; gIdx++) {
                ['mod-ca-', 'mod-cf-', 'mod-crown-', 'mod-cbeta-', 'mod-chbeta-', 'mod-cend-'].forEach(p => {
                    const el = document.getElementById(p + gIdx);
                    if (el) el.value = '0';
                });
                ['mod-dca-', 'mod-dcf-', 'mod-dcrown-', 'mod-lend-'].forEach(p => {
                    const el = document.getElementById(p + gIdx);
                    if (el) el.value = '';
                });
            }
            window.mfgNeedsRefresh = true;
            window.modNeedsRefresh = true;
            if (modStatusBannerEl) {
                modStatusBannerEl.className = 'mod-status-banner stale';
                modStatusBannerEl.innerHTML = 'Modification values reset to 0 &mdash; click <strong>Calculate Modifications &amp; TE</strong> to update.';
            }
        });
    }

    if (modMeshSelectEl) {
        modMeshSelectEl.addEventListener('change', () => {
            updateModHintsAndStaleState(false);
            const meshId = parseInt(modMeshSelectEl.value || '1', 10) || 1;
            if (window.systemModificationsResult) {
                renderSystemOverview(window.systemModificationsResult, meshId);
            }
            if (window.modificationsResults[meshId]) {
                renderModificationsResults(window.modificationsResults[meshId]);
            }
        });
    }

    // ==========================================
    // MANUFACTURING TAB CONTROLLER (PER-GEAR COLUMNS, DXF, PNG)
    // ==========================================
    const mfgStatusBannerEl = document.getElementById('mfg-status-banner');
    const mfgChartCache = {}; // keyed by gearIdx (1..4): { profChart, helixChart, profSvg, helixSvg }
    window.mfgChartCache = mfgChartCache;

    function getActiveMfgGearList() {
        const cfg = document.getElementById('gear-config')?.value || 'pair';
        if (cfg === 'pair') return [{ idx: 1, label: 'Gear 1' }, { idx: 2, label: 'Gear 2' }];
        if (cfg === 'planetary') return [{ idx: 1, label: 'Gear 1 (Sun)' }, { idx: 2, label: 'Gear 2 (Planet)' }, { idx: 3, label: 'Gear 3 (Ring)' }];
        if (cfg === '3-train') return [{ idx: 1, label: 'Gear 1' }, { idx: 2, label: 'Gear 2' }, { idx: 3, label: 'Gear 3' }];
        return [{ idx: 1, label: 'Gear 1' }, { idx: 2, label: 'Gear 2' }, { idx: 3, label: 'Gear 3' }, { idx: 4, label: 'Gear 4' }];
    }

    function buildMfgGearInput(gearIdx, gearLabel) {
        const mn = Units.readInputMetric('module', 'pitch') || 0;
        const z = parseFloat(document.getElementById('z' + gearIdx)?.value);
        const b = Units.readInputMetric('b' + gearIdx, 'length') || 20;
        const qGrade = parseInt(document.getElementById('quality-grade-' + gearIdx)?.value, 10) || 6;
        const xVal = (gearIdx === 1)
            ? (parseFloat(document.getElementById('x1')?.value) || 0)
            : (parseFloat(document.getElementById('x' + gearIdx + '-out')?.textContent) || 0);
        const gc = gearGeomCache[gearIdx] || {};

        const d = gc.d || Units.readOutputMetric('d' + gearIdx + '-out', 'length') || 0;
        const db = gc.db || Units.readOutputMetric('db' + gearIdx + '-out', 'length') || 0;
        const da = gc.da || Units.readOutputMetric('da-max-' + gearIdx + '-out', 'length') || 0;
        const dFf = gc.dFf || Units.readOutputMetric('dff-' + gearIdx + '-out', 'length') || 0;
        if (!(mn > 0) || !(d > 0) || !(db > 0) || !(da > 0) || isNaN(z) || z === 0) return null;

        // Resolve active root (dNf), HPSTC, LPSTC from any mesh containing this gear
        let dNf = dFf;
        let hpstc = (da + d) / 2;
        let lpstc = (d + dFf) / 2;
        let dMidRoll = d;
        const meshes = window.meshAnalysisCache ? Object.values(window.meshAnalysisCache) : [];
        const matchMesh = meshes.find(m => m.gA === gearIdx || m.gB === gearIdx);
        if (matchMesh && typeof calculateLineOfActionDistances === 'function') {
            const cosB = Math.cos((matchMesh.beta || 0) * Math.PI / 180);
            const p_bt = Math.PI * (matchMesh.mn / cosB) * Math.cos((matchMesh.alpha_t || 20) * Math.PI / 180);
            const loa = calculateLineOfActionDistances(
                matchMesh.aw, matchMesh.alpha_wt,
                matchMesh.gear1.db, matchMesh.gear2.db,
                matchMesh.gear1.da, matchMesh.gear2.da,
                p_bt, matchMesh.gear2.z
            );
            if (loa && loa.success) {
                const isG1 = (matchMesh.gA === gearIdx);
                hpstc = isG1 ? loa.diameters.hpstc1 : loa.diameters.hpstc2;
                lpstc = isG1 ? loa.diameters.lpstc1 : loa.diameters.lpstc2;
                const rhoNf = isG1 ? loa.distances.rho_A1 : loa.distances.rho_E2;
                dNf = Math.sqrt(db * db + 4 * rhoNf * rhoNf);
                const sMid = 0.5 * (loa.distances.rho_A1 + loa.distances.rho_E1);
                const rhoMid = isG1 ? sMid : (loa.distances.T1T2 - sMid);
                dMidRoll = Math.sqrt(db * db + 4 * rhoMid * rhoMid);
            }
        }
        const safeDFf = (dFf > 0) ? dFf : dNf;

        // V-Circle diameter (use V-Circle at Max Tooth Thickness from Tolerances tab)
        const dvMaxEl = document.getElementById('dv-max-' + gearIdx + '-out');
        const dvMaxMetric = (dvMaxEl && dvMaxEl.dataset.metricVal)
            ? parseFloat(dvMaxEl.dataset.metricVal)
            : Units.readOutputMetric('dv-max-' + gearIdx + '-out', 'length');
        let dV = (isFinite(dvMaxMetric) && dvMaxMetric > 0) ? dvMaxMetric : (d + 2 * (z / Math.abs(z)) * xVal * mn);
        if (!(isFinite(dvMaxMetric) && dvMaxMetric > 0) && typeof calculateVCircleDiameter === 'function') {
            const vRes = calculateVCircleDiameter(d, z, xVal, mn);
            if (vRes && vRes.success) dV = vRes.value;
        }

        // ISO 1328-1 tolerances
        const fptT = (typeof calculateSinglePitchTolerance === 'function') ? (calculateSinglePitchTolerance(d, mn, qGrade)?.value || 0) : 0;
        const FpT = (typeof calculateCumulativePitchTolerance === 'function') ? (calculateCumulativePitchTolerance(d, mn, qGrade)?.value || 0) : 0;
        const FrT = (typeof calculateRunoutTolerance === 'function') ? (calculateRunoutTolerance(FpT)?.value || 0) : 0;
        const fHalphaT = (typeof calculateProfileSlopeTolerance === 'function') ? (calculateProfileSlopeTolerance(d, mn, qGrade)?.value || 6) : 6;
        const ffalphaT = (typeof calculateProfileFormTolerance === 'function') ? (calculateProfileFormTolerance(mn, qGrade)?.value || 6) : 6;
        const F_alphaT = (typeof calculateTotalProfileTolerance === 'function') ? (calculateTotalProfileTolerance(fHalphaT, ffalphaT)?.value || 9) : 9;
        const fHbetaT = (typeof calculateHelixSlopeTolerance === 'function') ? (calculateHelixSlopeTolerance(d, b, qGrade)?.value || 6) : 6;
        const ffbetaT = (typeof calculateHelixFormTolerance === 'function') ? (calculateHelixFormTolerance(d, b, qGrade)?.value || 6) : 6;
        const F_betaT = (typeof calculateTotalHelixTolerance === 'function') ? (calculateTotalHelixTolerance(fHbetaT, ffbetaT)?.value || 9) : 9;

        // Additional macrogeometry & inspection values for CAD data table (all canonical Metric mm)
        const readNumText = (id) => Units.readOutputMetric(id, 'length');
        const alpha_n = parseFloat(document.getElementById('pressure-angle')?.value) || 20;
        const beta1 = parseFloat(document.getElementById('helix-angle')?.value) || 0;
        const gearZsAll = [1, 2, 3, 4].map(k => parseFloat(document.getElementById('z' + k)?.value) || 0);
        const gearBetasAll = [beta1];
        for (let k = 1; k < 4; k++) {
            gearBetasAll[k] = (gearZsAll[k] < 0) ? gearBetasAll[k - 1] : -gearBetasAll[k - 1];
        }
        const beta = gearBetasAll[gearIdx - 1] || 0;
        const helixHand = Math.abs(beta) > 1e-6 ? (beta < 0 ? 'Left' : 'Right') : '';
        const dw = (matchMesh && matchMesh.alpha_wt)
            ? (db / Math.cos(matchMesh.alpha_wt * Math.PI / 180))
            : d;
        const daMin = readNumText('da-min-' + gearIdx + '-out');
        const daMax = readNumText('da-max-' + gearIdx + '-out');
        const dfMin = readNumText('df-min-' + gearIdx + '-out');
        const dfMax = readNumText('df-max-' + gearIdx + '-out');
        const snMin = readNumText('sn-min-' + gearIdx + '-out');
        const snMax = readNumText('sn-max-' + gearIdx + '-out');
        const dMRaw = Units.readInputMetric('dm-' + gearIdx, 'length');
        const dM = (!isNaN(dMRaw) && dMRaw > 0) ? dMRaw : NaN;
        const mdMin = readNumText('md-min-' + gearIdx + '-out');
        const mdMax = readNumText('md-max-' + gearIdx + '-out');
        const kSpanned = parseInt(document.getElementById('k-spanned-' + gearIdx)?.value || '', 10);
        const wkMin = readNumText('wk-min-' + gearIdx + '-out');
        const wkMax = readNumText('wk-max-' + gearIdx + '-out');
        const spanFeas = window.spanFeasibilityCache ? window.spanFeasibilityCache[gearIdx] : null;
        const spanPossible = spanFeas ? spanFeas.isPossible : true;

        // Profile modification settings from Modifications tab
        const pType = document.getElementById('mod-type-' + gearIdx)?.value || 'tip-root-linear';
        const tipEn = Boolean(document.getElementById('mod-tip-en-' + gearIdx)?.checked ?? true);
        const rootEn = Boolean(document.getElementById('mod-root-en-' + gearIdx)?.checked ?? true);
        const Ca = tipEn ? (Units.readInputMetric('mod-ca-' + gearIdx, 'micro') || 0) : 0;
        const Cf = rootEn ? (Units.readInputMetric('mod-cf-' + gearIdx, 'micro') || 0) : 0;
        const crown = Units.readInputMetric('mod-crown-' + gearIdx, 'micro') || 0;
        const dStartCa = Units.readInputMetric('mod-dca-' + gearIdx, 'length') || hpstc;
        const dStartCf = Units.readInputMetric('mod-dcf-' + gearIdx, 'length') || lpstc;
        const dCrownIn = Units.readInputMetric('mod-dcrown-' + gearIdx, 'length');
        const dCrownApex = (!isNaN(dCrownIn) && dCrownIn > 0) ? dCrownIn : ((pType === 'crown-diam') ? 0.5 * (dNf + da) : dMidRoll);

        const isProfActive = (pType === 'crown-roll' || pType === 'crown-diam') || ((pType === 'tip-root-linear' || pType === 'tip-root-parabolic') && (tipEn || rootEn));
        const profManual = Boolean(modSensManualCheckEl && modSensManualCheckEl.checked);
        const profManualVal = Math.max(0, Units.readInputMetric(modSensManualValEl, 'micro') || 0);
        const deltaC = !isProfActive ? 0 : (profManual ? profManualVal : Math.max(0.4 * ffalphaT, 2.5));

        // Helix modification settings from Modifications tab
        const hType = document.getElementById('mod-helix-type-' + gearIdx)?.value || 'none';
        const cBeta = Units.readInputMetric('mod-cbeta-' + gearIdx, 'micro') || 0;
        const cHBeta = Units.readInputMetric('mod-chbeta-' + gearIdx, 'micro') || 0;
        const cEnd = Units.readInputMetric('mod-cend-' + gearIdx, 'micro') || 0;
        const lEnd = Units.readInputMetric('mod-lend-' + gearIdx, 'length') || 0;

        const helixManual = Boolean(modHelixSensManualCheckEl && modHelixSensManualCheckEl.checked);
        const helixManualVal = Math.max(0, Units.readInputMetric(modHelixSensManualValEl, 'micro') || 0);
        const deltaH = (hType === 'none') ? 0 : (helixManual ? helixManualVal : Math.max(0.4 * ffbetaT, 2.5));

        const pLabel = (window.MOD_TYPE_LABELS && window.MOD_TYPE_LABELS[pType]) || pType;
        const hLabel = (window.HELIX_TYPE_LABELS && window.HELIX_TYPE_LABELS[hType]) || hType;

        return {
            gearIdx,
            gearLabel,
            z, mn, alpha_n, beta, helixHand, x: xVal,
            d, db, dw, da, daMin, daMax, dFf: safeDFf, dNf, dfMin, dfMax, dV, b,
            snMin, snMax, dM, mdMin, mdMax, kSpanned, wkMin, wkMax, spanPossible,
            qGrade, fptT, FpT, FrT,
            F_alphaT, ffalphaT, fHalphaT, deltaC,
            F_betaT, ffbetaT, fHbetaT, deltaH,
            profileTypeLabel: pLabel,
            helixTypeLabel: hLabel,
            profileMod: { type: pType, tipEnabled: tipEn, rootEnabled: rootEn, Ca, Cf, crown, dStartCa, dStartCf, dCrownApex },
            helixMod: { type: hType, crown: cBeta, slope: cHBeta, endRelief: cEnd, endLength: lEnd }
        };
    }

    const mfgRolloutCache = {}; // keyed by gearIdx (1..4): { res, svg, mn, title }
    window.mfgRolloutCache = mfgRolloutCache;

    function renderRolloutForGear(i, label) {
        const wrap = document.getElementById('mfg-rollout-wrap-' + i);
        const wrap2d = document.getElementById('mfg-rollout2d-wrap-' + i);
        const wrapCut = document.getElementById('mfg-cutter-wrap-' + i);
        const summaryEl = document.getElementById('rollout-summary-' + i);
        const warnEl = document.getElementById('rollout-warn-' + i);
        const offEl = document.getElementById('rollout-offset-' + i);
        const angEl = document.getElementById('rollout-alpha-pr-' + i);
        const resEl = document.getElementById('rollout-residual-' + i);
        const titleEl = document.getElementById('mfg-rollout-title-' + i);
        const title2dEl = document.getElementById('mfg-rollout2d-title-' + i);
        const titleCutEl = document.getElementById('mfg-cutter-title-' + i);
        if (titleEl && label) titleEl.textContent = label;
        if (title2dEl && label) title2dEl.textContent = label;
        if (titleCutEl && label) titleCutEl.textContent = label;

        if (!window.RolloutProtuberance) return;
        const gc = gearGeomCache[i];
        if (!gc || !gc.eqResult || !gc.eqResult.success) {
            delete mfgRolloutCache[i];
            if (summaryEl) summaryEl.innerHTML = '';
            if (warnEl) warnEl.classList.add('hidden');
            if (wrap) wrap.innerHTML = '<span style="color: #4b5563; font-style: italic;">Run Calculate All first.</span>';
            if (wrap2d) wrap2d.innerHTML = '<span style="color: #4b5563; font-style: italic;">Run Calculate All first.</span>';
            if (wrapCut) wrapCut.innerHTML = '<span style="color: #4b5563; font-style: italic;">Run Calculate All first.</span>';
            return;
        }

        const defOff = window.RolloutProtuberance.defaultOffset(gc.mn);
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS && Units.isUS());
        if (offEl) {
            offEl.placeholder = `Default: ${Units.format(defOff, 'length', 3)}`;
        }
        const rawOff = offEl && offEl.value !== '' ? Units.readInputMetric(offEl, 'length') : defOff;
        const offset = (isFinite(rawOff) && rawOff >= 0) ? rawOff : defOff;
        const rawAng = angEl && angEl.value !== '' ? parseFloat(angEl.value) : null;
        const alphaPrDeg = (rawAng !== null && isFinite(rawAng)) ? rawAng : null;
        const rawRes = resEl && resEl.value !== '' ? Units.readInputMetric(resEl, 'length') : 0.02;
        const residual = (isFinite(rawRes) && rawRes >= 0) ? rawRes : 0;

        // Minimum active root diameter (dNf) from Calculated Manufacturing Results (minimum across meshes)
        const dNf = (isFinite(gc.dNfMin) && gc.dNfMin > 0)
            ? gc.dNfMin
            : (mfgChartCache[i]?.data?.dNf || gc.dFf);

        const res = window.RolloutProtuberance.computeRollout(gc, dNf, {
            offset,
            alphaPrDeg,
            residual,
            decrementDeg: 10,
            noProt: offset <= 1e-9
        });

        if (!res.success) {
            delete mfgRolloutCache[i];
            if (summaryEl) summaryEl.innerHTML = '';
            if (warnEl) {
                warnEl.textContent = res.error || 'Could not compute protuberance rollout.';
                warnEl.classList.remove('hidden');
            }
            const errHtml = `<span style="color: #f87171; font-style: italic;">${res.error || 'Calculation failed.'}</span>`;
            if (wrap) wrap.innerHTML = errHtml;
            if (wrap2d) wrap2d.innerHTML = errHtml;
            if (wrapCut) wrapCut.innerHTML = errHtml;
            return;
        }

        const fmtLen = (v) => Units.format(v, 'length', 3);
        if (summaryEl) {
            const hStr = res.toolInfo.height != null ? fmtLen(res.toolInfo.height) : '--';
            const aStr = res.toolInfo.alphaPrDeg != null ? `${res.toolInfo.alphaPrDeg.toFixed(2)}&deg;` : '--';
            const minAStr = (res.toolInfo.minLocalAlphaPrDeg != null && Math.abs(res.toolInfo.minLocalAlphaPrDeg - (res.toolInfo.alphaPrDeg || 0)) > 0.05)
                ? ` (min ${res.toolInfo.minLocalAlphaPrDeg.toFixed(2)}&deg;)` : '';
            summaryEl.innerHTML =
                `<span>Protuberance height: <strong>${hStr}</strong></span>` +
                `<span>Stock / flank: <strong>${fmtLen(res.stock)}</strong></span>` +
                `<span>Cutter &alpha;<sub>pr</sub>: <strong>${aStr}${minAStr}</strong></span>` +
                `<span>Semi-fin. root form: <strong>&Oslash; ${fmtLen(res.dSFForm)}</strong></span>` +
                `<span>Fin. root form: <strong>&Oslash; ${fmtLen(res.dFinForm)}</strong></span>` +
                `<span>Min. active root &Oslash;<sub>Nf</sub>: <strong>&Oslash; ${fmtLen(dNf)}</strong></span>`;
        }

        if (warnEl) {
            if (res.warnings && res.warnings.length > 0) {
                warnEl.innerHTML = res.warnings.map(w => `<div>&#9888; ${w}</div>`).join('');
                warnEl.classList.remove('hidden');
            } else {
                warnEl.classList.add('hidden');
                warnEl.innerHTML = '';
            }
        }

        const title = `${label || ('Gear ' + i)} — Semi-Finishing Rollout`;
        const title2d = `${label || ('Gear ' + i)} — 2D Tooth Profile Rollout`;
        const titleCut = `${label || ('Gear ' + i)} — Cutting Tool Normal Cross Section`;
        const svg = window.RolloutProtuberance.buildRolloutSVG(res, { mn: gc.mn, title });
        const svg2d = window.RolloutProtuberance.buildRollout2DSVG(res, { mn: gc.mn, title: title2d });
        const svgCut = window.RolloutProtuberance.buildCutterSectionSVG(res, { mn: gc.mn, title: titleCut });
        mfgRolloutCache[i] = { res, svg, svg2d, svgCut, mn: gc.mn, title };
        if (wrap) {
            wrap.innerHTML = svg;
            attachMfgSvgZoomPan(wrap);
        }
        if (wrap2d) {
            wrap2d.innerHTML = svg2d;
            attachMfgSvgZoomPan(wrap2d);
        }
        if (wrapCut) {
            wrapCut.innerHTML = svgCut;
            attachMfgSvgZoomPan(wrapCut);
        }
    }

    function renderManufacturingTab() {
        if (!window.ManufacturingCharts) return;
        const gearList = getActiveMfgGearList();
        let renderedCount = 0;

        const activeIndices = new Set(gearList.map(g => g.idx));
        for (let i = 1; i <= 4; i++) {
            const tCol = document.getElementById('mfg-table-col-' + i);
            const pCol = document.getElementById('mfg-prof-col-' + i);
            const hCol = document.getElementById('mfg-helix-col-' + i);
            const rCol = document.getElementById('mfg-rollout-col-' + i);
            const r2Col = document.getElementById('mfg-rollout2d-col-' + i);
            const cCol = document.getElementById('mfg-cutter-col-' + i);
            const show = activeIndices.has(i);
            if (tCol) tCol.classList.toggle('hidden', !show);
            if (pCol) pCol.classList.toggle('hidden', !show);
            if (hCol) hCol.classList.toggle('hidden', !show);
            if (rCol) rCol.classList.toggle('hidden', !show);
            if (r2Col) r2Col.classList.toggle('hidden', !show);
            if (cCol) cCol.classList.toggle('hidden', !show);
        }

        gearList.forEach(gObj => {
            const i = gObj.idx;
            const tableWrap = document.getElementById('mfg-table-wrap-' + i);
            const profWrap = document.getElementById('mfg-prof-wrap-' + i);
            const helixWrap = document.getElementById('mfg-helix-wrap-' + i);
            const tableTitle = document.getElementById('mfg-table-title-' + i);
            const profTitle = document.getElementById('mfg-prof-title-' + i);
            const helixTitle = document.getElementById('mfg-helix-title-' + i);
            if (tableTitle) tableTitle.textContent = gObj.label;
            if (profTitle) profTitle.textContent = gObj.label;
            if (helixTitle) helixTitle.textContent = gObj.label;

            const data = buildMfgGearInput(i, gObj.label);
            if (!data) {
                if (tableWrap) tableWrap.innerHTML = '<span style="color: #4b5563; font-style: italic;">Run Calculate All first.</span>';
                if (profWrap) profWrap.innerHTML = '<span style="color: #4b5563; font-style: italic;">Run Calculate All first.</span>';
                if (helixWrap) helixWrap.innerHTML = '<span style="color: #4b5563; font-style: italic;">Run Calculate All first.</span>';
                delete mfgChartCache[i];
                return;
            }

            const tableSvg = window.ManufacturingCharts.buildGearDataTableSVG(data);
            const profChart = window.ManufacturingCharts.computeProfileControlChartData(data);
            const helixChart = window.ManufacturingCharts.computeHelixControlChartData(data);
            const profSvg = window.ManufacturingCharts.buildProfileChartSVG(profChart);
            const helixSvg = window.ManufacturingCharts.buildHelixChartSVG(helixChart);
            mfgChartCache[i] = { data, tableSvg, profChart, helixChart, profSvg, helixSvg };

            if (tableWrap) {
                tableWrap.innerHTML = tableSvg;
                attachMfgSvgZoomPan(tableWrap);
            }
            if (profWrap) {
                profWrap.innerHTML = profSvg;
                attachMfgSvgZoomPan(profWrap);
            }
            if (helixWrap) {
                helixWrap.innerHTML = helixSvg;
                attachMfgSvgZoomPan(helixWrap);
            }
            renderRolloutForGear(i, gObj.label);
            renderedCount++;
        });

        if (mfgStatusBannerEl) {
            if (renderedCount === 0) {
                mfgStatusBannerEl.className = 'mod-status-banner stale';
                mfgStatusBannerEl.innerHTML = 'Run <strong>Calculate All</strong> first to resolve gear geometry and ISO 1328 tolerances.';
            } else {
                mfgStatusBannerEl.className = 'mod-status-banner ready';
                mfgStatusBannerEl.innerHTML = `Generated CAD-ready Data Tables, Profile &amp; Helix Control Charts for ${renderedCount} active gears. Scroll to zoom, drag to pan, double-click to reset, or export individually as DXF (R12, ~100 mm) or high-DPI PNG.`;
            }
        }
    }

    function attachMfgSvgZoomPan(wrapEl) {
        const svg = wrapEl ? wrapEl.querySelector('svg') : null;
        if (!svg) return;
        const vbAttr = svg.getAttribute('viewBox');
        if (!vbAttr) return;
        const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
        if (parts.length !== 4 || parts.some(isNaN)) return;

        const orig = { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
        const state = { x: orig.x, y: orig.y, w: orig.w, h: orig.h };
        const MIN_ZOOM = 1;
        const MAX_ZOOM = 8;

        const controls = document.createElement('div');
        controls.className = 'mfg-zoom-controls';
        controls.innerHTML = `
            <button type="button" data-zoom="out" title="Zoom Out">&minus;</button>
            <button type="button" data-zoom="reset" title="Reset Zoom (Double-click chart)">100%</button>
            <button type="button" data-zoom="in" title="Zoom In">+</button>
        `;
        wrapEl.appendChild(controls);
        const resetBtn = controls.querySelector('[data-zoom="reset"]');

        const applyViewBox = () => {
            state.w = Math.max(orig.w / MAX_ZOOM, Math.min(orig.w / MIN_ZOOM, state.w));
            state.h = orig.h * (state.w / orig.w);
            state.x = Math.max(orig.x, Math.min(orig.x + orig.w - state.w, state.x));
            state.y = Math.max(orig.y, Math.min(orig.y + orig.h - state.h, state.y));
            svg.setAttribute('viewBox', `${state.x.toFixed(2)} ${state.y.toFixed(2)} ${state.w.toFixed(2)} ${state.h.toFixed(2)}`);
            const pct = Math.round((orig.w / state.w) * 100);
            if (resetBtn) resetBtn.textContent = `${pct}%`;
            svg.style.cursor = pct > 100 ? 'grab' : 'zoom-in';
        };

        const zoomAt = (factor, fracX, fracY) => {
            const newW = Math.max(orig.w / MAX_ZOOM, Math.min(orig.w / MIN_ZOOM, state.w / factor));
            const newH = orig.h * (newW / orig.w);
            const focusX = state.x + fracX * state.w;
            const focusY = state.y + fracY * state.h;
            state.x = focusX - fracX * newW;
            state.y = focusY - fracY * newH;
            state.w = newW;
            state.h = newH;
            applyViewBox();
        };

        controls.addEventListener('click', (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;
            const act = btn.getAttribute('data-zoom');
            if (act === 'in') zoomAt(1.35, 0.5, 0.5);
            else if (act === 'out') zoomAt(1 / 1.35, 0.5, 0.5);
            else if (act === 'reset') {
                state.x = orig.x; state.y = orig.y; state.w = orig.w; state.h = orig.h;
                applyViewBox();
            }
        });

        svg.addEventListener('wheel', (e) => {
            e.preventDefault();
            const rect = svg.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const fx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const fy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            const factor = e.deltaY < 0 ? 1.18 : (1 / 1.18);
            zoomAt(factor, fx, fy);
        }, { passive: false });

        svg.addEventListener('dblclick', () => {
            state.x = orig.x; state.y = orig.y; state.w = orig.w; state.h = orig.h;
            applyViewBox();
        });

        let dragging = false;
        let startClientX = 0, startClientY = 0, startVbX = 0, startVbY = 0;

        svg.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || state.w >= orig.w - 0.5) return;
            dragging = true;
            startClientX = e.clientX;
            startClientY = e.clientY;
            startVbX = state.x;
            startVbY = state.y;
            svg.style.cursor = 'grabbing';
            if (svg.setPointerCapture) svg.setPointerCapture(e.pointerId);
        });

        svg.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const rect = svg.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const dx = (e.clientX - startClientX) * (state.w / rect.width);
            const dy = (e.clientY - startClientY) * (state.h / rect.height);
            state.x = startVbX - dx;
            state.y = startVbY - dy;
            applyViewBox();
        });

        const endDrag = (e) => {
            if (!dragging) return;
            dragging = false;
            if (svg.releasePointerCapture && e.pointerId !== undefined) {
                try { svg.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
            }
            applyViewBox();
        };
        svg.addEventListener('pointerup', endDrag);
        svg.addEventListener('pointercancel', endDrag);

        applyViewBox();
    }

    const mfgFilePrefix = (gearIdx) => {
        const proj = (document.getElementById('project-name')?.value || 'GearDesign').trim().replace(/\s+/g, '_');
        return `${proj}_Gear${gearIdx}`;
    };

    for (let i = 1; i <= 4; i++) {
        const tDxf = document.getElementById('mfg-export-table-dxf-' + i);
        const tPng = document.getElementById('mfg-export-table-png-' + i);
        const pDxf = document.getElementById('mfg-export-prof-dxf-' + i);
        const pPng = document.getElementById('mfg-export-prof-png-' + i);
        const hDxf = document.getElementById('mfg-export-helix-dxf-' + i);
        const hPng = document.getElementById('mfg-export-helix-png-' + i);

        if (tDxf) {
            tDxf.addEventListener('click', () => {
                if (!mfgChartCache[i]) renderManufacturingTab();
                if (!mfgChartCache[i]) return;
                const dxf = window.ManufacturingCharts.buildGearDataTableDXF(mfgChartCache[i].data);
                window.ManufacturingCharts.downloadTextFile(dxf, `${mfgFilePrefix(i)}_GearDataTable.dxf`, 'application/dxf');
            });
        }
        if (tPng) {
            tPng.addEventListener('click', () => {
                if (!mfgChartCache[i]) renderManufacturingTab();
                if (!mfgChartCache[i]) return;
                window.ManufacturingCharts.exportSvgStringAsPNG(mfgChartCache[i].tableSvg, `${mfgFilePrefix(i)}_GearDataTable.png`, 3);
            });
        }

        if (pDxf) {
            pDxf.addEventListener('click', () => {
                if (!mfgChartCache[i]) renderManufacturingTab();
                if (!mfgChartCache[i]) return;
                const dxf = window.ManufacturingCharts.buildProfileChartDXF(mfgChartCache[i].profChart);
                window.ManufacturingCharts.downloadTextFile(dxf, `${mfgFilePrefix(i)}_ProfileChart.dxf`, 'application/dxf');
            });
        }
        if (pPng) {
            pPng.addEventListener('click', () => {
                if (!mfgChartCache[i]) renderManufacturingTab();
                if (!mfgChartCache[i]) return;
                window.ManufacturingCharts.exportSvgStringAsPNG(mfgChartCache[i].profSvg, `${mfgFilePrefix(i)}_ProfileChart.png`, 3);
            });
        }
        if (hDxf) {
            hDxf.addEventListener('click', () => {
                if (!mfgChartCache[i]) renderManufacturingTab();
                if (!mfgChartCache[i]) return;
                const dxf = window.ManufacturingCharts.buildHelixChartDXF(mfgChartCache[i].helixChart);
                window.ManufacturingCharts.downloadTextFile(dxf, `${mfgFilePrefix(i)}_HelixChart.dxf`, 'application/dxf');
            });
        }
        if (hPng) {
            hPng.addEventListener('click', () => {
                if (!mfgChartCache[i]) renderManufacturingTab();
                if (!mfgChartCache[i]) return;
                window.ManufacturingCharts.exportSvgStringAsPNG(mfgChartCache[i].helixSvg, `${mfgFilePrefix(i)}_HelixChart.png`, 3);
            });
        }

        ['rollout-offset-', 'rollout-alpha-pr-', 'rollout-residual-'].forEach(prefix => {
            const el = document.getElementById(prefix + i);
            if (el) {
                const handler = () => {
                    const gObj = getActiveMfgGearList().find(g => g.idx === i);
                    renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                };
                el.addEventListener('change', handler);
                el.addEventListener('input', handler);
            }
        });

        const rDxf = document.getElementById('mfg-export-rollout-dxf-' + i);
        const rPng = document.getElementById('mfg-export-rollout-png-' + i);
        if (rDxf) {
            rDxf.addEventListener('click', () => {
                const gObj = getActiveMfgGearList().find(g => g.idx === i);
                if (!mfgRolloutCache[i]) renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                if (!mfgRolloutCache[i]) return;
                const dxf = window.RolloutProtuberance.buildRolloutDXF(mfgRolloutCache[i].res, {
                    mn: mfgRolloutCache[i].mn,
                    title: mfgRolloutCache[i].title
                });
                window.ManufacturingCharts.downloadTextFile(dxf, `${mfgFilePrefix(i)}_RolloutChart.dxf`, 'application/dxf');
            });
        }
        if (rPng) {
            rPng.addEventListener('click', () => {
                const gObj = getActiveMfgGearList().find(g => g.idx === i);
                if (!mfgRolloutCache[i]) renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                if (!mfgRolloutCache[i]) return;
                window.ManufacturingCharts.exportSvgStringAsPNG(mfgRolloutCache[i].svg, `${mfgFilePrefix(i)}_RolloutChart.png`, 3);
            });
        }

        const r2Dxf = document.getElementById('mfg-export-rollout2d-dxf-' + i);
        const r2Png = document.getElementById('mfg-export-rollout2d-png-' + i);
        if (r2Dxf) {
            r2Dxf.addEventListener('click', () => {
                const gObj = getActiveMfgGearList().find(g => g.idx === i);
                if (!mfgRolloutCache[i]) renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                if (!mfgRolloutCache[i]) return;
                const dxf = window.RolloutProtuberance.buildRollout2DDXF(mfgRolloutCache[i].res);
                window.ManufacturingCharts.downloadTextFile(dxf, `${mfgFilePrefix(i)}_Rollout2D.dxf`, 'application/dxf');
            });
        }
        if (r2Png) {
            r2Png.addEventListener('click', () => {
                const gObj = getActiveMfgGearList().find(g => g.idx === i);
                if (!mfgRolloutCache[i]) renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                if (!mfgRolloutCache[i]) return;
                window.ManufacturingCharts.exportSvgStringAsPNG(mfgRolloutCache[i].svg2d, `${mfgFilePrefix(i)}_Rollout2D.png`, 3);
            });
        }

        const cDxf = document.getElementById('mfg-export-cutter-dxf-' + i);
        const cPng = document.getElementById('mfg-export-cutter-png-' + i);
        if (cDxf) {
            cDxf.addEventListener('click', () => {
                const gObj = getActiveMfgGearList().find(g => g.idx === i);
                if (!mfgRolloutCache[i]) renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                if (!mfgRolloutCache[i]) return;
                const dxf = window.RolloutProtuberance.buildCutterSectionDXF(mfgRolloutCache[i].res);
                window.ManufacturingCharts.downloadTextFile(dxf, `${mfgFilePrefix(i)}_CutterNormalSection.dxf`, 'application/dxf');
            });
        }
        if (cPng) {
            cPng.addEventListener('click', () => {
                const gObj = getActiveMfgGearList().find(g => g.idx === i);
                if (!mfgRolloutCache[i]) renderRolloutForGear(i, gObj ? gObj.label : ('Gear ' + i));
                if (!mfgRolloutCache[i]) return;
                window.ManufacturingCharts.exportSvgStringAsPNG(mfgRolloutCache[i].svgCut, `${mfgFilePrefix(i)}_CutterNormalSection.png`, 3);
            });
        }
    }

    // ==========================================
    // INSPECTION TAB CONTROLLER (PROFILE, HELIX, PITCH/RUNOUT & ASYNC TE)
    // ==========================================
    const inspGearStateCache = {}; // gearIdx -> { gearData, pitchRes, R: { profileRes, profileSlopeVar, helixRes, helixSlopeVar, ... }, L: {...} }
    let inspTEResultsByMesh = {};  // key: `${meshId}_${dir}` -> teRes
    let inspActiveCancelToken = null;
    let inspHasRunTE = false;

    function markInspectionTEStale() {
        if (!inspHasRunTE) return;
        const staleEl = document.getElementById('insp-te-stale-banner');
        if (staleEl) staleEl.classList.remove('hidden');
    }

    function resolvePerFlankDNf(gearIdx, flank, gearData, flankInfo) {
        const fallback = gearData.dNf || gearData.dFf;
        if (!flankInfo || !flankInfo.meshId || !window.meshAnalysisCache) return fallback;
        const m = window.meshAnalysisCache[flankInfo.meshId];
        if (!m || typeof calculateLineOfActionDistances !== 'function') return fallback;
        const cosB = Math.cos((m.beta || 0) * Math.PI / 180);
        const p_bt = Math.PI * (m.mn / cosB) * Math.cos((m.alpha_t || 20) * Math.PI / 180);
        const loa = calculateLineOfActionDistances(
            m.aw, m.alpha_wt,
            m.gear1.db, m.gear2.db,
            m.gear1.da, m.gear2.da,
            p_bt, m.gear2.z
        );
        if (!loa || !loa.success) return fallback;
        const isG1 = (m.gA === gearIdx);
        const rhoNf = isG1 ? loa.distances.rho_A1 : loa.distances.rho_E2;
        const dNf = Math.sqrt(gearData.db * gearData.db + 4 * rhoNf * rhoNf);
        return (isFinite(dNf) && dNf > 0) ? dNf : fallback;
    }

    function syncSameFlankInputs(gearIdx) {
        const sameCheck = document.getElementById('insp-same-flank-' + gearIdx);
        const isSame = Boolean(sameCheck && sameCheck.checked);
        const paneL = document.getElementById('insp-flank-pane-L-' + gearIdx);
        if (paneL) paneL.classList.toggle('insp-disabled-panel', isSame);

        const fpRInput = document.getElementById('insp-pr-fpr-' + gearIdx);
        const sfpRInput = document.getElementById('insp-pr-sfpr-' + gearIdx);
        if (fpRInput) fpRInput.disabled = isSame;
        if (sfpRInput) sfpRInput.disabled = isSame;

        if (isSame) {
            const copyIds = [
                'insp-prof-fh', 'insp-prof-ff', 'insp-prof-vh', 'insp-prof-dstart', 'insp-prof-dend',
                'insp-prof-lam', 'insp-prof-lam-slider', 'insp-prof-phi', 'insp-prof-phi-slider',
                'insp-prof-vmode', 'insp-prof-vord', 'insp-prof-vph',
                'insp-hel-fh', 'insp-hel-ff', 'insp-hel-cb', 'insp-hel-vh', 'insp-hel-conv', 'insp-hel-dir',
                'insp-hel-ystart', 'insp-hel-yend', 'insp-hel-lam', 'insp-hel-lam-slider',
                'insp-hel-phi', 'insp-hel-phi-slider', 'insp-hel-vmode', 'insp-hel-vord', 'insp-hel-vph'
            ];
            copyIds.forEach(prefix => {
                const src = document.getElementById(`${prefix}-R-${gearIdx}`);
                const dst = document.getElementById(`${prefix}-L-${gearIdx}`);
                if (src && dst && dst.value !== src.value) {
                    dst.value = src.value;
                }
            });
            const fpL = document.getElementById('insp-pr-fpl-' + gearIdx);
            const sfpL = document.getElementById('insp-pr-sfpl-' + gearIdx);
            if (fpL && fpRInput) fpRInput.value = fpL.value;
            if (sfpL && sfpRInput) sfpRInput.value = sfpL.value;
        }
    }

    function renderInspectionGear(gearIdx, gearLabel, flankMapForGear) {
        if (!window.InspectionCharts) return;
        const IC = window.InspectionCharts;
        const data = buildMfgGearInput(gearIdx, gearLabel);
        if (!data) {
            delete inspGearStateCache[gearIdx];
            return;
        }

        syncSameFlankInputs(gearIdx);
        const isSame = Boolean(document.getElementById('insp-same-flank-' + gearIdx)?.checked);
        const readMicro = (id) => {
            const el = document.getElementById(id);
            if (!el || el.value === '') return NaN;
            return Units.readInputMetric(el, 'micro');
        };
        const readLen = (id) => {
            const el = document.getElementById(id);
            if (!el || el.value === '') return NaN;
            return Units.readInputMetric(el, 'length');
        };
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const lenUnit = isUS ? 'in' : 'mm';
        const microUnit = isUS ? 'mil' : '\u00b5m';
        const fmtUm = (v) => Units.formatNum(v, 'micro', isUS ? 2 : 1);
        const fmtLen = (v) => Units.formatNum(v, 'length', isUS ? 3 : 2);

        // Update flank tab labels with mesh assignment
        ['R', 'L'].forEach(F => {
            const btn = document.getElementById(`insp-flank-tab-${F}-${gearIdx}`);
            if (!btn) return;
            const info = flankMapForGear ? flankMapForGear[F] : null;
            const base = (F === 'R') ? 'Right Flank' : 'Left Flank';
            btn.textContent = info ? `${base} (M${info.meshId}: ${info.mateLabel})` : base;
        });

        // 1. Pitch & Runout reconstruction first (provides e_ecc, psi_ecc for vHalpha)
        const harmonics = [1, 2, 3, 4].map(n => {
            const infoEl = document.getElementById(`insp-pr-hInfo-${n}-${gearIdx}`);
            if (infoEl) {
                const lamMm = (Math.PI * data.d) / n;
                const lamTeeth = Math.abs(data.z) / n;
                infoEl.textContent = `${fmtLen(lamMm)} ${lenUnit} (${lamTeeth.toFixed(1)} T)`;
            }
            return {
                order: n,
                enabled: Boolean(document.getElementById(`insp-pr-hEn-${n}-${gearIdx}`)?.checked),
                type: document.getElementById(`insp-pr-hType-${n}-${gearIdx}`)?.value || 'eccentric',
                relAmp: parseFloat(document.getElementById(`insp-pr-hAmp-${n}-${gearIdx}`)?.value) || 0,
                phaseDeg: parseFloat(document.getElementById(`insp-pr-hPhi-${n}-${gearIdx}`)?.value) || 0
            };
        });

        const FrVal = Math.max(0, readMicro(`insp-pr-fr-${gearIdx}`) || 0);
        const FpLVal = Math.max(0, readMicro(`insp-pr-fpl-${gearIdx}`) || 0);
        const FpRVal = isSame ? FpLVal : Math.max(0, readMicro(`insp-pr-fpr-${gearIdx}`) || 0);
        const fpLVal = Math.max(0, readMicro(`insp-pr-sfpl-${gearIdx}`) || 0);
        const fpRVal = isSame ? fpLVal : Math.max(0, readMicro(`insp-pr-sfpr-${gearIdx}`) || 0);
        const seedVal = parseInt(document.getElementById(`insp-pr-seed-${gearIdx}`)?.value, 10) || (100 + gearIdx);

        const pitchRes = IC.reconstructPitchAndRunout({
            Fr: FrVal, FpL: FpLVal, FpR: FpRVal, fpL: fpLVal, fpR: fpRVal,
            harmonics, seed: seedVal, sameAsOtherFlank: isSame
        }, data);

        // Render residuals bar & 3 pitch/runout charts
        const resBar = document.getElementById(`insp-pr-residuals-${gearIdx}`);
        if (resBar) {
            const chip = (lbl, tgt, rec) => {
                const diff = Math.abs(rec - tgt);
                const col = diff <= Math.max(0.5, tgt * 0.08) ? '#15803d' : (diff <= Math.max(1.5, tgt * 0.2) ? '#b34d00' : '#b91c1c');
                return `<span><strong>${lbl}:</strong> ${fmtUm(tgt)} &rarr; <span style="color:${col};font-weight:600;">${fmtUm(rec)} ${microUnit}</span></span>`;
            };
            resBar.innerHTML = [
                chip('Fr', FrVal, pitchRes.FrRec),
                chip('Fp(L)', FpLVal, pitchRes.FpLRec),
                chip('Fp(R)', FpRVal, pitchRes.FpRRec),
                chip('|fp|(L)', fpLVal, pitchRes.fpLRec),
                chip('|fp|(R)', fpRVal, pitchRes.fpRRec)
            ].join(' &bull; ');
        }

        const svgPitchL = IC.buildPitchChartSVG(pitchRes, 'L', data);
        const svgPitchR = IC.buildPitchChartSVG(pitchRes, 'R', data);
        const svgRunout = IC.buildRunoutChartSVG(pitchRes, data);
        const wrapPL = document.getElementById(`insp-pr-svg-L-${gearIdx}`);
        const wrapPR = document.getElementById(`insp-pr-svg-R-${gearIdx}`);
        const wrapFr = document.getElementById(`insp-pr-svg-Fr-${gearIdx}`);
        if (wrapPL) { wrapPL.innerHTML = svgPitchL; attachMfgSvgZoomPan(wrapPL); }
        if (wrapPR) { wrapPR.innerHTML = svgPitchR; attachMfgSvgZoomPan(wrapPR); }
        if (wrapFr) { wrapFr.innerHTML = svgRunout; attachMfgSvgZoomPan(wrapFr); }

        const gearCache = {
            gearData: data,
            pitchRes,
            svgPitchL, svgPitchR, svgRunout,
            R: {}, L: {}
        };

        // 2. Profile & Helix per flank
        ['R', 'L'].forEach(F => {
            const flankInfo = flankMapForGear ? flankMapForGear[F] : null;
            const dNfFlank = resolvePerFlankDNf(gearIdx, F, data, flankInfo);
            const daMinDef = (data.daMin > 0) ? data.daMin : data.da;

            const dStartEl = document.getElementById(`insp-prof-dstart-${F}-${gearIdx}`);
            const dEndEl = document.getElementById(`insp-prof-dend-${F}-${gearIdx}`);
            if (dStartEl) dStartEl.placeholder = fmtLen(dNfFlank);
            if (dEndEl) dEndEl.placeholder = fmtLen(daMinDef);

            const dStartVal = readLen(`insp-prof-dstart-${F}-${gearIdx}`);
            const dEndVal = readLen(`insp-prof-dend-${F}-${gearIdx}`);
            const profLamVal = readLen(`insp-prof-lam-${F}-${gearIdx}`);
            const profPhiVal = parseFloat(document.getElementById(`insp-prof-phi-${F}-${gearIdx}`)?.value) || 0;
            const profFhVal = readMicro(`insp-prof-fh-${F}-${gearIdx}`) || 0;
            const profFfVal = Math.max(0, readMicro(`insp-prof-ff-${F}-${gearIdx}`) || 0);
            const profVhVal = Math.max(0, readMicro(`insp-prof-vh-${F}-${gearIdx}`) || 0);

            const profRes = IC.reconstructProfileTrace({
                flank: F,
                fHalpha: profFhVal,
                ffalpha: profFfVal,
                lambda: isFinite(profLamVal) ? profLamVal : undefined,
                phaseDeg: profPhiVal,
                dStart: isFinite(dStartVal) ? dStartVal : undefined,
                dEnd: isFinite(dEndVal) ? dEndVal : undefined,
                defaultDStart: dNfFlank,
                defaultDEnd: daMinDef
            }, data);

            // Sync profile lambda slider bounds
            const pLamSlider = document.getElementById(`insp-prof-lam-slider-${F}-${gearIdx}`);
            if (pLamSlider) {
                pLamSlider.min = (profRes.lambdaMin * (isUS ? 1 / 25.4 : 1)).toFixed(3);
                pLamSlider.max = (profRes.lambdaMax * (isUS ? 1 / 25.4 : 1)).toFixed(3);
                pLamSlider.step = ((profRes.lambdaMax - profRes.lambdaMin) * (isUS ? 1 / 25.4 : 1) / 200).toFixed(4);
                pLamSlider.value = (profRes.lambda * (isUS ? 1 / 25.4 : 1)).toFixed(3);
            }

            const profSlopeVar = IC.computeProfileSlopeVariation({
                vHalpha: profVhVal,
                vMode: document.getElementById(`insp-prof-vmode-${F}-${gearIdx}`)?.value || 'harmonic',
                vOrder: parseInt(document.getElementById(`insp-prof-vord-${F}-${gearIdx}`)?.value, 10) || 1,
                vPhaseDeg: parseFloat(document.getElementById(`insp-prof-vph-${F}-${gearIdx}`)?.value) || 0,
                vSeed: 300 + gearIdx * 10 + (F === 'L' ? 1 : 0)
            }, profRes, pitchRes);

            const pWarnEl = document.getElementById(`insp-prof-warn-${F}-${gearIdx}`);
            if (pWarnEl) {
                const warns = [];
                if (profRes.warning) warns.push(profRes.warning);
                if (profSlopeVar.eccExceedsWarning) {
                    warns.push(`Order-1 eccentricity alone produces ${fmtUm(profSlopeVar.eccPP)} ${microUnit} of vH\u03b1, exceeding entered ${fmtUm(profVhVal)} ${microUnit}. Consider shifting some Fr into ovality/lobing.`);
                }
                pWarnEl.textContent = warns.join(' ');
                pWarnEl.classList.toggle('hidden', warns.length === 0);
            }

            const profSvg = IC.buildInspectionProfileSVG(profRes, data, profSlopeVar);
            const pWrap = document.getElementById(`insp-prof-svg-${F}-${gearIdx}`);
            if (pWrap) { pWrap.innerHTML = profSvg; attachMfgSvgZoomPan(pWrap); }

            // Helix
            const yStartEl = document.getElementById(`insp-hel-ystart-${F}-${gearIdx}`);
            const yEndEl = document.getElementById(`insp-hel-yend-${F}-${gearIdx}`);
            const cbEl = document.getElementById(`insp-hel-cb-${F}-${gearIdx}`);
            if (yStartEl) yStartEl.placeholder = fmtLen(0.05 * data.b);
            if (yEndEl) yEndEl.placeholder = fmtLen(0.95 * data.b);
            const designCrown = (data.helixMod && (data.helixMod.type === 'crown' || data.helixMod.type === 'crown-slope')) ? (data.helixMod.crown || 0) : 0;
            if (cbEl) cbEl.placeholder = fmtUm(designCrown);

            const yStartVal = readLen(`insp-hel-ystart-${F}-${gearIdx}`);
            const yEndVal = readLen(`insp-hel-yend-${F}-${gearIdx}`);
            const helLamVal = readLen(`insp-hel-lam-${F}-${gearIdx}`);
            const helPhiVal = parseFloat(document.getElementById(`insp-hel-phi-${F}-${gearIdx}`)?.value) || 0;
            const helFhVal = readMicro(`insp-hel-fh-${F}-${gearIdx}`) || 0;
            const helFfVal = Math.max(0, readMicro(`insp-hel-ff-${F}-${gearIdx}`) || 0);
            const helCbVal = readMicro(`insp-hel-cb-${F}-${gearIdx}`);
            const helVhVal = Math.max(0, readMicro(`insp-hel-vh-${F}-${gearIdx}`) || 0);
            const helConv = document.getElementById(`insp-hel-conv-${F}-${gearIdx}`)?.value || 'vdi';
            const helDir = document.getElementById(`insp-hel-dir-${F}-${gearIdx}`)?.value || 'ref';

            const helRes = IC.reconstructHelixTrace({
                flank: F,
                fHbeta: helFhVal,
                ffbeta: helFfVal,
                Cbeta: isFinite(helCbVal) ? helCbVal : undefined,
                lambda: isFinite(helLamVal) ? helLamVal : undefined,
                phaseDeg: helPhiVal,
                yStart: isFinite(yStartVal) ? yStartVal : undefined,
                yEnd: isFinite(yEndVal) ? yEndVal : undefined,
                signConvention: helConv,
                traceFromRefFace: (helDir !== 'opp')
            }, data);

            const hLamSlider = document.getElementById(`insp-hel-lam-slider-${F}-${gearIdx}`);
            if (hLamSlider) {
                hLamSlider.min = (helRes.lambdaMin * (isUS ? 1 / 25.4 : 1)).toFixed(3);
                hLamSlider.max = (helRes.lambdaMax * (isUS ? 1 / 25.4 : 1)).toFixed(3);
                hLamSlider.step = ((helRes.lambdaMax - helRes.lambdaMin) * (isUS ? 1 / 25.4 : 1) / 200).toFixed(4);
                hLamSlider.value = (helRes.lambda * (isUS ? 1 / 25.4 : 1)).toFixed(3);
            }

            const helSlopeVar = IC.computeHelixSlopeVariation({
                vHbeta: helVhVal,
                vMode: document.getElementById(`insp-hel-vmode-${F}-${gearIdx}`)?.value || 'harmonic',
                vOrder: parseInt(document.getElementById(`insp-hel-vord-${F}-${gearIdx}`)?.value, 10) || 1,
                vPhaseDeg: parseFloat(document.getElementById(`insp-hel-vph-${F}-${gearIdx}`)?.value) || 0,
                vSeed: 400 + gearIdx * 10 + (F === 'L' ? 1 : 0)
            }, helRes, Math.abs(data.z));

            const hWarnEl = document.getElementById(`insp-hel-warn-${F}-${gearIdx}`);
            if (hWarnEl) {
                hWarnEl.textContent = helRes.warning || '';
                hWarnEl.classList.toggle('hidden', !helRes.warning);
            }

            const helSvg = IC.buildInspectionHelixSVG(helRes, data, helSlopeVar);
            const hWrap = document.getElementById(`insp-hel-svg-${F}-${gearIdx}`);
            if (hWrap) { hWrap.innerHTML = helSvg; attachMfgSvgZoomPan(hWrap); }

            gearCache[F] = {
                profileRes: profRes,
                profileSlopeVar: profSlopeVar,
                helixRes: helRes,
                helixSlopeVar: helSlopeVar,
                profSvg,
                helSvg
            };
        });

        inspGearStateCache[gearIdx] = gearCache;
    }

    function renderInspectionTab() {
        if (!window.InspectionCharts) return;
        const IC = window.InspectionCharts;
        const cfg = document.getElementById('gear-config')?.value || 'pair';
        const g1Flank = document.getElementById('insp-g1-drive-flank')?.value || 'R';
        const assign = IC.resolveSystemFlankAssignments(cfg, g1Flank, false);

        const gearList = getActiveMfgGearList();
        const activeSet = new Set(gearList.map(g => g.idx));
        for (let i = 1; i <= 4; i++) {
            const col = document.getElementById('insp-gear-col-' + i);
            if (col) col.classList.toggle('hidden', !activeSet.has(i));
        }

        gearList.forEach(gObj => {
            const titleEl = document.getElementById('insp-gear-title-' + gObj.idx);
            if (titleEl) titleEl.textContent = gObj.label;
            renderInspectionGear(gObj.idx, gObj.label, assign.gearFlankMap[gObj.idx]);
        });

        // Populate TE mesh selector
        const meshSel = document.getElementById('insp-te-mesh-select');
        if (meshSel) {
            const prevVal = meshSel.value;
            const doRev = Boolean(document.getElementById('insp-reverse-check')?.checked);
            let opts = '';
            assign.meshes.forEach(m => {
                opts += `<option value="${m.meshId}_fwd">Mesh ${m.meshId}: ${m.labelA} (${m.flankA}) \u2192 ${m.labelB} (${m.flankB}) [Forward]</option>`;
                if (doRev) {
                    const revAssign = IC.resolveSystemFlankAssignments(cfg, g1Flank, true);
                    const rm = revAssign.meshes.find(x => x.meshId === m.meshId) || m;
                    opts += `<option value="${m.meshId}_rev">Mesh ${m.meshId}: ${rm.labelA} (${rm.flankA}) \u2192 ${rm.labelB} (${rm.flankB}) [Reverse]</option>`;
                }
            });
            meshSel.innerHTML = opts;
            if (prevVal && Array.from(meshSel.options).some(o => o.value === prevVal)) {
                meshSel.value = prevVal;
            }
        }
    }

    function renderInspectionTEResultsForSelected() {
        const wrap = document.getElementById('insp-te-results-wrap');
        const meshSel = document.getElementById('insp-te-mesh-select');
        if (!wrap || !meshSel) return;
        const key = meshSel.value;
        const res = inspTEResultsByMesh[key];
        if (!res) {
            wrap.innerHTML = '<p style="color:#4b5563;font-style:italic;margin:0;">Click <strong>Run TE Analysis</strong> to compute hunting-cycle loaded and unloaded transmission error.</p>';
            return;
        }
        if (!res.success) {
            wrap.innerHTML = `<div class="mod-status-banner error">${res.error || 'TE analysis failed.'}</div>`;
            return;
        }
        const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
        const muLbl = isUS ? 'mil' : '\u00b5m';
        const fmtMu = (v) => `${Units.formatNum(v, 'micro', isUS ? 2 : 2)} ${muLbl}`;
        const fmtArc = (v) => `${(v * res.umToArcsec).toFixed(1)}"`;
        const s = res.summary;
        const truncNote = res.cycle.truncated
            ? `<div class="insp-warn-box" style="margin-bottom:8px;">Full hunting cycle (${res.cycle.fullHuntingMeshes} meshes) exceeded step budget; evaluated ${res.cycle.numMeshes} meshes (${(res.cycle.numMeshes / res.cycle.z1).toFixed(1)} Gear 1 revs).</div>`
            : '';

        const harmRow = (arr) => arr.map(h => `<strong>${h.h}x:</strong> ${fmtMu(h.ampUm)}`).join(' &nbsp;|&nbsp; ');

        const tableHtml = `
            ${truncNote}
            <div style="font-size:0.82rem;color:#4b5563;margin-bottom:6px;">
                Active Flanks: <strong>${res.gear1Label} (${res.flank1})</strong> &rarr; <strong>${res.gear2Label} (${res.flank2})</strong>
                &bull; Evaluated: <strong>${res.cycle.numMeshes}</strong> meshes &times; ${res.cycle.stepsPerMesh} steps/mesh
                &bull; ISO f<sub>ma</sub> replaced: <strong>${res.replaceFma ? 'Yes' : 'No'}</strong>
            </div>
            <table class="insp-te-table">
                <thead>
                    <tr>
                        <th>Metric</th>
                        <th>Unloaded (Kinematic / Single-Flank)</th>
                        <th>Loaded (Static TE)</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td><strong>Total TE p-p (F<sub>i</sub>'-like)</strong></td>
                        <td>${fmtMu(s.unloaded.totalPP)} (${fmtArc(s.unloaded.totalPP)})</td>
                        <td>${fmtMu(s.loaded.totalPP)} (${fmtArc(s.loaded.totalPP)})</td>
                    </tr>
                    <tr>
                        <td><strong>Tooth-to-Tooth p-p (f<sub>i</sub>'-like)</strong></td>
                        <td>${fmtMu(s.unloaded.toothToToothPP)} (${fmtArc(s.unloaded.toothToToothPP)})</td>
                        <td>${fmtMu(s.loaded.toothToToothPP)} (${fmtArc(s.loaded.toothToToothPP)})</td>
                    </tr>
                    <tr>
                        <td><strong>Long-Wave Component p-p</strong></td>
                        <td>${fmtMu(s.unloaded.longWavePP)} (${fmtArc(s.unloaded.longWavePP)})</td>
                        <td>${fmtMu(s.loaded.longWavePP)} (${fmtArc(s.loaded.longWavePP)})</td>
                    </tr>
                    <tr>
                        <td><strong>Design Baseline p-p (Zero Errors)</strong></td>
                        <td>${fmtMu(s.designUnloadedPP)} (${fmtArc(s.designUnloadedPP)})</td>
                        <td>${fmtMu(s.designLoadedPP)} (${fmtArc(s.designLoadedPP)})</td>
                    </tr>
                    <tr>
                        <td><strong>Mean Deflection / Mean k<sub>eff</sub></strong></td>
                        <td>&mdash;</td>
                        <td>${fmtMu(s.loaded.mean)} / ${Units.formatNum(s.kEffMean, 'stiffness', 2)} ${Units.label('stiffness')}</td>
                    </tr>
                    <tr>
                        <td><strong>Mesh Harmonics (1&ndash;6&times;GMF)</strong></td>
                        <td style="font-size:0.78rem;">${harmRow(s.harmonicsUnloaded)}</td>
                        <td style="font-size:0.78rem;">${harmRow(s.harmonicsLoaded)}</td>
                    </tr>
                    <tr>
                        <td><strong>Largest Shaft-Order Sideband</strong></td>
                        <td>${s.maxSidebandUnloaded.label}: ${fmtMu(s.maxSidebandUnloaded.ampUm)}</td>
                        <td>${s.maxSidebandLoaded.label}: ${fmtMu(s.maxSidebandLoaded.ampUm)}</td>
                    </tr>
                </tbody>
            </table>
        `;

        const plotsHtml = window.InspectionCharts.buildInspectionTEPlotsHTML(res);
        wrap.innerHTML = tableHtml + plotsHtml;
        wrap.querySelectorAll('.insp-te-plot-card').forEach(card => attachMfgSvgZoomPan(card));
    }

    async function runInspectionTEAllMeshes() {
        if (typeof runInspectionTEAnalysisAsync !== 'function' || !window.InspectionCharts) return;
        if (!window.meshAnalysisCache || Object.keys(window.meshAnalysisCache).length === 0) {
            const wrap = document.getElementById('insp-te-results-wrap');
            if (wrap) wrap.innerHTML = '<div class="mod-status-banner error">Run <strong>Calculate All</strong> first to resolve gear geometry and loads.</div>';
            return;
        }

        // Ensure all inspection gear reconstructions are up to date
        renderInspectionTab();

        const cfg = document.getElementById('gear-config')?.value || 'pair';
        const g1Flank = document.getElementById('insp-g1-drive-flank')?.value || 'R';
        const doRev = Boolean(document.getElementById('insp-reverse-check')?.checked);
        const replaceFma = Boolean(document.getElementById('insp-replace-fma')?.checked);
        const stepsPerMesh = parseInt(document.getElementById('insp-steps-per-mesh')?.value, 10) || 32;
        const rawLoadPct = parseFloat(modLoadPctEl?.value);
        const loadPercent = Math.max(1, Math.min(300, isNaN(rawLoadPct) ? 100 : rawLoadPct));

        const tasks = [];
        const fwdAssign = window.InspectionCharts.resolveSystemFlankAssignments(cfg, g1Flank, false);
        fwdAssign.meshes.forEach(m => tasks.push({ dir: 'fwd', assign: m }));
        if (doRev) {
            const revAssign = window.InspectionCharts.resolveSystemFlankAssignments(cfg, g1Flank, true);
            revAssign.meshes.forEach(m => tasks.push({ dir: 'rev', assign: m }));
        }

        const gearMods = {}, helixMods = {};
        for (let i = 1; i <= 4; i++) {
            const tipEn = document.getElementById('mod-tip-en-' + i)?.checked ?? true;
            const rootEn = document.getElementById('mod-root-en-' + i)?.checked ?? true;
            const dcaMm = Units.readInputMetric('mod-dca-' + i, 'length');
            const dcfMm = Units.readInputMetric('mod-dcf-' + i, 'length');
            const dcrownMm = Units.readInputMetric('mod-dcrown-' + i, 'length');
            gearMods[i] = {
                type: document.getElementById('mod-type-' + i)?.value || 'tip-root-linear',
                tipEnabled: tipEn, rootEnabled: rootEn,
                Ca: tipEn ? (Units.readInputMetric('mod-ca-' + i, 'micro') || 0) : 0,
                Cf: rootEn ? (Units.readInputMetric('mod-cf-' + i, 'micro') || 0) : 0,
                crown: Units.readInputMetric('mod-crown-' + i, 'micro') || 0,
                dStartCa: isFinite(dcaMm) ? String(dcaMm) : '',
                dStartCf: isFinite(dcfMm) ? String(dcfMm) : '',
                dCrown: isFinite(dcrownMm) ? String(dcrownMm) : ''
            };
            helixMods[i] = {
                type: document.getElementById('mod-helix-type-' + i)?.value || 'none',
                crown: Units.readInputMetric('mod-cbeta-' + i, 'micro') || 0,
                slope: Units.readInputMetric('mod-chbeta-' + i, 'micro') || 0,
                endRelief: Units.readInputMetric('mod-cend-' + i, 'micro') || 0,
                endLength: Units.readInputMetric('mod-lend-' + i, 'length') || 0
            };
        }

        const runBtn = document.getElementById('insp-run-te-btn');
        const cancelBtn = document.getElementById('insp-cancel-te-btn');
        const progWrap = document.getElementById('insp-te-progress-wrap');
        const progBar = document.getElementById('insp-te-progress-bar');
        const progText = document.getElementById('insp-te-progress-text');
        const staleEl = document.getElementById('insp-te-stale-banner');

        if (inspActiveCancelToken) inspActiveCancelToken.cancelled = true;
        const cancelToken = { cancelled: false };
        inspActiveCancelToken = cancelToken;

        if (runBtn) runBtn.disabled = true;
        if (cancelBtn) cancelBtn.classList.remove('hidden');
        if (progWrap) progWrap.classList.remove('hidden');
        if (staleEl) staleEl.classList.add('hidden');

        inspTEResultsByMesh = {};

        for (let tIdx = 0; tIdx < tasks.length; tIdx++) {
            if (cancelToken.cancelled) break;
            const task = tasks[tIdx];
            const ma = task.assign;
            const cachedMesh = window.meshAnalysisCache[ma.meshId];
            if (!cachedMesh) continue;

            const c1 = inspGearStateCache[ma.gA];
            const c2 = inspGearStateCache[ma.gB];
            const m1 = gearMods[ma.gA] || {};
            const m2 = gearMods[ma.gB] || {};

            const teInput = Object.assign({}, cachedMesh, {
                loadPercent,
                modifications: {
                    type1: m1.type, tipEnabled1: m1.tipEnabled, rootEnabled1: m1.rootEnabled,
                    Ca1: m1.Ca, Cf1: m1.Cf, crown1: m1.crown, dStartCa1: m1.dStartCa, dStartCf1: m1.dStartCf, dCrown1: m1.dCrown,
                    type2: m2.type, tipEnabled2: m2.tipEnabled, rootEnabled2: m2.rootEnabled,
                    Ca2: m2.Ca, Cf2: m2.Cf, crown2: m2.crown, dStartCa2: m2.dStartCa, dStartCf2: m2.dStartCf, dCrown2: m2.dCrown
                },
                helixMods: { h1: helixMods[ma.gA], h2: helixMods[ma.gB] },
                misalignment: Object.assign({}, cachedMesh.misalignment || {}, {
                    manualEnabled: Boolean(modMisalignManualCheckEl && modMisalignManualCheckEl.checked),
                    manualUm: Units.readInputMetric(modMisalignManualValEl, 'micro') || 0
                }),
                inspection: {
                    replaceFma,
                    stepsPerMesh,
                    g1: c1 ? {
                        flank: ma.flankA,
                        profileRes: c1[ma.flankA]?.profileRes,
                        profileSlopeVar: c1[ma.flankA]?.profileSlopeVar,
                        helixRes: c1[ma.flankA]?.helixRes,
                        helixSlopeVar: c1[ma.flankA]?.helixSlopeVar,
                        pitchRes: c1.pitchRes
                    } : null,
                    g2: c2 ? {
                        flank: ma.flankB,
                        profileRes: c2[ma.flankB]?.profileRes,
                        profileSlopeVar: c2[ma.flankB]?.profileSlopeVar,
                        helixRes: c2[ma.flankB]?.helixRes,
                        helixSlopeVar: c2[ma.flankB]?.helixSlopeVar,
                        pitchRes: c2.pitchRes
                    } : null
                }
            });

            const res = await runInspectionTEAnalysisAsync(teInput, (frac) => {
                const overall = ((tIdx + frac) / tasks.length) * 100;
                if (progBar) progBar.style.width = `${overall.toFixed(1)}%`;
                if (progText) progText.textContent = `Mesh ${ma.meshId} (${task.dir === 'fwd' ? 'Fwd' : 'Rev'}): ${overall.toFixed(0)}%`;
            }, cancelToken);

            if (!res.cancelled) {
                inspTEResultsByMesh[`${ma.meshId}_${task.dir}`] = res;
            }
        }

        if (runBtn) runBtn.disabled = false;
        if (cancelBtn) cancelBtn.classList.add('hidden');
        if (progWrap) progWrap.classList.add('hidden');

        if (!cancelToken.cancelled) {
            inspHasRunTE = true;
            renderInspectionTEResultsForSelected();
        }
    }

    (function bindInspectionEvents() {
        const inspTabEl = document.getElementById('inspection');
        if (!inspTabEl) return;

        let rafScheduled = false;
        const scheduleInspRedraw = () => {
            markInspectionTEStale();
            if (rafScheduled) return;
            rafScheduled = true;
            requestAnimationFrame(() => {
                rafScheduled = false;
                renderInspectionTab();
            });
        };

        for (let i = 1; i <= 4; i++) {
            ['R', 'L'].forEach(F => {
                const pairSlider = (sliderId, numId) => {
                    const sl = document.getElementById(sliderId);
                    const nu = document.getElementById(numId);
                    if (sl && nu) {
                        sl.addEventListener('input', () => { nu.value = sl.value; scheduleInspRedraw(); });
                        nu.addEventListener('input', () => { sl.value = nu.value; scheduleInspRedraw(); });
                    }
                };
                pairSlider(`insp-prof-lam-slider-${F}-${i}`, `insp-prof-lam-${F}-${i}`);
                pairSlider(`insp-prof-phi-slider-${F}-${i}`, `insp-prof-phi-${F}-${i}`);
                pairSlider(`insp-hel-lam-slider-${F}-${i}`, `insp-hel-lam-${F}-${i}`);
                pairSlider(`insp-hel-phi-slider-${F}-${i}`, `insp-hel-phi-${F}-${i}`);

                const tabBtn = document.getElementById(`insp-flank-tab-${F}-${i}`);
                if (tabBtn) {
                    tabBtn.addEventListener('click', () => {
                        ['R', 'L'].forEach(other => {
                            document.getElementById(`insp-flank-tab-${other}-${i}`)?.classList.toggle('active', other === F);
                            document.getElementById(`insp-flank-pane-${other}-${i}`)?.classList.toggle('hidden', other !== F);
                        });
                    });
                }

                document.getElementById(`insp-prof-reset-eval-${F}-${i}`)?.addEventListener('click', () => {
                    const sEl = document.getElementById(`insp-prof-dstart-${F}-${i}`);
                    const eEl = document.getElementById(`insp-prof-dend-${F}-${i}`);
                    if (sEl) sEl.value = '';
                    if (eEl) eEl.value = '';
                    scheduleInspRedraw();
                });
                document.getElementById(`insp-hel-reset-eval-${F}-${i}`)?.addEventListener('click', () => {
                    const sEl = document.getElementById(`insp-hel-ystart-${F}-${i}`);
                    const eEl = document.getElementById(`insp-hel-yend-${F}-${i}`);
                    if (sEl) sEl.value = '';
                    if (eEl) eEl.value = '';
                    scheduleInspRedraw();
                });

                document.getElementById(`insp-prof-match-btn-${F}-${i}`)?.addEventListener('click', () => {
                    const cache = inspGearStateCache[i]?.[F]?.profileRes;
                    const tgtEl = document.getElementById(`insp-prof-match-target-${F}-${i}`);
                    if (!cache || !tgtEl || !tgtEl.value) return;
                    const tgtUm = Units.readInputMetric(tgtEl, 'micro');
                    if (!isFinite(tgtUm)) return;
                    const match = window.InspectionCharts.matchTargetTotalError(tgtUm, cache.L_alpha, cache.fHalphaIn, cache.ffalphaIn, cache.lambda);
                    const phiNu = document.getElementById(`insp-prof-phi-${F}-${i}`);
                    const phiSl = document.getElementById(`insp-prof-phi-slider-${F}-${i}`);
                    if (phiNu) phiNu.value = match.phaseDeg;
                    if (phiSl) phiSl.value = match.phaseDeg;
                    scheduleInspRedraw();
                });
                document.getElementById(`insp-hel-match-btn-${F}-${i}`)?.addEventListener('click', () => {
                    const cache = inspGearStateCache[i]?.[F]?.helixRes;
                    const tgtEl = document.getElementById(`insp-hel-match-target-${F}-${i}`);
                    if (!cache || !tgtEl || !tgtEl.value) return;
                    const tgtUm = Units.readInputMetric(tgtEl, 'micro');
                    if (!isFinite(tgtUm)) return;
                    const match = window.InspectionCharts.matchTargetTotalError(tgtUm, cache.L_beta, cache.fHbetaPlusTop, cache.ffbetaIn, cache.lambda);
                    const phiNu = document.getElementById(`insp-hel-phi-${F}-${i}`);
                    const phiSl = document.getElementById(`insp-hel-phi-slider-${F}-${i}`);
                    if (phiNu) phiNu.value = match.phaseDeg;
                    if (phiSl) phiSl.value = match.phaseDeg;
                    scheduleInspRedraw();
                });

                document.getElementById(`insp-prof-png-${F}-${i}`)?.addEventListener('click', () => {
                    const svg = inspGearStateCache[i]?.[F]?.profSvg;
                    if (svg && window.ManufacturingCharts) {
                        window.ManufacturingCharts.exportSvgStringAsPNG(svg, `${mfgFilePrefix(i)}_Inspection_Profile_${F}.png`, 3);
                    }
                });
                document.getElementById(`insp-hel-png-${F}-${i}`)?.addEventListener('click', () => {
                    const svg = inspGearStateCache[i]?.[F]?.helSvg;
                    if (svg && window.ManufacturingCharts) {
                        window.ManufacturingCharts.exportSvgStringAsPNG(svg, `${mfgFilePrefix(i)}_Inspection_Helix_${F}.png`, 3);
                    }
                });
            });

            document.getElementById(`insp-pr-reroll-${i}`)?.addEventListener('click', () => {
                const seedEl = document.getElementById(`insp-pr-seed-${i}`);
                if (seedEl) {
                    seedEl.value = Math.floor(Math.random() * 9000) + 100;
                    scheduleInspRedraw();
                }
            });

            document.getElementById(`insp-pr-png-L-${i}`)?.addEventListener('click', () => {
                const svg = inspGearStateCache[i]?.svgPitchL;
                if (svg && window.ManufacturingCharts) window.ManufacturingCharts.exportSvgStringAsPNG(svg, `${mfgFilePrefix(i)}_Inspection_Pitch_L.png`, 3);
            });
            document.getElementById(`insp-pr-png-R-${i}`)?.addEventListener('click', () => {
                const svg = inspGearStateCache[i]?.svgPitchR;
                if (svg && window.ManufacturingCharts) window.ManufacturingCharts.exportSvgStringAsPNG(svg, `${mfgFilePrefix(i)}_Inspection_Pitch_R.png`, 3);
            });
            document.getElementById(`insp-pr-png-Fr-${i}`)?.addEventListener('click', () => {
                const svg = inspGearStateCache[i]?.svgRunout;
                if (svg && window.ManufacturingCharts) window.ManufacturingCharts.exportSvgStringAsPNG(svg, `${mfgFilePrefix(i)}_Inspection_Runout.png`, 3);
            });
        }

        inspTabEl.addEventListener('input', (e) => {
            if (e.target && e.target.id === 'insp-te-mesh-select') return;
            if (e.target && e.target.type === 'range') return;
            scheduleInspRedraw();
        });
        inspTabEl.addEventListener('change', (e) => {
            if (e.target && e.target.id === 'insp-te-mesh-select') {
                renderInspectionTEResultsForSelected();
                return;
            }
            scheduleInspRedraw();
        });

        document.getElementById('insp-run-te-btn')?.addEventListener('click', runInspectionTEAllMeshes);
        document.getElementById('insp-cancel-te-btn')?.addEventListener('click', () => {
            if (inspActiveCancelToken) inspActiveCancelToken.cancelled = true;
        });

        // Clamp fixed-position infotips inside the viewport so they never clip off-screen
        inspTabEl.querySelectorAll('.insp-infotip-trigger').forEach(trigger => {
            const box = trigger.querySelector('.insp-infotip-box');
            if (!box) return;
            const positionTip = () => {
                box.style.display = 'block';
                const tr = trigger.getBoundingClientRect();
                const br = box.getBoundingClientRect();
                const pad = 12;
                let left = tr.left + tr.width / 2 - br.width / 2;
                left = Math.max(pad, Math.min(window.innerWidth - br.width - pad, left));
                let top = tr.top - br.height - 8;
                if (top < pad) top = Math.min(window.innerHeight - br.height - pad, tr.bottom + 8);
                box.style.left = `${left.toFixed(0)}px`;
                box.style.top = `${top.toFixed(0)}px`;
            };
            const hideTip = () => { box.style.display = ''; };
            trigger.addEventListener('mouseenter', positionTip);
            trigger.addEventListener('focus', positionTip);
            trigger.addEventListener('mouseleave', hideTip);
            trigger.addEventListener('blur', hideTip);
        });
    })();

    // Lazy 3D graphics builder (only builds WebGL geometries when Graphics tab is visible or STL is exported)
    function flushPending3DGraphics() {
        if (window.pending3DGears && typeof _drawGear3D === 'function') {
            Object.keys(window.pending3DGears).forEach(k => {
                const p = window.pending3DGears[k];
                if (p && p.canvas3d) {
                    _drawGear3D(p.canvas3d, p.points, p.geom, p.bVal, p.gBeta, p.diVal, p.holePattern);
                }
                delete window.pending3DGears[k];
            });
        }
        if (window.pending3DAssembly && typeof _drawFullAssembly3D === 'function') {
            const canvasAssembly3D = document.getElementById('canvas-assembly-3d');
            if (canvasAssembly3D && window.assemblyCache) {
                _drawFullAssembly3D(canvasAssembly3D);
            }
            window.pending3DAssembly = false;
        }
        if (typeof window._renderAllVisible3DScenes === 'function') {
            window._renderAllVisible3DScenes();
        }
    }
    window.flushPending3DGraphics = flushPending3DGraphics;

    // Mark Manufacturing & Modifications dirty whenever Modifications inputs change
    // (manual Calculate Modifications & TE button avoids UI freezes on 3- and 4-gear trains).
    const scheduleModAutoRun = (e) => {
        if (e && e.target && e.target.id === 'mod-mesh-select') return;
        window.mfgNeedsRefresh = true;
        window.inspNeedsRefresh = true;
        markInspectionTEStale();
        if (document.getElementById('manufacturing')?.classList.contains('active') && typeof renderManufacturingTab === 'function') {
            renderManufacturingTab();
            window.mfgNeedsRefresh = false;
        }
        if (document.getElementById('inspection')?.classList.contains('active') && typeof renderInspectionTab === 'function') {
            renderInspectionTab();
            window.inspNeedsRefresh = false;
        }
        window.modNeedsRefresh = true;
        if (modStatusBannerEl && window.meshAnalysisCache && Object.keys(window.meshAnalysisCache).length > 0) {
            modStatusBannerEl.className = 'mod-status-banner stale';
            modStatusBannerEl.innerHTML = 'Inputs changed &mdash; click <strong>Calculate Modifications &amp; TE</strong> to update.';
        }
    };
    const modTabEl = document.getElementById('modifications');
    if (modTabEl) {
        modTabEl.addEventListener('input', scheduleModAutoRun);
        modTabEl.addEventListener('change', scheduleModAutoRun);
    }

    // Tab activation hooks (instant Modifications tab switch; lazy Manufacturing & Inspection refresh)
    tabBtns.forEach(btn => {
        const targetTab = btn.getAttribute('data-tab');
        if (targetTab === 'modifications') {
            btn.addEventListener('click', () => {
                updateModHintsAndStaleState(false);
                if (window.modNeedsRefresh !== false && modStatusBannerEl && window.meshAnalysisCache && Object.keys(window.meshAnalysisCache).length > 0) {
                    modStatusBannerEl.className = 'mod-status-banner stale';
                    modStatusBannerEl.innerHTML = 'Geometry or inputs updated &mdash; click <strong>Calculate Modifications &amp; TE</strong> to run coupled LTCA, DTE, and optimal relief analysis.';
                }
            });
        } else if (targetTab === 'manufacturing') {
            btn.addEventListener('click', () => {
                if (window.mfgNeedsRefresh !== false) {
                    renderManufacturingTab();
                    window.mfgNeedsRefresh = false;
                }
            });
        } else if (targetTab === 'inspection') {
            btn.addEventListener('click', () => {
                if (window.inspNeedsRefresh !== false) {
                    renderInspectionTab();
                    window.inspNeedsRefresh = false;
                }
            });
        } else if (targetTab === 'graphics') {
            btn.addEventListener('click', () => {
                requestAnimationFrame(flushPending3DGraphics);
            });
        }
    });

    // Number of Teeth Spanned (k) Constraints and Validation (2 to 50% of z)
    for (let i = 1; i <= 4; i++) {
        const kInput = document.getElementById('k-spanned-' + i);
        const zInput = document.getElementById('z' + i);
        const updateKConstraints = () => {
            const z = zInput ? Math.abs(parseFloat(zInput.value)) : NaN;
            if (!isNaN(z) && z >= 4) {
                const maxK = Math.floor(0.5 * z);
                if (kInput) {
                    kInput.min = 2;
                    kInput.max = maxK;

                    const val = parseInt(kInput.value, 10);
                    if (!isNaN(val)) {
                        if (val < 2 || val > maxK) {
                            kInput.style.borderColor = '#f85149';
                        } else {
                            kInput.style.borderColor = '';
                        }
                    } else {
                        kInput.style.borderColor = '';
                    }
                }
            }
        };
        if (zInput) {
            zInput.addEventListener('input', updateKConstraints);
            zInput.addEventListener('change', updateKConstraints);
        }
        if (kInput) {
            kInput.addEventListener('input', updateKConstraints);
            kInput.addEventListener('change', updateKConstraints);
        }
        updateKConstraints();
    }

    // Initial calculation on page load
    if (calcAllBtn) calcAllBtn.click();

    // STL Export Handlers
    for (let i = 1; i <= 4; i++) {
        const btn = document.getElementById('export-stl-' + i);
        if (btn) {
            btn.addEventListener('click', () => {
                flushPending3DGraphics();
                const canvasId = 'canvas-3d-' + i;
                const projectName = document.getElementById('project-name').value || 'Project';
                const filename = `${projectName}_Gear${i}.stl`.replace(/\s+/g, '_');
                if (typeof _exportGearSTL === 'function') {
                    _exportGearSTL(canvasId, filename);
                }
            });
        }

        const stepBtn = document.getElementById('export-step-' + i);
        if (stepBtn) {
            stepBtn.addEventListener('click', () => {
                if (typeof _exportGearSTEP !== 'function') return;
                const origText = stepBtn.textContent;
                stepBtn.textContent = 'Exporting…';
                stepBtn.disabled = true;
                setTimeout(() => {
                    try {
                        flushPending3DGraphics();
                        const canvasId = 'canvas-3d-' + i;
                        const projectName = document.getElementById('project-name').value || 'Project';
                        const filename = `${projectName}_Gear${i}.step`.replace(/\s+/g, '_');
                        _exportGearSTEP(canvasId, filename);
                    } finally {
                        stepBtn.textContent = origText;
                        stepBtn.disabled = false;
                    }
                }, 15);
            });
        }
    }

    // Report Generation
    const reportBtn = document.getElementById('report-btn');
    reportBtn.addEventListener('click', () => {
        // auto-trigger calculate to ensure fresh values
        const calcAllBtn = document.getElementById('calc-all-btn');
        if (calcAllBtn) calcAllBtn.click();
        if (window.modNeedsRefresh !== false && window.meshAnalysisCache && Object.keys(window.meshAnalysisCache).length > 0) {
            runModificationsForSelectedMesh();
        }
        if (typeof renderManufacturingTab === 'function') {
            renderManufacturingTab();
        }
        generateReport(currentPower);
    });

    // About Modal
    const aboutModal = document.getElementById('about-modal');
    const openAboutBtn = document.getElementById('open-about-btn');
    const aboutCloseBtn = document.getElementById('about-close-btn');
    const aboutOkBtn = document.getElementById('about-ok-btn');
    if (aboutModal && openAboutBtn) {
        const openAboutModal = () => { aboutModal.hidden = false; };
        const closeAboutModal = () => { aboutModal.hidden = true; };
        openAboutBtn.addEventListener('click', openAboutModal);
        if (aboutCloseBtn) aboutCloseBtn.addEventListener('click', closeAboutModal);
        if (aboutOkBtn) aboutOkBtn.addEventListener('click', closeAboutModal);
        aboutModal.addEventListener('click', (e) => {
            if (e.target === aboutModal) closeAboutModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !aboutModal.hidden) closeAboutModal();
        });
    }

    // =========================================================================
    // 9. FEA TAB CONTROLLER (M1: Structured Q8 Mesher + Skyline Cholesky Solver)
    // =========================================================================
    const feaGearSelectEl = document.getElementById('fea-gear-select');
    const feaLoadPosEl = document.getElementById('fea-load-pos');
    const feaBcModeEl = document.getElementById('fea-bc-mode');
    const feaFormulationEl = document.getElementById('fea-formulation');
    const feaSectorTeethEl = document.getElementById('fea-sector-teeth');
    const feaMeshDensityEl = document.getElementById('fea-mesh-density');
    const feaHoleFuncEl = document.getElementById('fea-hole-func');
    const feaHolePhaseEl = document.getElementById('fea-hole-phase');
    const feaStarterCrackEl = document.getElementById('fea-starter-crack');
    const feaHertzSpreadEl = document.getElementById('fea-hertz-spread');
    const feaRunBtn = document.getElementById('fea-run-btn');
    const feaProgressEl = document.getElementById('fea-progress-text');
    const feaStatusEl = document.getElementById('fea-status-banner');
    const feaSummaryEl = document.getElementById('fea-summary-cards');
    const feaFieldSelectEl = document.getElementById('fea-field-select');
    const feaViewModeEl = document.getElementById('fea-view-mode');
    const feaPhaseWrapEl = document.getElementById('fea-phase-wrap');
    const feaPhaseSliderEl = document.getElementById('fea-phase-slider');
    const feaPhaseLabelEl = document.getElementById('fea-phase-label');
    const feaShowMeshEl = document.getElementById('fea-show-mesh');
    const feaDeformScaleEl = document.getElementById('fea-deform-scale');
    const feaCanvasEl = document.getElementById('fea-contour-canvas');
    const feaBoxZoomBtn = document.getElementById('fea-box-zoom-btn');
    const feaExportPngBtn = document.getElementById('fea-export-png-btn');
    const feaHoverProbeEl = document.getElementById('fea-hover-probe');

    window.feaComplianceByGear = window.feaComplianceByGear || {};
    let lastFeaState = null;
    const feaViewState = {
        zoom: 1.0,
        panX: 0,
        panY: 0,
        boxZoomActive: false,
        boxRect: null,
        dragging: false,
        dragStartX: 0,
        dragStartY: 0,
        panStartX: 0,
        panStartY: 0,
        lastXform: null
    };

    function autoSelectFeaBcForGear() {
        if (!feaBcModeEl || !feaGearSelectEl) return;
        const cfg = document.getElementById('gear-config')?.value || 'pair';
        const gi = parseInt(feaGearSelectEl.value || '1', 10);
        const isIdlerOrPlanet = (cfg === 'planetary' && gi === 2)
            || (cfg === '3-train' && gi === 2)
            || (cfg === '4-train' && (gi === 2 || gi === 3));
        feaBcModeEl.value = isIdlerOrPlanet ? 'free-bore-radial' : 'fixed-bore';
    }

    function populateFeaGearSelect() {
        if (!feaGearSelectEl) return;
        const cfg = document.getElementById('gear-config')?.value || 'pair';
        const labels = cfg === 'planetary'
            ? [{ id: 1, name: 'Gear 1 (Sun)' }, { id: 2, name: 'Gear 2 (Planet)' }, { id: 3, name: 'Gear 3 (Ring)' }]
            : (cfg === '3-train'
                ? [{ id: 1, name: 'Gear 1' }, { id: 2, name: 'Gear 2 (Idler)' }, { id: 3, name: 'Gear 3' }]
                : (cfg === '4-train'
                    ? [{ id: 1, name: 'Gear 1' }, { id: 2, name: 'Gear 2' }, { id: 3, name: 'Gear 3' }, { id: 4, name: 'Gear 4' }]
                    : [{ id: 1, name: 'Gear 1 (Pinion)' }, { id: 2, name: 'Gear 2 (Wheel)' }]));
        const prev = feaGearSelectEl.value;
        feaGearSelectEl.innerHTML = labels.map(l => `<option value="${l.id}">${l.name}</option>`).join('');
        if (labels.some(l => String(l.id) === prev)) feaGearSelectEl.value = prev;
        autoSelectFeaBcForGear();
    }

    function renderFeaViewOnly() {
        if (!lastFeaState || !feaCanvasEl || typeof FeaSolver === 'undefined') return;
        const cssW = Math.round(feaCanvasEl.clientWidth || 0);
        if (cssW >= 300 && feaCanvasEl.width !== cssW) feaCanvasEl.width = cssW;
        if (feaCanvasEl.height !== 720) feaCanvasEl.height = 720;
        const isUS = (typeof Units !== 'undefined' && Units.isUS) ? Units.isUS() : false;
        const viewMode = feaViewModeEl ? feaViewModeEl.value : 'primary';
        const phaseIdx = feaPhaseSliderEl ? parseInt(feaPhaseSliderEl.value, 10) : 0;
        if (feaPhaseWrapEl) feaPhaseWrapEl.style.display = (viewMode === 'phase') ? 'inline-flex' : 'none';
        if (feaPhaseLabelEl && lastFeaState.result.cycle && lastFeaState.result.cycle.snapshots[phaseIdx]) {
            feaPhaseLabelEl.textContent = `${(lastFeaState.result.cycle.snapshots[phaseIdx].phaseFrac * 100).toFixed(0)}%`;
        }
        feaViewState.lastXform = FeaSolver.renderFeaContourCanvas(feaCanvasEl, lastFeaState.mesh, lastFeaState.result, {
            viewMode,
            phaseIdx,
            field: feaFieldSelectEl ? feaFieldSelectEl.value : 'vonMises',
            showMesh: feaShowMeshEl ? feaShowMeshEl.checked : true,
            deformScale: feaDeformScaleEl ? parseFloat(feaDeformScaleEl.value) : 1,
            zoom: feaViewState.zoom,
            panX: feaViewState.panX,
            panY: feaViewState.panY,
            boxRect: feaViewState.boxRect,
            isUS
        });
    }

    function resetFeaViewport() {
        feaViewState.zoom = 1.0;
        feaViewState.panX = 0;
        feaViewState.panY = 0;
        feaViewState.boxRect = null;
        feaViewState.boxZoomActive = false;
        if (feaBoxZoomBtn) feaBoxZoomBtn.classList.remove('primary-btn');
        if (feaCanvasEl) feaCanvasEl.style.cursor = 'grab';
        renderFeaViewOnly();
    }

    function renderFeaSummaryCards(state) {
        if (!feaSummaryEl || !state || !state.result || !state.result.success) return;
        const s = state.result.summary;
        const cyc = state.result.cycle;
        const stressLbl = (typeof Units !== 'undefined') ? Units.htmlLabel('stress') : 'MPa';
        const fmtStress = (v) => (typeof Units !== 'undefined') ? `${Units.formatNum(v, 'stress', 1)} ${stressLbl}` : `${v.toFixed(1)} MPa`;
        const fmtMicro = (v) => (typeof Units !== 'undefined') ? Units.format(v, 'micro', 2) : `${v.toFixed(2)} \u00b5m`;
        const fmtLen = (v) => (typeof Units !== 'undefined') ? Units.format(v, 'length', 2) : `${v.toFixed(2)} mm`;

        const isoRef = (state.isoSigmaF && state.isoSigmaF > 0)
            ? `ISO 6336-3 \u03c3<sub>F</sub>: ${fmtStress(state.isoSigmaF)}`
            : `Backup ratio m<sub>B</sub> = ${s.backupRatio.toFixed(2)}`;
        const riskColor = s.rimRiskLevel === 'high' ? '#b91c1c' : (s.rimRiskLevel === 'moderate' ? '#b34d00' : '#15803d');

        feaSummaryEl.innerHTML = `
            <div class="mod-metric-card">
                <span class="mod-metric-label">Peak Root Tensile Stress (&sigma;<sub>F,FEA</sub>)</span>
                <span class="mod-metric-value" style="color:#b91c1c;">${fmtStress(s.maxRootTensileMpa)}</span>
                <span class="mod-metric-sub">${isoRef} &bull; Comp: ${fmtStress(s.maxRootCompMpa)}</span>
            </div>
            ${cyc ? `
            <div class="mod-metric-card">
                <span class="mod-metric-label">Modified Goodman Fatigue (Root / Rim)</span>
                <span class="mod-metric-value" style="color:${Math.min(cyc.rootFatigue.minSF, cyc.rimFatigue.minSF) < 1.3 ? '#b91c1c' : '#15803d'};">S<sub>root</sub>=${cyc.rootFatigue.minSF.toFixed(2)} <span style="font-size:0.8rem;font-weight:400;color:#4b5563;">/ S<sub>rim</sub>=${cyc.rimFatigue.minSF.toFixed(2)}</span></span>
                <span class="mod-metric-sub">Root &sigma;<sub>a</sub>=${fmtStress(cyc.rootFatigue.worstAlt)} &bull; Rim &sigma;<sub>a</sub>=${fmtStress(cyc.rimFatigue.worstAlt)}</span>
            </div>
            <div class="mod-metric-card">
                <span class="mod-metric-label">Rim-Fracture Risk Assessment</span>
                <span class="mod-metric-value" style="color:${riskColor};font-size:1.0rem;">${cyc.rimRiskLabel}</span>
                <span class="mod-metric-sub">m<sub>B</sub>=${s.backupRatio.toFixed(2)} &bull; Rim/Root &sigma;<sub>a</sub>=${(cyc.rimAltRatio * 100).toFixed(0)}%${s.minLigamentMm !== null && s.minLigamentMm !== undefined ? ` &bull; Ligament=${fmtLen(s.minLigamentMm)}` : ''}</span>
            </div>
            ${cyc.holeFatigue ? `
            <div class="mod-metric-card">
                <span class="mod-metric-label">Hole Stress &amp; Fatigue (${state.result.holeFunction === 'mounting' ? 'Bolt Holes' : 'Lightening'})</span>
                <span class="mod-metric-value" style="color:${cyc.holeFatigue.minSF < 1.3 ? '#b91c1c' : '#7e22ce'};">${fmtStress(s.maxHoleTensileMpa)} <span style="font-size:0.8rem;font-weight:400;color:#4b5563;">(S<sub>hole</sub>=${cyc.holeFatigue.minSF.toFixed(2)})</span></span>
                <span class="mod-metric-sub">${state.mesh.holes.length} hole(s) in sector &bull; Hole/Root &sigma;<sub>a</sub>=${(cyc.holeAltRatio * 100).toFixed(0)}%</span>
            </div>` : ''}
            ${cyc.lefm && cyc.lefm.root ? `
            <div class="mod-metric-card">
                <span class="mod-metric-label">LEFM Crack Screening (a<sub>0</sub>=${fmtLen(cyc.lefm.a0Mm)})</span>
                <span class="mod-metric-value" style="color:${cyc.lefm.root.propagating || cyc.lefm.crackPathCode === 'rim-dive' ? '#b91c1c' : '#15803d'};">&Delta;K<sub>I</sub>=${cyc.lefm.root.deltaKI.toFixed(1)} <span style="font-size:0.78rem;font-weight:400;color:#4b5563;">MPa&radic;m (${cyc.lefm.root.propagating ? 'Growing' : 'Arrested'})</span></span>
                <span class="mod-metric-sub">${cyc.lefm.crackPathLabel} &bull; K<sub>Ic</sub> SF=${cyc.lefm.root.fractureSF.toFixed(1)}${cyc.lefm.hole ? ` &bull; Hole &Delta;K<sub>I</sub>=${cyc.lefm.hole.deltaKI.toFixed(1)}` : ''}</span>
            </div>` : ''}` : ''}
            <div class="mod-metric-card">
                <span class="mod-metric-label">Tooth Deflection &amp; ${state.result.elemType || 'T6'} Solve</span>
                <span class="mod-metric-value">${fmtMicro(s.loadDeflUm)} <span style="font-size:0.8rem;font-weight:400;color:#4b5563;">(${s.tTotalMs.toFixed(0)} ms)</span></span>
                <span class="mod-metric-sub">${state.result.nElems} ${state.result.elemType || 'T6'} elems (${state.result.nDof} DOFs, BW=${state.result.maxHalfBw}) &bull; b<sub>H</sub>=${fmtLen(state.result.hertzHalfWidthMm)}</span>
            </div>
            ${state.result.meshQuality ? `
            <div class="mod-metric-card">
                <span class="mod-metric-label">Mesh Quality (${state.result.meshQuality.rating})</span>
                <span class="mod-metric-value" style="color:${state.result.meshQuality.poorPct <= 1.0 ? '#15803d' : (state.result.meshQuality.poorPct <= 3.0 ? '#b34d00' : '#b91c1c')};">AR<sub>max</sub>=${state.result.meshQuality.worstAspectRatio.toFixed(2)} <span style="font-size:0.8rem;font-weight:400;color:#4b5563;">(q<sub>avg</sub>=${state.result.meshQuality.meanQuality.toFixed(2)})</span></span>
                <span class="mod-metric-sub">q &lt; 0.20: ${state.result.meshQuality.poorPct.toFixed(2)}% (${state.result.meshQuality.poorCount}) &bull; AR &gt; 5: ${state.result.meshQuality.arOver5Pct.toFixed(2)}% &bull; Min &ang;=${state.result.meshQuality.minAngleDeg.toFixed(1)}&deg;</span>
            </div>` : ''}
        `;
    }

    async function runFeaForSelectedGear() {
        if (typeof FeaMesher === 'undefined' || typeof FeaSolver === 'undefined') {
            if (feaStatusEl) feaStatusEl.textContent = 'FEA modules (fea-mesher.js / fea-solver.js) are not loaded.';
            return;
        }
        const meshes = window.meshAnalysisCache ? Object.values(window.meshAnalysisCache) : [];
        if (meshes.length === 0) {
            if (feaStatusEl) feaStatusEl.innerHTML = 'Please click <strong>Calculate All</strong> first to resolve gear geometry and loads.';
            return;
        }

        const gearIdx = parseInt(feaGearSelectEl?.value || '1', 10);
        // Find a mesh containing this gear to get its geometry, load Fn, and HPSTC/LPSTC
        let meshObj = null;
        let gearObj = null;
        let mateObj = null;
        let isGear1 = true;
        for (const m of meshes) {
            if (m.gA === gearIdx) { meshObj = m; gearObj = m.gear1; mateObj = m.gear2; isGear1 = true; break; }
            if (m.gB === gearIdx) { meshObj = m; gearObj = m.gear2; mateObj = m.gear1; isGear1 = false; break; }
        }
        if (!meshObj || !gearObj) {
            if (feaStatusEl) feaStatusEl.textContent = `Gear ${gearIdx} is not active in the current configuration.`;
            return;
        }

        if (feaRunBtn) feaRunBtn.disabled = true;
        if (feaProgressEl) feaProgressEl.textContent = 'Generating structured Q8 mesh...';

        // Try extracting exact 1-tooth profile from graphics2D.js if gearGeomCache[gearIdx] is available
        let exactToothPts = null;
        const gc = gearGeomCache && gearGeomCache[gearIdx];
        if (gc && gc.eqResult && gc.eqResult.success && typeof assembleToothProfile === 'function') {
            const tp = assembleToothProfile(gc.eqResult, gc.z, gc.mn, gc.alpha_t, gc.d, gc.db, gc.st, gc.dFf, gc.da, gc.rhoaP_coeff);
            if (tp && tp.success && tp.points && tp.points.length > 20) {
                exactToothPts = tp.points;
            }
        }

        const density = feaMeshDensityEl ? feaMeshDensityEl.value : 'standard';
        const numTeeth = parseInt(feaSectorTeethEl?.value || '3', 10);
        const nCircPerTooth = density === 'extra-fine' ? 112 : (density === 'fine' ? 80 : 56);
        const nRad = density === 'extra-fine' ? 44 : (density === 'fine' ? 31 : 22);

        // M3: Read rim/web hole pattern from Tab 1 Basic Data
        const holeFuncVal = feaHoleFuncEl ? feaHoleFuncEl.value : 'lightening';
        const holePhaseVal = feaHolePhaseEl ? feaHolePhaseEl.value : 'under-tooth';
        const holeCircleDiam = (typeof Units !== 'undefined')
            ? (Units.readInputMetric(`hole-circle-${gearIdx}`, 'length') || 0)
            : (parseFloat(document.getElementById(`hole-circle-${gearIdx}`)?.value) || 0);
        const holeDiam = (typeof Units !== 'undefined')
            ? (Units.readInputMetric(`hole-diameter-${gearIdx}`, 'length') || 0)
            : (parseFloat(document.getElementById(`hole-diameter-${gearIdx}`)?.value) || 0);
        const numHoles = parseInt(document.getElementById(`num-holes-${gearIdx}`)?.value || '0', 10) || 0;

        if (feaProgressEl) {
            feaProgressEl.textContent = 'Generating Delaunay T6 mesh (with RCM)...';
        }

        const meshOpts = {
            density, numTeeth, nCircPerTooth, nRad, toothPoints: exactToothPts,
            includeHoles: holeFuncVal !== 'ignore',
            holeCircleDiam,
            holeDiam,
            numHoles,
            holePhase: holePhaseVal
        };
        const gearMeshIn = Object.assign({}, gearObj, { mn: meshObj.mn, alpha_n: meshObj.alpha_n, alpha_t: meshObj.alpha_t });
        const mesh = FeaMesher.generateGearSectorMeshT6(gearMeshIn, meshOpts);

        // Compute normal mesh force Fn and target load diameter (HPSTC / Pitch / LPSTC / Tip)
        const alphaTRad = (meshObj.alpha_t || meshObj.alpha_n || 20) * Math.PI / 180;
        const betaRad = (meshObj.beta || 0) * Math.PI / 180;
        const cosBetaB = 1 / Math.sqrt(1 + Math.pow(Math.tan(betaRad) * Math.cos(alphaTRad), 2));
        const Fn = (meshObj.FtNominal / Math.cos(alphaTRad)) / cosBetaB;

        const loadMode = feaLoadPosEl ? feaLoadPosEl.value : 'hpstc';
        let loadDiameter = Math.abs(gearObj.d);
        const rBase = Math.abs(gearObj.db) / 2;
        const rTip = Math.abs(gearObj.da) / 2;
        const pbt = Math.PI * (meshObj.mn / Math.cos(betaRad)) * Math.cos(alphaTRad);
        if (loadMode === 'tip') {
            loadDiameter = Math.abs(gearObj.da);
        } else if (loadMode === 'hpstc' || loadMode === 'lpstc') {
            const rhoTip = Math.sqrt(Math.max(0, rTip * rTip - rBase * rBase));
            const rhoHpstc = Math.max(0.1, rhoTip - (gearObj.z < 0 ? -0.35 : 0.35) * pbt);
            const rhoLpstc = Math.max(0.1, rhoTip - (gearObj.z < 0 ? -0.95 : 0.95) * pbt);
            const rhoPick = loadMode === 'hpstc' ? rhoHpstc : rhoLpstc;
            loadDiameter = 2 * Math.sqrt(rBase * rBase + rhoPick * rhoPick);
            // If modificationsResults has exact HPSTC/LPSTC, use it!
            const modRes = window.modificationsResults && window.modificationsResults[meshObj.id];
            if (modRes && modRes.geom) {
                if (loadMode === 'hpstc') loadDiameter = isGear1 ? modRes.geom.hpstc1 : modRes.geom.hpstc2;
                if (loadMode === 'lpstc') loadDiameter = isGear1 ? modRes.geom.lpstc1 : modRes.geom.lpstc2;
            }
        }

        // Material elastic properties + Hertzian half-width b_H
        const matKey = String(gearObj.matKey || 'Eh');
        const E = (matKey === 'GG') ? 118000 : ((matKey === 'GGG') ? 173000 : ((matKey === 'GTS_perl') ? 175000 : 206000));
        const nu = (matKey === 'GG') ? 0.26 : ((matKey === 'GGG') ? 0.29 : 0.30);
        const EStar = E / (2 * (1 - nu * nu));
        const rho1 = Math.max(1.0, Math.sqrt(Math.max(0.1, (loadDiameter / 2) ** 2 - rBase ** 2)));
        const rho2 = Math.max(1.0, 0.5 * Math.abs(mateObj.d) * Math.sin(alphaTRad));
        const rhoEq = (mateObj.z < 0 || gearObj.z < 0)
            ? Math.max(1.0, (rho1 * rho2) / Math.max(1.0, Math.abs(rho2 - rho1)))
            : Math.max(1.0, (rho1 * rho2) / (rho1 + rho2));
        const wLine = Fn / Math.max(1.0, Math.min(gearObj.b || 20, mateObj.b || 20));
        const bH = (feaHertzSpreadEl && feaHertzSpreadEl.checked)
            ? Math.sqrt((4 * wLine * rhoEq) / (Math.PI * EStar))
            : 0;

        const starterCrackMm = (typeof Units !== 'undefined')
            ? (Units.readInputMetric('fea-starter-crack', 'length') || 0.25)
            : (parseFloat(feaStarterCrackEl?.value) || 0.25);

        const result = await FeaSolver.runFeaSolveAsync(mesh, {
            E, nu,
            matKey,
            thickness: gearObj.b || 20,
            planeStrain: (feaFormulationEl ? feaFormulationEl.value : 'plane-strain') === 'plane-strain',
            bcMode: feaBcModeEl ? feaBcModeEl.value : 'fixed-bore',
            holeFunction: holeFuncVal === 'mounting' ? 'mounting' : 'lightening',
            starterCrackMm,
            Fn,
            loadDiameter,
            hertzHalfWidthMm: bH
        }, (_frac, msg) => {
            if (feaProgressEl) feaProgressEl.textContent = msg;
        });

        if (feaRunBtn) feaRunBtn.disabled = false;

        if (!result || !result.success) {
            if (feaStatusEl) feaStatusEl.innerHTML = `<strong>2D FEA Error:</strong> ${(result && result.error) || 'Unknown solver error'}`;
            if (feaProgressEl) feaProgressEl.textContent = '';
            return;
        }

        // Look up ISO 6336-3 sigma_F for side-by-side comparison if available
        let isoSigmaF = null;
        const rOut = document.getElementById(`sigma-f-${gearIdx}-out`);
        if (rOut && rOut.textContent) {
            const parsed = parseFloat(rOut.textContent);
            if (isFinite(parsed) && parsed > 0) {
                isoSigmaF = (typeof Units !== 'undefined' && Units.isUS()) ? (parsed * 6.894757) : parsed;
            }
        }

        // Store FEA compliance curve for Tab 5 Modifications coupling (thin-rim STE/DTE)
        if (result.feaComplianceCurve && result.feaComplianceCurve.length >= 2) {
            window.feaComplianceByGear[gearIdx] = result.feaComplianceCurve;
            window.modNeedsRefresh = true;
        }

        // Sync phase slider range to cycle snapshots
        if (feaPhaseSliderEl && result.cycle && result.cycle.nPhases > 1) {
            feaPhaseSliderEl.max = String(result.cycle.nPhases - 1);
            feaPhaseSliderEl.value = String(result.cycle.worstRootPhaseIdx || 0);
        }

        lastFeaState = { mesh, result, gearIdx, isoSigmaF };
        feaViewState.zoom = 1.0;
        feaViewState.panX = 0;
        feaViewState.panY = 0;
        feaViewState.boxRect = null;
        if (feaStatusEl) {
            feaStatusEl.innerHTML = `2D FEA complete for <strong>${feaGearSelectEl.options[feaGearSelectEl.selectedIndex]?.text || ('Gear ' + gearIdx)}</strong> (${mesh.isInternal ? 'Internal' : 'External'}, ${exactToothPts ? 'Exact Generated Trochoid' : 'Analytical Involute'}, ${result.planeStrain ? 'Plane Strain' : 'Plane Stress'}, ${result.bcMode}). Compliance cached for Tab 5 LTCA/DTE.`;
        }
        if (feaProgressEl) feaProgressEl.textContent = `Solved (incl. ${result.cycle ? result.cycle.nPhases : 1} cycle phases) in ${result.summary.tTotalMs.toFixed(0)} ms`;

        renderFeaSummaryCards(lastFeaState);
        renderFeaViewOnly();

        // Store latest FEA summary & contour image for PDF Report Section 9
        window.feaResultsByGear = window.feaResultsByGear || {};
        window.feaResultsByGear[gearIdx] = {
            gearIdx,
            gearLabel: feaGearSelectEl.options[feaGearSelectEl.selectedIndex]?.text || (`Gear ${gearIdx}`),
            isInternal: mesh.isInternal,
            isoSigmaF,
            summary: result.summary,
            cycle: result.cycle ? {
                rootFatigue: result.cycle.rootFatigue,
                rimFatigue: result.cycle.rimFatigue,
                holeFatigue: result.cycle.holeFatigue,
                rimAltRatio: result.cycle.rimAltRatio,
                holeAltRatio: result.cycle.holeAltRatio,
                rimRiskLevel: result.cycle.rimRiskLevel,
                rimRiskLabel: result.cycle.rimRiskLabel,
                lefm: result.cycle.lefm
            } : null,
            bcMode: result.bcMode,
            holeFunction: result.holeFunction,
            holesCount: mesh.holes ? mesh.holes.length : 0,
            nElems: result.nElems,
            nNodes: result.nNodes,
            meshQuality: result.meshQuality || null,
            contourDataUrl: (feaCanvasEl && feaCanvasEl.toDataURL) ? feaCanvasEl.toDataURL('image/png') : ''
        };
    }

    if (feaRunBtn) feaRunBtn.addEventListener('click', runFeaForSelectedGear);
    if (feaGearSelectEl) feaGearSelectEl.addEventListener('change', autoSelectFeaBcForGear);
    if (feaFieldSelectEl) feaFieldSelectEl.addEventListener('change', renderFeaViewOnly);
    if (feaViewModeEl) feaViewModeEl.addEventListener('change', renderFeaViewOnly);
    if (feaPhaseSliderEl) feaPhaseSliderEl.addEventListener('input', renderFeaViewOnly);
    if (feaShowMeshEl) feaShowMeshEl.addEventListener('change', renderFeaViewOnly);
    if (feaDeformScaleEl) feaDeformScaleEl.addEventListener('input', renderFeaViewOnly);

    // FEA Canvas Interactive Pan / Zoom / Box-Zoom / Export PNG / Hover Probe
    if (feaBoxZoomBtn) feaBoxZoomBtn.addEventListener('click', () => {
        feaViewState.boxZoomActive = !feaViewState.boxZoomActive;
        feaBoxZoomBtn.classList.toggle('primary-btn', feaViewState.boxZoomActive);
        if (feaCanvasEl) feaCanvasEl.style.cursor = feaViewState.boxZoomActive ? 'crosshair' : 'grab';
    });
    if (feaExportPngBtn) feaExportPngBtn.addEventListener('click', () => {
        if (!feaCanvasEl || !lastFeaState || typeof FeaSolver === 'undefined') return;
        const exportScale = 4;
        const off = document.createElement('canvas');
        off.width = Math.round(feaCanvasEl.width * exportScale);
        off.height = Math.round(feaCanvasEl.height * exportScale);
        const isUS = (typeof Units !== 'undefined' && Units.isUS) ? Units.isUS() : false;
        FeaSolver.renderFeaContourCanvas(off, lastFeaState.mesh, lastFeaState.result, {
            viewMode: feaViewModeEl ? feaViewModeEl.value : 'primary',
            phaseIdx: feaPhaseSliderEl ? parseInt(feaPhaseSliderEl.value, 10) : 0,
            field: feaFieldSelectEl ? feaFieldSelectEl.value : 'vonMises',
            showMesh: feaShowMeshEl ? feaShowMeshEl.checked : true,
            deformScale: feaDeformScaleEl ? parseFloat(feaDeformScaleEl.value) : 1,
            zoom: feaViewState.zoom,
            panX: feaViewState.panX,
            panY: feaViewState.panY,
            dpr: exportScale,
            isUS
        });
        const link = document.createElement('a');
        const proj = (document.getElementById('project-name')?.value || 'gear').replace(/[^\w\-]+/g, '_');
        link.download = `${proj}_gear${lastFeaState.gearIdx}_2D_FEA_4x.png`;
        link.href = off.toDataURL('image/png');
        link.click();
    });

    if (feaCanvasEl) {
        const getCanvasPos = (ev) => {
            const rect = feaCanvasEl.getBoundingClientRect();
            return {
                x: (ev.clientX - rect.left) * (feaCanvasEl.width / Math.max(1, rect.width)),
                y: (ev.clientY - rect.top) * (feaCanvasEl.height / Math.max(1, rect.height))
            };
        };

        feaCanvasEl.addEventListener('wheel', (ev) => {
            if (!lastFeaState || !feaViewState.lastXform) return;
            ev.preventDefault();
            const pos = getCanvasPos(ev);
            const xf = feaViewState.lastXform;
            const factor = ev.deltaY < 0 ? 1.18 : (1 / 1.18);
            const newZoom = Math.max(0.25, Math.min(40, feaViewState.zoom * factor));
            const actualFactor = newZoom / feaViewState.zoom;
            const originX = xf.padL + xf.drawW * 0.5;
            const originY = xf.padT + xf.drawH * 0.5;
            feaViewState.panX = (pos.x - originX) - actualFactor * ((pos.x - originX) - feaViewState.panX);
            feaViewState.panY = (pos.y - originY) - actualFactor * ((pos.y - originY) - feaViewState.panY);
            feaViewState.zoom = newZoom;
            renderFeaViewOnly();
        }, { passive: false });

        feaCanvasEl.addEventListener('mousedown', (ev) => {
            if (!lastFeaState) return;
            const pos = getCanvasPos(ev);
            feaViewState.dragging = true;
            feaViewState.dragStartX = pos.x;
            feaViewState.dragStartY = pos.y;
            feaViewState.panStartX = feaViewState.panX;
            feaViewState.panStartY = feaViewState.panY;
            if (!feaViewState.boxZoomActive) feaCanvasEl.style.cursor = 'grabbing';
        });

        window.addEventListener('mousemove', (ev) => {
            if (!lastFeaState || !feaViewState.lastXform) return;
            const pos = getCanvasPos(ev);
            if (feaViewState.dragging) {
                if (feaViewState.boxZoomActive) {
                    const x0 = Math.min(feaViewState.dragStartX, pos.x);
                    const y0 = Math.min(feaViewState.dragStartY, pos.y);
                    feaViewState.boxRect = {
                        x: x0, y: y0,
                        w: Math.abs(pos.x - feaViewState.dragStartX),
                        h: Math.abs(pos.y - feaViewState.dragStartY)
                    };
                } else {
                    feaViewState.panX = feaViewState.panStartX + (pos.x - feaViewState.dragStartX);
                    feaViewState.panY = feaViewState.panStartY + (pos.y - feaViewState.dragStartY);
                }
                renderFeaViewOnly();
                return;
            }
            // Hover stress probe when pointer is inside the canvas
            const rect = feaCanvasEl.getBoundingClientRect();
            if (feaHoverProbeEl && ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
                const xf = feaViewState.lastXform;
                const wx = xf.cx + (pos.x - (xf.padL + xf.drawW * 0.5) - xf.panX) / xf.scale;
                const wy = xf.cy - (pos.y - (xf.padT + xf.drawH * 0.5) - xf.panY) / xf.scale;
                const coords = lastFeaState.mesh.coords;
                let bestN = -1, bestD2 = Infinity;
                const maxSearchR = 1.5 * lastFeaState.mesh.geomMeta.mn;
                for (let i = 0; i < lastFeaState.mesh.nNodes; i++) {
                    const dx = coords[2 * i] - wx, dy = coords[2 * i + 1] - wy;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < bestD2) { bestD2 = d2; bestN = i; }
                }
                if (bestN >= 0 && Math.sqrt(bestD2) <= maxSearchR) {
                    const fKey = xf.fieldKey;
                    const res = lastFeaState.result;
                    const arr = fKey === 'sigma1' ? res.sigma1 : (fKey === 'sigma3' ? res.sigma3 : (fKey === 'dispMagUm' ? res.dispMagUm : res.vonMises));
                    const valDisp = arr[bestN] * xf.valScale;
                    const isUS = (typeof Units !== 'undefined' && Units.isUS) ? Units.isUS() : false;
                    const unitLbl = fKey === 'dispMagUm' ? (isUS ? 'mil' : '\u00b5m') : (isUS ? 'ksi' : 'MPa');
                    const rNode = Math.hypot(coords[2 * bestN], coords[2 * bestN + 1]);
                    const dStr = (typeof Units !== 'undefined') ? Units.format(2 * rNode, 'length', 2) : `${(2 * rNode).toFixed(2)} mm`;
                    feaHoverProbeEl.textContent = `Node #${bestN} (d=${dStr}): ${valDisp.toFixed(1)} ${unitLbl}`;
                }
            }
        });

        window.addEventListener('mouseup', () => {
            if (!feaViewState.dragging) return;
            feaViewState.dragging = false;
            if (feaViewState.boxZoomActive && feaViewState.boxRect && feaViewState.boxRect.w > 10 && feaViewState.boxRect.h > 10 && feaViewState.lastXform) {
                const br = feaViewState.boxRect;
                const xf = feaViewState.lastXform;
                const boxCx = br.x + 0.5 * br.w;
                const boxCy = br.y + 0.5 * br.h;
                const originX = xf.padL + xf.drawW * 0.5;
                const originY = xf.padT + xf.drawH * 0.5;
                const zoomMult = Math.min(xf.drawW / br.w, xf.drawH / br.h);
                const newZoom = Math.min(40, feaViewState.zoom * zoomMult);
                const actualMult = newZoom / feaViewState.zoom;
                // Center the box midpoint onto (originX, originY)
                feaViewState.panX = -actualMult * ((boxCx - originX) - feaViewState.panX);
                feaViewState.panY = -actualMult * ((boxCy - originY) - feaViewState.panY);
                feaViewState.zoom = newZoom;
                feaViewState.boxRect = null;
                feaViewState.boxZoomActive = false;
                if (feaBoxZoomBtn) feaBoxZoomBtn.classList.remove('primary-btn');
                feaCanvasEl.style.cursor = 'grab';
                renderFeaViewOnly();
            } else {
                feaViewState.boxRect = null;
                feaCanvasEl.style.cursor = feaViewState.boxZoomActive ? 'crosshair' : 'grab';
                renderFeaViewOnly();
            }
        });

        feaCanvasEl.addEventListener('dblclick', resetFeaViewport);
        window.addEventListener('resize', () => {
            if (lastFeaState && document.getElementById('fea')?.classList.contains('active')) {
                renderFeaViewOnly();
            }
        });
    }
    document.getElementById('mod-use-fea-compliance')?.addEventListener('change', () => {
        if (typeof runModificationsForSelectedMesh === 'function') runModificationsForSelectedMesh();
    });
    document.querySelector('.tab-btn[data-tab="fea"]')?.addEventListener('click', populateFeaGearSelect);

    // Refresh tabs when unit system changes
    if (typeof Units !== 'undefined' && typeof Units.onChange === 'function') {
        Units.onChange(() => {
            window.mfgNeedsRefresh = true;
            window.modNeedsRefresh = true;
            window.inspNeedsRefresh = true;
            if (lastFeaState) {
                renderFeaSummaryCards(lastFeaState);
                renderFeaViewOnly();
            }
            for (let gi = 1; gi <= 4; gi++) updateMaterialStressLimits(gi);
            if (typeof calculateBacklashTab === 'function') calculateBacklashTab();
            if (document.getElementById('manufacturing')?.classList.contains('active')) {
                requestAnimationFrame(() => renderManufacturingTab());
            }
            if (document.getElementById('inspection')?.classList.contains('active')) {
                requestAnimationFrame(() => {
                    renderInspectionTab();
                    if (inspHasRunTE) renderInspectionTEResultsForSelected();
                });
            }
            if (document.getElementById('modifications')?.classList.contains('active')) {
                requestAnimationFrame(() => {
                    if (window.meshAnalysisCache && Object.keys(window.meshAnalysisCache).length > 0) {
                        runModificationsForSelectedMesh();
                    }
                });
            }
        });
    }

});
