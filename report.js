/**
 * Generates and displays the PDF-friendly Gear Design Calculation Report.
 * @param {string|null} currentPower 
 */
function generateReport(currentPower) {
    const projNameInput = document.getElementById('project-name').value.trim();
    const reportTitle = projNameInput ? `Report - ${projNameInput}` : 'Gear Design Calculation Report';

    const reportContent = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <title>${reportTitle}</title>
            <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Outfit', sans-serif; padding: 40px; background-color: #f8f9fa; color: #212529; }
                .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); max-width: 650px; margin: auto; }
                .header-row { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0056b3; padding-bottom: 15px; margin-bottom: 20px;}
                h1 { color: #0056b3; margin: 0; border-bottom: none; padding-bottom: 0; font-size: 1.8rem; }
                h2 { margin-top: 35px; color: #495057; font-size: 1.3rem; border-bottom: 1px solid #dee2e6; padding-bottom: 5px; }
                .data-row { display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px dashed #dee2e6; }
                .data-label { font-weight: 500; color: #6c757d; }
                .data-val { color: #0056b3; font-weight: 600; font-size: 1.1rem; }
                .error { color: #dc3545; }
                
                .btn { background-color: #0056b3; color: white; border: none; padding: 10px 20px; border-radius: 8px; font-family: 'Outfit', sans-serif; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: 0.2s; }
                .btn:hover { background-color: #004494; transform: translateY(-1px); }

                @media print {
                    .no-print { display: none !important; }
                    body { background-color: white; padding: 0; }
                    .card { box-shadow: none; padding: 0; max-width: 100%; border: none; }
                    .header-row { border-bottom: 2px solid black; }
                    h1 { color: black; }
                    .data-val { color: black; }
                }
            </style>
        </head>
        <body>
            <div class="card">
                <div class="header-row">
                    <h1>${reportTitle}</h1>
                    <button class="btn no-print" onclick="window.print()">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                        Save as PDF
                    </button>
                </div>
                
                <h2>1. Basic Data Results</h2>
                <div class="data-row">
                    <span class="data-label">Configuration:</span>
                    <span class="data-val">${document.getElementById('gear-config')?.options[document.getElementById('gear-config').selectedIndex]?.text || '-'}</span>
                </div>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            let cdHTML = '';
            if (config === 'pair' || config === 'planetary') {
                cdHTML += `<div class="data-row"><span class="data-label">Working Center Distance (a<sub>w</sub>):</span><span class="data-val">${document.getElementById('aw1').value || '-'} mm</span></div>`;
            } else if (config === '3-train') {
                cdHTML += `<div class="data-row"><span class="data-label">Working Center Distance, Gear 1-2 (a<sub>w,12</sub>):</span><span class="data-val">${document.getElementById('aw1').value || '-'} mm</span></div>`;
                cdHTML += `<div class="data-row"><span class="data-label">Working Center Distance, Gear 2-3 (a<sub>w,23</sub>):</span><span class="data-val">${document.getElementById('aw2').value || '-'} mm</span></div>`;
            } else if (config === '4-train') {
                cdHTML += `<div class="data-row"><span class="data-label">Working Center Distance, Gear 1-2 (a<sub>w,12</sub>):</span><span class="data-val">${document.getElementById('aw1').value || '-'} mm</span></div>`;
                cdHTML += `<div class="data-row"><span class="data-label">Working Center Distance, Gear 2-3 (a<sub>w,23</sub>):</span><span class="data-val">${document.getElementById('aw2').value || '-'} mm</span></div>`;
                cdHTML += `<div class="data-row"><span class="data-label">Working Center Distance, Gear 3-4 (a<sub>w,34</sub>):</span><span class="data-val">${document.getElementById('aw3').value || '-'} mm</span></div>`;
            }
            return cdHTML;
        })()}
                <div class="data-row">
                    <span class="data-label">Gear 1 Hand of Helix:</span>
                    <span class="data-val">${document.getElementById('gear1-helix-hand-out') ? document.getElementById('gear1-helix-hand-out').textContent : '-'}</span>
                </div>

                <h2>2. Gear Properties</h2>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;

            let propsHTML = '';
            for (let i = 1; i <= gearsCount; i++) {
                const title = (config === 'planetary' && i === 3) ? 'Gear 3 (Ring)' : `Gear ${i}`;
                const z = document.getElementById('z' + i).value || '-';
                const b = document.getElementById('b' + i).value || '-';

                let x = '-';
                if (i === 1) {
                    x = document.getElementById('x1').value || '-';
                } else {
                    const xOut = document.getElementById('x' + i + '-out');
                    x = (xOut && xOut.textContent !== '--') ? xOut.textContent : '-';
                }

                let d = '-';
                const dOut = document.getElementById('d' + i + '-out');
                if (dOut && dOut.textContent !== '--') d = dOut.textContent;

                propsHTML += `
                            <div style="margin-bottom: 15px; padding-bottom: 10px; border-bottom: 1px dotted #ccc;">
                                <h4 style="margin: 0 0 5px 0; color: #0056b3;">${title}</h4>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Teeth (z<sub>${i}</sub>):</span> <span class="data-val">${z}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Reference Diameter (d<sub>${i}</sub>):</span> <span class="data-val">${d}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Base Diameter (d<sub>b${i}</sub>):</span> <span class="data-val">${(() => {
                        const dbOut = document.getElementById('db' + i + '-out');
                        return (dbOut && dbOut.textContent !== '--') ? dbOut.textContent : '-';
                    })()}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Facewidth (b<sub>${i}</sub>):</span> <span class="data-val">${b} mm</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Profile Shift (x<sub>${i}</sub>):</span> <span class="data-val">${x}</span></div>
                            </div>
                        `;
            }
            return propsHTML;
        })()}

                <h2>3. Profile Parameters</h2>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            const mn = parseFloat(document.getElementById('module')?.value) || 0;
            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;

            let profHTML = '';
            for (let i = 1; i <= gearsCount; i++) {
                const title = (config === 'planetary' && i === 3) ? 'Gear 3 (Ring)' : `Gear ${i}`;

                const toolSelect = document.getElementById('tool-type-' + i);
                const refSelect = document.getElementById('reference-profile-' + i);

                const tool = (toolSelect && toolSelect.selectedIndex >= 0) ? toolSelect.options[toolSelect.selectedIndex].text : '-';
                const ref = (refSelect && refSelect.selectedIndex >= 0) ? refSelect.options[refSelect.selectedIndex].text : 'Manual Input';

                const addC = document.getElementById('addendum-coeff-' + i)?.value || '-';
                const dedC = document.getElementById('dedendum-coeff-' + i)?.value || '-';
                const rtC = document.getElementById('root-radius-coeff-' + i)?.value || '-';
                const tipAVal = parseFloat(document.getElementById('tip-alteration-' + i)?.value);
                const tipAMm = !isNaN(tipAVal) ? tipAVal.toFixed(3) + ' mm' : '-';
                const tipK = document.getElementById('tip-alteration-coeff-' + i)?.textContent || (!isNaN(tipAVal) && mn > 0 ? (tipAVal / mn).toFixed(4) : '-');
                const cutterTeeth = document.getElementById('cutter-teeth-' + i)?.value || '-';

                profHTML += `
                            <div style="margin-bottom: 15px; padding-bottom: 10px; border-bottom: 1px dotted #ccc;">
                                <h4 style="margin: 0 0 5px 0; color: #0056b3;">${title}</h4>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Manufacturing Process:</span> <span class="data-val">${tool}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Cutter Teeth:</span> <span class="data-val">${cutterTeeth}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Ref Profile:</span> <span class="data-val">${ref}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Addendum Coeff:</span> <span class="data-val">${addC}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Dedendum Coeff:</span> <span class="data-val">${dedC}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Root Radius Coeff.:</span> <span class="data-val">${rtC}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Tip Alteration (k&middot;m<sub>n</sub>):</span> <span class="data-val">${tipAMm}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Tip Alteration Coefficient (k):</span> <span class="data-val">${tipK}</span></div>
                            </div>
                        `;
            }
            return profHTML;
        })()}


                <h2>4. Rating Data Results</h2>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;
            let matHTML = '';
            for (let i = 1; i <= gearsCount; i++) {
                const title = (config === 'planetary' && i === 3) ? 'Gear 3 (Ring)' : `Gear ${i}`;
                const matSelect = document.getElementById('mat' + i);
                const qualSelect = document.getElementById('mat-qual-' + i);
                const hardInput = document.getElementById('mat-hard-' + i);
                const hardLabel = document.getElementById('mat-hard-label-' + i);
                const sigHOut = document.getElementById('sigma-H-lim-' + i + '-out');
                const sigFOut = document.getElementById('sigma-F-lim-' + i + '-out');

                const mat = (matSelect && matSelect.selectedIndex >= 0) ? matSelect.options[matSelect.selectedIndex].text : '-';
                const qual = (qualSelect && qualSelect.selectedIndex >= 0) ? qualSelect.options[qualSelect.selectedIndex].text : '-';
                const hard = (hardInput && hardInput.value !== '') ? hardInput.value : '-';
                const unit = hardLabel ? (hardLabel.textContent.includes('HBW') ? 'HBW' : 'HV') : '';
                const sigH = sigHOut ? sigHOut.textContent : '--';
                const sigF = sigFOut ? sigFOut.textContent : '--';

                const chdInput = document.getElementById('chd-' + i);
                const chdVal = (chdInput && chdInput.value !== '') ? `${chdInput.value} mm` : 'Auto (0.2 × mn)';

                const coreHardInput = document.getElementById('core-hard-' + i);
                const coreHardVal = (coreHardInput && coreHardInput.value !== '') ? `${coreHardInput.value} HV` : '350 HV (Default)';

                matHTML += `<div style="margin-bottom: 8px;">
                    <div class="data-row" style="padding: 2px 0; border: none; font-weight: 600;"><span class="data-label">${title}:</span><span class="data-val">${mat}</span></div>
                    <div class="data-row" style="padding: 2px 0; border: none; padding-left: 15px;"><span class="data-label">Quality:</span><span class="data-val">${qual}</span></div>
                    <div class="data-row" style="padding: 2px 0; border: none; padding-left: 15px;"><span class="data-label">Surface Hardness:</span><span class="data-val">${hard} ${unit}</span></div>
                    <div class="data-row" style="padding: 2px 0; border: none; padding-left: 15px;"><span class="data-label">Core Hardness:</span><span class="data-val">${coreHardVal}</span></div>
                    <div class="data-row" style="padding: 2px 0; border: none; padding-left: 15px;"><span class="data-label">Case Depth (CHD<sub>550HV</sub>):</span><span class="data-val">${chdVal}</span></div>
                    <div class="data-row" style="padding: 2px 0; border: none; padding-left: 15px;"><span class="data-label">&sigma;<sub>H lim</sub>:</span><span class="data-val">${sigH}</span></div>
                    <div class="data-row" style="padding: 2px 0; border: none; padding-left: 15px;"><span class="data-label">&sigma;<sub>F lim</sub>:</span><span class="data-val">${sigF}</span></div>
                </div>`;
            }
            return matHTML;
        })()}
                <div class="data-row" style="margin-top: 10px; margin-bottom: 6px; border-top: 1px dotted #ccc; padding-top: 8px;">
                    <span class="data-label" style="font-weight: 600;">Operating Parameters:</span>
                </div>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;
            const refGearVal = (document.querySelector('input[name="reference-gear"]:checked') || {}).value || '1';
            let opHTML = '<table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 0.95rem;">';
            opHTML += '<thead><tr style="border-bottom: 1px solid #ccc; text-align: left;"><th style="padding: 4px;">Gear</th><th style="padding: 4px;">Speed (RPM)</th><th style="padding: 4px;">Torque (Nm)</th><th style="padding: 4px;">Power (kW)</th><th style="padding: 4px;">Role</th></tr></thead><tbody>';
            for (let i = 1; i <= gearsCount; i++) {
                const isRef = String(i) === String(refGearVal);
                let title = `Gear ${i}`;
                let role = isRef ? 'Reference' : 'Output';
                if (config === 'planetary') {
                    if (i === 1) {
                        title = 'Gear 1 (Sun)';
                        role = isRef ? 'Reference (Input)' : 'Input';
                    } else if (i === 2) {
                        title = 'Carrier';
                        role = isRef ? 'Reference (Output)' : 'Output';
                    } else if (i === 3) {
                        title = 'Gear 3 (Ring)';
                        role = 'Fixed (Reaction)';
                    }
                }
                const speedVal = document.getElementById('speed-' + i)?.value || '-';
                const torqueVal = document.getElementById('torque-' + i)?.value || '-';
                const powerVal = document.getElementById('power-' + i)?.value || '-';
                opHTML += `<tr style="border-bottom: 1px dotted #eee;"><td style="padding: 4px; font-weight: 500;">${title}</td><td style="padding: 4px;">${speedVal}</td><td style="padding: 4px;">${torqueVal}</td><td style="padding: 4px;">${powerVal}</td><td style="padding: 4px; color: ${isRef ? '#0056b3' : (config === 'planetary' && i === 3 ? '#6c757d' : '#28a745')}; font-weight: ${isRef ? '600' : 'normal'};">${role}</td></tr>`;
            }
            opHTML += '</tbody></table>';
            return opHTML;
        })()}
                <div class="data-row" style="margin-top: 6px; border-top: 1px dotted #ccc;">
                    <span class="data-label">Transmitted Power:</span>
                    <span class="data-val ${!currentPower ? 'error' : ''}">${currentPower || 'Calculation Failed / Missing Data'}</span>
                </div>
                <div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Target Design Life:</span><span class="data-val">${document.getElementById('target-life-hours')?.value || '20000'} Hours</span></div>
                <div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Application Factor (K<sub>A</sub>):</span><span class="data-val">${document.getElementById('ka-factor')?.value || '1.25'}</span></div>
                <div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Mesh Load Factor (K<sub>&gamma;</sub>):</span><span class="data-val" style="${parseFloat(document.getElementById('k-gamma-factor')?.value||1)>1?'color:#e3b341;font-weight:600;':''}">${document.getElementById('k-gamma-factor')?.value || '1.0'}</span></div>
                <div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Reversed Bending Checkbox:</span><span class="data-val">${document.getElementById('reversed-bending-check')?.checked ? 'Yes (Y<sub>M</sub> = 0.7 applied)' : 'No (Idlers/Planets auto-derated)'}</span></div>
                <div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Lubricant:</span><span class="data-val">${document.getElementById('lube-type')?.options[document.getElementById('lube-type').selectedIndex]?.text || '-'}, ISO VG ${document.getElementById('viscosity-grade')?.value || '220'} @ ${document.getElementById('oil-temp')?.value || '70'}&deg;C (${document.getElementById('lube-method')?.options[document.getElementById('lube-method').selectedIndex]?.text || '-'})</span></div>

                <h2>4. ISO 6336 Rating Results &amp; Safety Factors</h2>
                ${(() => {
            if (!window.isoRatingResults || window.isoRatingResults.length === 0) {
                return '<div style="color: #6c757d; font-style: italic;">No rating results calculated.</div>';
            }
            let rateHTML = '<table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 0.88rem;">';
            rateHTML += '<thead><tr style="border-bottom: 2px solid #0056b3; text-align: left;"><th style="padding: 6px;">Mesh</th><th style="padding: 6px;">S<sub>H1</sub> / S<sub>H2</sub></th><th style="padding: 6px;">S<sub>F1</sub> / S<sub>F2</sub></th><th style="padding: 6px;">S<sub>FF1</sub> / S<sub>FF2</sub></th><th style="padding: 6px;">Pitting Life</th><th style="padding: 6px;">Bending Life</th></tr></thead><tbody>';
            window.isoRatingResults.forEach(r => {
                const shText = `${r.SH1.toFixed(2)} / ${r.SH2.toFixed(2)}`;
                const sfText = `${r.SF1.toFixed(2)} / ${r.SF2.toFixed(2)}`;
                const sffText = (r.SFF1 !== undefined && r.SFF2 !== undefined) ? `${r.SFF1.toFixed(2)} / ${r.SFF2.toFixed(2)}` : (r.SFF !== undefined ? r.SFF.toFixed(2) : '-');
                const sffPass = (r.SFF1 >= 1.2 && r.SFF2 >= 1.2);
                const pitLife = (r.lifePitting1 && r.lifePitting2) ? `${r.lifePitting1} / ${r.lifePitting2}` : '-';
                const bendLife = (r.lifeBending1 && r.lifeBending2) ? `${r.lifeBending1} / ${r.lifeBending2}` : '-';
                rateHTML += `<tr style="border-bottom: 1px dotted #ccc;"><td style="padding: 6px; font-weight: 600;">${r.meshTitle}</td><td style="padding: 6px; color: ${r.SH1 < 1.0 || r.SH2 < 1.0 ? '#dc3545' : '#28a745'}; font-weight: 600;">${shText}</td><td style="padding: 6px; color: ${r.SF1 < 1.4 || r.SF2 < 1.4 ? '#dc3545' : '#28a745'}; font-weight: 600;">${sfText}</td><td style="padding: 6px; color: ${sffPass ? '#28a745' : '#dc3545'}; font-weight: 600;">${sffText}</td><td style="padding: 6px; font-size: 0.82rem;">${pitLife}</td><td style="padding: 6px; font-size: 0.82rem;">${bendLife}</td></tr>`;
            });
            rateHTML += '</tbody></table>';
            return rateHTML;
        })()}

                <h2>5. Tolerances Data</h2>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            let tolHTML = '';

            // Center Distance Tolerances
            let meshTolsHTML = '<div style="margin-bottom: 20px;">';
            meshTolsHTML += '<div style="font-weight: bold; margin-bottom: 5px; border-bottom: 1px solid #ccc;">Center Distance Tolerances</div>';

            const meshes = [
                { id: 1, title: config === 'planetary' ? 'Sun-Planet Mesh (1-2)' : 'Mesh 1-2' },
                { id: 2, title: config === 'planetary' ? 'Planet-Ring Mesh (2-3)' : 'Mesh 2-3' },
                { id: 3, title: 'Mesh 3-4' }
            ];

            let hasMeshTol = false;
            meshes.forEach(m => {
                const group = document.getElementById('aw-tol-group-' + m.id);
                if (group && !group.classList.contains('hidden')) {
                    const tol = document.getElementById('aw-tol-' + m.id).value || '-';
                    meshTolsHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">${m.title}:</span><span class="data-val">&plusmn; ${tol} mm</span></div>`;
                    hasMeshTol = true;
                }
            });
            meshTolsHTML += '</div>';
            if (hasMeshTol) tolHTML += meshTolsHTML;

            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;

            for (let i = 1; i <= gearsCount; i++) {
                const title = (config === 'planetary' && i === 3) ? 'Gear 3 (Ring)' : `Gear ${i}`;
                const tolInput = document.getElementById('quality-grade-' + i);
                const val = tolInput ? tolInput.value || '-' : '-';

                const fpTOut = document.getElementById('fpt-' + i + '-out');
                const fpTVal = (fpTOut && fpTOut.textContent !== '--') ? fpTOut.textContent + ' &mu;m' : '-';

                const FpTOut = document.getElementById('Fpt-' + i + '-out');
                const FpTVal = (FpTOut && FpTOut.textContent !== '--') ? FpTOut.textContent + ' &mu;m' : '-';

                const FrTOut = document.getElementById('Frt-' + i + '-out');
                const FrTVal = (FrTOut && FrTOut.textContent !== '--') ? FrTOut.textContent + ' &mu;m' : '-';

                const ffalphaOut = document.getElementById('ffalpha-' + i + '-out');
                const ffalphaVal = (ffalphaOut && ffalphaOut.textContent !== '--') ? ffalphaOut.textContent + ' &mu;m' : '-';

                const FalphaOut = document.getElementById('Falpha-' + i + '-out');
                const FalphaVal = (FalphaOut && FalphaOut.textContent !== '--') ? FalphaOut.textContent + ' &mu;m' : '-';

                const fHbetaOut = document.getElementById('fHbeta-' + i + '-out');
                const fHbetaVal = (fHbetaOut && fHbetaOut.textContent !== '--') ? '&plusmn; ' + fHbetaOut.textContent + ' &mu;m' : '-';

                const ffbetaOut = document.getElementById('ffbeta-' + i + '-out');
                const ffbetaVal = (ffbetaOut && ffbetaOut.textContent !== '--') ? ffbetaOut.textContent + ' &mu;m' : '-';

                const FbetaOut = document.getElementById('Fbeta-' + i + '-out');
                const FbetaVal = (FbetaOut && FbetaOut.textContent !== '--') ? FbetaOut.textContent + ' &mu;m' : '-';

                const fHalphaOut = document.getElementById('fHalpha-' + i + '-out');
                const fHalphaVal = (fHalphaOut && fHalphaOut.textContent !== '--') ? '&plusmn; ' + fHalphaOut.textContent + ' &mu;m' : '-';

                const daTolInput = document.getElementById('da-tol-' + i);
                const daTolVal = daTolInput ? daTolInput.value || '-' : '-';

                const bTolInput = document.getElementById('b-tol-' + i);
                const bTolVal = bTolInput ? bTolInput.value || '0' : '0';
                const bMinOut = document.getElementById('b-min-' + i + '-out');
                const bMaxOut = document.getElementById('b-max-' + i + '-out');
                const bMinVal = (bMinOut && bMinOut.textContent !== '--') ? bMinOut.textContent : '-';
                const bMaxVal = (bMaxOut && bMaxOut.textContent !== '--') ? bMaxOut.textContent : '-';

                const snTolUpperInput = document.getElementById('sn-tol-upper-' + i);
                const snTolLowerInput = document.getElementById('sn-tol-lower-' + i);
                const snTolUpperVal = snTolUpperInput ? snTolUpperInput.value || '-' : '-';
                const snTolLowerVal = snTolLowerInput ? snTolLowerInput.value || '-' : '-';

                const xeMaxOut = document.getElementById('xe-max-' + i + '-out');
                const xeMaxVal = (xeMaxOut && xeMaxOut.textContent !== '--') ? xeMaxOut.textContent : '-';
                const xeMinOut = document.getElementById('xe-min-' + i + '-out');
                const xeMinVal = (xeMinOut && xeMinOut.textContent !== '--') ? xeMinOut.textContent : '-';

                const dfAllowanceInput = document.getElementById('df-allowance-' + i);
                const dfAllowanceVal = dfAllowanceInput ? dfAllowanceInput.value || '0' : '0';

                tolHTML += `<div style="margin-bottom: 20px; padding-bottom: 5px; border-bottom: 2px solid #eee;">`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">${title} Tolerance Class (ISO 1328-1:2013):</span><span class="data-val">${val}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Tip Diameter Tol. (&plusmn;):</span><span class="data-val">${daTolVal} mm</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Facewidth Tol. (&plusmn;):</span><span class="data-val">${bTolVal} mm (${bMinVal} / ${bMaxVal})</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Tooth Thickness Reduction (min/max):</span><span class="data-val">${snTolLowerVal} / ${snTolUpperVal} mm</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Generating Profile Shift (x<sub>E</sub>, min/max):</span><span class="data-val">${xeMinVal} / ${xeMaxVal}</span></div>`;

                const stMaxOut = document.getElementById('st-max-' + i + '-out');
                const stMaxVal = (stMaxOut && stMaxOut.textContent !== '--') ? stMaxOut.textContent : '-';
                const stMinOut = document.getElementById('st-min-' + i + '-out');
                const stMinVal = (stMinOut && stMinOut.textContent !== '--') ? stMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Trans. Tooth Thickness (s<sub>t</sub>, min/max):</span><span class="data-val">${stMinVal} / ${stMaxVal} mm</span></div>`;

                const snCalcMaxOut = document.getElementById('sn-max-' + i + '-out');
                const snCalcMaxVal = (snCalcMaxOut && snCalcMaxOut.textContent !== '--') ? snCalcMaxOut.textContent : '-';
                const snCalcMinOut = document.getElementById('sn-min-' + i + '-out');
                const snCalcMinVal = (snCalcMinOut && snCalcMinOut.textContent !== '--') ? snCalcMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Normal Tooth Thickness (s<sub>n</sub>, min/max):</span><span class="data-val">${snCalcMinVal} / ${snCalcMaxVal} mm</span></div>`;

                const dmOut = document.getElementById('dm-' + i + '-out');
                const dmDisplayVal = (dmOut && dmOut.textContent !== '--') ? dmOut.textContent + ' mm' : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Measuring Ball Diameter (d<sub>M</sub>):</span><span class="data-val">${dmDisplayVal}</span></div>`;

                const mdMaxOut = document.getElementById('md-max-' + i + '-out');
                const mdMaxVal = (mdMaxOut && mdMaxOut.textContent !== '--') ? mdMaxOut.textContent : '-';
                const mdMinOut = document.getElementById('md-min-' + i + '-out');
                const mdMinVal = (mdMinOut && mdMinOut.textContent !== '--') ? mdMinOut.textContent : '-';
                const mdLabel = document.getElementById('md-' + i + '-label');
                const mdLabelText = mdLabel ? mdLabel.innerHTML : 'Dimension Over Balls (M<sub>dK</sub>)';

                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">${mdLabelText}, min/max:</span><span class="data-val">${mdMinVal} / ${mdMaxVal} mm</span></div>`;

                const kMinOut = document.getElementById('k-min-' + i + '-out');
                const kMaxOut = document.getElementById('k-max-' + i + '-out');
                const kRecVal = (kMinOut && kMinOut.textContent !== '--') ? `${kMinOut.textContent} / ${kMaxOut.textContent}` : '-';
                const wkMinOut = document.getElementById('wk-min-' + i + '-out');
                const wkMinVal = (wkMinOut && wkMinOut.textContent !== '--') ? wkMinOut.textContent : '-';
                const wkMaxOut = document.getElementById('wk-max-' + i + '-out');
                const wkMaxVal = (wkMaxOut && wkMaxOut.textContent !== '--') ? wkMaxOut.textContent : '-';

                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Recommended Span Range (k<sub>min</sub> / k<sub>max</sub>):</span><span class="data-val">${kRecVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Span Measurement (W<sub>k</sub>, min/max):</span><span class="data-val">${wkMinVal} / ${wkMaxVal} mm</span></div>`;
                const dmSpanLegend = document.getElementById('dm-span-' + i + '-val');
                const dmSpanVal = (dmSpanLegend && dmSpanLegend.textContent !== '--') ? dmSpanLegend.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Span Measurement Diameter (d<sub>M</sub>):</span><span class="data-val">${dmSpanVal}</span></div>`;

                const dvMaxOut = document.getElementById('dv-max-' + i + '-out');
                const dvMaxVal = (dvMaxOut && dvMaxOut.textContent !== '--') ? dvMaxOut.textContent + ' mm' : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">V-Circle at Max. Tooth Thickness:</span><span class="data-val">${dvMaxVal}</span></div>`;

                const hpstcOut = document.getElementById('hpstc-' + i + '-out');
                const hpstcLabelEl = document.getElementById('hpstc-' + i + '-label');
                const hpstcLabelText = hpstcLabelEl ? hpstcLabelEl.textContent : 'HPSTC';
                const hpstcVal = (hpstcOut && hpstcOut.textContent !== '--') ? hpstcOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">${hpstcLabelText} (min/mean/max):</span><span class="data-val" style="text-align: right;">${hpstcVal}</span></div>`;

                const lpstcOut = document.getElementById('lpstc-' + i + '-out');
                const lpstcLabelEl = document.getElementById('lpstc-' + i + '-label');
                const lpstcLabelText = lpstcLabelEl ? lpstcLabelEl.textContent : 'LPSTC';
                const lpstcVal = (lpstcOut && lpstcOut.textContent !== '--') ? lpstcOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">${lpstcLabelText} (min/mean/max):</span><span class="data-val" style="text-align: right;">${lpstcVal}</span></div>`;

                const epsAlphaOut = document.getElementById('eps-alpha-' + i + '-out');
                const epsAlphaVal = (epsAlphaOut && epsAlphaOut.textContent !== '--') ? epsAlphaOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Transverse Contact Ratio (&epsilon;<sub>&alpha;</sub>, min/max):</span><span class="data-val" style="text-align: right;">${epsAlphaVal}</span></div>`;

                const epsBetaOut = document.getElementById('eps-beta-' + i + '-out');
                const epsBetaVal = (epsBetaOut && epsBetaOut.textContent !== '--') ? epsBetaOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Overlap Ratio (&epsilon;<sub>&beta;</sub>, min/max):</span><span class="data-val" style="text-align: right;">${epsBetaVal}</span></div>`;

                const epsGammaOut = document.getElementById('eps-gamma-' + i + '-out');
                const epsGammaVal = (epsGammaOut && epsGammaOut.textContent !== '--') ? epsGammaOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Total Contact Ratio (&epsilon;<sub>&gamma;</sub>, min/max):</span><span class="data-val" style="text-align: right;">${epsGammaVal}</span></div>`;

                const awTightOut = document.getElementById('aw-tight-' + i + '-out');
                const awTightVal = (awTightOut && awTightOut.textContent !== '--') ? awTightOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Tight Mesh Center Distance:</span><span class="data-val" style="text-align: right;">${awTightVal}</span></div>`;

                const dnfTightOut = document.getElementById('dnf-tight-' + i + '-out');
                const dnfTightVal = (dnfTightOut && dnfTightOut.textContent !== '--') ? dnfTightOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Tight Mesh Active Root Dia.:</span><span class="data-val" style="text-align: right;">${dnfTightVal}</span></div>`;

                const reserveTightOut = document.getElementById('reserve-tight-' + i + '-out');
                const reserveTightVal = (reserveTightOut && reserveTightOut.textContent !== '--') ? reserveTightOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Tight Mesh Reserve:</span><span class="data-val" style="text-align: right;">${reserveTightVal}</span></div>`;

                const maxSlidingOut = document.getElementById('max-sliding-' + i + '-out');
                const maxSlidingVal = (maxSlidingOut && maxSlidingOut.textContent !== '--') ? maxSlidingOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Max Specific Sliding (|&zeta;|<sub>max</sub>, nominal):</span><span class="data-val" style="text-align: right;">${maxSlidingVal}</span></div>`;

                const dfMaxOut = document.getElementById('df-max-' + i + '-out');
                const dfMaxVal = (dfMaxOut && dfMaxOut.textContent !== '--') ? dfMaxOut.textContent : '-';
                const dfMinOut = document.getElementById('df-min-' + i + '-out');
                const dfMinVal = (dfMinOut && dfMinOut.textContent !== '--') ? dfMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Root Diameter (d<sub>f</sub>, min/max):</span><span class="data-val">${dfMinVal} / ${dfMaxVal} mm</span></div>`;

                const dnfOut = document.getElementById('dnf-' + i + '-out');
                let dnfVal = '-';
                if (dnfOut && dnfOut.textContent !== '--') {
                    dnfVal = dnfOut.innerHTML;
                }
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Active Root Dia. (d<sub>Nf</sub>):</span><span class="data-val" style="text-align: right;">${dnfVal}</span></div>`;

                const dffOut = document.getElementById('dff-' + i + '-out');
                const dffVal = (dffOut && dffOut.textContent !== '--') ? dffOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Root Form Dia. (d<sub>Ff</sub>):</span><span class="data-val" style="text-align: right;">${dffVal}</span></div>`;

                const reserveOut = document.getElementById('reserve-' + i + '-out');
                const reserveVal = (reserveOut && reserveOut.textContent !== '--') ? reserveOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Reserve:</span><span class="data-val" style="text-align: right;">${reserveVal}</span></div>`;

                const daMaxOut = document.getElementById('da-max-' + i + '-out');
                const daMaxVal = (daMaxOut && daMaxOut.textContent !== '--') ? daMaxOut.textContent : '-';
                const daMinOut = document.getElementById('da-min-' + i + '-out');
                const daMinVal = (daMinOut && daMinOut.textContent !== '--') ? daMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Tip Diameter (d<sub>a</sub>, min/max):</span><span class="data-val">${daMinVal} / ${daMaxVal} mm</span></div>`;

                const dmInput = document.getElementById('dm-' + i);
                const dmVal = dmInput ? dmInput.value || '-' : '-';
                const kSpannedInput = document.getElementById('k-spanned-' + i);
                const kSpannedVal = kSpannedInput ? kSpannedInput.value || '-' : '-';

                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Additional Root Diameter Allowance:</span><span class="data-val">${dfAllowanceVal} mm</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Measuring Ball Diameter (d<sub>M</sub>):</span><span class="data-val">${dmVal} mm</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Number of Teeth Spanned (k):</span><span class="data-val">${kSpannedVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Runout Tolerance (F<sub>rT</sub>):</span><span class="data-val">${FrTVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Single Pitch Tolerance (f<sub>pT</sub>):</span><span class="data-val">${fpTVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Cum. Pitch Tolerance (F<sub>pT</sub>):</span><span class="data-val">${FpTVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Profile Slope Tol. (f<sub>H&alpha;T</sub>):</span><span class="data-val">${fHalphaVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Profile Form Tol. (f<sub>f&alpha;T</sub>):</span><span class="data-val">${ffalphaVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Total Profile Tol. (F<sub>&alpha;T</sub>):</span><span class="data-val">${FalphaVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Helix Slope Tol. (f<sub>H&beta;T</sub>):</span><span class="data-val">${fHbetaVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Helix Form Tol. (f<sub>f&beta;T</sub>):</span><span class="data-val">${ffbetaVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Total Helix Tol. (F<sub>&beta;T</sub>):</span><span class="data-val">${FbetaVal}</span></div>`;
                tolHTML += `</div>`;
            }
            return tolHTML;
        })()}
            </div>
        ${(() => {
            if (!window.slidingConditionsCache || typeof buildSlidingPlotsHTML !== 'function') return '';
            const allCards = [];
            for (let i = 1; i <= 4; i++) {
                const col = document.getElementById('gear-col-' + i);
                if (!col || col.classList.contains('hidden')) continue;
                const entries = window.slidingConditionsCache[i] || [];
                entries.forEach(entry => {
                    const plotHTML = buildSlidingPlotsHTML(entry, { theme: 'light', width: 540 });
                    allCards.push(`
                        <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; break-inside: avoid; page-break-inside: avoid;">
                            <h3 style="margin: 0 0 8px 0; font-size: 13px; color: #0056b3; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">
                                ${entry.gearLabel} &mdash; Mesh ${entry.meshTag} (Mating with ${entry.mateLabel})
                            </h3>
                            ${plotHTML}
                        </div>
                    `);
                });
            }
            if (allCards.length === 0) return '';
            return `
                <h2 style="margin-top: 24px; border-bottom: 2px solid #0056b3; padding-bottom: 4px; color: #0056b3; font-size: 16px;">
                    Sliding Conditions (ISO 21771:2007 Section 5.6 &mdash; Nominal Geometry)
                </h2>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 14px; margin-top: 10px;">
                    ${allCards.join('')}
                </div>
            `;
        })()}
        ${(() => {
            if (!window.modificationsResults || typeof buildModificationsPlotsHTML !== 'function') return '';
            const modEntries = Object.values(window.modificationsResults).filter(r => r && r.success);
            if (modEntries.length === 0) return '';

            const sections = modEntries.map(res => {
                const s = res.summary;
                const fbA = res.feedback.approach;
                const fbR = res.feedback.recess;
                const mi = res.modelInfo;
                const sens = res.sensitivity;
                const ac = res.acoustics;
                const fl = res.faceLoad;
                const plotsHTML = buildModificationsPlotsHTML(res, { theme: 'light', width: 540 });
                const flRowHTML = fl ? `
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">Face Load Distribution (K<sub>H&beta;</sub> Unmod / Mod &amp; Contact Width)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0056b3;text-align:right;">
                                        ${fl.baseKHbeta.toFixed(2)} / ${fl.modKHbeta.toFixed(2)} (${fl.modContactPct.toFixed(0)}% contact) | Misalign: ${fl.misalignUm.toFixed(1)} &mu;m &mdash; ${fl.statusText}
                                    </td>
                                </tr>` : '';
                const nvhRowHTML = ac ? `
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">NVH Whine Change &amp; Physical Mesh Orders (1/2/3 f<sub>m</sub>)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:${(ac.nvhChangeDb || 0) <= 0 ? '#16a34a' : '#dc2626'};text-align:right;">
                                        ${(ac.nvhChangeDb || 0) > 0.05 ? '+' : ''}${(ac.nvhChangeDb || 0).toFixed(1)} dB(A) vs. Unmod. | f<sub>m</sub>=${ac.meshFreqHz.toFixed(1)} Hz (${(ac.harmonics?.[0]?.ampUm || 0).toFixed(2)} / ${(ac.harmonics?.[1]?.ampUm || 0).toFixed(2)} / ${(ac.harmonics?.[2]?.ampUm || 0).toFixed(2)} &mu;m)
                                    </td>
                                </tr>` : '';
                const sensRowHTML = sens ? `
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">Sensitivity Peak-to-Peak STE (Min / Mean / Max)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0f172a;text-align:right;">
                                        ${sens.stePPMin.toFixed(2)} &mu;m / ${sens.stePPMean.toFixed(2)} &mu;m / ${sens.stePPMax.toFixed(2)} &mu;m (Profile &Delta;C=&plusmn;${sens.deltaC1.toFixed(1)}/${sens.deltaC2.toFixed(1)}, Helix &Delta;C<sub>&beta;</sub>=&plusmn;${(sens.deltaH1||0).toFixed(1)}/${(sens.deltaH2||0).toFixed(1)} &mu;m)${sens.helixActive ? ` | K<sub>H&beta;</sub>: ${sens.khBetaMin.toFixed(2)}&ndash;${sens.khBetaMax.toFixed(2)}` : ''}
                                    </td>
                                </tr>` : '';
                return `
                    <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin-top:12px;break-inside:avoid;page-break-inside:avoid;">
                        <h3 style="margin:0 0 8px 0;font-size:14px;color:#0056b3;border-bottom:1px solid #e2e8f0;padding-bottom:6px;">
                            ${res.meshTitle} &mdash; ${mi.isHelical ? `Helical Multi-Slice (${mi.numSlices} slices)` : 'Spur (1 slice)'}${mi.isInternal ? ' &bull; Internal Ring' : ''} &bull; ${res.gear1Label}: ${mi.type1Label}, ${res.gear2Label}: ${mi.type2Label} @ ${res.load.loadPercent}% Nominal Load (F<sub>n</sub> = ${res.load.Fn.toFixed(1)} N)
                        </h3>
                        <table style="width:100%;border-collapse:collapse;font-size:0.86rem;margin-bottom:10px;">
                            <tbody>
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">Peak-to-Peak STE (Unmodified / Modified / Optimal)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0056b3;text-align:right;">
                                        ${s.baseStePP.toFixed(2)} &mu;m (${s.baseStePPArcsec.toFixed(1)}&Prime;) / ${s.modStePP.toFixed(2)} &mu;m (${s.modStePPArcsec.toFixed(1)}&Prime;) / ${s.optStePP.toFixed(2)} &mu;m
                                    </td>
                                </tr>
                                ${sensRowHTML}
                                ${nvhRowHTML}
                                ${flRowHTML}
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">STE Reduction (Current vs. Unmodified)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:${s.steReductionPct >= 0 ? '#16a34a' : '#dc2626'};text-align:right;">
                                        ${s.steReductionPct >= 0 ? '-' : '+'}${Math.abs(s.steReductionPct).toFixed(1)}% (Optimal possible: -${s.optReductionPct.toFixed(1)}%)
                                    </td>
                                </tr>
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">Continuous Tooth Deflection (Max / Mean)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0056b3;text-align:right;">${s.maxToothDeflUm.toFixed(2)} &mu;m / ${s.meanToothDeflUm.toFixed(2)} &mu;m</td>
                                </tr>
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">Effective Mesh Stiffness (Mean / Range)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0056b3;text-align:right;">${s.kEffMean.toFixed(2)} N/(mm&middot;&mu;m) (${s.kEffMin.toFixed(1)}&ndash;${s.kEffMax.toFixed(1)})</td>
                                </tr>
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:4px 6px;color:#495057;">${fbA.zoneLabel} Relief (Recommended vs. Applied)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0f172a;text-align:right;">
                                        Rec: ${fbA.recommendedUm.toFixed(1)} &mu;m | Applied: ${fbA.appliedUm.toFixed(1)} &mu;m (${fbA.g1Role}: ${fbA.appliedG1Um.toFixed(1)} + ${fbA.g2Role}: ${fbA.appliedG2Um.toFixed(1)}) &mdash; ${fbA.statusText}
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:4px 6px;color:#495057;">${fbR.zoneLabel} Relief (Recommended vs. Applied)</td>
                                    <td style="padding:4px 6px;font-weight:600;color:#0f172a;text-align:right;">
                                        Rec: ${fbR.recommendedUm.toFixed(1)} &mu;m | Applied: ${fbR.appliedUm.toFixed(1)} &mu;m (${fbR.g1Role}: ${fbR.appliedG1Um.toFixed(1)} + ${fbR.g2Role}: ${fbR.appliedG2Um.toFixed(1)}) &mdash; ${fbR.statusText}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        ${plotsHTML}
                    </div>
                `;
            }).join('');

            const sysRes = window.systemModificationsResult;
            const sysHeaderHTML = (sysRes && sysRes.success) ? `
                <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin-top:10px;">
                    <div style="font-weight:600;color:#0056b3;font-size:13px;margin-bottom:6px;">
                        Coupled System Summary &mdash; Objective: ${sysRes.objectiveLabel} | Input Speed: ${sysRes.inputSpeedRpm.toFixed(0)} RPM | System RMS STE: ${sysRes.systemSummary.rmsModStePP.toFixed(2)} &mu;m (Optimal: ${sysRes.systemSummary.rmsOptStePP.toFixed(2)} &mu;m)
                    </div>
                    ${(sysRes.couplingNotes || []).map(n => `<div style="font-size:12px;color:#b45309;margin-top:4px;">&#9888; ${n}</div>`).join('')}
                </div>` : '';

            return `
                <h2 style="margin-top: 24px; border-bottom: 2px solid #0056b3; padding-bottom: 4px; color: #0056b3; font-size: 16px;">
                    Profile Modifications, Tooth Deflection &amp; Static Transmission Error (STE)
                </h2>
                ${sysHeaderHTML}
                ${sections}
            `;
        })()}
        </body>
        </html>
    `;

    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
        alert('Pop-up blocked! Please allow pop-ups for this page to view the report.');
        return;
    }
    reportWindow.document.write(reportContent);
    reportWindow.document.close();
}
