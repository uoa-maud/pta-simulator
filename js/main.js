import { createPatientModel, PRESETS, ARTEFACT_PRESETS } from './patient-model.js';
import { createAudiometerEngine } from './audiometer-engine.js';
import { wireUi } from './ui-controls.js';
import { buildThresholdEditor } from './threshold-editor.js';
import { createPresentationLog } from './presentation-log.js';
import { checkAudiogram } from './audiogram-check.js';
import { reviewMethod } from './method-review.js';
import { createAnnotationStore, attachAnnotator, buildAnnotationToolbar, drawAnnotations } from './annotations.js';
import { MASKING_PROTOCOLS, getMaskingProtocol, setMaskingProtocol } from './masking-protocol.js';
import { createMaskingChartStore, drawMaskingChart, guideLevels, seriesKey, seriesLabel, findPlateau, autoMaskingSeries } from './masking-chart.js';
import { exportJson, importJson } from './json-io.js';
import { buildShareUrl, readShareUrl, applyShareData } from './share-link.js';
import { exportPdf } from './pdf-export.js';
import { createTimer } from './timer.js';
import { wireKeyboardShortcuts } from './keyboard-shortcuts.js';
import { initFullscreenLandscape, initRotateHint, initFullscreenButton } from './viewport-fullscreen.js';
import { parseWildingLink } from './wilding-import.js';
import { initGutterDrawer } from './gutter-drawer.js';
import { resolveLibraryUrl, loadCaseFromUrl, saveLibraryConfig, loadLibraryConfig } from './case-library.js';
import { applySession } from './session-serializer.js';
import { createPatientView } from './patient-view.js';

initFullscreenLandscape();
initRotateHint();
initFullscreenButton();

const patientModel = createPatientModel();
const engine = createAudiometerEngine(patientModel);

const dom = {
  stimulusLevel: document.getElementById('stimulus-level'),
  stimulusLabel: document.getElementById('stimulus-label'),
  stimulusPanel: document.querySelector('.display-bar__stimulus'),
  maskingPanel: document.querySelector('.display-bar__masking'),
  freqReadout: document.getElementById('freq-readout'),
  freqPanel: document.getElementById('freq-panel'),
  freqHintReadout: document.getElementById('freq-hint-readout'),
  hintsSwitch: document.getElementById('hints-switch'),
  maskingLevel: document.getElementById('masking-level'),
  maskingLabel: document.getElementById('masking-label'),
  earButtons: Array.from(document.querySelectorAll('[data-ear]')),
  modeButtons: Array.from(document.querySelectorAll('[data-mode]')),
  transducerButtons: Array.from(document.querySelectorAll('.transducer-toggle button')),
  transducerSwitch: document.getElementById('transducer-switch'),
  maskOnBtn: document.getElementById('mask-on-btn'),
  maskOffBtn: document.getElementById('mask-off-btn'),
  maskingRequiredFlag: document.getElementById('masking-required-flag'),
  hintsStatusFlag: document.getElementById('hints-status-flag'),
  soundStatusFlag: document.getElementById('sound-status-flag'),
  levelUpBtn: document.getElementById('level-up'),
  levelDownBtn: document.getElementById('level-down'),
  freqPrevBtn: document.getElementById('freq-prev'),
  freqNextBtn: document.getElementById('freq-next'),
  maskUpBtn: document.getElementById('mask-up'),
  maskDownBtn: document.getElementById('mask-down'),
  noResponseBtn: document.getElementById('no-response-btn'),
  reinstructBtn: document.getElementById('reinstruct-btn'),
  storeBtn: document.getElementById('store-btn'),
  deletePointBtn: document.getElementById('delete-point-btn'),
  presentBtn: document.getElementById('present-btn'),
  canvasRight: document.getElementById('audiogram-canvas-right'),
  canvasLeft: document.getElementById('audiogram-canvas-left'),
  wrapLeft: document.getElementById('wrap-left'),
  canvasCombinedHidden: document.getElementById('audiogram-canvas-combined'),
  chartViewEl: document.getElementById('chart-view'),
  chartViewButtons: Array.from(document.querySelectorAll('[data-chartview]')),
  presetSelect: document.getElementById('preset-select'),
  soundSwitch: document.getElementById('sound-switch'),
  directionSwitch: document.getElementById('direction-switch'),
  visualDetails: document.getElementById('visual-details'),
  visual: {
    right: {
      tone: document.getElementById('visual-right-tone'),
      masker: document.getElementById('visual-right-masker'),
      threshold: document.getElementById('visual-right-threshold'),
      response: document.getElementById('visual-right-response'),
      last: document.getElementById('visual-right-last'),
    },
    left: {
      tone: document.getElementById('visual-left-tone'),
      masker: document.getElementById('visual-left-masker'),
      threshold: document.getElementById('visual-left-threshold'),
      response: document.getElementById('visual-left-response'),
      last: document.getElementById('visual-left-last'),
    },
  },
};

