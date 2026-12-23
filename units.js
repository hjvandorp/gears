/**
 * units.js — Centralized Metric / US Customary unit system for Gear Design Calculator.
 *
 * Architecture:
 *   All internal ISO calculations (ISO 21771, ISO 1328, ISO 6336-1..6, modifications,
 *   2D/3D geometry caches) remain strictly in canonical Metric SI units:
 *     length: mm, pitch: m_n (mm), micro: μm, torque: Nm, power: kW,
 *     stress: MPa, force: N, lineload: N/mm, velocity: m/s, temp: °C.
 *
 *   This module provides the boundary layer for:
 *     - Reading DOM inputs as canonical Metric values
 *     - Losslessly converting DOM inputs when toggling Metric <-> US Customary
 *     - Formatting canonical Metric outputs with appropriate precision & unit suffixes
 *     - Synchronizing static & declarative HTML labels/placeholders/tooltips
 */
(function (root) {
    'use strict';

    const STORAGE_KEY = 'gear-design-unit-system';

    const MM_PER_IN = 25.4;
    const UM_PER_MIL = 25.4;
    const NM_PER_LBFFT = 1.3558179483314004;
    const HP_PER_KW = 1.3410220895950279;
    const MPA_PER_KSI = 6.894757293168361;
    const N_PER_LBF = 4.4482216152605;
    const LBFIN_PER_NMM = MM_PER_IN / N_PER_LBF; // 5.710147154735817
    const FPM_PER_MS = 60 / 0.3048;              // 196.8503937007874

    const QUANTITIES = {
        length: {
            metric: { label: 'mm', html: 'mm', decimals: 3 },
            us:     { label: 'in', html: 'in', decimals: 4 },
            fromMetric: v => v / MM_PER_IN,
            toMetric:   v => v * MM_PER_IN,
            scaleFactor: 1 / MM_PER_IN
        },
        lengthCoarse: {
            metric: { label: 'mm', html: 'mm', decimals: 2 },
            us:     { label: 'in', html: 'in', decimals: 3 },
            fromMetric: v => v / MM_PER_IN,
            toMetric:   v => v * MM_PER_IN,
            scaleFactor: 1 / MM_PER_IN
        },
        pitch: {
            metric: { label: 'mm', html: 'mm', decimals: 3 },
            us:     { label: '1/in', html: '1/in', decimals: 3 },
            fromMetric: v => (v > 0 ? MM_PER_IN / v : NaN),
            toMetric:   v => (v > 0 ? MM_PER_IN / v : NaN),
            scaleFactor: null // non-linear reciprocal
        },
        micro: {
            metric: { label: 'µm', html: '&mu;m', decimals: 1 },
            us:     { label: 'mil', html: 'mil', decimals: 2 },
            fromMetric: v => v / UM_PER_MIL,
            toMetric:   v => v * UM_PER_MIL,
            scaleFactor: 1 / UM_PER_MIL
        },
        roughness: {
            metric: { label: 'µm', html: '&mu;m', decimals: 2 },
            us:     { label: 'µin', html: '&mu;in', decimals: 1 },
            fromMetric: v => v * (1000 / MM_PER_IN),
            toMetric:   v => v * (MM_PER_IN / 1000),
            scaleFactor: 1000 / MM_PER_IN
        },
        torque: {
            metric: { label: 'Nm', html: 'Nm', decimals: 2 },
            us:     { label: 'lbf-ft', html: 'lbf-ft', decimals: 2 },
            fromMetric: v => v / NM_PER_LBFFT,
            toMetric:   v => v * NM_PER_LBFFT,
            scaleFactor: 1 / NM_PER_LBFFT
        },
        power: {
            metric: { label: 'kW', html: 'kW', decimals: 2 },
            us:     { label: 'hp', html: 'hp', decimals: 2 },
            fromMetric: v => v * HP_PER_KW,
            toMetric:   v => v / HP_PER_KW,
            scaleFactor: HP_PER_KW
        },
        stress: {
            metric: { label: 'MPa', html: 'MPa', decimals: 1 },
            us:     { label: 'ksi', html: 'ksi', decimals: 2 },
            fromMetric: v => v / MPA_PER_KSI,
            toMetric:   v => v * MPA_PER_KSI,
            scaleFactor: 1 / MPA_PER_KSI
        },
        force: {
            metric: { label: 'N', html: 'N', decimals: 1 },
            us:     { label: 'lbf', html: 'lbf', decimals: 1 },
            fromMetric: v => v / N_PER_LBF,
            toMetric:   v => v * N_PER_LBF,
            scaleFactor: 1 / N_PER_LBF
        },
        lineload: {
            metric: { label: 'N/mm', html: 'N/mm', decimals: 1 },
            us:     { label: 'lbf/in', html: 'lbf/in', decimals: 1 },
            fromMetric: v => v * LBFIN_PER_NMM,
            toMetric:   v => v / LBFIN_PER_NMM,
            scaleFactor: LBFIN_PER_NMM
        },
        velocity: {
            metric: { label: 'm/s', html: 'm/s', decimals: 2 },
            us:     { label: 'fpm', html: 'fpm', decimals: 1 },
            fromMetric: v => v * FPM_PER_MS,
            toMetric:   v => v / FPM_PER_MS,
            scaleFactor: FPM_PER_MS
        },
        temp: {
            metric: { label: '°C', html: '&deg;C', decimals: 1 },
            us:     { label: '°F', html: '&deg;F', decimals: 1 },
            fromMetric: v => (v * 9) / 5 + 32,
            toMetric:   v => ((v - 32) * 5) / 9,
            scaleFactor: null // affine
        },
        tempDelta: {
            metric: { label: '°C', html: '&deg;C', decimals: 1 },
            us:     { label: '°F', html: '&deg;F', decimals: 1 },
            fromMetric: v => (v * 9) / 5,
            toMetric:   v => (v * 5) / 9,
            scaleFactor: 9 / 5
        },
        cte: {
            metric: { label: '×10⁻⁶/°C', html: '&times;10<sup>&minus;6</sup>/&deg;C', decimals: 1 },
            us:     { label: '×10⁻⁶/°F', html: '&times;10<sup>&minus;6</sup>/&deg;F', decimals: 2 },
            fromMetric: v => (v * 5) / 9,
            toMetric:   v => (v * 9) / 5,
            scaleFactor: 5 / 9
        },
        stiffness: {
            metric: { label: 'N/(mm·µm)', html: 'N/(mm&middot;&mu;m)', decimals: 2 },
            us:     { label: 'lbf/(in·mil)', html: 'lbf/(in&middot;mil)', decimals: 1 },
            fromMetric: v => v * LBFIN_PER_NMM * UM_PER_MIL,
            toMetric:   v => v / (LBFIN_PER_NMM * UM_PER_MIL),
            scaleFactor: LBFIN_PER_NMM * UM_PER_MIL
        }
    };

    // Registry of all dimensional DOM <input> elements for automatic conversion & tracking
    const INPUT_REGISTRY = {
        'module': {
            type: 'pitch',
            inputDecimals: { metric: 4, us: 4 },
            attrs: {
                metric: { min: '0.50', step: '0.50', placeholder: 'e.g., 2.5' },
                us:     { min: '0.5',  step: 'any',  placeholder: 'e.g., 10' }
            }
        },
        'aw1': { type: 'length', inputDecimals: { metric: 4, us: 5 }, attrs: { metric: { placeholder: 'e.g., 100.0' }, us: { placeholder: 'e.g., 4.000' } } },
        'aw2': { type: 'length', inputDecimals: { metric: 4, us: 5 }, attrs: { metric: { placeholder: 'e.g., 100.0' }, us: { placeholder: 'e.g., 4.000' } } },
        'aw3': { type: 'length', inputDecimals: { metric: 4, us: 5 }, attrs: { metric: { placeholder: 'e.g., 100.0' }, us: { placeholder: 'e.g., 4.000' } } },
        'aw-tol-1': { type: 'length', inputDecimals: { metric: 4, us: 5 } },
        'aw-tol-2': { type: 'length', inputDecimals: { metric: 4, us: 5 } },
        'aw-tol-3': { type: 'length', inputDecimals: { metric: 4, us: 5 } },
        'oil-temp': { type: 'temp', inputDecimals: { metric: 1, us: 1 }, attrs: { metric: { placeholder: 'e.g., 70' }, us: { placeholder: 'e.g., 158' } } },
        'backlash-housing-cte': { type: 'cte', inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.1', placeholder: 'e.g., 11.5' }, us: { step: '0.05', placeholder: 'e.g., 6.39' } } },
        'backlash-temp-ref':    { type: 'temp', inputDecimals: { metric: 1, us: 1 }, attrs: { metric: { step: '1', placeholder: '20' }, us: { step: '1', placeholder: '68' } } },
        'backlash-temp-min':    { type: 'temp', inputDecimals: { metric: 1, us: 1 }, attrs: { metric: { step: '1', placeholder: '-20' }, us: { step: '1', placeholder: '-4' } } },
        'backlash-temp-max':    { type: 'temp', inputDecimals: { metric: 1, us: 1 }, attrs: { metric: { step: '1', placeholder: '85' }, us: { step: '1', placeholder: '185' } } },
        'backlash-temp-delta':  { type: 'tempDelta', inputDecimals: { metric: 1, us: 1 }, attrs: { metric: { step: '1', placeholder: '10' }, us: { step: '1', placeholder: '18' } } },
        'mod-sens-manual-val':       { type: 'micro', inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5', placeholder: 'Auto: max(40% ffαT, 2.5 µm)' }, us: { step: '0.05', placeholder: 'Auto: max(40% ffαT, 0.10 mil)' } } },
        'mod-helix-sens-manual-val': { type: 'micro', inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5', placeholder: 'Auto: max(40% ffβT, 2.5 µm)' }, us: { step: '0.05', placeholder: 'Auto: max(40% ffβT, 0.10 mil)' } } },
        'mod-misalign-manual-val':   { type: 'micro', inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } }
    };

    for (let i = 1; i <= 4; i++) {
        INPUT_REGISTRY[`b${i}`]             = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`di${i}`]            = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`hole-circle-${i}`]  = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`hole-diameter-${i}`]= { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`dsh-${i}`]          = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`l-span-${i}`]       = {
            type: 'length',
            inputDecimals: { metric: 3, us: 4 },
            attrs: {
                metric: { placeholder: 'Default: 2 × b + 40' },
                us:     { placeholder: 'Default: 2 × b + 1.575' }
            }
        };
        INPUT_REGISTRY[`s-offset-${i}`]     = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`tip-alteration-${i}`]= { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`da-tol-${i}`]       = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`b-tol-${i}`]        = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`sn-tol-upper-${i}`] = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`sn-tol-lower-${i}`] = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`df-allowance-${i}`] = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`rollout-offset-${i}`] = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`rollout-residual-${i}`] = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`dm-${i}`]           = { type: 'length', inputDecimals: { metric: 4, us: 5 } };
        INPUT_REGISTRY[`ra-${i}`]           = { type: 'roughness', inputDecimals: { metric: 2, us: 1 }, attrs: { metric: { step: '0.05', placeholder: '0.8' }, us: { step: '1', placeholder: '31.5' } } };
        INPUT_REGISTRY[`chd-${i}`]          = {
            type: 'length',
            inputDecimals: { metric: 3, us: 4 },
            attrs: {
                metric: { step: '0.05', placeholder: 'Default: 0.2 × mn' },
                us:     { step: '0.005', placeholder: 'Default: 0.2 / Pnd' }
            }
        };
        INPUT_REGISTRY[`torque-${i}`]       = { type: 'torque', inputDecimals: { metric: 2, us: 2 } };
        INPUT_REGISTRY[`power-${i}`]        = { type: 'power',  inputDecimals: { metric: 2, us: 2 } };
        INPUT_REGISTRY[`mod-ca-${i}`]       = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`mod-cf-${i}`]       = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`mod-crown-${i}`]    = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`mod-cbeta-${i}`]    = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`mod-chbeta-${i}`]   = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`mod-cend-${i}`]     = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`mod-dca-${i}`]      = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`mod-dcf-${i}`]      = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`mod-dcrown-${i}`]   = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        INPUT_REGISTRY[`mod-lend-${i}`]     = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
        // Inspection tab inputs
        INPUT_REGISTRY[`insp-pr-fr-${i}`]   = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`insp-pr-fpl-${i}`]  = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`insp-pr-fpr-${i}`]  = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`insp-pr-sfpl-${i}`] = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        INPUT_REGISTRY[`insp-pr-sfpr-${i}`] = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
        ['R', 'L'].forEach(F => {
            INPUT_REGISTRY[`insp-prof-fh-${F}-${i}`]           = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-prof-ff-${F}-${i}`]           = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-prof-vh-${F}-${i}`]           = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-prof-match-target-${F}-${i}`] = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-prof-dstart-${F}-${i}`]       = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
            INPUT_REGISTRY[`insp-prof-dend-${F}-${i}`]         = { type: 'length', inputDecimals: { metric: 3, us: 4 } };
            INPUT_REGISTRY[`insp-prof-lam-${F}-${i}`]          = { type: 'length', inputDecimals: { metric: 2, us: 3 } };
            INPUT_REGISTRY[`insp-hel-fh-${F}-${i}`]            = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-hel-ff-${F}-${i}`]            = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-hel-cb-${F}-${i}`]            = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-hel-vh-${F}-${i}`]            = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-hel-match-target-${F}-${i}`]  = { type: 'micro',  inputDecimals: { metric: 1, us: 2 }, attrs: { metric: { step: '0.5' }, us: { step: '0.05' } } };
            INPUT_REGISTRY[`insp-hel-ystart-${F}-${i}`]        = { type: 'length', inputDecimals: { metric: 2, us: 3 } };
            INPUT_REGISTRY[`insp-hel-yend-${F}-${i}`]          = { type: 'length', inputDecimals: { metric: 2, us: 3 } };
            INPUT_REGISTRY[`insp-hel-lam-${F}-${i}`]           = { type: 'length', inputDecimals: { metric: 2, us: 3 } };
        });
    }

    let currentSystem = 'metric';
    let isConvertingInputs = false;
    const changeListeners = [];

    function normalizeSystem(sys) {
        if (!sys) return 'metric';
        const s = String(sys).trim().toLowerCase();
        if (s === 'us' || s === 'us-customary' || s === 'imperial' || s === 'in' || s === 'inch' || s === 'inches') {
            return 'us';
        }
        return 'metric';
    }

    function getSystem() {
        return currentSystem;
    }

    function isUS() {
        return currentSystem === 'us';
    }

    function isMetric() {
        return currentSystem === 'metric';
    }

    function getQuantity(type) {
        const q = QUANTITIES[type];
        if (!q) {
            throw new Error(`Units: unknown quantity type "${type}"`);
        }
        return q;
    }

    function fromMetric(metricVal, type) {
        if (metricVal === null || metricVal === undefined || isNaN(metricVal)) return NaN;
        if (currentSystem === 'metric') return metricVal;
        return getQuantity(type).fromMetric(metricVal);
    }

    function toMetric(displayVal, type) {
        if (displayVal === null || displayVal === undefined || isNaN(displayVal)) return NaN;
        if (currentSystem === 'metric') return displayVal;
        return getQuantity(type).toMetric(displayVal);
    }

    function label(type) {
        return getQuantity(type)[currentSystem].label;
    }

    function htmlLabel(type) {
        return getQuantity(type)[currentSystem].html;
    }

    function defaultDecimals(type) {
        return getQuantity(type)[currentSystem].decimals;
    }

    /**
     * Format a canonical Metric value for display in the active unit system.
     * @param {number} metricVal
     * @param {string} type - quantity key (length, pitch, micro, torque, power, stress, force, lineload, velocity, temp)
     * @param {number|object} [opts] - number of decimals (for metric; US adds +1 for length/micro) or { decimals, metricDecimals, usDecimals, withUnit = true, html = false }
     */
    function format(metricVal, type, opts) {
        if (metricVal === null || metricVal === undefined || !isFinite(metricVal)) return '--';
        const val = fromMetric(metricVal, type);
        if (!isFinite(val)) return '--';

        let dec = defaultDecimals(type);
        let withUnit = true;
        let useHtml = false;

        if (typeof opts === 'number') {
            if (currentSystem === 'metric') {
                dec = opts;
            } else {
                // Add 1 decimal place for length/micro/stress when converting from mm/um/MPa to in/mil/ksi
                dec = (type === 'length' || type === 'lengthCoarse' || type === 'micro' || type === 'stress')
                    ? opts + 1
                    : opts;
            }
        } else if (opts && typeof opts === 'object') {
            if (currentSystem === 'metric' && opts.metricDecimals !== undefined) {
                dec = opts.metricDecimals;
            } else if (currentSystem === 'us' && opts.usDecimals !== undefined) {
                dec = opts.usDecimals;
            } else if (opts.decimals !== undefined) {
                dec = opts.decimals;
            }
            if (opts.withUnit !== undefined) withUnit = opts.withUnit;
            if (opts.html !== undefined) useHtml = opts.html;
        }

        const numStr = val.toFixed(dec);
        if (!withUnit) return numStr;
        const unitStr = useHtml ? htmlLabel(type) : label(type);
        return type === 'temp' ? `${numStr}${unitStr}` : `${numStr} ${unitStr}`;
    }

    /**
     * Format a canonical Metric number without unit suffix.
     */
    function formatNum(metricVal, type, opts) {
        if (typeof opts === 'number') {
            const dec = (currentSystem === 'us' && (type === 'length' || type === 'lengthCoarse' || type === 'micro' || type === 'stress'))
                ? opts + 1
                : opts;
            return format(metricVal, type, { decimals: dec, withUnit: false });
        }
        return format(metricVal, type, Object.assign({}, opts || {}, { withUnit: false }));
    }

    /**
     * Format a number cleanly for an <input type="number"> value (no trailing zeros).
     */
    function formatForInput(val, maxDecimals) {
        if (!isFinite(val)) return '';
        const rounded = Number(val.toFixed(maxDecimals));
        // Avoid "-0"
        return Object.is(rounded, -0) ? '0' : String(rounded);
    }

    /**
     * Read a dimensional DOM <input> and return its canonical Metric value (or NaN if blank/invalid).
     * Uses cached high-precision dataset.metricVal when available so toggling is lossless.
     */
    function readInputMetric(idOrEl, typeOverride) {
        const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
        if (!el) return NaN;
        const rawStr = (el.value ?? '').trim();
        if (rawStr === '') return NaN;

        const reg = INPUT_REGISTRY[el.id];
        const type = typeOverride || (reg && reg.type) || 'length';

        // If dataset.metricVal was cached for this exact displayed string, use it directly
        if (el.dataset.metricVal !== undefined && el.dataset.metricVal !== '' && el.dataset.displayStr === rawStr) {
            const cached = parseFloat(el.dataset.metricVal);
            if (isFinite(cached)) return cached;
        }

        const parsed = parseFloat(rawStr);
        if (!isFinite(parsed)) return NaN;
        const metricVal = toMetric(parsed, type);
        if (isFinite(metricVal)) {
            el.dataset.metricVal = String(metricVal);
            el.dataset.displayStr = rawStr;
        }
        return metricVal;
    }

    /**
     * Programmatically set a dimensional DOM <input> from a canonical Metric value.
     */
    function setInputMetric(idOrEl, metricVal, typeOverride, decimalsOverride) {
        const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
        if (!el) return;
        if (metricVal === null || metricVal === undefined || metricVal === '' || !isFinite(metricVal)) {
            el.value = '';
            delete el.dataset.metricVal;
            delete el.dataset.displayStr;
            return;
        }
        const reg = INPUT_REGISTRY[el.id];
        const type = typeOverride || (reg && reg.type) || 'length';
        const dispVal = fromMetric(metricVal, type);
        const dec = decimalsOverride !== undefined
            ? decimalsOverride
            : (reg && reg.inputDecimals ? reg.inputDecimals[currentSystem] : defaultDecimals(type));
        const dispStr = formatForInput(dispVal, dec);
        el.value = dispStr;
        el.dataset.metricVal = String(metricVal);
        el.dataset.displayStr = dispStr;
    }

    /**
     * Read a canonical Metric value from a display output element (prefers dataset.metricVal, falls back to converting textContent).
     */
    function readOutputMetric(idOrEl, type) {
        const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
        if (!el) return NaN;
        if (el.dataset.metricVal !== undefined && el.dataset.metricVal !== '') {
            const cached = parseFloat(el.dataset.metricVal);
            if (isFinite(cached)) return cached;
        }
        const txt = (el.textContent || '').trim();
        if (!txt || txt === '--') return NaN;
        const parsed = parseFloat(txt);
        if (!isFinite(parsed)) return NaN;
        return toMetric(parsed, type);
    }

    /**
     * Clear cached metricVal on an input (e.g., on CSV clear or manual edit).
     */
    function clearInputCache(el) {
        if (!el) return;
        delete el.dataset.metricVal;
        delete el.dataset.displayStr;
    }

    /**
     * Convert all registered dimensional inputs from oldSystem to newSystem in-place.
     */
    function convertAllInputs(oldSystem, newSystem) {
        if (oldSystem === newSystem || typeof document === 'undefined') return;
        isConvertingInputs = true;
        try {
            Object.keys(INPUT_REGISTRY).forEach(id => {
                const el = document.getElementById(id);
                if (!el) return;
                const reg = INPUT_REGISTRY[id];
                const rawStr = (el.value ?? '').trim();

                if (rawStr !== '') {
                    // Resolve high-precision canonical metric value under oldSystem
                    let metricVal = NaN;
                    if (el.dataset.metricVal !== undefined && el.dataset.metricVal !== '' && el.dataset.displayStr === rawStr) {
                        metricVal = parseFloat(el.dataset.metricVal);
                    }
                    if (!isFinite(metricVal)) {
                        const parsed = parseFloat(rawStr);
                        if (isFinite(parsed)) {
                            const q = getQuantity(reg.type);
                            metricVal = (oldSystem === 'metric') ? parsed : q.toMetric(parsed);
                        }
                    }

                    if (isFinite(metricVal)) {
                        const q = getQuantity(reg.type);
                        const newDisp = (newSystem === 'metric') ? metricVal : q.fromMetric(metricVal);
                        if (isFinite(newDisp)) {
                            const dec = reg.inputDecimals ? reg.inputDecimals[newSystem] : q[newSystem].decimals;
                            const dispStr = formatForInput(newDisp, dec);
                            el.value = dispStr;
                            el.dataset.metricVal = String(metricVal);
                            el.dataset.displayStr = dispStr;
                        }
                    }
                } else {
                    clearInputCache(el);
                }
            });
        } finally {
            isConvertingInputs = false;
        }
    }

    /**
     * Update all static/declarative unit labels, placeholders, attributes, and toggle buttons.
     */
    function syncLabels() {
        if (typeof document === 'undefined') return;

        // 1. Update toggle buttons
        const metricBtn = document.getElementById('unit-metric-btn');
        const usBtn = document.getElementById('unit-us-btn');
        if (metricBtn) {
            metricBtn.classList.toggle('active', currentSystem === 'metric');
            metricBtn.setAttribute('aria-pressed', String(currentSystem === 'metric'));
        }
        if (usBtn) {
            usBtn.classList.toggle('active', currentSystem === 'us');
            usBtn.setAttribute('aria-pressed', String(currentSystem === 'us'));
        }

        // 2. Update <span data-unit="..."> tokens
        document.querySelectorAll('[data-unit]').forEach(el => {
            const type = el.getAttribute('data-unit');
            if (QUANTITIES[type]) {
                el.innerHTML = htmlLabel(type);
            }
        });

        // 3. Update elements with explicit metric / us HTML templates
        const labelAttr = currentSystem === 'metric' ? 'data-label-metric' : 'data-label-us';
        document.querySelectorAll(`[${labelAttr}]`).forEach(el => {
            el.innerHTML = el.getAttribute(labelAttr);
        });

        // 4. Update elements with explicit metric / us titles
        const titleAttr = currentSystem === 'metric' ? 'data-title-metric' : 'data-title-us';
        document.querySelectorAll(`[${titleAttr}]`).forEach(el => {
            el.setAttribute('title', el.getAttribute(titleAttr));
        });

        // 5. Update registered input attributes (min, step, placeholder)
        Object.keys(INPUT_REGISTRY).forEach(id => {
            const reg = INPUT_REGISTRY[id];
            if (!reg.attrs || !reg.attrs[currentSystem]) return;
            const el = document.getElementById(id);
            if (!el) return;
            const attrMap = reg.attrs[currentSystem];
            Object.keys(attrMap).forEach(k => {
                el.setAttribute(k, attrMap[k]);
            });
        });
    }

    /**
     * Attach lightweight listeners to all registered inputs so manual edits invalidate/update cached metricVal.
     */
    function bindInputTracking() {
        if (typeof document === 'undefined') return;
        Object.keys(INPUT_REGISTRY).forEach(id => {
            const el = document.getElementById(id);
            if (!el || el.dataset.unitsBound === '1') return;
            el.dataset.unitsBound = '1';
            const reg = INPUT_REGISTRY[id];
            const onEdit = () => {
                if (isConvertingInputs) return;
                const rawStr = (el.value ?? '').trim();
                if (rawStr === '') {
                    clearInputCache(el);
                    return;
                }
                const parsed = parseFloat(rawStr);
                if (isFinite(parsed)) {
                    const metricVal = toMetric(parsed, reg.type);
                    if (isFinite(metricVal)) {
                        el.dataset.metricVal = String(metricVal);
                        el.dataset.displayStr = rawStr;
                    }
                } else {
                    clearInputCache(el);
                }
            };
            el.addEventListener('input', onEdit);
            el.addEventListener('change', onEdit);
        });
    }

    function onChange(fn) {
        if (typeof fn === 'function') changeListeners.push(fn);
    }

    /**
     * Switch active unit system.
     * @param {'metric'|'us'} newSys
     * @param {object} [opts]
     * @param {boolean} [opts.convertInputs=true] - Convert existing DOM input values in-place
     * @param {boolean} [opts.recalculate=true] - Trigger Calculate All & listeners
     * @param {boolean} [opts.persist=true] - Save preference to localStorage
     */
    function setSystem(newSys, opts) {
        const options = Object.assign({ convertInputs: true, recalculate: true, persist: true }, opts || {});
        const target = normalizeSystem(newSys);
        const prev = currentSystem;

        if (options.convertInputs && prev !== target) {
            convertAllInputs(prev, target);
        } else if (!options.convertInputs && prev !== target && typeof document !== 'undefined') {
            // Clear caches when switching without converting (e.g., before CSV import)
            Object.keys(INPUT_REGISTRY).forEach(id => {
                clearInputCache(document.getElementById(id));
            });
        }

        currentSystem = target;

        if (options.persist && typeof localStorage !== 'undefined') {
            try { localStorage.setItem(STORAGE_KEY, currentSystem); } catch (_) { /* ignore */ }
        }

        syncLabels();

        changeListeners.forEach(fn => {
            try { fn(currentSystem, prev, options); } catch (e) { console.error('Units listener error:', e); }
        });

        if (options.recalculate && typeof document !== 'undefined') {
            const calcAllBtn = document.getElementById('calc-all-btn');
            if (calcAllBtn) calcAllBtn.click();
        }
    }

    function init() {
        if (typeof localStorage !== 'undefined') {
            try {
                const saved = localStorage.getItem(STORAGE_KEY);
                if (saved) currentSystem = normalizeSystem(saved);
            } catch (_) { /* ignore */ }
        }

        if (typeof document === 'undefined') return;

        bindInputTracking();
        syncLabels();

        // If restored system is US Customary and default HTML values exist (e.g., oil-temp="70"),
        // convert default Metric HTML values on initial load so UI matches US Customary.
        if (currentSystem === 'us') {
            convertAllInputs('metric', 'us');
        }

        const metricBtn = document.getElementById('unit-metric-btn');
        const usBtn = document.getElementById('unit-us-btn');
        if (metricBtn) {
            metricBtn.addEventListener('click', () => {
                if (currentSystem !== 'metric') setSystem('metric', { convertInputs: true, recalculate: true });
            });
        }
        if (usBtn) {
            usBtn.addEventListener('click', () => {
                if (currentSystem !== 'us') setSystem('us', { convertInputs: true, recalculate: true });
            });
        }
    }

    const Units = {
        MM_PER_IN,
        UM_PER_MIL,
        NM_PER_LBFFT,
        HP_PER_KW,
        MPA_PER_KSI,
        N_PER_LBF,
        LBFIN_PER_NMM,
        FPM_PER_MS,
        QUANTITIES,
        INPUT_REGISTRY,
        normalizeSystem,
        getSystem,
        isUS,
        isMetric,
        fromMetric,
        toMetric,
        label,
        htmlLabel,
        defaultDecimals,
        format,
        formatNum,
        formatForInput,
        readInputMetric,
        readOutputMetric,
        setInputMetric,
        clearInputCache,
        convertAllInputs,
        syncLabels,
        bindInputTracking,
        onChange,
        setSystem,
        init
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = Units;
    } else {
        root.Units = Units;
        if (typeof document !== 'undefined') {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', init);
            } else {
                init();
            }
        }
    }
})(typeof window !== 'undefined' ? window : globalThis);
