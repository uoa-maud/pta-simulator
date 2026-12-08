import { FREQUENCIES, clampLevel, standardOcclusionRow, occlusionPreset } from './utils.js';

/**
 * Patient parameter model — deliberately mirrors the underlying physiological
 * model used by the source simulator (ptascript.js update()/plotpoint()), not
 * a simplified AC/BC-threshold-only table. This lets a supervisor construct a
 * "patient" the same way Wilding's tool does: true cochlear reserve per ear,
 * a conductive component that only attenuates the *ipsilateral* AC/insert path,
 * a cross-hearing (interaural attenuation) row for the contralateral cochlea,
 * and per-ear ascending/descending hysteresis + psychometric function width
 * that drive the simulated response variability.
 *
 * Per Claude.MD, the AC transducer has two forms with different interaural
 * attenuation: Headphone (flat 40dB) and Insertphone (frequency-dependent,
 * 60dB <=1000Hz / 50dB >1000Hz). Each therefore needs its own
 * "cochlea contra (cross)" row rather than sharing one flat IAA value — the
 * insertphone's steeper low-frequency IAA can let a student cross-hear a
 * response that the flat headphone IAA would suggest is masked, and getting
 * that wrong is exactly the kind of trap this simulator exists to teach.
 */

function flatRow(value) {
  const row = {};
  FREQUENCIES.forEach((f) => { row[f] = value; });
  return row;
}

// Row from { freq: dB } with any frequency not listed at 0.
function rowFrom(values) {
  const row = {};
  FREQUENCIES.forEach((f) => { row[f] = values[f] ?? 0; });
  return row;
}

function slopingRow(base, highBoost) {
  const row = {};
  FREQUENCIES.forEach((f, i) => {
    const ratio = i / (FREQUENCIES.length - 1);
    row[f] = clampLevel(base + highBoost * ratio);
  });
  return row;
}

function headphoneCrossDefault() {
  return flatRow(40);
}

function insertphoneCrossDefault() {
  const row = {};
  FREQUENCIES.forEach((f) => { row[f] = f <= 1000 ? 60 : 50; });
  return row;
}

// Delay between tone onset and the patient's response (and between tone
// offset and the response ending), drawn uniformly from [minMs, maxMs] on
// every presentation. 400–600ms matches the source simulator; a wider or
// later range gives a slow / hesitant responder.
export const DEFAULT_RESPONSE_LATENCY = { minMs: 400, maxMs: 600 };
export const LATENCY_MAX_MS = 3000;
export const LATENCY_STEP_MS = 50;

function clampLatency(ms) {
  const n = Number.isFinite(Number(ms)) ? Number(ms) : 0;
  return Math.min(LATENCY_MAX_MS, Math.max(0, Math.round(n / LATENCY_STEP_MS) * LATENCY_STEP_MS));
}

// Unreliable-responder model (optional; null = a reliable patient who only
// responds to tones they hear, as before). Each value is a probability 0-1:
//   falseResponse      chance of pressing on a presentation they didn't hear
//   rhythmic           extra chance when the last few tones came at a steady,
//                      predictable interval
//   afterMaskerChange  extra chance within 1.5 s of the masker being raised
//                      (and the chance of pressing at the masker change itself)
// Re-instructing the patient halves all of these for the next 20 presentations.
export const RELIABILITY_KEYS = ['falseResponse', 'rhythmic', 'afterMaskerChange'];

export function normalizeReliability(r) {
  if (!r || typeof r !== 'object') return null;
  const out = {};
  RELIABILITY_KEYS.forEach((k) => {
    const n = Number(r[k]);
    out[k] = Number.isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 100) / 100)) : 0;
  });
  return RELIABILITY_KEYS.some((k) => out[k] > 0) ? out : null;
}

// Transducer artefacts (dB taken off what an AC earphone delivers in this ear,
// both to this cochlea and across the head), per transducer. They change the
// measured AC (and the masker this earphone delivers) but not the true
// hearing, so the audiogram check still expects the true thresholds.
// See ARTEFACT_PRESETS for the clinical patterns.
export const TRANSDUCERS = ['headphone', 'insertphone'];