const builtInPresetsGroup = document.createElement('optgroup');
builtInPresetsGroup.label = 'Built-in Presets';
Object.entries(PRESETS).forEach(([key, preset]) => {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = preset.label;
  builtInPresetsGroup.appendChild(opt);
});
dom.presetSelect.appendChild(builtInPresetsGroup);

// Manual on/off switch for the bundled OSCA practice cases below — flip to
// false to hide the group again once students shouldn't see it by default.
const SHOW_OSCA_PRACTICE_CASES = true;
const oscaPracticeCases = [
  { label: 'OSCA Practice Case 1', url: 'cases/osca-practice/case-1.json' },
  { label: 'OSCA Practice Case 2', url: 'cases/osca-practice/case-2.json' },
  { label: 'OSCA Practice Case 3', url: 'cases/osca-practice/case-3.json' },
  { label: 'OSCA Practice Case 4', url: 'cases/osca-practice/case-4.json' },
];

// PTF practice cases (fictional): generated by uoa-maud/case-maker
// cases/ptf-2026/build.mjs; NOT locked (exam mode would hide Check and teaching feedback). The same patients are in
// the history, speech, immittance and play simulators' practice-case lists.
const SHOW_PTF_PRACTICE_CASES = true;
const ptfPracticeCases = [
  { label: 'PTF case 1 – Aroha, 38', url: 'cases/ptf-2026/ptf01.json' },
  { label: 'PTF case 2 – Tevita, 61', url: 'cases/ptf-2026/ptf02.json' },
  { label: 'PTF case 3 – Barry, 69', url: 'cases/ptf-2026/ptf03.json' },
  { label: 'PTF case 4 – Sandra, 52', url: 'cases/ptf-2026/ptf04.json' },
  { label: 'PTF case 5 – Mei, 54', url: 'cases/ptf-2026/ptf05.json' },
  { label: 'PTF case 6 – Joan, 81', url: 'cases/ptf-2026/ptf06.json' },
  { label: 'PTF case 7 – Mr Wong, 77', url: 'cases/ptf-2026/ptf07.json' },
  { label: 'PTF case 8 – Hemi, 45', url: 'cases/ptf-2026/ptf08.json' },
];

// Class Case Library: a supervisor-published set of cases (see
// js/case-library.js), listed as a second optgroup and applied via the
// full session schema (patient + storedPoints + locked) rather than
// patientModel.loadPreset(), which only sets physiology.
let libraryOptgroup = null;
let libraryCasesByValue = new Map();

function rebuildLibraryOptgroup(library) {
  if (libraryOptgroup) libraryOptgroup.remove();
  Array.from(libraryCasesByValue.keys())
    .filter((key) => key.startsWith('lib:'))
    .forEach((key) => libraryCasesByValue.delete(key));
  if (!library || !library.cases || library.cases.length === 0) return;
  libraryOptgroup = document.createElement('optgroup');
  libraryOptgroup.label = library.label || 'Class Cases';
  library.cases.forEach((c, i) => {
    const value = `lib:${i}`;
    libraryCasesByValue.set(value, c);
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = c.label;
    libraryOptgroup.appendChild(opt);
  });
  dom.presetSelect.appendChild(libraryOptgroup);
}

if (SHOW_OSCA_PRACTICE_CASES) {
  const oscaOptgroup = document.createElement('optgroup');
  oscaOptgroup.label = 'OSCA Practice Cases';
  oscaPracticeCases.forEach((c, i) => {
    const value = `osca:${i}`;
    libraryCasesByValue.set(value, c);
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = c.label;
    oscaOptgroup.appendChild(opt);
  });
  dom.presetSelect.appendChild(oscaOptgroup);
}

if (SHOW_PTF_PRACTICE_CASES) {
  const ptfOptgroup = document.createElement('optgroup');
  ptfOptgroup.label = 'PTF Practice Cases (fictional)';
  ptfPracticeCases.forEach((c, i) => {
    const value = `ptf:${i}`;
    libraryCasesByValue.set(value, c);
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = c.label;
    ptfOptgroup.appendChild(opt);
  });
  dom.presetSelect.appendChild(ptfOptgroup);
}

// A JSON import, share link, or Wilding import loads a patient that isn't
// any of the dropdown's own options — leaving the Preset field showing
// whatever built-in preset was last selected would be actively misleading
// about which patient is actually active. Instead we inject a one-off
// option carrying the loaded case's own name (or a generic fallback when
// none is available, e.g. Wilding links don't carry a patient name) and
// select it; it's removed again the moment the user picks a real preset
// or library case, so it never lingers as a dead entry in the list.
let loadedCaseOption = null;

function setActiveLoadedCase(label) {
  if (!loadedCaseOption) {
    loadedCaseOption = document.createElement('option');
    loadedCaseOption.value = 'loaded';
    dom.presetSelect.prepend(loadedCaseOption);
  }
  loadedCaseOption.textContent = label;
  dom.presetSelect.value = 'loaded';
}

