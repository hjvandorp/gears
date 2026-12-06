/**
 * Generates and displays the PDF-friendly Gear Design Calculation Report.
 * @param {string|null} currentPower 
 */
function generateReport(currentPower) {
    const projNameInput = document.getElementById('project-name').value.trim();
    const reportTitle = projNameInput ? `Report - ${projNameInput}` : 'Gear Design Calculation Report';
    const isUS = (typeof Units !== 'undefined' && Units && Units.isUS());
    const lenUnit = isUS ? 'in' : 'mm';
    const microUnit = isUS ? 'mil' : '&mu;m';
    const torqueUnit = isUS ? 'lbf-ft' : 'Nm';
    const powerUnit = isUS ? 'hp' : 'kW';
    const tempUnit = isUS ? '&deg;F' : '&deg;C';
    const fmtMu1 = v => `${Units ? Units.formatNum(v, 'micro', 1) : v.toFixed(1)} ${microUnit}`;
    const fmtMu2 = v => `${Units ? Units.formatNum(v, 'micro', 2) : v.toFixed(2)} ${microUnit}`;
    const fmtForce = v => Units ? Units.format(v, 'force', 1) : `${v.toFixed(1)} N`;
    const fmtStiff = v => Units ? `${Units.formatNum(v, 'stiffness', 2)} ${Units.htmlLabel('stiffness')}` : `${v.toFixed(2)} N/(mm&middot;&mu;m)`;

    const reportContent = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <title>${reportTitle}</title>
            <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
            <style>
                @page {
                    size: letter portrait;
                    margin: 0.5in;
                }
                * { box-sizing: border-box; }
                body { font-family: 'Outfit', sans-serif; padding: 28px 20px; background-color: #f8f9fa; color: #212529; margin: 0; }
                .card, .card-wide { background: white; padding: 0.45in 0.5in; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.08); max-width: 8.5in; margin: 0 auto 20px auto; }
                .header-row { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0056b3; padding-bottom: 12px; margin-bottom: 18px;}
                h1 { color: #0056b3; margin: 0; border-bottom: none; padding-bottom: 0; font-size: 1.7rem; }
                h2 { margin-top: 26px; margin-bottom: 10px; color: #495057; font-size: 1.25rem; border-bottom: 1px solid #dee2e6; padding-bottom: 4px; break-after: avoid; page-break-after: avoid; }
                .card-wide > h2:first-child, .report-keep-block > h2:first-child { margin-top: 0; }
                h3.sub-heading { margin: 16px 0 8px 0; color: #0056b3; font-size: 1.0rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; break-after: avoid; page-break-after: avoid; }
                .report-keep-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 10px; }
                .report-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 8px; break-inside: avoid; page-break-inside: avoid; }
                .report-fig-card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; break-inside: avoid; page-break-inside: avoid; overflow: hidden; }
                .report-fig-card h4 { margin: 0 0 6px 0; font-size: 0.88rem; color: #0056b3; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; break-after: avoid; page-break-after: avoid; }
                .report-fig-card svg { width: 100%; height: auto; max-height: 3.85in; display: block; margin: 0 auto; }
                .report-fig-card.table-card svg { max-height: 5.8in; }
                .report-fig-card.rollout-card svg { max-height: 2.9in; }
                .report-fig-card img { width: 100%; height: auto; max-height: 3.5in; object-fit: contain; display: block; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 4px; }
                .report-fig-card.assembly-card img { max-height: 3.6in; }
                .rollout-meta { font-size: 0.74rem; color: #334155; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; padding: 5px 7px; margin-bottom: 6px; line-height: 1.3; }
                .rollout-meta-row { display: flex; justify-content: space-between; padding: 1px 0; gap: 8px; }
                .rollout-summary-grid { display: flex; flex-wrap: wrap; gap: 3px 10px; font-size: 0.7rem; color: #475569; margin-top: 4px; padding-top: 4px; border-top: 1px dotted #cbd5e1; }
                .mod-mesh-block { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; margin-top: 10px; }
                .mod-plots-wrap > div { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px !important; }
                .mod-plots-wrap > div > div { break-inside: avoid; page-break-inside: avoid; }
                .mod-plots-wrap svg { width: 100% !important; height: auto !important; max-height: 2.5in; display: block; }
                .sliding-card svg { width: 100% !important; height: auto !important; max-height: 2.5in; display: block; }
                .data-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px dashed #dee2e6; }
                .data-label { font-weight: 500; color: #6c757d; }
                .data-val { color: #0056b3; font-weight: 600; font-size: 1.05rem; }
                .error { color: #dc3545; }
                
                .btn { background-color: #0056b3; color: white; border: none; padding: 10px 20px; border-radius: 8px; font-family: 'Outfit', sans-serif; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: 0.2s; }
                .btn:hover { background-color: #004494; transform: translateY(-1px); }

                @media print {
                    .no-print { display: none !important; }
                    body { background-color: white; padding: 0; margin: 0; }
                    .card, .card-wide { box-shadow: none; padding: 0; max-width: 100%; width: 100%; border: none; border-radius: 0; margin: 0 0 12px 0; }
                    .header-row { border-bottom: 2px solid black; }
                    h1 { color: black; }
                    h2 { margin-top: 18px; }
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
                <div class="data-row" style="border: none; padding: 2px 0;">
                    <span class="data-label">Unit System:</span>
                    <span class="data-val">${isUS ? 'US Customary (in, P<sub>nd</sub>, mil, lbf-ft, hp, ksi)' : 'Metric (mm, m<sub>n</sub>, &mu;m, Nm, kW, MPa)'}</span>
                </div>
                <div class="data-row" style="border: none; padding: 2px 0;">
                    <span class="data-label">Configuration:</span>
                    <span class="data-val">${document.getElementById('gear-config')?.options[document.getElementById('gear-config').selectedIndex]?.text || '-'}</span>
                </div>
                <div class="data-row" style="border: none; padding: 2px 0;">
                    <span class="data-label">${isUS ? 'Normal Diametral Pitch (P<sub>nd</sub>):' : 'Normal Module (m<sub>n</sub>):'}</span>
                    <span class="data-val">${document.getElementById('module')?.value ? `${document.getElementById('module').value} ${isUS ? '1/in' : 'mm'}` : '-'}</span>
                </div>
                <div class="data-row" style="border: none; padding: 2px 0;">
                    <span class="data-label">Normal Pressure Angle (&alpha;<sub>n</sub>):</span>
                    <span class="data-val">${document.getElementById('pressure-angle')?.value ? `${document.getElementById('pressure-angle').value}&deg;` : '-'}</span>
                </div>
                <div class="data-row" style="border: none; padding: 2px 0;">
                    <span class="data-label">Helix Angle (&beta;):</span>
                    <span class="data-val">${document.getElementById('helix-angle')?.value !== undefined && document.getElementById('helix-angle').value !== '' ? `${document.getElementById('helix-angle').value}&deg;` : '-'}</span>
                </div>
                <div class="data-row" style="border: none; padding: 2px 0;">
                    <span class="data-label">Gear 1 Hand of Helix:</span>
                    <span class="data-val">${document.getElementById('gear1-helix-hand-out') ? document.getElementById('gear1-helix-hand-out').textContent : '-'}</span>
                </div>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            let cdHTML = '';
            if (config === 'pair' || config === 'planetary') {
                cdHTML += `<div class="data-row" style="border: none; padding: 2px 0;"><span class="data-label">Working Center Distance (a<sub>w</sub>):</span><span class="data-val">${document.getElementById('aw1').value || '-'} ${lenUnit}</span></div>`;
            } else if (config === '3-train') {
                cdHTML += `<div class="data-row" style="border: none; padding: 2px 0;"><span class="data-label">Working Center Distance, Gear 1-2 (a<sub>w,12</sub>):</span><span class="data-val">${document.getElementById('aw1').value || '-'} ${lenUnit}</span></div>`;
                cdHTML += `<div class="data-row" style="border: none; padding: 2px 0;"><span class="data-label">Working Center Distance, Gear 2-3 (a<sub>w,23</sub>):</span><span class="data-val">${document.getElementById('aw2').value || '-'} ${lenUnit}</span></div>`;
            } else if (config === '4-train') {
                cdHTML += `<div class="data-row" style="border: none; padding: 2px 0;"><span class="data-label">Working Center Distance, Gear 1-2 (a<sub>w,12</sub>):</span><span class="data-val">${document.getElementById('aw1').value || '-'} ${lenUnit}</span></div>`;
                cdHTML += `<div class="data-row" style="border: none; padding: 2px 0;"><span class="data-label">Working Center Distance, Gear 2-3 (a<sub>w,23</sub>):</span><span class="data-val">${document.getElementById('aw2').value || '-'} ${lenUnit}</span></div>`;
                cdHTML += `<div class="data-row" style="border: none; padding: 2px 0;"><span class="data-label">Working Center Distance, Gear 3-4 (a<sub>w,34</sub>):</span><span class="data-val">${document.getElementById('aw3').value || '-'} ${lenUnit}</span></div>`;
            }
            return cdHTML;
        })()}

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
                                <div class="data-row" style="border:none; padding: 2px 0; align-items: flex-start;"><span class="data-label">Operating Pitch Diameter (d<sub>w${i}</sub>):</span> <span class="data-val" style="text-align: right;">${(() => {
                        const dwOut = document.getElementById('dw' + i + '-out');
                        return (dwOut && dwOut.textContent !== '--') ? dwOut.innerHTML : '-';
                    })()}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Base Diameter (d<sub>b${i}</sub>):</span> <span class="data-val">${(() => {
                        const dbOut = document.getElementById('db' + i + '-out');
                        return (dbOut && dbOut.textContent !== '--') ? dbOut.textContent : '-';
                    })()}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Facewidth (b<sub>${i}</sub>):</span> <span class="data-val">${b} ${lenUnit}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Profile Shift (x<sub>${i}</sub>):</span> <span class="data-val">${x}</span></div>
                            </div>
                        `;
            }
            return propsHTML;
        })()}

                <h2>3. Profile Parameters</h2>
                ${(() => {
            const config = document.getElementById('gear-config').value;
            const mn = (typeof Units !== 'undefined' && Units) ? (Units.readInputMetric('module', 'pitch') || 0) : (parseFloat(document.getElementById('module')?.value) || 0);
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
                const tipADisp = !isNaN(tipAVal) ? `${tipAVal.toFixed(isUS ? 4 : 3)} ${lenUnit}` : '-';
                const tipAMm = (typeof Units !== 'undefined' && Units) ? Units.readInputMetric('tip-alteration-' + i, 'length') : tipAVal;
                const tipK = document.getElementById('tip-alteration-coeff-' + i)?.textContent || (!isNaN(tipAMm) && mn > 0 ? (tipAMm / mn).toFixed(4) : '-');
                const cutterTeeth = document.getElementById('cutter-teeth-' + i)?.value || '-';

                const isHobbing = toolSelect && toolSelect.value === 'hob';
                const cutterTeethRow = isHobbing
                    ? ''
                    : `<div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Cutter Teeth:</span> <span class="data-val">${cutterTeeth}</span></div>`;

                profHTML += `
                            <div style="margin-bottom: 15px; padding-bottom: 10px; border-bottom: 1px dotted #ccc;">
                                <h4 style="margin: 0 0 5px 0; color: #0056b3;">${title}</h4>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Manufacturing Process:</span> <span class="data-val">${tool}</span></div>
                                ${cutterTeethRow}
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Ref Profile:</span> <span class="data-val">${ref}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Addendum Coeff:</span> <span class="data-val">${addC}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Dedendum Coeff:</span> <span class="data-val">${dedC}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Root Radius Coeff.:</span> <span class="data-val">${rtC}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">${isUS ? 'Tip Alteration (k/P<sub>nd</sub>):' : 'Tip Alteration (k&middot;m<sub>n</sub>):'}</span> <span class="data-val">${tipADisp}</span></div>
                                <div class="data-row" style="border:none; padding: 2px 0;"><span class="data-label">Tip Alteration Coefficient (k):</span> <span class="data-val">${tipK}</span></div>
                            </div>
                        `;
            }
            return profHTML;
        })()}


                <h2>4. Rating</h2>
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
                const chdVal = (chdInput && chdInput.value !== '') ? `${chdInput.value} ${lenUnit}` : (isUS ? 'Auto (0.2 / Pnd)' : 'Auto (0.2 × mn)');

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
            opHTML += `<thead><tr style="border-bottom: 1px solid #ccc; text-align: left;"><th style="padding: 4px;">Gear</th><th style="padding: 4px;">Speed (RPM)</th><th style="padding: 4px;">Torque (${torqueUnit})</th><th style="padding: 4px;">Power (${powerUnit})</th><th style="padding: 4px;">Role</th></tr></thead><tbody>`;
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
                <div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Lubricant:</span><span class="data-val">${document.getElementById('lube-type')?.options[document.getElementById('lube-type').selectedIndex]?.text || '-'}, ISO VG ${document.getElementById('viscosity-grade')?.value || '220'} @ ${document.getElementById('oil-temp')?.value || (isUS ? '158' : '70')}${tempUnit} (${document.getElementById('lube-method')?.options[document.getElementById('lube-method').selectedIndex]?.text || '-'})</span></div>
                ${(() => {
            const useSpec = Boolean(document.getElementById('use-load-spectrum')?.checked);
            if (!useSpec) {
                return `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Load Spectrum (ISO 6336-6):</span><span class="data-val">Disabled (Constant Nominal Load)</span></div>`;
            }
            const tbody = document.getElementById('load-spectrum-tbody');
            const rows = tbody ? Array.from(tbody.querySelectorAll('tr')) : [];
            let freqSum = 0;
            let rowsHTML = '';
            rows.forEach((tr, idx) => {
                const fRaw = tr.querySelector('.spectrum-freq')?.value ?? '';
                const tRaw = tr.querySelector('.spectrum-torque')?.value ?? '';
                const sRaw = tr.querySelector('.spectrum-speed')?.value ?? '';
                const fNum = parseFloat(fRaw);
                if (!isNaN(fNum)) freqSum += fNum;
                rowsHTML += `<tr style="border-bottom: 1px dotted #eee;"><td style="padding: 4px; font-weight: 500;">${idx + 1}</td><td style="padding: 4px;">${fRaw !== '' ? fRaw : '-'}</td><td style="padding: 4px;">${tRaw !== '' ? tRaw : '-'}</td><td style="padding: 4px;">${sRaw !== '' ? sRaw : '-'}</td></tr>`;
            });
            const sumValid = Math.abs(freqSum - 1.0) <= 0.005;
            return `
                <div class="data-row" style="margin-top: 10px; margin-bottom: 4px; border-top: 1px dotted #ccc; border-bottom: none; padding: 8px 0 2px 0;">
                    <span class="data-label" style="font-weight: 600;">Load Spectrum Operating Parameters (ISO 6336-6):</span>
                    <span class="data-val" style="font-size: 0.9rem; color: ${sumValid ? '#28a745' : '#dc3545'};">Enabled (K<sub>A</sub> = 1.0, &Sigma;freq = ${freqSum.toFixed(4)})</span>
                </div>
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 0.88rem;">
                    <thead>
                        <tr style="border-bottom: 1px solid #ccc; text-align: left;">
                            <th style="padding: 4px;">Bin</th>
                            <th style="padding: 4px;">Frequency</th>
                            <th style="padding: 4px;">Torque Factor</th>
                            <th style="padding: 4px;">Speed Factor</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHTML || '<tr><td colspan="4" style="padding: 4px; color: #6c757d; font-style: italic;">No bins defined.</td></tr>'}</tbody>
                </table>
            `;
        })()}

                <h3 class="sub-heading">ISO 6336 Rating &amp; Safety Factors</h3>
                ${(() => {
            if (!window.isoRatingResults || window.isoRatingResults.length === 0) {
                return '<div style="color: #6c757d; font-style: italic;">No rating results calculated.</div>';
            }
            const formatMiner = (u) => {
                if (u === undefined || u === null || isNaN(u)) return '-';
                if (!isFinite(u)) return '&gt; 100';
                if (u === 0) return '0';
                if (u < 0.001 || u >= 1000) return u.toExponential(2);
                return u.toFixed(4);
            };
            const stressUnit = isUS ? 'ksi' : 'MPa';
            const fmtStress = (v) => (v !== undefined && isFinite(v)) ? (Units ? Units.formatNum(v, 'stress', 1) : v.toFixed(1)) : '-';

            let rateHTML = '<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 0.86rem;">';
            rateHTML += '<thead><tr style="border-bottom: 2px solid #0056b3; text-align: left;"><th style="padding: 6px;">Mesh</th><th style="padding: 6px;">S<sub>H1</sub> / S<sub>H2</sub></th><th style="padding: 6px;">S<sub>F1</sub> / S<sub>F2</sub></th><th style="padding: 6px;">S<sub>FF1</sub> / S<sub>FF2</sub></th><th style="padding: 6px;">Pitting Life</th><th style="padding: 6px;">Bending Life</th></tr></thead><tbody>';
            window.isoRatingResults.forEach(r => {
                const shText = `${r.SH1.toFixed(2)} / ${r.SH2.toFixed(2)}`;
                const sfText = `${r.SF1.toFixed(2)} / ${r.SF2.toFixed(2)}`;
                const sffText = (r.SFF1 !== undefined && r.SFF2 !== undefined) ? `${r.SFF1.toFixed(2)} / ${r.SFF2.toFixed(2)}` : (r.SFF !== undefined ? r.SFF.toFixed(2) : '-');
                const sffPass = (r.SFF1 >= 1.2 && r.SFF2 >= 1.2);
                const pitLife = (r.lifePitting1 && r.lifePitting2) ? `${r.lifePitting1} / ${r.lifePitting2}` : '-';
                const bendLife = (r.lifeBending1 && r.lifeBending2) ? `${r.lifeBending1} / ${r.lifeBending2}` : '-';
                const modeBadge = (r.isVariableLoad && r.spectrumSummary)
                    ? `<div style="font-size: 0.74rem; font-weight: 500; color: #0056b3;">ISO 6336-6 (${r.spectrumSummary.binCount} bins)</div>`
                    : '';
                rateHTML += `<tr style="border-bottom: 1px dotted #ccc;"><td style="padding: 6px; font-weight: 600;">${r.meshTitle}${modeBadge}</td><td style="padding: 6px; color: ${r.SH1 < 1.0 || r.SH2 < 1.0 ? '#dc3545' : '#28a745'}; font-weight: 600;">${shText}</td><td style="padding: 6px; color: ${r.SF1 < 1.4 || r.SF2 < 1.4 ? '#dc3545' : '#28a745'}; font-weight: 600;">${sfText}</td><td style="padding: 6px; color: ${sffPass ? '#28a745' : '#dc3545'}; font-weight: 600;">${sffText}</td><td style="padding: 6px; font-size: 0.8rem;">${pitLife}</td><td style="padding: 6px; font-size: 0.8rem;">${bendLife}</td></tr>`;
            });
            rateHTML += '</tbody></table>';

            // Detailed rating data & load spectrum (ISO 6336-6) safety factors per mesh
            window.isoRatingResults.forEach(r => {
                const sp = r.isVariableLoad ? r.spectrumSummary : null;
                const staticWarn = sp && (sp.staticSH1 < 1.0 || sp.staticSH2 < 1.0 || sp.staticSF1 < 1.0 || sp.staticSF2 < 1.0);
                rateHTML += `<div style="margin-bottom: 10px; padding: 8px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 0.82rem; break-inside: avoid; page-break-inside: avoid;">`;
                rateHTML += `<div style="font-weight: 600; color: #0056b3; margin-bottom: 4px;">${r.meshTitle} &mdash; Detailed Factors &amp; Stresses${sp ? ` (ISO 6336-6 Load Spectrum, ${sp.binCount} bins)` : ''}</div>`;
                rateHTML += `<div style="display: flex; flex-wrap: wrap; gap: 4px 14px; color: #334155;">`;
                rateHTML += `<span>K<sub>v</sub>: <strong>${r.Kv.toFixed(3)}</strong></span>`;
                rateHTML += `<span>K<sub>H&beta;</sub> / K<sub>F&beta;</sub>: <strong>${r.KHbeta.toFixed(3)} / ${r.KFbeta.toFixed(3)}</strong></span>`;
                rateHTML += `<span>K<sub>H&alpha;</sub> / K<sub>F&alpha;</sub>: <strong>${r.KHalpha.toFixed(3)} / ${r.KFalpha.toFixed(3)}</strong></span>`;
                rateHTML += `<span>&sigma;<sub>H1</sub> / &sigma;<sub>H2</sub>: <strong>${fmtStress(r.sigma_H1)} / ${fmtStress(r.sigma_H2)} ${stressUnit}</strong></span>`;
                rateHTML += `<span>&sigma;<sub>HP1</sub> / &sigma;<sub>HP2</sub>: <strong>${fmtStress(r.sigma_HP1)} / ${fmtStress(r.sigma_HP2)} ${stressUnit}</strong></span>`;
                rateHTML += `<span>&sigma;<sub>F1</sub> / &sigma;<sub>F2</sub>: <strong>${fmtStress(r.sigma_F1)} / ${fmtStress(r.sigma_F2)} ${stressUnit}</strong></span>`;
                rateHTML += `<span>&sigma;<sub>FP1</sub> / &sigma;<sub>FP2</sub>: <strong>${fmtStress(r.sigma_FP1)} / ${fmtStress(r.sigma_FP2)} ${stressUnit}</strong></span>`;
                rateHTML += `</div>`;
                if (sp) {
                    rateHTML += `<div style="display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 5px; padding-top: 5px; border-top: 1px dotted #cbd5e1; color: #0f172a;">`;
                    rateHTML += `<span>Miner Sum U<sub>H1</sub> / U<sub>H2</sub> (S=1): <strong>${formatMiner(sp.minerH1)} / ${formatMiner(sp.minerH2)}</strong></span>`;
                    rateHTML += `<span>Miner Sum U<sub>F1</sub> / U<sub>F2</sub> (S=1): <strong>${formatMiner(sp.minerF1)} / ${formatMiner(sp.minerF2)}</strong></span>`;
                    rateHTML += `<span>Static Safety S<sub>H,stat</sub> (G1/G2): <strong style="color: ${(sp.staticSH1 < 1 || sp.staticSH2 < 1) ? '#dc3545' : '#28a745'};">${sp.staticSH1.toFixed(2)} / ${sp.staticSH2.toFixed(2)}</strong></span>`;
                    rateHTML += `<span>Static Safety S<sub>F,stat</sub> (G1/G2): <strong style="color: ${(sp.staticSF1 < 1 || sp.staticSF2 < 1) ? '#dc3545' : '#28a745'};">${sp.staticSF1.toFixed(2)} / ${sp.staticSF2.toFixed(2)}</strong></span>`;
                    rateHTML += `</div>`;
                    if (staticWarn) {
                        rateHTML += `<div style="margin-top: 4px; color: #dc3545; font-weight: 600;">&#9888; Peak spectrum bin exceeds static yield limit.</div>`;
                    }
                }
                rateHTML += `</div>`;
            });
            return rateHTML;
        })()}

                <h2>5. Tolerances and Mesh-Dependent Properties</h2>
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
                    meshTolsHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">${m.title}:</span><span class="data-val">&plusmn; ${tol} ${lenUnit}</span></div>`;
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
                const fpTVal = (fpTOut && fpTOut.textContent !== '--') ? `${fpTOut.textContent} ${microUnit}` : '-';

                const FpTOut = document.getElementById('Fpt-' + i + '-out');
                const FpTVal = (FpTOut && FpTOut.textContent !== '--') ? `${FpTOut.textContent} ${microUnit}` : '-';

                const FrTOut = document.getElementById('Frt-' + i + '-out');
                const FrTVal = (FrTOut && FrTOut.textContent !== '--') ? `${FrTOut.textContent} ${microUnit}` : '-';

                const ffalphaOut = document.getElementById('ffalpha-' + i + '-out');
                const ffalphaVal = (ffalphaOut && ffalphaOut.textContent !== '--') ? `${ffalphaOut.textContent} ${microUnit}` : '-';

                const FalphaOut = document.getElementById('Falpha-' + i + '-out');
                const FalphaVal = (FalphaOut && FalphaOut.textContent !== '--') ? `${FalphaOut.textContent} ${microUnit}` : '-';

                const fHbetaOut = document.getElementById('fHbeta-' + i + '-out');
                const fHbetaVal = (fHbetaOut && fHbetaOut.textContent !== '--') ? `&plusmn; ${fHbetaOut.textContent} ${microUnit}` : '-';

                const ffbetaOut = document.getElementById('ffbeta-' + i + '-out');
                const ffbetaVal = (ffbetaOut && ffbetaOut.textContent !== '--') ? `${ffbetaOut.textContent} ${microUnit}` : '-';

                const FbetaOut = document.getElementById('Fbeta-' + i + '-out');
                const FbetaVal = (FbetaOut && FbetaOut.textContent !== '--') ? `${FbetaOut.textContent} ${microUnit}` : '-';

                const fHalphaOut = document.getElementById('fHalpha-' + i + '-out');
                const fHalphaVal = (fHalphaOut && fHalphaOut.textContent !== '--') ? `&plusmn; ${fHalphaOut.textContent} ${microUnit}` : '-';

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
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Tip Diameter Tol. (&plusmn;):</span><span class="data-val">${daTolVal} ${lenUnit}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Facewidth Tol. (&plusmn;):</span><span class="data-val">${bTolVal} ${lenUnit} (${bMinVal} / ${bMaxVal})</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Tooth Thickness Reduction (min/max):</span><span class="data-val">${snTolLowerVal} / ${snTolUpperVal} ${lenUnit}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Generating Profile Shift (x<sub>E</sub>, min/max):</span><span class="data-val">${xeMinVal} / ${xeMaxVal}</span></div>`;

                const stMaxOut = document.getElementById('st-max-' + i + '-out');
                const stMaxVal = (stMaxOut && stMaxOut.textContent !== '--') ? stMaxOut.textContent : '-';
                const stMinOut = document.getElementById('st-min-' + i + '-out');
                const stMinVal = (stMinOut && stMinOut.textContent !== '--') ? stMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Trans. Tooth Thickness (s<sub>t</sub>, min/max):</span><span class="data-val">${stMinVal} / ${stMaxVal} ${lenUnit}</span></div>`;

                const snCalcMaxOut = document.getElementById('sn-max-' + i + '-out');
                const snCalcMaxVal = (snCalcMaxOut && snCalcMaxOut.textContent !== '--') ? snCalcMaxOut.textContent : '-';
                const snCalcMinOut = document.getElementById('sn-min-' + i + '-out');
                const snCalcMinVal = (snCalcMinOut && snCalcMinOut.textContent !== '--') ? snCalcMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Normal Tooth Thickness (s<sub>n</sub>, min/max):</span><span class="data-val">${snCalcMinVal} / ${snCalcMaxVal} ${lenUnit}</span></div>`;

                const dmInputMetric = (typeof Units !== 'undefined' && Units)
                    ? Units.readInputMetric('dm-' + i, 'length')
                    : parseFloat(document.getElementById('dm-' + i)?.value);
                const dmDisplayVal = (!isNaN(dmInputMetric) && dmInputMetric > 0)
                    ? `${(typeof Units !== 'undefined' && Units) ? Units.formatNum(dmInputMetric, 'length', 3) : dmInputMetric.toFixed(3)} ${lenUnit}`
                    : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Measuring Ball Diameter (d<sub>M</sub>):</span><span class="data-val">${dmDisplayVal}</span></div>`;

                const mdMaxOut = document.getElementById('md-max-' + i + '-out');
                const mdMaxVal = (mdMaxOut && mdMaxOut.textContent !== '--') ? mdMaxOut.textContent : '-';
                const mdMinOut = document.getElementById('md-min-' + i + '-out');
                const mdMinVal = (mdMinOut && mdMinOut.textContent !== '--') ? mdMinOut.textContent : '-';
                const mdLabel = document.getElementById('md-' + i + '-label');
                const mdLabelText = mdLabel ? mdLabel.innerHTML : 'Dimension Over Balls (M<sub>dK</sub>)';

                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">${mdLabelText}, min/max:</span><span class="data-val">${mdMinVal} / ${mdMaxVal} ${lenUnit}</span></div>`;

                const kSpannedInput = document.getElementById('k-spanned-' + i);
                const kSpannedVal = kSpannedInput ? kSpannedInput.value || '-' : '-';
                const wkMinOut = document.getElementById('wk-min-' + i + '-out');
                const wkMinVal = (wkMinOut && wkMinOut.textContent !== '--') ? wkMinOut.textContent : '-';
                const wkMaxOut = document.getElementById('wk-max-' + i + '-out');
                const wkMaxVal = (wkMaxOut && wkMaxOut.textContent !== '--') ? wkMaxOut.textContent : '-';

                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Number of Teeth Spanned (k):</span><span class="data-val">${kSpannedVal}</span></div>`;
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Span Measurement (W<sub>k</sub>, min/max):</span><span class="data-val">${wkMinVal} / ${wkMaxVal} ${lenUnit}</span></div>`;
                const dmSpanLegend = document.getElementById('dm-span-' + i + '-val');
                const dmSpanVal = (dmSpanLegend && dmSpanLegend.textContent !== '--') ? dmSpanLegend.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Span Measurement Diameter (d<sub>M</sub>):</span><span class="data-val">${dmSpanVal}</span></div>`;

                const dvMaxOut = document.getElementById('dv-max-' + i + '-out');
                const dvMaxVal = (dvMaxOut && dvMaxOut.textContent !== '--') ? `${dvMaxOut.textContent} ${lenUnit}` : '-';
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
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Root Diameter (d<sub>f</sub>, min/max):</span><span class="data-val">${dfMinVal} / ${dfMaxVal} ${lenUnit}</span></div>`;

                const dnfOut = document.getElementById('dnf-' + i + '-out');
                let dnfVal = '-';
                if (dnfOut && dnfOut.textContent !== '--') {
                    dnfVal = dnfOut.innerHTML;
                }
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Active Root Dia. (d<sub>Nf</sub>):</span><span class="data-val" style="text-align: right;">${dnfVal}</span></div>`;

                const dffOut = document.getElementById('dff-' + i + '-out');
                const dffVal = (dffOut && dffOut.textContent !== '--') ? `${dffOut.textContent} ${lenUnit}` : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Root Form Dia. (d<sub>Ff</sub>):</span><span class="data-val" style="text-align: right;">${dffVal}</span></div>`;

                const reserveOut = document.getElementById('reserve-' + i + '-out');
                const reserveVal = (reserveOut && reserveOut.textContent !== '--') ? reserveOut.innerHTML : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none; align-items: flex-start;"><span class="data-label">Reserve:</span><span class="data-val" style="text-align: right;">${reserveVal}</span></div>`;

                const daMaxOut = document.getElementById('da-max-' + i + '-out');
                const daMaxVal = (daMaxOut && daMaxOut.textContent !== '--') ? daMaxOut.textContent : '-';
                const daMinOut = document.getElementById('da-min-' + i + '-out');
                const daMinVal = (daMinOut && daMinOut.textContent !== '--') ? daMinOut.textContent : '-';
                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Tip Diameter (d<sub>a</sub>, min/max):</span><span class="data-val">${daMinVal} / ${daMaxVal} ${lenUnit}</span></div>`;

                tolHTML += `<div class="data-row" style="padding: 2px 0; border: none;"><span class="data-label">Additional Root Diameter Allowance:</span><span class="data-val">${dfAllowanceVal} ${lenUnit}</span></div>`;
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
                        <div class="report-fig-card sliding-card">
                            <h4>${entry.gearLabel} &mdash; Mesh ${entry.meshTag} (Mating with ${entry.mateLabel})</h4>
                            ${plotHTML}
                        </div>
                    `);
                });
            }
            if (allCards.length === 0) return '';
            const firstRow = allCards.slice(0, 2).join('');
            let restRows = '';
            for (let r = 2; r < allCards.length; r += 2) {
                restRows += `<div class="report-grid">${allCards.slice(r, r + 2).join('')}</div>`;
            }
            return `
                <div class="card-wide">
                    <div class="report-keep-block">
                        <h3 class="sub-heading" style="margin-top: 0;">Sliding Conditions (ISO 21771:2007 Section 5.6 &mdash; Nominal Geometry)</h3>
                        <div class="report-grid">${firstRow}</div>
                    </div>
                    ${restRows}
                </div>
            `;
        })()}
        ${(() => {
            if (!window.modificationsResults || typeof buildModificationsPlotsHTML !== 'function') return '';
            const modEntries = Object.values(window.modificationsResults).filter(r => r && r.success);
            if (modEntries.length === 0) return '';

            const sysRes = window.systemModificationsResult;
            const sysHeaderHTML = (sysRes && sysRes.success) ? `
                <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;margin-top:8px;break-inside:avoid;page-break-inside:avoid;">
                    <div style="font-weight:600;color:#0056b3;font-size:12.5px;margin-bottom:4px;">
                        Coupled System Summary &mdash; Objective: ${sysRes.objectiveLabel} | Input Speed: ${sysRes.inputSpeedRpm.toFixed(0)} RPM | System RMS STE: ${fmtMu2(sysRes.systemSummary.rmsModStePP)} (Optimal: ${fmtMu2(sysRes.systemSummary.rmsOptStePP)})
                    </div>
                    ${(sysRes.couplingNotes || []).map(n => `<div style="font-size:11.5px;color:#b45309;margin-top:3px;">&#9888; ${n}</div>`).join('')}
                </div>` : '';

            const sections = modEntries.map((res, idx) => {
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
                                    <td style="padding:3px 6px;color:#495057;">Face Load Distribution (K<sub>H&beta;</sub> Unmod / Mod &amp; Contact Width)</td>
                                    <td style="padding:3px 6px;font-weight:600;color:#0056b3;text-align:right;">
                                        ${fl.baseKHbeta.toFixed(2)} / ${fl.modKHbeta.toFixed(2)} (${fl.modContactPct.toFixed(0)}% contact) | Misalign: ${fmtMu1(fl.misalignUm)} &mdash; ${fl.statusText}
                                    </td>
                                </tr>` : '';
                const nvhRowHTML = ac ? `
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:3px 6px;color:#495057;">NVH Whine Change &amp; Physical Mesh Orders (1/2/3 f<sub>m</sub>)</td>
                                    <td style="padding:3px 6px;font-weight:600;color:${(ac.nvhChangeDb || 0) <= 0 ? '#16a34a' : '#dc2626'};text-align:right;">
                                        ${(ac.nvhChangeDb || 0) > 0.05 ? '+' : ''}${(ac.nvhChangeDb || 0).toFixed(1)} dB(A) vs. Unmod. | f<sub>m</sub>=${ac.meshFreqHz.toFixed(1)} Hz (${Units.formatNum(ac.harmonics?.[0]?.ampUm || 0, 'micro', 2)} / ${Units.formatNum(ac.harmonics?.[1]?.ampUm || 0, 'micro', 2)} / ${Units.formatNum(ac.harmonics?.[2]?.ampUm || 0, 'micro', 2)} ${microUnit})
                                    </td>
                                </tr>` : '';
                const sensRowHTML = sens ? `
                                <tr style="border-bottom:1px dotted #dee2e6;">
                                    <td style="padding:3px 6px;color:#495057;">Sensitivity Peak-to-Peak STE (Min / Mean / Max)</td>
                                    <td style="padding:3px 6px;font-weight:600;color:#0f172a;text-align:right;">
                                        ${fmtMu2(sens.stePPMin)} / ${fmtMu2(sens.stePPMean)} / ${fmtMu2(sens.stePPMax)} (Profile &Delta;C=&plusmn;${Units.formatNum(sens.deltaC1, 'micro', 1)}/${Units.formatNum(sens.deltaC2, 'micro', 1)}, Helix &Delta;C<sub>&beta;</sub>=&plusmn;${Units.formatNum(sens.deltaH1||0, 'micro', 1)}/${Units.formatNum(sens.deltaH2||0, 'micro', 1)} ${microUnit})${sens.helixActive ? ` | K<sub>H&beta;</sub>: ${sens.khBetaMin.toFixed(2)}&ndash;${sens.khBetaMax.toFixed(2)}` : ''}
                                    </td>
                                </tr>` : '';
                const leadHeading = idx === 0
                    ? `<h2>6. Profile Modifications, Tooth Deflection &amp; Static Transmission Error (STE)</h2>${sysHeaderHTML}`
                    : '';
                return `
                    <div class="report-keep-block">
                        ${leadHeading}
                        <div class="mod-mesh-block">
                            <h3 style="margin:0 0 6px 0;font-size:13px;color:#0056b3;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">
                                ${res.meshTitle} &mdash; ${mi.isHelical ? `Helical Multi-Slice (${mi.numSlices} slices)` : 'Spur (1 slice)'}${mi.isInternal ? ' &bull; Internal Ring' : ''} &bull; ${res.gear1Label}: ${mi.type1Label}, ${res.gear2Label}: ${mi.type2Label} @ ${res.load.loadPercent}% Nominal Load (F<sub>n</sub> = ${fmtForce(res.load.Fn)})
                            </h3>
                            <table style="width:100%;border-collapse:collapse;font-size:0.8rem;margin-bottom:4px;">
                                <tbody>
                                    <tr style="border-bottom:1px dotted #dee2e6;">
                                        <td style="padding:3px 6px;color:#495057;">Peak-to-Peak STE (Unmodified / Modified / Optimal)</td>
                                        <td style="padding:3px 6px;font-weight:600;color:#0056b3;text-align:right;">
                                            ${fmtMu2(s.baseStePP)} (${s.baseStePPArcsec.toFixed(1)}&Prime;) / ${fmtMu2(s.modStePP)} (${s.modStePPArcsec.toFixed(1)}&Prime;) / ${fmtMu2(s.optStePP)}
                                        </td>
                                    </tr>
                                    ${sensRowHTML}
                                    ${nvhRowHTML}
                                    ${flRowHTML}
                                    <tr style="border-bottom:1px dotted #dee2e6;">
                                        <td style="padding:3px 6px;color:#495057;">STE Reduction (Current vs. Unmodified)</td>
                                        <td style="padding:3px 6px;font-weight:600;color:${s.steReductionPct >= 0 ? '#16a34a' : '#dc2626'};text-align:right;">
                                            ${s.steReductionPct >= 0 ? '-' : '+'}${Math.abs(s.steReductionPct).toFixed(1)}% (Optimal possible: -${s.optReductionPct.toFixed(1)}%)
                                        </td>
                                    </tr>
                                    <tr style="border-bottom:1px dotted #dee2e6;">
                                        <td style="padding:3px 6px;color:#495057;">Continuous Tooth Deflection (Max / Mean)</td>
                                        <td style="padding:3px 6px;font-weight:600;color:#0056b3;text-align:right;">${fmtMu2(s.maxToothDeflUm)} / ${fmtMu2(s.meanToothDeflUm)}</td>
                                    </tr>
                                    <tr style="border-bottom:1px dotted #dee2e6;">
                                        <td style="padding:3px 6px;color:#495057;">Effective Mesh Stiffness (Mean / Range)</td>
                                        <td style="padding:3px 6px;font-weight:600;color:#0056b3;text-align:right;">${fmtStiff(s.kEffMean)} (${Units.formatNum(s.kEffMin, 'stiffness', 1)}&ndash;${Units.formatNum(s.kEffMax, 'stiffness', 1)})</td>
                                    </tr>
                                    <tr style="border-bottom:1px dotted #dee2e6;">
                                        <td style="padding:3px 6px;color:#495057;">${fbA.zoneLabel} Relief (Recommended vs. Applied)</td>
                                        <td style="padding:3px 6px;font-weight:600;color:#0f172a;text-align:right;">
                                            Rec: ${fmtMu1(fbA.recommendedUm)} | Applied: ${fmtMu1(fbA.appliedUm)} (${fbA.g1Role}: ${Units.formatNum(fbA.appliedG1Um, 'micro', 1)} + ${fbA.g2Role}: ${Units.formatNum(fbA.appliedG2Um, 'micro', 1)}) &mdash; ${fbA.statusText}
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:3px 6px;color:#495057;">${fbR.zoneLabel} Relief (Recommended vs. Applied)</td>
                                        <td style="padding:3px 6px;font-weight:600;color:#0f172a;text-align:right;">
                                            Rec: ${fmtMu1(fbR.recommendedUm)} | Applied: ${fmtMu1(fbR.appliedUm)} (${fbR.g1Role}: ${Units.formatNum(fbR.appliedG1Um, 'micro', 1)} + ${fbR.g2Role}: ${Units.formatNum(fbR.appliedG2Um, 'micro', 1)}) &mdash; ${fbR.statusText}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                    <div class="mod-plots-wrap" style="margin-top:8px;margin-bottom:14px;">${plotsHTML}</div>
                `;
            }).join('');

            return `
                <div class="card-wide">
                    ${sections}
                </div>
            `;
        })()}
        ${(() => {
            const config = document.getElementById('gear-config')?.value || 'pair';
            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;

            const getGearLabel = (i) => {
                const titleEl = document.getElementById('mfg-table-title-' + i);
                if (titleEl && titleEl.textContent.trim()) return titleEl.textContent.trim();
                if (config === 'planetary') {
                    if (i === 1) return 'Gear 1 (Sun)';
                    if (i === 2) return 'Gear 2 (Planet)';
                    if (i === 3) return 'Gear 3 (Ring)';
                }
                return `Gear ${i}`;
            };

            const getSvgFromCacheOrWrap = (svgStr, wrapId) => {
                if (svgStr) return svgStr;
                const el = document.getElementById(wrapId);
                return el ? el.innerHTML : '<span style="color:#6c757d;font-style:italic;">Not generated.</span>';
            };

            const buildPairedSub = (headingHTML, cards) => {
                if (!cards.length) return '';
                const firstRow = cards.slice(0, 2).join('');
                let restRows = '';
                for (let r = 2; r < cards.length; r += 2) {
                    restRows += `<div class="report-grid">${cards.slice(r, r + 2).join('')}</div>`;
                }
                return `
                    <div class="report-keep-block">
                        ${headingHTML}
                        <div class="report-grid">${firstRow}</div>
                    </div>
                    ${restRows}
                `;
            };

            const tableCards = [];
            const profCards = [];
            const helixCards = [];
            const rolloutCards = [];
            const rollout2dCards = [];
            const cutterCards = [];

            for (let i = 1; i <= gearsCount; i++) {
                const label = getGearLabel(i);
                const chartEntry = window.mfgChartCache ? window.mfgChartCache[i] : null;
                const rollEntry = window.mfgRolloutCache ? window.mfgRolloutCache[i] : null;

                tableCards.push(`
                    <div class="report-fig-card table-card">
                        <h4>${label}</h4>
                        ${getSvgFromCacheOrWrap(chartEntry?.tableSvg, 'mfg-table-wrap-' + i)}
                    </div>`);

                profCards.push(`
                    <div class="report-fig-card">
                        <h4>${label}</h4>
                        ${getSvgFromCacheOrWrap(chartEntry?.profSvg, 'mfg-prof-wrap-' + i)}
                    </div>`);

                helixCards.push(`
                    <div class="report-fig-card">
                        <h4>${label}</h4>
                        ${getSvgFromCacheOrWrap(chartEntry?.helixSvg, 'mfg-helix-wrap-' + i)}
                    </div>`);

                const offEl = document.getElementById('rollout-offset-' + i);
                const angEl = document.getElementById('rollout-alpha-pr-' + i);
                const resEl = document.getElementById('rollout-residual-' + i);
                const summaryEl = document.getElementById('rollout-summary-' + i);
                const warnEl = document.getElementById('rollout-warn-' + i);

                const offDisp = (offEl && offEl.value !== '')
                    ? `${offEl.value} ${lenUnit}`
                    : (offEl?.placeholder || 'Default: 0.08 + 0.015·mn');
                const angDisp = (angEl && angEl.value !== '')
                    ? `${angEl.value}&deg;`
                    : (angEl?.placeholder || 'Default: &alpha;_reg &minus; 10&deg;');
                const resDisp = (resEl && resEl.value !== '')
                    ? `${resEl.value} ${lenUnit}`
                    : (resEl?.placeholder || `0.02 ${lenUnit}`);

                const summaryHTML = (summaryEl && summaryEl.innerHTML.trim())
                    ? `<div class="rollout-summary-grid">${summaryEl.innerHTML}</div>`
                    : '';
                const warnHTML = (warnEl && !warnEl.classList.contains('hidden') && warnEl.innerHTML.trim())
                    ? `<div style="margin-top:4px;padding:4px 6px;background:#fef2f2;border:1px solid #fecaca;border-radius:4px;color:#b91c1c;font-size:0.72rem;">${warnEl.innerHTML}</div>`
                    : '';

                rolloutCards.push(`
                    <div class="report-fig-card rollout-card">
                        <h4>${label}</h4>
                        <div class="rollout-meta">
                            <div class="rollout-meta-row"><span>Protuberance Offset:</span><strong>${offDisp}</strong></div>
                            <div class="rollout-meta-row"><span>Protuberance Pressure Angle:</span><strong>${angDisp}</strong></div>
                            <div class="rollout-meta-row"><span>Residual Undercut:</span><strong>${resDisp}</strong></div>
                            ${summaryHTML}
                            ${warnHTML}
                        </div>
                        ${getSvgFromCacheOrWrap(rollEntry?.svg, 'mfg-rollout-wrap-' + i)}
                    </div>`);

                rollout2dCards.push(`
                    <div class="report-fig-card">
                        <h4>${label}</h4>
                        ${getSvgFromCacheOrWrap(rollEntry?.svg2d, 'mfg-rollout2d-wrap-' + i)}
                    </div>`);

                cutterCards.push(`
                    <div class="report-fig-card">
                        <h4>${label}</h4>
                        ${getSvgFromCacheOrWrap(rollEntry?.svgCut, 'mfg-cutter-wrap-' + i)}
                    </div>`);
            }

            return `
                <div class="card-wide">
                    ${buildPairedSub('<h2>7. Manufacturing Data</h2><h3 class="sub-heading">Gear Macrogeometry &amp; Quality Data Tables</h3>', tableCards)}
                    ${buildPairedSub('<h3 class="sub-heading">Profile Control Charts</h3>', profCards)}
                    ${buildPairedSub('<h3 class="sub-heading">Helix / Lead Control Charts</h3>', helixCards)}
                    ${buildPairedSub('<h3 class="sub-heading">Semi-Finishing Rollout (Protuberance Tool)</h3>', rolloutCards)}
                    ${buildPairedSub('<h3 class="sub-heading">2D Tooth Profile Rollout</h3>', rollout2dCards)}
                    ${buildPairedSub('<h3 class="sub-heading">Cutting Tool Normal Cross Section</h3>', cutterCards)}
                </div>
            `;
        })()}
        ${(() => {
            const config = document.getElementById('gear-config')?.value || 'pair';
            let gearsCount = 2;
            if (config === 'planetary' || config === '3-train') gearsCount = 3;
            if (config === '4-train') gearsCount = 4;

            const getGearLabel = (i) => {
                if (config === 'planetary') {
                    if (i === 1) return 'Gear 1 (Sun)';
                    if (i === 2) return 'Gear 2 (Planet)';
                    if (i === 3) return 'Gear 3 (Ring)';
                }
                return `Gear ${i}`;
            };

            const captureCanvasImg = (canvasId, altText) => {
                const canvas = document.getElementById(canvasId);
                if (!canvas) return '<span style="color:#6c757d;font-style:italic;">Figure not available.</span>';
                try {
                    const dataUrl = canvas.toDataURL('image/png');
                    return `<img src="${dataUrl}" alt="${altText}" />`;
                } catch (e) {
                    return '<span style="color:#6c757d;font-style:italic;">Unable to capture figure.</span>';
                }
            };

            const buildPairedSub = (headingHTML, cards) => {
                if (!cards.length) return '';
                const firstRow = cards.slice(0, 2).join('');
                let restRows = '';
                for (let r = 2; r < cards.length; r += 2) {
                    restRows += `<div class="report-grid">${cards.slice(r, r + 2).join('')}</div>`;
                }
                return `
                    <div class="report-keep-block">
                        ${headingHTML}
                        <div class="report-grid">${firstRow}</div>
                    </div>
                    ${restRows}
                `;
            };

            const profileCards = [];
            const inMeshCards = [];
            for (let i = 1; i <= gearsCount; i++) {
                const label = getGearLabel(i);
                profileCards.push(`
                    <div class="report-fig-card">
                        <h4>${label}</h4>
                        ${captureCanvasImg('canvas-2d-' + i, `${label} 2D Gear Profile`)}
                    </div>`);
                inMeshCards.push(`
                    <div class="report-fig-card">
                        <h4>${label}</h4>
                        ${captureCanvasImg('canvas-inmesh-' + i, `${label} 2D In-Mesh Tool View`)}
                    </div>`);
            }

            const assemblyImgHTML = captureCanvasImg('canvas-assembly', '2D Full Assembly Meshing View');

            return `
                <div class="card-wide">
                    ${buildPairedSub('<h2>8. Meshing Figures</h2><h3 class="sub-heading">2D Gear Profiles</h3>', profileCards)}

                    <div class="report-keep-block">
                        <h3 class="sub-heading">2D Full Assembly Meshing View</h3>
                        <div class="report-fig-card assembly-card" style="margin-top: 8px;">
                            ${assemblyImgHTML}
                        </div>
                    </div>

                    ${buildPairedSub('<h3 class="sub-heading">2D In-Mesh Tool View</h3>', inMeshCards)}
                </div>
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
