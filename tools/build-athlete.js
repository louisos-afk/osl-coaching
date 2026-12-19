// Baut athlete.html aus tools/athlete.src.html und den gemeinsamen Funktionen aus index.html.
// Aufruf: node tools/build-athlete.js   (nach jeder Änderung an index.html oder athlete.src.html)
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const style = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>'));
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));

// Gemeinsame Bausteine (Rechnen, Workout-Modell, API, Diagramme). Reihenfolge wie in index.html.
const NAMES = new Set(['$', '$$', 'esc', 'LS', 'status', 'iv', 'pool', 'pad', 'ymd', 'parseYmd', 'addDays', 'monday', 'MON', 'dShort', 'dLong',
  'RELEASE_HOUR', 'horizon', 'hiddenFor', 'fmtDur', 'fmtH', 'fmtPace', 'parseTime', 'km', 'n0', 'n2', 'vo2', 'pctMax', 'vdotOf', 'predict', 'speedAt', 'DISTS',
  'SPORTS', 'sportOf', 'EX_RE', 'TMODES', 'secOf', 'mmss', 'perOf', 'rng', 'stepText', 'LINE_RE', 'parseStep', 'workoutText', 'workoutDescription',
  'parseWorkout', 'thrFor', 'zoneBounds', 'HRZ_F', 'factor', 'flatten', 'totals', 'hrFracOf', 'powerModel', 'predictTSS', 'stepTargetText',
  'sportSettings', 'events', 'activities', 'hasWatts', 'cachedPower', 'ensurePower', 'metrics', 'initials', 'openDialog', 'closeDialog',
  'isRace', 'raceInfo', 'downsample', 'chart', 'matchPlan', 'compliance', 'compColor', 'compPill', 'stepRange', 'compareSteps',
  'planVsActualHtml', 'formTxt', 'FEEL', 'feedbackPills', 'loadMessages',
  'SVG', 'ICON', 'RACE_COL', 'prioTag', 'ZONE6', 'ZONE_COL', 'zones6', 'zoneTimes6', 'zoneLabel', 'planZones', 'zoneMix', 'THR_NAME', 'raceDistTxt', 'weeksCard', 'isoWeek', 'visUntil', 'runPower', 'pwFlag', 'CHECKIN', 'checkinOf', 'checkinTag', 'saveCheckin', 'FEEL_COL', 'feelTag', 'DATA_FOLDER', 'parseJson', 'VAPID_PUB', 'isIOS', 'isStandalone', 'b64u', 'pushReg', 'pushState', 'pushSave', 'pushEnable', 'pushDisable', 'mountPushCard',
  'economy', 'n1', 'ECO', 'ecoRuns', 'ecoKpis', 'ecoCards', 'FOCUS_CATS', 'FOCUS_ZONE_MAP_7', 'FOCUS_CUTS', 'FOCUS_LIM', 'FOCUS_MIN_BASE', 'FOCUS_COL', 'FOCUS_DAYS', 'focusZoneCats', 'focusLimits', 'focusModel', 'focusWarnings', 'fmtInt', 'fmtWeek', 'isFocusRun', 'gapFactor', 'focusCfg', 'zoneCat', 'focusFromSamples', 'focusActivity', 'focusCompute', 'athStore', 'setAthOpt', 'PHASES', 'isPhaseNote', 'focusSvg', 'focusCard', 'PC_CMP', 'powerCurveCard']);

const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script', allowAwaitOutsideFunction: true });
const out = [], found = new Set();
for (const node of ast.body) {
  let names = [];
  if (node.type === 'FunctionDeclaration') names = [node.id.name];
  else if (node.type === 'VariableDeclaration') names = node.declarations.map(d => d.id.name).filter(Boolean);
  if (names.length && names.every(n => NAMES.has(n))) { out.push(js.slice(node.start, node.end)); names.forEach(n => found.add(n)); }
}
const missing = [...NAMES].filter(n => !found.has(n));
if (missing.length) { console.error('Fehlt in index.html:', missing.join(', ')); process.exit(1); }

// Prüfen, ob gemeinsame Bausteine Namen aus index.html benutzen, die weder geteilt noch in athlete.src.html deklariert sind
// (sonst bricht die Athleten-App zur Laufzeit mit „… is not defined“ ab)
const topNames = new Set(); for (const node of ast.body) { if (node.type === 'FunctionDeclaration') topNames.add(node.id.name); else if (node.type === 'VariableDeclaration') node.declarations.forEach(d => d.id.name && topNames.add(d.id.name)); }
const srcText = fs.readFileSync(path.join(__dirname, 'athlete.src.html'), 'utf8'), srcJs = srcText.slice(srcText.indexOf('/*SHARED_JS*/') + 13, srcText.lastIndexOf('</script>'));
const srcAst = acorn.parse(srcJs, { ecmaVersion: 'latest', sourceType: 'script', allowAwaitOutsideFunction: true }), athNames = new Set();
for (const node of srcAst.body) { if (node.type === 'FunctionDeclaration') athNames.add(node.id.name); else if (node.type === 'VariableDeclaration') node.declarations.forEach(d => d.id.name && athNames.add(d.id.name)); }
const used = new Set(); (function walk(n) { if (!n || typeof n.type !== 'string') return; if (n.type === 'Identifier') used.add(n.name);
  for (const k in n) { if (k === 'property' && n.type === 'MemberExpression' && !n.computed) continue; if (k === 'key' && n.type === 'Property' && !n.computed) continue; const v = n[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v); } })({ type: 'Program', body: ast.body.filter(node => { const nm = node.type === 'FunctionDeclaration' ? [node.id.name] : node.type === 'VariableDeclaration' ? node.declarations.map(d => d.id.name) : []; return nm.length && nm.every(x => NAMES.has(x)); }) });
// Coach-only Namen, die nur hinter typeof-Prüfungen genutzt werden
const OPTIONAL = new Set(['athSet', 'setAthSet', 'cur', 'stale']);
const undef = [...used].filter(n => topNames.has(n) && !NAMES.has(n) && !athNames.has(n) && !OPTIONAL.has(n));
if (undef.length) { console.error('Gemeinsame Bausteine nutzen nicht geteilte Namen:', undef.join(', ')); process.exit(1); }

let shared = out.join('\n')
  .replace("localStorage.getItem('coach.' + k)", "localStorage.getItem('athlete.' + k)")
  .replace("localStorage.setItem('coach.' + k, JSON.stringify(v))", "localStorage.setItem('athlete.' + k, JSON.stringify(v))")
  .replace("localStorage.removeItem('coach.' + k)", "localStorage.removeItem('athlete.' + k)")
  .replace('Kommentar an den Athleten …', 'Nachricht an deinen Coach …');
if (shared.includes("'coach.'")) { console.error('LS-Präfix nicht ersetzt'); process.exit(1); }

const src = fs.readFileSync(path.join(__dirname, 'athlete.src.html'), 'utf8');
fs.writeFileSync(path.join(root, 'athlete.html'), src.replace('/*SHARED_STYLE*/', () => style).replace('/*SHARED_JS*/', () => shared));
console.log('athlete.html gebaut,', found.size, 'gemeinsame Bausteine');