function clearActiveLoadedCase() {
  if (loadedCaseOption) {
    loadedCaseOption.remove();
    loadedCaseOption = null;
  }
}

dom.presetSelect.addEventListener('change', async () => {
  const value = dom.presetSelect.value;
  clearActiveLoadedCase();
  const libraryCase = libraryCasesByValue.get(value);
  if (libraryCase) {
    caseLibraryStatus.textContent = `Loading "${libraryCase.label}"…`;
    caseLibraryStatus.classList.remove('error');
    try {
      const data = await loadCaseFromUrl(libraryCase.url);
      applySession(data, { patientModel, engine });
      ui.refreshChart();
      editor.render();
      applyLockState(data.locked);
      caseLibraryStatus.textContent = `Loaded "${libraryCase.label}".`;
    } catch (err) {
      caseLibraryStatus.textContent = err.message;
      caseLibraryStatus.classList.add('error');
    }
    return;
  }
  patientModel.loadPreset(value);
  engine.clearStoredPoints();
});

const presentationLog = createPresentationLog();
const audiogramNotes = createAnnotationStore();
const ui = wireUi({ engine, patientModel, dom, presentationLog, annotations: audiogramNotes });

// ── Audiogram annotations ──
const annotateBtn = document.getElementById('annotate-btn');
const audiogramToolbar = document.getElementById('audiogram-annotation-toolbar');
const audiogramNoteSettings = buildAnnotationToolbar(audiogramToolbar, audiogramNotes);
let annotatingAudiogram = false;
annotateBtn.addEventListener('click', () => {
  annotatingAudiogram = !annotatingAudiogram;
  annotateBtn.setAttribute('aria-pressed', String(annotatingAudiogram));
  audiogramToolbar.hidden = !annotatingAudiogram;
  [dom.canvasRight, dom.canvasLeft].forEach((c) => c.classList.toggle('annotating', annotatingAudiogram));
});
audiogramNotes.onChange(() => ui.refreshChart());
attachAnnotator(dom.canvasRight, {
  store: audiogramNotes,
  isActive: () => annotatingAudiogram,
  getSettings: audiogramNoteSettings,
  view: () => (ui.getChartView() === 'split' ? 'right' : 'combined'),
  redraw: (preview) => ui.refreshChart(preview),
});
attachAnnotator(dom.canvasLeft, {
  store: audiogramNotes,
  isActive: () => annotatingAudiogram,
  getSettings: audiogramNoteSettings,
  view: 'left',
  redraw: (preview) => ui.refreshChart(preview),
});

const patientDialog = document.getElementById('patient-dialog');
const editor = buildThresholdEditor({
  patientModel,
  tbody: document.querySelector('#threshold-table tbody'),
  thead: document.getElementById('threshold-table-head'),
  onChange: () => ui.refreshChart(),
});

const WILDING_UNLOCK_PASSWORD = '1234';
let thresholdsLocked = false;
const patientView = createPatientView({ engine, isExamMode: () => thresholdsLocked });
let lockClickCount = 0;
let lockClickResetTimer = null;
const LOCK_CLICK_THRESHOLD = 5;
const LOCK_CLICK_WINDOW_MS = 2000;

document.getElementById('edit-thresholds-btn').addEventListener('click', () => {
  if (thresholdsLocked) {
    lockClickCount += 1;
    clearTimeout(lockClickResetTimer);
    lockClickResetTimer = setTimeout(() => { lockClickCount = 0; }, LOCK_CLICK_WINDOW_MS);
    if (lockClickCount >= LOCK_CLICK_THRESHOLD) {
      lockClickCount = 0;
      clearTimeout(lockClickResetTimer);
      const entered = window.prompt('Enter the password to unlock editing:');
      if (entered === WILDING_UNLOCK_PASSWORD) unlockThresholds();
    }
    return;
  }
  editor.render();
  renderLatency();
  renderReliability();
  patientDialog.showModal();
});

const latencyMin = document.getElementById('latency-min');
const latencyMax = document.getElementById('latency-max');
const latencyPreset = document.getElementById('latency-preset');
function renderLatency() {
  const { minMs, maxMs } = patientModel.getResponseLatency();
  latencyMin.value = minMs;
  latencyMax.value = maxMs;
  latencyPreset.value = '';
}
function applyLatency(minMs, maxMs) {
  patientModel.setResponseLatency(minMs, maxMs);
  renderLatency();
}
latencyMin.addEventListener('change', () => applyLatency(latencyMin.value, Math.max(latencyMin.value, latencyMax.value)));
latencyMax.addEventListener('change', () => applyLatency(Math.min(latencyMin.value, latencyMax.value), latencyMax.value));
latencyPreset.addEventListener('change', () => {
  if (!latencyPreset.value) return;
  const [minMs, maxMs] = latencyPreset.value.split(',').map(Number);
  applyLatency(minMs, maxMs);
});
const artefactPresetSelect = document.getElementById('artefact-preset');
Object.entries(ARTEFACT_PRESETS).forEach(([value, { label }]) => {
  artefactPresetSelect.appendChild(Object.assign(document.createElement('option'), { value, textContent: label }));
});
document.getElementById('artefact-apply-btn').addEventListener('click', () => {
  patientModel.applyArtefactPreset(document.getElementById('artefact-ear').value, artefactPresetSelect.value);
  editor.render();
});

