document.addEventListener('DOMContentLoaded', () => {
    // ==========================================
    // 1. LOAD SPECTRUM .DAT IMPORT / EXPORT
    // ==========================================
    const useSpectrumCheck = document.getElementById('use-load-spectrum');
    const exportSpectrumBtn = document.getElementById('export-spectrum-btn');
    const spectrumDropZone = document.getElementById('spectrum-drop-zone');
    const spectrumFileInput = document.getElementById('spectrum-file-input');
    const calcAllBtn = document.getElementById('calc-all-btn');

    // Export Load Spectrum as tab-delimited .dat (no header line)
    if (exportSpectrumBtn) {
        exportSpectrumBtn.addEventListener('click', () => {
            const state = (typeof window.getLoadSpectrumState === 'function')
                ? window.getLoadSpectrumState()
                : { bins: [] };
            if (!state.bins || state.bins.length === 0) {
                alert('No valid load spectrum bins to export.');
                return;
            }
            const datContent = state.bins
                .map(b => `${b.frequency}\t${b.torqueFactor}\t${b.speedFactor}`)
                .join('\n') + '\n';

            const blob = new Blob([datContent], { type: 'text/plain;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const projNameInput = document.getElementById('project-name');
            const projNameVal = projNameInput ? projNameInput.value.trim() : '';
            const exportFileName = projNameVal ? `${projNameVal}_load_spectrum.dat` : 'load_spectrum.dat';
            link.setAttribute('href', url);
            link.setAttribute('download', exportFileName);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        });
    }

    // Import Load Spectrum from tab-delimited .dat (drag-and-drop or click)
    function handleSpectrumFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target.result || '';
            const lines = text.split(/\r?\n/);
            const parsedBins = [];

            lines.forEach(rawLine => {
                const line = rawLine.trim();
                if (!line || line.startsWith('#') || line.startsWith('//')) return;
                // Split primarily by tab; fall back to whitespace if no tabs present
                const parts = line.includes('\t') ? line.split('\t') : line.split(/\s+/);
                if (parts.length < 3) return;
                const f = parseFloat(parts[0].trim());
                const t = parseFloat(parts[1].trim());
                const s = parseFloat(parts[2].trim());
                // Skip non-numeric header lines automatically
                if (isNaN(f) || isNaN(t) || isNaN(s)) return;
                if (f < 0 || f > 1.0001 || t < 0 || s < 0) return;
                parsedBins.push({ frequency: f, torqueFactor: t, speedFactor: s });
            });

            if (parsedBins.length === 0) {
                alert('Could not parse any valid bins from the .dat file.\nExpected 3 tab-delimited columns: Frequency, Torque Factor, Speed Factor.');
                return;
            }

            if (typeof window.setLoadSpectrumBins === 'function') {
                window.setLoadSpectrumBins(parsedBins);
            }
            if (useSpectrumCheck) {
                useSpectrumCheck.checked = true;
            }
            if (typeof window.syncSpectrumToggleUI === 'function') {
                window.syncSpectrumToggleUI();
            }
            if (calcAllBtn) calcAllBtn.click();
        };
        reader.readAsText(file);
    }

    if (spectrumDropZone && spectrumFileInput) {
        spectrumDropZone.addEventListener('click', () => spectrumFileInput.click());

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            spectrumDropZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            }, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            spectrumDropZone.addEventListener(eventName, () => spectrumDropZone.classList.add('dragover'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            spectrumDropZone.addEventListener(eventName, () => spectrumDropZone.classList.remove('dragover'), false);
        });

        spectrumDropZone.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            if (files && files.length) handleSpectrumFile(files[0]);
        });

        spectrumFileInput.addEventListener('change', function () {
            if (this.files && this.files.length) {
                handleSpectrumFile(this.files[0]);
                this.value = '';
            }
        });
    }

    // ==========================================
    // 2. PROJECT CSV IMPORT / EXPORT LOGIC
    // ==========================================
    const exportBtn = document.getElementById('export-csv-btn');
    const dropZone = document.getElementById('csv-drop-zone');
    const fileInput = document.getElementById('csv-file-input');
    const gearConfig = document.getElementById('gear-config');

    const fields = [
        'project-name', 'gear-config', 'module', 'pressure-angle', 'helix-angle', 'num-planets', 'aw1', 'aw2', 'aw3',
        'z1', 'b1', 'x1', 'di1', 'hole-circle-1', 'hole-diameter-1', 'num-holes-1', 'dsh-1', 'l-span-1', 's-offset-1', 'mount-type-1', 'mat1', 'mat-qual-1', 'mat-hard-1', 'core-hard-1', 'chd-1',
        'z2', 'b2', 'x2-input-mode', 'x2', 'di2', 'hole-circle-2', 'hole-diameter-2', 'num-holes-2', 'dsh-2', 'l-span-2', 's-offset-2', 'mount-type-2', 'mat2', 'mat-qual-2', 'mat-hard-2', 'core-hard-2', 'chd-2',
        'z3', 'b3', 'x3-input-mode', 'x3', 'di3', 'hole-circle-3', 'hole-diameter-3', 'num-holes-3', 'dsh-3', 'l-span-3', 's-offset-3', 'mount-type-3', 'mat3', 'mat-qual-3', 'mat-hard-3', 'core-hard-3', 'chd-3',
        'z4', 'b4', 'x4-input-mode', 'x4', 'di4', 'hole-circle-4', 'hole-diameter-4', 'num-holes-4', 'dsh-4', 'l-span-4', 's-offset-4', 'mount-type-4', 'mat4', 'mat-qual-4', 'mat-hard-4', 'core-hard-4', 'chd-4',
        'tool-type-1', 'alpha-p0-1', 'cutter-teeth-1', 'cutter-x0-1', 'reference-profile-1', 'dedendum-coeff-1', 'root-radius-coeff-1', 'addendum-coeff-1', 'tip-alteration-1',
        'tool-type-2', 'alpha-p0-2', 'cutter-teeth-2', 'cutter-x0-2', 'reference-profile-2', 'dedendum-coeff-2', 'root-radius-coeff-2', 'addendum-coeff-2', 'tip-alteration-2',
        'tool-type-3', 'alpha-p0-3', 'cutter-teeth-3', 'cutter-x0-3', 'reference-profile-3', 'dedendum-coeff-3', 'root-radius-coeff-3', 'addendum-coeff-3', 'tip-alteration-3',
        'tool-type-4', 'alpha-p0-4', 'cutter-teeth-4', 'cutter-x0-4', 'reference-profile-4', 'dedendum-coeff-4', 'root-radius-coeff-4', 'addendum-coeff-4', 'tip-alteration-4',
        'quality-grade-1', 'da-tol-1', 'b-tol-1', 'sn-tol-upper-1', 'sn-tol-lower-1', 'df-allowance-1', 'dm-1', 'k-spanned-1', 'ra-1',
        'quality-grade-2', 'da-tol-2', 'b-tol-2', 'sn-tol-upper-2', 'sn-tol-lower-2', 'df-allowance-2', 'dm-2', 'k-spanned-2', 'ra-2',
        'quality-grade-3', 'da-tol-3', 'b-tol-3', 'sn-tol-upper-3', 'sn-tol-lower-3', 'df-allowance-3', 'dm-3', 'k-spanned-3', 'ra-3',
        'quality-grade-4', 'da-tol-4', 'b-tol-4', 'sn-tol-upper-4', 'sn-tol-lower-4', 'df-allowance-4', 'dm-4', 'k-spanned-4', 'ra-4',
        'aw-tol-1', 'aw-tol-2', 'aw-tol-3',
        'reference-gear-val', 'calc-operating-mode-val',
        'speed-1', 'torque-1', 'power-1',
        'speed-2', 'torque-2', 'power-2',
        'speed-3', 'torque-3', 'power-3',
        'speed-4', 'torque-4', 'power-4',
        'use-load-spectrum',
        'target-life-hours', 'ka-factor', 'k-gamma-factor', 'reversed-bending-check',
        'lube-type', 'viscosity-grade', 'oil-temp', 'lube-method', 'fzg-scuffing-stage', 'mp-oil-grade', 'viscosity-100',
        'torque', 'speed',
        'mod-load-percent', 'mod-input-speed-rpm', 'mod-opt-objective', 'mod-sens-manual-check', 'mod-sens-manual-val', 'mod-helix-sens-manual-check', 'mod-helix-sens-manual-val', 'mod-misalign-manual-check', 'mod-misalign-manual-val',
        'mod-type-1', 'mod-tip-en-1', 'mod-ca-1', 'mod-dca-1', 'mod-root-en-1', 'mod-cf-1', 'mod-dcf-1', 'mod-crown-1', 'mod-dcrown-1', 'mod-helix-type-1', 'mod-cbeta-1', 'mod-chbeta-1', 'mod-cend-1', 'mod-lend-1',
        'mod-type-2', 'mod-tip-en-2', 'mod-ca-2', 'mod-dca-2', 'mod-root-en-2', 'mod-cf-2', 'mod-dcf-2', 'mod-crown-2', 'mod-dcrown-2', 'mod-helix-type-2', 'mod-cbeta-2', 'mod-chbeta-2', 'mod-cend-2', 'mod-lend-2',
        'mod-type-3', 'mod-tip-en-3', 'mod-ca-3', 'mod-dca-3', 'mod-root-en-3', 'mod-cf-3', 'mod-dcf-3', 'mod-crown-3', 'mod-dcrown-3', 'mod-helix-type-3', 'mod-cbeta-3', 'mod-chbeta-3', 'mod-cend-3', 'mod-lend-3',
        'mod-type-4', 'mod-tip-en-4', 'mod-ca-4', 'mod-dca-4', 'mod-root-en-4', 'mod-cf-4', 'mod-dcf-4', 'mod-crown-4', 'mod-dcrown-4', 'mod-helix-type-4', 'mod-cbeta-4', 'mod-chbeta-4', 'mod-cend-4', 'mod-lend-4',
        'insp-g1-drive-flank', 'insp-steps-per-mesh', 'insp-replace-fma', 'insp-reverse-check',
        'backlash-housing-mat', 'backlash-housing-cte', 'backlash-temp-ref', 'backlash-temp-min', 'backlash-temp-max', 'backlash-temp-delta'
    ];

    for (let gi = 1; gi <= 4; gi++) {
        fields.push(
            `rollout-offset-${gi}`, `rollout-alpha-pr-${gi}`, `rollout-residual-${gi}`,
            `insp-same-flank-${gi}`,
            `insp-pr-fr-${gi}`, `insp-pr-fpl-${gi}`, `insp-pr-fpr-${gi}`, `insp-pr-sfpl-${gi}`, `insp-pr-sfpr-${gi}`, `insp-pr-seed-${gi}`
        );
        for (let ord = 1; ord <= 4; ord++) {
            fields.push(`insp-pr-hEn-${ord}-${gi}`, `insp-pr-hType-${ord}-${gi}`, `insp-pr-hAmp-${ord}-${gi}`, `insp-pr-hPhi-${ord}-${gi}`);
        }
        ['R', 'L'].forEach(F => {
            fields.push(
                `insp-prof-fh-${F}-${gi}`, `insp-prof-ff-${F}-${gi}`, `insp-prof-vh-${F}-${gi}`,
                `insp-prof-dstart-${F}-${gi}`, `insp-prof-dend-${F}-${gi}`, `insp-prof-lam-${F}-${gi}`, `insp-prof-phi-${F}-${gi}`,
                `insp-prof-vmode-${F}-${gi}`, `insp-prof-vord-${F}-${gi}`, `insp-prof-vph-${F}-${gi}`,
                `insp-hel-fh-${F}-${gi}`, `insp-hel-ff-${F}-${gi}`, `insp-hel-cb-${F}-${gi}`, `insp-hel-vh-${F}-${gi}`,
                `insp-hel-conv-${F}-${gi}`, `insp-hel-dir-${F}-${gi}`, `insp-hel-ystart-${F}-${gi}`, `insp-hel-yend-${F}-${gi}`,
                `insp-hel-lam-${F}-${gi}`, `insp-hel-phi-${F}-${gi}`,
                `insp-hel-vmode-${F}-${gi}`, `insp-hel-vord-${F}-${gi}`, `insp-hel-vph-${F}-${gi}`
            );
        });
    }

    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            const config = gearConfig ? gearConfig.value : 'pair';

            const gear3Fields = [
                'z3', 'b3', 'x3-input-mode', 'x3', 'di3', 'hole-circle-3', 'hole-diameter-3', 'num-holes-3', 'dsh-3', 'l-span-3', 's-offset-3', 'mount-type-3', 'mat3', 'mat-qual-3', 'mat-hard-3', 'core-hard-3', 'chd-3',
                'speed-3', 'torque-3', 'power-3',
                'tool-type-3', 'alpha-p0-3', 'cutter-teeth-3', 'cutter-x0-3', 'reference-profile-3', 'dedendum-coeff-3', 'root-radius-coeff-3', 'addendum-coeff-3', 'tip-alteration-3',
                'quality-grade-3', 'da-tol-3', 'b-tol-3', 'sn-tol-upper-3', 'sn-tol-lower-3', 'df-allowance-3', 'dm-3', 'k-spanned-3',
                'mod-type-3', 'mod-tip-en-3', 'mod-ca-3', 'mod-dca-3', 'mod-root-en-3', 'mod-cf-3', 'mod-dcf-3', 'mod-crown-3', 'mod-dcrown-3', 'mod-helix-type-3', 'mod-cbeta-3', 'mod-chbeta-3', 'mod-cend-3', 'mod-lend-3',
                'rollout-offset-3', 'rollout-alpha-pr-3', 'rollout-residual-3'
            ];

            const gear4Fields = [
                'z4', 'b4', 'x4-input-mode', 'x4', 'di4', 'hole-circle-4', 'hole-diameter-4', 'num-holes-4', 'dsh-4', 'l-span-4', 's-offset-4', 'mount-type-4', 'mat4', 'mat-qual-4', 'mat-hard-4', 'core-hard-4', 'chd-4',
                'speed-4', 'torque-4', 'power-4',
                'tool-type-4', 'alpha-p0-4', 'cutter-teeth-4', 'cutter-x0-4', 'reference-profile-4', 'dedendum-coeff-4', 'root-radius-coeff-4', 'addendum-coeff-4', 'tip-alteration-4',
                'quality-grade-4', 'da-tol-4', 'b-tol-4', 'sn-tol-upper-4', 'sn-tol-lower-4', 'df-allowance-4', 'dm-4', 'k-spanned-4',
                'mod-type-4', 'mod-tip-en-4', 'mod-ca-4', 'mod-dca-4', 'mod-root-en-4', 'mod-cf-4', 'mod-dcf-4', 'mod-crown-4', 'mod-dcrown-4', 'mod-helix-type-4', 'mod-cbeta-4', 'mod-chbeta-4', 'mod-cend-4', 'mod-lend-4',
                'rollout-offset-4', 'rollout-alpha-pr-4', 'rollout-residual-4'
            ];

            if (config === 'pair') {
                [...gear3Fields, ...gear4Fields, 'aw2', 'aw3', 'aw-tol-2', 'aw-tol-3'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) {
                        if (el.type === 'checkbox') el.checked = false;
                        else el.value = '';
                    }
                });
            } else if (config === '3-train' || config === 'planetary') {
                [...gear4Fields, 'aw3', 'aw-tol-3'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) {
                        if (el.type === 'checkbox') el.checked = false;
                        else el.value = '';
                    }
                });
            }

            let csvContent = "Field,Value\n";
            if (typeof Units !== 'undefined' && typeof Units.getSystem === 'function') {
                csvContent += `unit-system,${Units.getSystem()}\n`;
            }
            fields.forEach(f => {
                const input = document.getElementById(f);
                let val = '';
                if (input) {
                    val = input.type === 'checkbox' ? (input.checked ? 'true' : 'false') : input.value;
                }
                csvContent += `${f},${val}\n`;
            });

            // Save Load Spectrum bins as semicolon/pipe-delimited string (no commas)
            const spectrumState = (typeof window.getLoadSpectrumState === 'function')
                ? window.getLoadSpectrumState()
                : { bins: [] };
            const serializedBins = (spectrumState.bins || [])
                .map(b => `${b.frequency};${b.torqueFactor};${b.speedFactor}`)
                .join('|');
            csvContent += `load-spectrum-bins,${serializedBins}\n`;

            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            const projNameInput = document.getElementById('project-name');
            const projNameVal = projNameInput ? projNameInput.value.trim() : "";
            const exportFileName = projNameVal ? `${projNameVal}.csv` : "gear_design_data.csv";
            link.setAttribute("href", url);
            link.setAttribute("download", exportFileName);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        });
    }

    if (dropZone && fileInput) {
        dropZone.addEventListener('click', () => fileInput.click());

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, preventDefaults, false);
            document.body.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }

        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
        });

        dropZone.addEventListener('drop', (e) => {
            let files = e.dataTransfer.files;
            if (files.length) handleFile(files[0]);
        });

        fileInput.addEventListener('change', function () {
            if (this.files.length) handleFile(this.files[0]);
        });
    }

    // Snapshot initial post-init DOM defaults once so presets and preliminary sizing can cleanly reset missing fields
    let initialFieldDefaults = null;
    function captureInitialDefaults() {
        if (initialFieldDefaults) return;
        initialFieldDefaults = {};
        fields.forEach(f => {
            const input = document.getElementById(f);
            if (!input) return;
            if (input.type === 'checkbox') {
                initialFieldDefaults[f] = { type: 'checkbox', checked: input.checked };
            } else if (input.tagName === 'SELECT') {
                initialFieldDefaults[f] = {
                    type: 'select',
                    value: input.value,
                    selectedIndex: input.selectedIndex >= 0 ? input.selectedIndex : 0
                };
            } else {
                initialFieldDefaults[f] = { type: 'input', value: input.value };
            }
        });
    }
    // Capture after main.js finishes initializing dynamic dropdowns (like materials)
    setTimeout(captureInitialDefaults, 0);

    function resetCalculatorDefaults() {
        captureInitialDefaults();
        fields.forEach(f => {
            const input = document.getElementById(f);
            if (!input) return;
            const def = initialFieldDefaults && initialFieldDefaults[f];
            if (input.type === 'checkbox') {
                input.checked = def ? def.checked : (
                    f.startsWith('mod-tip-en-') ||
                    f.startsWith('mod-root-en-') ||
                    f.startsWith('insp-same-flank-') ||
                    f === 'insp-replace-fma' ||
                    f.startsWith('insp-pr-hEn-1-')
                );
            } else if (input.tagName === 'SELECT') {
                if (def && def.value !== '' && Array.from(input.options).some(o => o.value === def.value)) {
                    input.value = def.value;
                } else if (input.options.length > 0) {
                    input.selectedIndex = (def && def.selectedIndex >= 0 && def.selectedIndex < input.options.length)
                        ? def.selectedIndex : 0;
                }
            } else {
                input.value = def ? def.value : '';
                if (f.startsWith('alpha-p0-') || f.startsWith('cutter-x0-')) {
                    delete input.dataset.userModified;
                    delete input.dataset.recValue;
                }
                if (typeof Units !== 'undefined' && typeof Units.clearInputCache === 'function') {
                    Units.clearInputCache(input);
                }
            }
        });
        if (typeof window.setLoadSpectrumBins === 'function') {
            window.setLoadSpectrumBins([{ frequency: 1.0, torqueFactor: 1.0, speedFactor: 1.0 }]);
        }
        if (typeof window.syncSpectrumToggleUI === 'function') {
            window.syncSpectrumToggleUI();
        }
    }

    function importCsvText(text, options = {}) {
        const lines = text.split(/\r?\n/);

        // Detect unit-system first (defaults to 'metric' for CSVs without one)
        let csvUnitSystem = 'metric';
        for (const rawLine of lines) {
            const cols = rawLine.split(',');
            if (cols.length >= 2 && cols[0].trim() === 'unit-system') {
                csvUnitSystem = cols[1].trim() || 'metric';
                break;
            }
        }
        if (typeof Units !== 'undefined' && typeof Units.setSystem === 'function') {
            Units.setSystem(csvUnitSystem, { convertInputs: false, recalculate: false, persist: true });
        }

        // Reset all fields to their clean defaults before applying CSV values
        resetCalculatorDefaults();

        lines.forEach(line => {
            const cols = line.split(',');
            if (cols.length >= 2) {
                const id = cols[0].trim();
                const val = cols[1].trim();
                if (id === 'load-spectrum-bins' && val) {
                    const parsed = val.split('|').map(item => {
                        const p = item.split(';');
                        if (p.length >= 3) {
                            const f = parseFloat(p[0]);
                            const t = parseFloat(p[1]);
                            const s = parseFloat(p[2]);
                            if (!isNaN(f) && !isNaN(t) && !isNaN(s)) {
                                return { frequency: f, torqueFactor: t, speedFactor: s };
                            }
                        }
                        return null;
                    }).filter(Boolean);
                    if (parsed.length > 0 && typeof window.setLoadSpectrumBins === 'function') {
                        window.setLoadSpectrumBins(parsed);
                    }
                } else if (fields.includes(id) && document.getElementById(id)) {
                    const input = document.getElementById(id);
                    if (input.type === 'checkbox') {
                        input.checked = (val === 'true' || val === '1');
                    } else if (id.startsWith('mod-type-') && (val === 'tip' || val === 'root' || val === 'tip-root')) {
                        const gNum = id.replace('mod-type-', '');
                        input.value = 'tip-root-linear';
                        const tipEn = document.getElementById('mod-tip-en-' + gNum);
                        const rootEn = document.getElementById('mod-root-en-' + gNum);
                        if (tipEn) { tipEn.checked = (val !== 'root'); tipEn.dispatchEvent(new Event('change')); }
                        if (rootEn) { rootEn.checked = (val !== 'tip'); rootEn.dispatchEvent(new Event('change')); }
                    } else if (input.tagName === 'SELECT') {
                        if (val !== '' && Array.from(input.options).some(o => o.value === val)) {
                            input.value = val;
                        }
                    } else {
                        input.value = val;
                    }
                    input.dispatchEvent(new Event('change'));
                }
            }
        });
        if (typeof window.syncSpectrumToggleUI === 'function') {
            window.syncSpectrumToggleUI();
        }
        if (gearConfig) gearConfig.dispatchEvent(new Event('change'));
        if (options.recalculate !== false && calcAllBtn) {
            calcAllBtn.click();
        }
    }

    window.resetCalculatorDefaults = resetCalculatorDefaults;
    window.importCsvText = importCsvText;

    function handleFile(file) {
        if (!file.name.endsWith('.csv')) {
            alert('Please upload a valid CSV file.');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            importCsvText(e.target.result);
        };
        reader.readAsText(file);
    }
});