export const ARTEFACT_PRESETS = {
  none: { label: 'None', transducer: null, row: {} },
  // Supra-aural cushion folds the cartilaginous canal: mostly high frequencies.
  collapse: { label: 'Collapsing canal (supra-aural headphones)', transducer: 'headphone',
    row: { 1000: 5, 1500: 10, 2000: 15, 3000: 20, 4000: 25, 6000: 25, 8000: 20 } },
  // Patent grommet or perforation: the insert drives the middle-ear/mastoid
  // volume too, so less low-frequency pressure (Voss et al. 2000: 5-25 dB < 500 Hz).
  grommet: { label: 'Grommet / perforation (inserts)', transducer: 'insertphone',
    row: { 250: 20, 500: 15, 750: 10, 1000: 5 } },
  // Mastoid bowl: 3-15 dB low, up to 35 dB 1-4 kHz (Voss et al. 2000).
  bowl: { label: 'Mastoid bowl (inserts)', transducer: 'insertphone',
    row: { 250: 15, 500: 10, 750: 10, 1000: 15, 1500: 20, 2000: 25, 3000: 25, 4000: 20, 6000: 10, 8000: 5 } },
  // Loose or shallow foam tip: low-frequency leak.
  leak: { label: 'Leaking insert tip', transducer: 'insertphone',
    row: { 250: 20, 500: 10, 750: 5 } },
};

function defaultArtefacts() {
  return { headphone: flatRow(0), insertphone: flatRow(0) };
}

function defaultEarParams(cochlearRow) {
  return {
    cochlear: cochlearRow,
    ipsiConductive: flatRow(0),
    // dB subtracted from a BC tone reaching this cochlea (e.g. Carhart's
    // notch), separate from the cochlear threshold.
    bcAttenuation: flatRow(0),
    ascDescDiff: flatRow(2),
    psychWidth: flatRow(4),
    transducerArtefact: defaultArtefacts(),
  };
}

function buildPatient({ right, left } = {}) {
  return {
    right: defaultEarParams(right ?? flatRow(0)),
    left: defaultEarParams(left ?? flatRow(0)),
    crossIAA: {
      headphone: headphoneCrossDefault(),
      insertphone: insertphoneCrossDefault(),
    },
    // BC occlusion effect: dB added to a BC tone reaching the cochlea of an
    // ear covered by the AC transducer (the masking earphone), separately
    // for headphones and inserts.
    occlusion: {
      headphone: standardOcclusionRow('headphone'),
      insertphone: standardOcclusionRow('insertphone'),
    },
    responseLatency: { ...DEFAULT_RESPONSE_LATENCY },
    reliability: null,
  };
}

// Cases saved before these fields existed (JSON files, share links, Wilding
// imports) get the defaults: no BC attenuation, standard occlusion effect.
function normalizePatient(p) {
  ['right', 'left'].forEach((ear) => {
    if (!p[ear].bcAttenuation) p[ear].bcAttenuation = flatRow(0);
    const a = p[ear].transducerArtefact ?? {};
    p[ear].transducerArtefact = {
      headphone: a.headphone ?? flatRow(0),
      insertphone: a.insertphone ?? flatRow(0),
    };
  });
  p.occlusion = {
    headphone: p.occlusion?.headphone ?? standardOcclusionRow('headphone'),
    insertphone: p.occlusion?.insertphone ?? standardOcclusionRow('insertphone'),
  };
  p.reliability = normalizeReliability(p.reliability);
  return p;
}

export const PRESETS = {
  normal: {
    label: 'Normal Hearing',
    generate: () => buildPatient({ right: flatRow(0), left: flatRow(0) }),
  },
  conductive: {
    label: 'Conductive Loss (bilateral)',
    generate: () => {
      const p = buildPatient({ right: flatRow(5), left: flatRow(5) });
      p.right.ipsiConductive = flatRow(40);
      p.left.ipsiConductive = flatRow(40);
      return p;
    },
  },
  sensorineural: {
    label: 'Sensorineural Loss (sloping, bilateral)',
    generate: () => buildPatient({ right: slopingRow(20, 50), left: slopingRow(20, 50) }),
  },
  mixed: {
    label: 'Mixed Loss (bilateral)',
    generate: () => {
      const p = buildPatient({ right: flatRow(35), left: flatRow(35) });
      p.right.ipsiConductive = flatRow(30);
      p.left.ipsiConductive = flatRow(30);
      return p;
    },
  },
  unilateral: {
    label: 'Unilateral Severe (left) / Normal (right)',
    generate: () => buildPatient({ right: flatRow(10), left: flatRow(80) }),
  },
  // Right otosclerosis: normal cochlea, a conductive loss that is greatest at
  // low frequencies, and a Carhart notch (BC transmission loss peaking at
  // 2 kHz) so BC dips without any cochlear loss. Left ear normal.
  otosclerosis: {
    label: 'Otosclerosis (right) with Carhart notch',
    generate: () => {
      const p = buildPatient({ right: flatRow(10), left: flatRow(10) });
      p.right.ipsiConductive = rowFrom({ 250: 40, 500: 40, 750: 35, 1000: 35, 1500: 30, 2000: 25, 3000: 25, 4000: 20, 6000: 15, 8000: 15 });
      p.right.bcAttenuation = rowFrom({ 500: 5, 750: 5, 1000: 10, 1500: 10, 2000: 15, 3000: 10, 4000: 5 });
      return p;
    },
  },
  // Right superior semicircular canal dehiscence (third window): normal
  // cochlea, a low-frequency AC loss (conductive row) and a BC gain
  // (negative BC transmission loss), giving a low-frequency air-bone gap
  // with supranormal BC. The middle ear is normal (Type A, reflexes present).
  sscd: {
    label: 'SSCD (right) – low-frequency air–bone gap, supranormal BC',
    generate: () => {
      const p = buildPatient({ right: flatRow(0), left: flatRow(0) });
      p.right.ipsiConductive = rowFrom({ 250: 30, 500: 25, 750: 15, 1000: 10 });
      p.right.bcAttenuation = rowFrom({ 250: -10, 500: -10, 750: -5, 1000: -5 });
      return p;
    },
  },
};