const relInputs = { falseResponse: document.getElementById('rel-false'), rhythmic: document.getElementById('rel-rhythm'), afterMaskerChange: document.getElementById('rel-masker') };
const relPreset = document.getElementById('rel-preset');
function renderReliability() {
  const r = patientModel.getReliability() ?? {};
  Object.entries(relInputs).forEach(([k, el]) => { el.value = Math.round((r[k] ?? 0) * 100); });
  relPreset.value = '';
}
function applyReliability(values) {
  patientModel.setReliability(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v) / 100])));
  renderReliability();
}
Object.values(relInputs).forEach((el) => el.addEventListener('change', () => {
  applyReliability(Object.fromEntries(Object.entries(relInputs).map(([k, input]) => [k, input.value])));
}));
relPreset.addEventListener('change', () => {
  if (!relPreset.value) return;
  const [falseResponse, rhythmic, afterMaskerChange] = relPreset.value.split(',').map(Number);
  applyReliability({ falseResponse, rhythmic, afterMaskerChange });
});
document.getElementById('close-dialog-btn').addEventListener('click', () => patientDialog.close());
document.getElementById('occlusion-preset-btn').addEventListener('click', () => {
  const value = document.getElementById('occlusion-preset').value;
  patientModel.applyOcclusionPreset(/^\d+$/.test(value) ? Number(value) : value);
  editor.render();
});

const shareDialog = document.getElementById('share-dialog');
document.getElementById('share-btn').addEventListener('click', () => shareDialog.showModal());
document.getElementById('close-share-dialog-btn').addEventListener('click', () => shareDialog.close());

const logDialog = document.getElementById('log-dialog');
const logTableBody = document.querySelector('#log-table tbody');
const logTableHead = document.getElementById('log-table-head');
const logSummary = document.getElementById('log-summary');

function renderPresentationLog() {
  if (!logDialog.open) return;
  logTableHead.innerHTML = '';
  presentationLog.columns.forEach(([name]) => {
    const th = document.createElement('th');
    th.textContent = name;
    logTableHead.appendChild(th);
  });
  const entries = presentationLog.getEntries();
  logTableBody.innerHTML = '';
  entries.forEach((entry) => {
    const tr = document.createElement('tr');
    presentationLog.columns.forEach(([, get]) => {
      const td = document.createElement('td');
      td.textContent = get(entry);
      tr.appendChild(td);
    });
    logTableBody.appendChild(tr);
  });
  const tones = entries.filter((e) => !e.noTone);
  const responses = tones.filter((e) => e.response !== 'None').length;
  const noTonePresses = entries.filter((e) => e.response === 'Pressed with no tone').length;
  logSummary.textContent = tones.length
    ? `${tones.length} presentation${tones.length === 1 ? '' : 's'}, ${responses} with a response`
      + (noTonePresses ? `, ${noTonePresses} press${noTonePresses === 1 ? '' : 'es'} with no tone.` : '.')
    : 'No tones presented yet.';
}