export function createPatientModel(initial) {
  let patient = normalizePatient(initial ?? PRESETS.normal.generate());

  function getParam(ear, param, freq) {
    return patient[ear][param][freq];
  }

  function setParam(ear, param, freq, value) {
    patient[ear][param][freq] = clampLevel(value);
  }

  function getCrossIAA(transducer, freq) {
    return patient.crossIAA[transducer][freq];
  }

  function setCrossIAA(transducer, freq, value) {
    patient.crossIAA[transducer][freq] = clampLevel(value);
  }

  function getOcclusion(transducer, freq) {
    return patient.occlusion[transducer][freq];
  }

  function setOcclusion(transducer, freq, value) {
    patient.occlusion[transducer][freq] = clampLevel(value);
  }

  // preset: 'standard', 25, 50, 75, 90 or 'random' (see utils.js occlusionPreset).
  function applyOcclusionPreset(preset) {
    patient.occlusion = occlusionPreset(preset);
  }

  // Patients loaded from older JSON files / share links / Wilding imports
  // have no responseLatency, so fall back to the default range.
  function getResponseLatency() {
    return patient.responseLatency ?? { ...DEFAULT_RESPONSE_LATENCY };
  }

  function setResponseLatency(minMs, maxMs) {
    const min = clampLatency(minMs);
    patient.responseLatency = { minMs: min, maxMs: Math.max(min, clampLatency(maxMs)) };
  }

  function getTransducerArtefact(ear, transducer, freq) {
    return patient[ear].transducerArtefact?.[transducer]?.[freq] ?? 0;
  }

  function setTransducerArtefact(ear, transducer, freq, value) {
    patient[ear].transducerArtefact[transducer][freq] = clampLevel(value);
  }

  // Replace one ear's artefact for the preset's transducer (or clear both for 'none').
  function applyArtefactPreset(ear, name) {
    const preset = ARTEFACT_PRESETS[name];
    if (!preset) throw new Error(`Unknown artefact preset: ${name}`);
    if (!preset.transducer) {
      patient[ear].transducerArtefact = defaultArtefacts();
      return;
    }
    patient[ear].transducerArtefact[preset.transducer] = rowFrom(preset.row);
  }

  function getReliability() {
    return patient.reliability ?? null;
  }

  function setReliability(r) {
    patient.reliability = normalizeReliability(r);
  }

  /**
   * Approximate single-number threshold, for callers (masking-required flag,
   * summary displays) that don't need the full hysteresis/jitter model:
   * BC threshold == cochlear reserve + BC attenuation; AC threshold == cochlear reserve + ipsi conductive.
   */
  function getThreshold(ear, mode, freq) {
    const cochlear = getParam(ear, 'cochlear', freq);
    if (mode === 'BC') return clampLevel(cochlear + getParam(ear, 'bcAttenuation', freq));
    return clampLevel(cochlear + getParam(ear, 'ipsiConductive', freq));
  }

  function loadPreset(name) {
    if (!PRESETS[name]) throw new Error(`Unknown preset: ${name}`);
    patient = normalizePatient(PRESETS[name].generate());
  }

  function loadPatient(newPatient) {
    patient = normalizePatient(newPatient);
  }

  function getPatient() {
    return patient;
  }

  return {
    getParam,
    setParam,
    getCrossIAA,
    setCrossIAA,
    getOcclusion,
    setOcclusion,
    applyOcclusionPreset,
    getResponseLatency,
    setResponseLatency,
    getReliability,
    setReliability,
    getTransducerArtefact,
    setTransducerArtefact,
    applyArtefactPreset,
    getThreshold,
    loadPreset,
    loadPatient,
    getPatient,
  };
}