presentationLog.onChange(renderPresentationLog);
document.getElementById('log-btn').addEventListener('click', () => {
  logDialog.showModal();
  renderPresentationLog();
});
document.getElementById('close-log-dialog-btn').addEventListener('click', () => logDialog.close());
document.getElementById('log-reset-btn').addEventListener('click', () => {
  if (presentationLog.getEntries().length && !window.confirm('Clear the presentation log? Download the CSV first if you need it.')) return;
  presentationLog.reset();
});
document.getElementById('log-download-btn').addEventListener('click', () => {
  const blob = new Blob([presentationLog.toCsv()], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const name = patientInfo.name.value.trim() || 'pta';
  a.href = url;
  a.download = `${name.replace(/\s+/g, '_')}-presentation-log.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

const maskingChart = createMaskingChartStore();
const maskingChartDialog = document.getElementById('masking-chart-dialog');
const maskingChartSelect = document.getElementById('masking-chart-series');
const maskingChartMode = document.getElementById('masking-chart-mode');
const maskingChartCanvas = document.getElementById('masking-chart-canvas');
const plotMaskingBtn = document.getElementById('plot-masking-btn');
let maskingChartKey = null;
const maskingNotes = createAnnotationStore(); // items tagged with their curve key
let annotatingMaskingChart = false;
let maskingNotePreview = null;

function renderMaskingChart() {
  if (!maskingChartDialog.open) return;
  const auto = maskingChartMode.value === 'auto';
  const autoSeries = auto ? autoMaskingSeries(presentationLog.getEntries().filter((e) => !e.noTone)) : null;
  const keys = auto ? [...autoSeries.keys()] : maskingChart.keys();
  const s = engine.getState();
  const current = seriesKey(s.testEar, s.testMode, s.freq);
  if (auto && keys.includes(current)) maskingChartKey = current;
  if (!keys.includes(maskingChartKey)) maskingChartKey = keys[keys.length - 1] ?? null;
  maskingChartSelect.innerHTML = '';
  keys.forEach((k) => maskingChartSelect.appendChild(new Option(seriesLabel(k), k, false, k === maskingChartKey)));
  maskingChartSelect.disabled = !keys.length;
  const points = !maskingChartKey ? [] : (auto ? autoSeries.get(maskingChartKey).points : maskingChart.get(maskingChartKey));
  const presentations = auto && maskingChartKey ? autoSeries.get(maskingChartKey).presentations : [];
  const guides = maskingChartKey ? guideLevels(maskingChartKey, engine.getStoredPoints(), s.transducer) : null;
  drawMaskingChart(maskingChartCanvas, { key: maskingChartKey, points, presentations, guides, transducer: s.transducer });
  const notes = maskingNotes.items().concat(maskingNotePreview ? [maskingNotePreview] : []).filter((n) => n.view === maskingChartKey);
  drawAnnotations(maskingChartCanvas.getContext('2d'), notes, maskingChartCanvas.clientWidth || 640, maskingChartCanvas.clientHeight || 420);
  const plateau = findPlateau(points);
  document.getElementById('masking-chart-summary').textContent = !maskingChartKey
    ? (auto ? 'Turn masking on and present tones: the chart builds itself.' : 'Press Plot masking (P) to add a point.')
    : `${points.length} masker level${points.length === 1 ? '' : 's'} with a ${auto ? 'confirmed ' : ''}threshold. ${plateau ? `${plateau.short ? 'Short plateau' : 'Plateau'} at ${plateau.threshold} dB HL (${plateau.span} dB, masker ${plateau.from}–${plateau.to}).${plateau.short ? ' Acceptable only for a masking dilemma or over-masking.' : ''}${plateau.risesAfter !== null ? ` Threshold rises from masker ${plateau.risesAfter}: possible over-masking.` : ''}` : 'No plateau yet.'}`;
  document.getElementById('masking-chart-undo-btn').disabled = auto || !maskingChart.canUndo();
  document.getElementById('masking-chart-clear-btn').disabled = auto || !maskingChartKey;
}

function flashPlotButton(text) {
  plotMaskingBtn.textContent = text;
  setTimeout(() => { plotMaskingBtn.textContent = 'Plot masking (P)'; }, 1500);
}

function plotMasking() {
  const s = engine.getState();
  if (!s.maskingOn) {
    flashPlotButton('Turn masking on first');
    return;
  }
  maskingChartKey = maskingChart.plot(s.testEar, s.testMode, s.freq, s.maskingLevel, s.presentedLevel);
  flashPlotButton(`Plotted ${s.presentedLevel} at masker ${s.maskingLevel}`);
}

maskingChart.onChange(renderMaskingChart);
maskingNotes.onChange(renderMaskingChart);
const maskingNoteSettings = buildAnnotationToolbar(document.getElementById('masking-annotation-toolbar'), maskingNotes);
document.getElementById('masking-annotate-btn').addEventListener('click', (e) => {
  annotatingMaskingChart = !annotatingMaskingChart;
  e.currentTarget.setAttribute('aria-pressed', String(annotatingMaskingChart));
  document.getElementById('masking-annotation-toolbar').hidden = !annotatingMaskingChart;
  maskingChartCanvas.classList.toggle('annotating', annotatingMaskingChart);
});
attachAnnotator(maskingChartCanvas, {
  store: maskingNotes,
  isActive: () => annotatingMaskingChart && maskingChartKey !== null,
  getSettings: maskingNoteSettings,
  view: () => maskingChartKey,
  redraw: (preview) => { maskingNotePreview = preview; renderMaskingChart(); maskingNotePreview = null; },
});
presentationLog.onChange(renderMaskingChart);
engine.onChange(renderMaskingChart);
plotMaskingBtn.addEventListener('click', plotMasking);
document.getElementById('masking-chart-btn').addEventListener('click', () => {
  if (maskingChartDialog.open) { maskingChartDialog.close(); return; }
  maskingChartDialog.show();
  renderMaskingChart();
});
maskingChartMode.addEventListener('change', renderMaskingChart);
maskingChartSelect.addEventListener('change', () => { maskingChartKey = maskingChartSelect.value; renderMaskingChart(); });
document.getElementById('masking-chart-undo-btn').addEventListener('click', () => maskingChart.undo());
document.getElementById('masking-chart-clear-btn').addEventListener('click', () => {
  if (maskingChartKey && window.confirm(`Clear the ${seriesLabel(maskingChartKey)} masking curve?`)) maskingChart.clear(maskingChartKey);
});
document.getElementById('masking-chart-png-btn').addEventListener('click', () => {
  const a = document.createElement('a');
  const name = patientInfo.name.value.trim() || 'pta';
  a.href = maskingChartCanvas.toDataURL('image/png');
  a.download = `${name.replace(/\s+/g, '_')}-masking-${(maskingChartKey ?? 'chart').replace(/\|/g, '-')}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
});
document.getElementById('close-masking-chart-btn').addEventListener('click', () => maskingChartDialog.close());

const methodDialog = document.getElementById('method-dialog');
const methodCheckBtn = document.getElementById('method-check-btn');
methodCheckBtn.addEventListener('click', () => {
  const findings = reviewMethod(presentationLog.getEntries().filter((e) => !e.noTone), engine.getStoredPoints());
  const tbody = document.querySelector('#method-table tbody');
  tbody.innerHTML = '';
  findings.forEach((f) => {
    const tr = document.createElement('tr');
    [f.area, f.status, f.message].forEach((value, i) => {
      const td = document.createElement('td');
      td.textContent = value;
      if (i === 1) td.className = `status-${f.status.toLowerCase()}`;
      if (i === 2) td.className = 'check-note';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  const count = (s) => findings.filter((f) => f.status === s).length;
  document.getElementById('method-summary').textContent =
    `${count('Pass')} pass, ${count('Review')} to review, ${count('Incomplete')} incomplete.`;
  methodDialog.showModal();
});
document.getElementById('close-method-dialog-btn').addEventListener('click', () => methodDialog.close());

// ── Transducer placement ──
const placementModeSelect = document.getElementById('placement-mode-select');
const placementDetails = document.getElementById('placement-details');
const placementSelects = {
  headset: document.getElementById('placement-headset'),
  right: document.getElementById('placement-right'),
  left: document.getElementById('placement-left'),
  bc: document.getElementById('placement-bc'),
};
function syncPlacementControls() {
  const { placementMode, placement } = engine.getState();
  placementModeSelect.value = placementMode;
  placementDetails.hidden = placementMode !== 'manual';
  placementSelects.headset.value = placement.headset;
  placementSelects.right.value = placement.cover.right;
  placementSelects.left.value = placement.cover.left;
  placementSelects.bc.value = placement.bc;
  placementSelects.right.disabled = placement.headset === 'off';
  placementSelects.left.disabled = placement.headset === 'off';
}
try {
  const savedPlacementMode = localStorage.getItem('pta-placement-mode');
  if (savedPlacementMode) engine.setPlacementMode(savedPlacementMode);
} catch { /* storage unavailable: keep automatic */ }
placementModeSelect.addEventListener('change', () => {
  engine.setPlacementMode(placementModeSelect.value);
  try { localStorage.setItem('pta-placement-mode', placementModeSelect.value); } catch { /* ignore */ }
  syncPlacementControls();
});
placementSelects.headset.addEventListener('change', () => { engine.setPlacement({ headset: placementSelects.headset.value }); syncPlacementControls(); });
placementSelects.right.addEventListener('change', () => engine.setPlacement({ cover: { right: placementSelects.right.value } }));
placementSelects.left.addEventListener('change', () => engine.setPlacement({ cover: { left: placementSelects.left.value } }));
placementSelects.bc.addEventListener('change', () => engine.setPlacement({ bc: placementSelects.bc.value }));
syncPlacementControls();

const maskingProtocolSelect = document.getElementById('masking-protocol-select');
Object.entries(MASKING_PROTOCOLS).forEach(([id, p]) => maskingProtocolSelect.appendChild(new Option(p.label, id, false, id === getMaskingProtocol())));
maskingProtocolSelect.addEventListener('change', () => {
  setMaskingProtocol(maskingProtocolSelect.value);
  renderMaskingChart();
});

const checkDialog = document.getElementById('check-dialog');
const checkBtn = document.getElementById('check-btn');
checkBtn.addEventListener('click', () => {
  const { rows, counts } = checkAudiogram({
    patientModel,
    points: engine.getStoredPoints(),
    transducer: engine.getState().transducer,
  });
  const tbody = document.querySelector('#check-table tbody');
  tbody.innerHTML = '';
  rows.forEach((r) => {
    const tr = document.createElement('tr');
    [r.ear === 'either' ? 'Either' : r.ear[0].toUpperCase() + r.ear.slice(1), r.series, r.freq, r.yours, r.expected, r.status, r.note]
      .forEach((value, i) => {
        const td = document.createElement('td');
        td.textContent = value;
        if (i === 5) td.className = `status-${r.status.toLowerCase()}`;
        if (i === 6) td.className = 'check-note';
        tr.appendChild(td);
      });
    tbody.appendChild(tr);
  });
  document.getElementById('check-protocol-summary').textContent = `${MASKING_PROTOCOLS[getMaskingProtocol()].label}. ${MASKING_PROTOCOLS[getMaskingProtocol()].summary}`;
  document.getElementById('check-summary').textContent =
    `${counts.Correct} correct, ${counts.Incorrect} incorrect, ${counts.Missing} missing` + (counts.Info ? `, ${counts.Info} for information.` : '.');
  checkDialog.showModal();
});
document.getElementById('close-check-dialog-btn').addEventListener('click', () => checkDialog.close());

const optionsDialog = document.getElementById('options-dialog');
document.getElementById('options-btn').addEventListener('click', () => optionsDialog.showModal());
document.getElementById('close-options-dialog-btn').addEventListener('click', () => optionsDialog.close());

const infoDialog = document.getElementById('info-dialog');
document.getElementById('info-btn').addEventListener('click', () => infoDialog.showModal());
document.getElementById('close-info-dialog-btn').addEventListener('click', () => infoDialog.close());
document.getElementById('ull-btn').addEventListener('click', () => {
  engine.toggleUll();
  ui.refreshChart();
});

const patientInfo = {
  name: document.getElementById('patient-name'),
  id: document.getElementById('patient-id'),
  dob: document.getElementById('patient-dob'),
};

window.addEventListener('resize', () => ui.refreshChart());
window.addEventListener('orientationchange', () => ui.refreshChart());

const timerDisplayEl = document.getElementById('timer-display');
initGutterDrawer({
  timerDisplay: timerDisplayEl,
  soundSwitch: dom.soundSwitch,
  directionSwitch: dom.directionSwitch,
  hintsStatusFlag: dom.hintsStatusFlag,
});

const timer = createTimer(timerDisplayEl);
let timerStarted = false;
function startTimerOnce() {
  if (!timerStarted) {
    timerStarted = true;
    timer.start();
  }
}
['level-up', 'level-down', 'freq-prev', 'freq-next', 'mask-up', 'mask-down', 'present-btn'].forEach((id) => {
  document.getElementById(id).addEventListener('click', startTimerOnce);
});

function getPatientInfoValues() {
  return {
    name: patientInfo.name.value,
    id: patientInfo.id.value,
    dob: patientInfo.dob.value,
  };
}

const examModeToggle = document.getElementById('exam-mode-toggle');
const editThresholdsBtn = document.getElementById('edit-thresholds-btn');

function buildSessionCtx() {
  return {
    patientModel,
    engine,
    patientInfo: getPatientInfoValues(),
    timerSeconds: timer.getElapsedSeconds(),
    locked: examModeToggle.checked,
  };
}

// Mirrors the source simulator's "hidey" URL flag: a session loaded with
// locked:true can't open Edit Thresholds, so a shared exam case doesn't
// expose the answer key to the student opening it.
function applyLockState(locked) {
  if (!locked) return;
  thresholdsLocked = true;
  editThresholdsBtn.setAttribute('aria-disabled', 'true');
  editThresholdsBtn.title = 'Thresholds are locked for this exam case';
  examModeToggle.checked = true;
  examModeToggle.disabled = true;
  checkBtn.hidden = true; // the check reveals the answer key
  methodCheckBtn.hidden = true; // teaching feedback is off in exam mode, as in the source simulator
  ui.setExamMode(true);
  patientView.refresh();
}

function unlockThresholds() {
  thresholdsLocked = false;
  lockClickCount = 0;
  clearTimeout(lockClickResetTimer);
  editThresholdsBtn.removeAttribute('aria-disabled');
  editThresholdsBtn.removeAttribute('title');
  examModeToggle.checked = false;
  examModeToggle.disabled = false;
  checkBtn.hidden = false;
  methodCheckBtn.hidden = false;
  ui.setExamMode(false);
  patientView.refresh();
}

document.getElementById('export-pdf-btn').addEventListener('click', () => {
  exportPdf({
    canvasEl: dom.canvasCombinedHidden,
    patientInfo: getPatientInfoValues(),
    sessionState: engine.getState(),
    timerSeconds: timer.getElapsedSeconds(),
  });
});

document.getElementById('export-json-btn').addEventListener('click', () => {
  exportJson(buildSessionCtx());
});

document.getElementById('import-json-btn').addEventListener('click', () => {
  document.getElementById('import-json-input').click();
});
document.getElementById('import-json-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const data = await importJson(file, { patientModel, engine });
  const importedName = data.patientInfo?.name?.trim();
  patientInfo.name.value = importedName ?? '';
  patientInfo.id.value = data.patientInfo?.id ?? '';
  patientInfo.dob.value = data.patientInfo?.dob ?? '';
  setActiveLoadedCase(importedName || 'Imported case');
  editor.render();
  ui.refreshChart();
  applyLockState(data.locked);
  e.target.value = '';
});

document.getElementById('share-link-btn').addEventListener('click', async () => {
  const url = buildShareUrl(buildSessionCtx());
  await navigator.clipboard.writeText(url);
});

const wildingImportStatus = document.getElementById('wilding-import-status');

document.getElementById('wilding-import-btn').addEventListener('click', () => {
  const input = document.getElementById('wilding-import-input');
  wildingImportStatus.textContent = '';
  wildingImportStatus.classList.remove('error');
  let result;
  try {
    result = parseWildingLink(input.value);
  } catch (err) {
    wildingImportStatus.textContent = err.message;
    wildingImportStatus.classList.add('error');
    return;
  }

  // The source simulator's "hidey" flag hides its answer key from whoever
  // opens the link — mirrored here as our own exam-mode lock. Since the
  // person pasting the link in is presumably the instructor who made it,
  // a password unlocks editing instead of locking them out of their own case.
  let locked = result.locked;
  if (result.locked) {
    const entered = window.prompt('This is an exam-locked case. Enter the password to unlock editing (or Cancel to import it locked):');
    if (entered === WILDING_UNLOCK_PASSWORD) locked = false;
  }

  patientModel.loadPatient(result.patient);
  engine.clearStoredPoints();
  // The Wilding link format doesn't carry a patient name, unlike our own
  // JSON schema, so there's nothing more specific to show here.
  setActiveLoadedCase('Imported (Wilding)');
  ui.refreshChart();
  editor.render();
  applyLockState(locked);

  wildingImportStatus.textContent = locked
    ? 'Imported (locked — thresholds hidden, matching the source link\'s exam mode).'
    : 'Imported.';
  input.value = '';
});

const caseLibraryStatus = document.getElementById('case-library-status');
const caseLibraryInput = document.getElementById('case-library-input');

async function loadCaseLibrary(url, { silent } = {}) {
  if (!silent) {
    caseLibraryStatus.textContent = 'Loading library…';
    caseLibraryStatus.classList.remove('error');
  }
  try {
    const library = await resolveLibraryUrl(url);
    rebuildLibraryOptgroup(library);
    saveLibraryConfig(url, library);
    if (!silent) caseLibraryStatus.textContent = `Loaded ${library.cases.length} case(s) from "${library.label}".`;
  } catch (err) {
    // A silent background refresh failing just means the cached copy from
    // a previous visit (already shown) stays as-is — not worth alarming a
    // student over a transient network hiccup.
    if (!silent) {
      caseLibraryStatus.textContent = err.message;
      caseLibraryStatus.classList.add('error');
    }
  }
}

document.getElementById('case-library-load-btn').addEventListener('click', () => {
  const url = caseLibraryInput.value;
  loadCaseLibrary(url);
});

// Restore a previously-configured library immediately from localStorage
// (works offline / before the network round-trip completes), then quietly
// refresh in the background in case the supervisor has added cases since.
const cachedLibraryConfig = loadLibraryConfig();
if (cachedLibraryConfig && cachedLibraryConfig.sourceUrl) {
  caseLibraryInput.value = cachedLibraryConfig.sourceUrl;
  rebuildLibraryOptgroup(cachedLibraryConfig.library);
  loadCaseLibrary(cachedLibraryConfig.sourceUrl, { silent: true });
}

const sharedData = readShareUrl();
if (sharedData) {
  applyShareData(sharedData, { patientModel, engine });
  const sharedName = sharedData.patientInfo?.name?.trim();
  if (sharedData.patientInfo) {
    patientInfo.name.value = sharedName ?? '';
    patientInfo.id.value = sharedData.patientInfo.id ?? '';
    patientInfo.dob.value = sharedData.patientInfo.dob ?? '';
  }
  setActiveLoadedCase(sharedName || 'Shared case');
  ui.refreshChart();
  applyLockState(sharedData.locked);
}

wireKeyboardShortcuts({
  onMaskerChange: (result) => ui.afterMaskerChange(result),
  engine,
  onPatientView: () => patientView.toggle(),
  onStore: () => {
    startTimerOnce();
    engine.storeThreshold();
    ui.refreshChart();
  },
  onDelete: () => {
    engine.deleteStoredPoint();
    ui.refreshChart();
  },
  onNoResponse: () => {
    startTimerOnce();
    engine.storeThreshold(true);
    ui.refreshChart();
  },
  onUll: () => {
    engine.toggleUll();
    ui.refreshChart();
  },
  onHelp: () => { if (!infoDialog.open) infoDialog.showModal(); },
  onLevelChange: startTimerOnce,
  onPresentStart: () => {
    startTimerOnce();
    ui.startPresenting('Keyboard');
  },
  onPresentEnd: () => ui.stopPresenting(),
  onPlotMasking: plotMasking,
});

window.pta = { patientModel, engine, ui, editor, patientInfo, timer };
