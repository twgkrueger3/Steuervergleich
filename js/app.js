import { PARAMS, defaults, simulate, simulateSteuereffekt, breakEven, schwellenRendite } from './model.js?v=20261215a';

const C = { blue: '#1F4FC9', orange: '#D0611F', ink: '#15171C', muted: '#5A606B', grid: '#E6E9EE' };
const state = {
  p: defaults(), view: '2D', dim: 'ROI', unit: 'eur', scale: 'auto', yMin: '', yMax: '',
  mx: {}, showTax: false, showThes: false
};
const $ = (id) => document.getElementById(id);

// ---------- Formatierung ----------
const nf = (x, d = 0) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtEur(x, sign = false) {
  const s = x < 0 ? '−' : (sign && x > 0 ? '+' : '');
  const a = Math.abs(x);
  if (a >= 1e6) return s + nf(a / 1e6, 2) + ' Mio. €';
  return s + nf(Math.round(a / 1000)) + ' T€';
}
const fmtPct = (x, d = 1) => (x < 0 ? '−' : '') + nf(Math.abs(x), d) + ' %';
const fmtAx = (y) => state.unit === 'pct' ? fmtPct(y, Math.abs(y) < 10 && y % 1 ? 1 : 0) : fmtEur(y);
function fmtVal(d, x) {
  if (d.u === 'eur') return nf(Math.round(x)) + ' €';
  if (d.u === 'pct') return nf(x, x % 1 ? 2 : 0).replace(/,?0+$/, (m) => (m.startsWith(',') ? '' : m)) + ' %';
  if (d.key === 'Tmax') return x + ' Jahre';
  return String(x);
}
const effMax = (d) => (state.mx[d.key] !== undefined ? state.mx[d.key] : d.max);
// Breitester möglicher Text der Wertanzeige (unsichtbarer Platzhalter), damit die Zeile beim Verschieben nicht anders umbricht
const breiteCache = new Map();
function breitesterWert(d, auto, locked) {
  if (locked) return '3. Dimension';
  const quelle = auto && d.key === 'ROIm' ? PARAMS.find((x) => x.key === 'ROI') : d;
  const key = `${d.key}|${auto}|${effMax(quelle)}`;
  if (!breiteCache.has(key)) {
    let best = '';
    const n = Math.min(400, Math.round((effMax(quelle) - quelle.min) / quelle.step));
    for (let i = 0; i <= n; i++) {
      const v = Math.min(effMax(quelle), quelle.min + i * quelle.step);
      const t = (auto && d.key === 'ROIm' ? 'gleich ROI: ' : '') + fmtVal(quelle, Math.round(v * 1e6) / 1e6);
      if (t.length > best.length) best = t;
    }
    breiteCache.set(key, best);
  }
  return breiteCache.get(key);
}
function niceStep(span, n = 5) {
  const raw = span / n, m = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / m;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * m;
}
// %-Ansicht nur, wo V_KG > 0 ist (sonst Lücke im Diagramm und Hinweis)
const series = (ys, vk) => state.unit === 'pct' ? ys.map((d, i) => (vk[i] > 1000 ? d / vk[i] * 100 : null)) : ys;
const fmtAxN = (y) => (y === null ? 'nicht definiert (V KG ≤ 0)' : fmtAx(y));
const uf = () => (state.unit === 'pct' ? 1 : 1000);

// ---------- Parameter-Oberfläche ----------
const NOTES = {
  'Kapitalzuführung': '„nur wenn lohnend“ (Standard): Jede Struktur führt bis q × K aus ihren freien Mitteln zu, aber nur, wenn das ihr Endvermögen bei T_max erhöht (direkter Vergleich: Lauf mit und ohne Zuführung); sonst geht alles in die Kapitalmarktanlage. Die Entscheidung gilt für den ganzen Zeitraum bis T_max. „je Struktur“: Zuführung immer bis q × K, ohne Prüfung. „gleich (min)“: reiner Steuersatzvergleich mit Zuführung in gleicher Höhe, nur wenn sie für beide Strukturen lohnend ist. Reichen die Mittel nicht für den Konsum, wird das Depot negativ: Fehlbetrag = Kredit zu r_K + Aufschlag, ohne Steuerwirkung.',
  'GF-Gehalt (Holding)': 'Automatisch: für jeden Zeitraum T das Gehalt, das ΔV(T) maximiert (die Kurve ist die obere Hülle; das Gehalt kann deshalb zwischen T springen, ΔV nicht). Je Jahr höchstens 50 % des Gewinns vor Gehalt (Halbteilung, BMF 14.10.2002; BFH I R 24/02), höchstens das Höchstgehalt, höchstens der Gewinn vor Gehalt abzüglich der laufenden Mehrkosten und höchstens so viel, dass der GmbH die Mindestrendite auf ihr Kapital bleibt; unterhalb der Gewinnschwelle die Hälfte der Schwelle, höchstens der Gewinn. Sozialversicherung und Vorsorgeaufwendungen sind nicht berücksichtigt.',
  'Besteuerung von A': 'ESt-Tarif 2026 oder Entwurf ESt-ReformG 2027 (noch nicht verkündet); Ausschüttungen an A mit Abgeltungsteuer oder Teileinkünfteverfahren.',
  'Kapitalmarktanlage und Zeitraum': 'Basiszins (nominal, konstant) für die Vorabpauschale (§ 18 InvStG). Inflation π: Fondsgewinne werden nominal besteuert, der GewSt-Freibetrag (24.500 €) bleibt nominal fest; alle übrigen €-Grenzen (Tarif, Pauschbeträge, Soli-Freigrenze, Gehaltsgrenzen) gelten als real konstant. Das Startjahr bestimmt, ab wann der KSt-Satz nach § 23 KStG sinkt.'
};
const isDef = (d) => state.p[d.key] === d.def && state.mx[d.key] === undefined;

function buildParams() {
  const box = $('params'), settings = $('settings');
  box.innerHTML = ''; settings.innerHTML = '';
  const groups = {};
  PARAMS.forEach((d) => {
    const gk = d.set || d.sec;
    if (!groups[gk]) {
      const g = document.createElement('div');
      g.className = 'pgroup';
      g.innerHTML = `<h3>${gk}</h3>` + (NOTES[gk] ? `<p class="gnote">${NOTES[gk]}</p>` : '');
      (d.sec === 'Weitere' ? settings : box).appendChild(g);
      groups[gk] = g;
    }
    const row = document.createElement('div');
    row.className = 'prow';
    row.dataset.key = d.key;
    const sym = d.sym ? ` <span class="sym">${d.sym}</span>` : '';
    if (d.opts) {
      row.innerHTML = `<div class="ptop"><span class="plabel">${d.label}${sym}</span></div>
        <div class="seg" role="group" aria-label="${d.label}">${d.opts.map((o, i) =>
          `<button type="button" data-opt="${o}">${(d.optLabels || d.opts)[i]}</button>`).join('')}</div>`;
      row.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.p[d.key] = b.dataset.opt; refresh(); }));
    } else {
      const id = 'p_' + d.key;
      row.innerHTML = `<div class="ptop"><label class="plabel" for="${id}">${d.label}${sym}</label><span class="pval"><span class="pv"></span><span class="pv-sizer" aria-hidden="true"></span></span></div>
        <input type="range" id="${id}" min="${d.min}" step="${d.step}">
        <div class="pbot"><span>min ${fmtVal(d, d.min)}</span>
        <label>max <input type="number" step="${d.step}" aria-label="Maximalwert ${d.label}"></label></div>`;
      const rng = row.querySelector('input[type=range]');
      const mxIn = row.querySelector('.pbot input');
      rng.addEventListener('input', () => { state.p[d.key] = Number(rng.value); refresh(); });
      mxIn.addEventListener('change', () => {
        const v = parseFloat(String(mxIn.value).replace(',', '.'));
        if (isFinite(v) && v > d.min) {
          state.mx[d.key] = v;
          if (state.p[d.key] > v) state.p[d.key] = v;
        } else mxIn.value = effMax(d);
        refresh();
      });
    }
    groups[gk].appendChild(row);
  });
}

function syncParams(sim) {
  PARAMS.forEach((d) => {
    const row = document.querySelector(`.prow[data-key="${d.key}"]`);
    if (d.opts) {
      row.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.opt === state.p[d.key]));
      return;
    }
    const locked = state.view === '3D' && state.dim === d.key;
    const auto = !!d.autoBy && state.p[d.autoBy] === d.autoOn && !locked;
    const rng = row.querySelector('input[type=range]'), val = row.querySelector('.pval'), mxIn = row.querySelector('.pbot input');
    rng.max = effMax(d);
    const autoWert = d.key === 'GfG' ? sim.gfgOpt : d.key === 'ROIm' ? state.p.ROI : null;
    rng.value = auto && autoWert !== null ? Math.min(autoWert, effMax(d)) : state.p[d.key];
    rng.disabled = locked || auto;
    let txt = fmtVal(d, state.p[d.key]);
    if (d.key === 'GfG') {
      const spanne = sim.gehMax - sim.gehMin > 1 ? `${nf(Math.round(sim.gehMin / 1000))}–${nf(Math.round(sim.gehMax / 1000))} T€` : fmtVal(d, sim.gehMax);
      if (auto) {
        txt = `auto: ${nf(Math.round(sim.gfgOpt / 1000))} T€ bei T = ${sim.years.length}`;
        if (sim.gfgTMax - sim.gfgTMin > 1) txt += ` (je T ${nf(Math.round(sim.gfgTMin / 1000))}–${nf(Math.round(sim.gfgTMax / 1000))} T€)`;
      } else if (sim.gehaltGekappt) txt += ' → ' + spanne;
    } else if (d.key === 'ROIm' && auto) txt = 'gleich ROI: ' + fmtVal(d, state.p.ROI);
    val.querySelector('.pv').textContent = locked ? '3. Dimension' : txt;
    val.querySelector('.pv-sizer').textContent = d.key === 'GfG' ? '' : breitesterWert(d, auto, locked);
    val.classList.toggle('dim', locked || auto);
    if (document.activeElement !== mxIn) mxIn.value = effMax(d);
  });
}

function buildDimChips() {
  const box = $('dimChips');
  box.innerHTML = '';
  PARAMS.filter((d) => !d.opts && !d.no3d).forEach((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = d.label;
    b.dataset.key = d.key;
    b.addEventListener('click', () => { state.dim = d.key; refresh(); });
    box.appendChild(b);
  });
}

// ---------- Y-Achse ----------
function yRange(values) {
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const st = niceStep(hi - lo || 1);
  lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
  if (hi === lo) hi = lo + st;
  const auto = [lo, hi];
  const a = parseFloat(String(state.yMin).replace(',', '.')), b = parseFloat(String(state.yMax).replace(',', '.'));
  const ok = state.scale === 'fix' && isFinite(a) && isFinite(b) && b > a;
  $('yHint').textContent = state.scale === 'fix' && !ok ? 'Max muss größer als Min sein' : '';
  return { range: ok ? [a * uf(), b * uf()] : auto, auto, fixed: ok };
}
function ticks(lo, hi) {
  const st = niceStep(hi - lo), vals = [];
  for (let y = Math.ceil(lo / st - 1e-9) * st; y <= hi + st * 1e-6; y += st) vals.push(Math.abs(y) < st * 1e-6 ? 0 : y);
  return { tickvals: vals, ticktext: vals.map(fmtAx) };
}

// ---------- Diagramme ----------
const baseLayout = () => ({
  height: document.getElementById('chart').clientHeight || 470,
  margin: { l: 90, r: 20, t: 30, b: 60 },
  paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
  font: { family: 'Inter, system-ui, sans-serif', size: 12, color: C.muted },
  showlegend: false, hovermode: 'x unified',
  hoverlabel: { bgcolor: '#fff', bordercolor: '#DDE1E7', font: { color: C.ink } }
});
const plotCfg = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['lasso2d', 'select2d'], locale: 'de' };

function draw2D(sim, extra) {
  const yrs = sim.years, T = yrs.map((y) => y.t), vk = yrs.map((y) => y.VK);
  const ys = series(yrs.map((y) => y.dV), vk);
  const all = ys.filter((v) => v !== null);
  const traces = [
    { x: T, y: ys.map((v) => (v === null ? null : Math.max(0, v))), type: 'scatter', mode: 'lines', line: { width: 0, shape: 'linear' }, fill: 'tozeroy', fillcolor: 'rgba(31,79,201,0.14)', hoverinfo: 'skip' },
    { x: T, y: ys.map((v) => (v === null ? null : Math.min(0, v))), type: 'scatter', mode: 'lines', line: { width: 0 }, fill: 'tozeroy', fillcolor: 'rgba(208,97,31,0.16)', hoverinfo: 'skip' }
  ];
  if (extra.tax) {
    const yt = series(extra.tax.years.map((y) => y.dV), extra.tax.years.map((y) => y.VK));
    all.push(...yt.filter((v) => v !== null));
    traces.push({ x: T, y: yt, type: 'scatter', mode: 'lines', name: 'nur Steuereffekt', line: { color: '#6B8FE8', width: 2, dash: 'dash' },
      customdata: yt.map(fmtAxN), hovertemplate: 'nur Steuereffekt: %{customdata}<extra></extra>' });
  }
  if (extra.thes) {
    const yh = series(yrs.map((y) => y.dVthes), vk);
    all.push(...yh.filter((v) => v !== null));
    traces.push({ x: T, y: yh, type: 'scatter', mode: 'lines', name: 'Holding thesauriert', line: { color: '#8A909B', width: 1.8, dash: 'dot' },
      customdata: yh.map(fmtAxN), hovertemplate: 'Holding thesauriert: %{customdata}<extra></extra>' });
  }
  traces.push({ x: T, y: ys, type: 'scatter', mode: 'lines', name: 'ΔV', line: { color: C.ink, width: 2.6 },
    customdata: ys.map(fmtAxN), hovertemplate: 'ΔV: %{customdata}<extra>Jahr %{x}</extra>' });

  const yr = yRange(all);
  const tk = ticks(yr.range[0], yr.range[1]);
  const ts = breakEven(yrs);
  const shapes = [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 0, y1: 0, line: { color: C.ink, width: 1.2 } }];
  const ann = [];
  if (state.unit === 'pct' && ys.every((v) => v === null)) {
    ann.push({ x: 0.5, y: 0.5, xref: 'paper', yref: 'paper', showarrow: false, font: { size: 14, color: C.muted },
      text: 'ΔV in % von V<sub>KG</sub> nicht definiert: V<sub>KG</sub> ist in allen Jahren ≤ 0.<br>Bitte die Ansicht „in €“ verwenden.' });
  }
  if (ts && ts > 1) {
    shapes.push({ type: 'line', x0: ts, x1: ts, yref: 'paper', y0: 0, y1: 1, line: { color: C.ink, width: 1.5, dash: 'dash' } });
    ann.push({ x: ts, y: 1, yref: 'paper', text: `<b>T* = ${ts} Jahre</b>`, showarrow: false, xanchor: ts > T.length * 0.85 ? 'right' : 'left', xshift: ts > T.length * 0.85 ? -6 : 6, yanchor: 'top', bgcolor: '#fff', font: { size: 13, color: C.ink } });
  }
  const layout = Object.assign(baseLayout(), {
    xaxis: { title: { text: `Jahre nach t₀ (t₀ = Beginn ${state.p.start})`, font: { size: 13, color: '#444A55' } }, tickmode: 'linear', dtick: 1, range: [0.5, T.length + 0.5],
      showgrid: false, ticks: 'outside', ticklen: 5, tickcolor: '#8A909B', tickfont: { size: T.length > 30 ? 10 : 11 }, fixedrange: true },
    yaxis: { title: { text: state.unit === 'pct' ? 'ΔV in % von V KG' : 'ΔV = V Holding − V KG', font: { size: 13, color: '#444A55' } }, range: yr.range,
      tickmode: 'array', tickvals: tk.tickvals, ticktext: tk.ticktext, gridcolor: C.grid, zeroline: false, fixedrange: true,
      showticklabels: !(state.unit === 'pct' && ys.every((v) => v === null)) },
    shapes, annotations: ann
  });
  Plotly.react('chart', traces, layout, plotCfg);
  return yr;
}

function draw3D() {
  const d = PARAMS.find((x) => x.key === state.dim);
  const n = 15, vals = [];
  for (let j = 0; j < n; j++) {
    let v = d.min + (effMax(d) - d.min) * j / (n - 1);
    if (d.u === 'yr') v = Math.round(v);
    vals.push(v);
  }
  const z = [], txt = [];
  let T = [];
  vals.forEach((v) => {
    const s = simulate(Object.assign({}, state.p, d.key === 'GfG' ? { gfgMode: 'manuell' } : {}, d.key === 'ROIm' ? { roimMode: 'eigener Wert' } : {}, { [d.key]: v }));
    T = s.years.map((y) => y.t);
    const row = series(s.years.map((y) => y.dV), s.years.map((y) => y.VK));
    z.push(row);
    txt.push(row.map((x, i) => `${d.label}: ${fmtVal(d, v)}<br>Jahr ${T[i]}<br>ΔV: ${fmtAxN(x)}`));
  });
  const flat = z.flat().filter((x) => x !== null);
  const yr = yRange(flat);
  const zc = yr.fixed ? z.map((r) => r.map((x) => (x === null ? null : Math.max(yr.range[0], Math.min(yr.range[1], x))))) : z;
  // Farbskala mit Farbkante bei ΔV = 0: negative Werte orange (KG vorn), positive blau (Holding vorn)
  if (!flat.length) flat.push(0);
  const zlo = Math.min(...flat.map((x) => (yr.fixed ? Math.max(yr.range[0], Math.min(yr.range[1], x)) : x))), zhi = Math.max(...flat.map((x) => (yr.fixed ? Math.max(yr.range[0], Math.min(yr.range[1], x)) : x)));
  const f0 = zhi <= 0 ? 1 : zlo >= 0 ? 0 : -zlo / (zhi - zlo);
  const scale = f0 <= 0 ? [[0, '#DCE6FA'], [1, '#1F4FC9']]
    : f0 >= 1 ? [[0, '#B4510F'], [1, '#F7CFB4']]
    : [[0, '#B4510F'], [f0, '#F7CFB4'], [f0, '#DCE6FA'], [1, '#1F4FC9']];
  const tk = ticks(yr.range[0], yr.range[1]);
  const traces = [
    { type: 'surface', x: T, y: vals, z: zc, text: txt, hoverinfo: 'text', cmin: zlo, cmax: zhi === zlo ? zlo + 1 : zhi,
      colorscale: scale, showscale: false,
      contours: { z: { show: true, start: 0, end: 0, size: 1, color: C.ink, width: 3 } } },
    { type: 'surface', x: [T[0], T[T.length - 1]], y: [vals[0], vals[n - 1]], z: [[0, 0], [0, 0]], opacity: 0.08,
      colorscale: [[0, '#8A909B'], [1, '#8A909B']], showscale: false, hoverinfo: 'skip' }
  ];
  const ax = (title) => ({ title: { text: title, font: { size: 12, color: '#444A55' } }, gridcolor: '#DDE1E7', backgroundcolor: 'rgba(0,0,0,0)', showbackground: false, showspikes: false });
  const layout = Object.assign(baseLayout(), {
    margin: { l: 0, r: 0, t: 10, b: 0 }, hovermode: 'closest',
    scene: {
      xaxis: Object.assign(ax('Jahre nach t₀'), { dtick: 5 }),
      yaxis: Object.assign(ax(d.label), { ticksuffix: d.u === 'pct' ? ' %' : '' }),
      zaxis: Object.assign(ax(state.unit === 'pct' ? 'ΔV in % von V KG' : 'ΔV'), { range: yr.range, tickmode: 'array', tickvals: tk.tickvals, ticktext: tk.ticktext }),
      camera: { eye: { x: -1.5, y: -1.65, z: 0.45 } }, aspectmode: 'manual', aspectratio: { x: 1.5, y: 1, z: 0.9 }
    }
  });
  Plotly.react('chart', traces, layout, plotCfg);
  return yr;
}

// ---------- Tabellen ----------
const CATS = [
  { k: 'steuern', label: 'Steuern', c: '#4B5160', fg: '#fff' },
  { k: 'konsum', label: 'Konsum aus dem Unternehmen', c: '#F2B84B', fg: '#15171C' },
  { k: 'zufuehrung', label: 'Kapitalzuführung Unternehmen', c: '#9DB8F2', fg: '#15171C' },
  { k: 'anlage', label: 'Kapitalmarktanlage', c: '#1F4FC9', fg: '#fff' },
  { k: 'kosten', label: 'Laufende Mehrkosten (abziehbar)', c: '#D0611F', fg: '#fff' }
];
function drawUse(sim) {
  const det = sim.years[0].detail, G = det.kg.G;
  $('useTitle').textContent = `Gewinnverwendung in t₀ (Jahr 1, ${state.p.start})`;
  const geh = `GF-Gehalt ${nf(Math.round(det.geh))} € (${state.p.gfgMode === 'automatisch' ? 'automatisch optimiert' : 'manuell'})`;
  const zufTxt = state.p.zuf === 'nur wenn lohnend' ? 'Kapitalzuführung bis q × K aus den eigenen freien Mitteln, sofern sie das Endvermögen der Struktur bei T_max erhöht' : 'Kapitalzuführung bis q × K aus den eigenen freien Mitteln';
  $('useSub').textContent = `in % des Gewinns vor GF-Gehalt und Steuern G₁ = ${fmtEur(G)}; ${geh}${state.p.gfgMode === 'automatisch' ? ' für T = ' + sim.years.length : ''}; Reihenfolge: Steuern, laufende Mehrkosten (Betriebsausgabe der op. GmbH), Konsum, ${zufTxt}, Rest in die Kapitalmarktanlage`;
  const pc = (x) => x / G * 100;
  const bar = (b) => CATS.filter((c) => b[c.k] > 0.5).map((c) =>
    `<div style="width:${Math.max(0, pc(b[c.k])).toFixed(2)}%;background:${c.c};color:${c.fg}" title="${c.label}: ${fmtPct(pc(b[c.k]))}">${pc(b[c.k]) >= 7 ? fmtPct(pc(b[c.k])) : ''}</div>`).join('');
  $('useBars').innerHTML = [['GmbH &amp; Co. KG', det.kg], ['GmbH-Holding', det.h]].map(([n, b]) =>
    `<div class="bar-row"><span class="bar-name">${n}</span><div class="bar">${bar(b)}</div></div>`).join('');
  const cell = (b, k) => (b[k] > 0.5 ? [fmtPct(pc(b[k])), fmtEur(b[k])] : ['–', '']);
  $('useTable').innerHTML = `<thead><tr><th>Verwendung</th><th>KG in %</th><th>KG in €</th><th>Holding in %</th><th>Holding in €</th></tr></thead><tbody>` +
    CATS.filter((c) => det.kg[c.k] > 0.5 || det.h[c.k] > 0.5).map((c) => {
      const a = cell(det.kg, c.k), b = cell(det.h, c.k);
      return `<tr><td><span class="dot" style="background:${c.c}"></span>${c.label}</td><td class="b">${a[0]}</td><td class="m">${a[1]}</td><td class="b">${b[0]}</td><td class="m">${b[1]}</td></tr>`;
    }).join('') + '</tbody>';
}
function drawStufen(sim) {
  const y = sim.years[sim.years.length - 1];
  $('stufenTitle').textContent = `Vermögen nach Stufen bei T = ${y.t} (${y.jahr})`;
  const rows = [
    ['Gebunden im Unternehmen (zugeführtes Kapital)', y.gebundenK, y.gebundenH],
    ['Kapitalmarktanlage (netto nach Verkauf)', y.gesichertK, y.gesichertH]
  ];
  $('stufenTable').innerHTML = `<thead><tr><th>Stufe</th><th>KG</th><th>Holding (vor Ausschüttung an A)</th></tr></thead><tbody>` +
    rows.map((r) => `<tr><td>${r[0]}</td><td>${fmtEur(r[1])}</td><td>${fmtEur(r[2])}</td></tr>`).join('') +
    `<tr class="sum"><td>Endvermögen von A nach Vollausschüttung</td><td>${fmtEur(y.VK)}</td><td>${fmtEur(y.VH)}</td></tr></tbody>`;
}

// ---------- Hauptlauf ----------
let lastYr = null, pending = false;
function refresh() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; render(); });
}
function render() {
  const p = state.p;
  const sim = simulate(p), yrs = sim.years, n = yrs.length, last = yrs[n - 1];
  const ts = breakEven(yrs);
  $('kpiT').textContent = ts ? (ts === 1 ? 'ab Jahr 1' : ts + ' Jahre') : 'nie';
  $('kpiTsub').textContent = ts ? (ts === 1 ? 'Holding von Anfang an vorn' : 'erstes Jahr mit ΔV ≥ 0') : `innerhalb von ${n} Jahren kein Vorteil`;
  $('kpiDlabel').textContent = `ΔV nach ${n} Jahren`;
  $('kpiD').textContent = fmtEur(last.dV, true);
  $('kpiD').style.color = last.dV >= 0 ? C.blue : '#B4510F';
  $('kpiKlabel').textContent = `Tragbare Einmalkosten bei T = ${n}`;
  $('kpiK').textContent = last.dV0 > 0 ? fmtEur(last.dV0 / last.fE) : 'keine';
  $('kpiKsub').textContent = last.dV0 > 0 ? 'ΔV vor Einmalkosten, abgezinst auf t₀ mit der privaten Kapitalmarktanlage' : 'Holding liegt schon vor Einmalkosten hinten';
  const sr = schwellenRendite(p, n);
  $('kpiSlabel').textContent = `Schwellen-Grenzrendite bei T = ${n}`;
  $('kpiS').textContent = `${nf(sr.kg, 1)} % · ${nf(sr.h, 1)} %`;

  const is3D = state.view === '3D';
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === state.view));
  document.querySelectorAll('[data-unit]').forEach((b) => b.classList.toggle('on', b.dataset.unit === state.unit));
  document.querySelectorAll('[data-scale]').forEach((b) => b.classList.toggle('on', b.dataset.scale === state.scale));
  document.querySelectorAll('#dimChips button').forEach((b) => b.classList.toggle('on', b.dataset.key === state.dim));
  $('fixBox').hidden = state.scale !== 'fix';
  $('yUnit').textContent = state.unit === 'pct' ? '%' : 'T€';
  $('dimBox').hidden = !is3D;
  $('chart').style.height = is3D ? '640px' : '';
  document.querySelector('.legend .dash').parentElement.style.display = is3D ? 'none' : '';
  $('extraLines').hidden = is3D;
  const dimP = PARAMS.find((x) => x.key === state.dim);
  $('chartTitle').textContent = is3D ? `ΔV über Anlagezeitraum × ${dimP.label}` : 'ΔV über den Anlagezeitraum';

  if (window.Plotly) {
    const extra = {
      tax: state.showTax && p.zuf !== 'gleich (min)' ? { years: simulateSteuereffekt(p, sim) } : null,
      thes: state.showThes
    };
    lastYr = is3D ? draw3D() : draw2D(sim, extra);
  }
  const w = [];
  if (state.unit === 'pct' && yrs.some((y) => y.VK <= 1000)) w.push('%-Ansicht: V KG ist in einzelnen Jahren nicht positiv, dort ist ΔV in % nicht definiert (Lücke).');
  if (p.roimMode !== '= ROI' && p.ROIm > p.ROI) w.push(`ROIₘ (${nf(p.ROIm, 1)} %) liegt über ROI (${nf(p.ROI, 1)} %): Zusätzliches Kapital verdient mehr als das bestehende. Das ist bei reifen Unternehmen selten und begünstigt die Holding.`);
  if (p.zuf === 'nur wenn lohnend' && (!sim.lohntK || !sim.lohntH)) w.push(`Keine Kapitalzuführung ${!sim.lohntK && !sim.lohntH ? 'in beiden Strukturen' : !sim.lohntK ? 'in der KG' : 'in der Holding'}: Sie würde das Endvermögen bei T_max nicht erhöhen (ROIₘ = ${nf(sim.roiM, 1)} %).`);
  if (p.zuf === 'je Struktur') w.push('Modus „je Struktur“: Die Kapitalzuführung wird hier nicht darauf geprüft, ob sie sich lohnt (immer bis q × K). Bei niedriger Rendite auf zugeführtes Kapital ROIₘ kann der Vorteil der Holding überschätzt sein.');
  if (sim.fehlK || sim.fehlH) w.push(`Fehlbetrag ${sim.fehlK && sim.fehlH ? 'in beiden Strukturen' : sim.fehlK ? 'in der KG' : 'in der Holding'}: Die Kapitalmarktanlage wird negativ und wie ein Kredit zu r_K + ${nf(p.kz, 1)} Pp. verzinst.`);
  if (sim.gehaltHoch) w.push('GF-Gehalt in einzelnen Jahren über 50 % des Gewinns vor Gehalt (Fremdvergleichsgrenze unterhalb der Gewinnschwelle). vGA-Risiko, wenn der GmbH keine angemessene Verzinsung ihres Kapitals bleibt; Mindestrendite unter „Weitere Annahmen“.');
  if (sim.warnK) w.push('KG: Konsum in einzelnen Jahren nicht aus dem Gewinn nach Steuern gedeckt.');
  if (sim.warnH) w.push('Holding: Konsum in einzelnen Jahren nicht aus dem Jahresüberschuss gedeckt.');
  if (sim.gehaltGekappt) w.push(`GF-Gehalt in einzelnen Jahren auf die Gehaltsgrenze gekappt (${nf(Math.round(sim.gehMin / 1000))}–${nf(Math.round(sim.gehMax / 1000))} T€).`);
  $('warnings').textContent = w.join(' ');
  const geaendert = PARAMS.filter((d) => d.sec === 'Weitere' && !isDef(d)).length;
  $('moreBadge').hidden = !geaendert;
  $('moreBadge').textContent = geaendert;
  $('openMore').title = geaendert ? `Weitere Annahmen (${geaendert} geändert)` : 'Weitere Annahmen';
  syncParams(sim);
  drawUse(sim);
  drawStufen(sim);
}

function init() {
  buildParams();
  buildDimChips();
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { state.view = b.dataset.view; refresh(); }));
  document.querySelectorAll('[data-unit]').forEach((b) => b.addEventListener('click', () => {
    if (state.unit !== b.dataset.unit) { state.unit = b.dataset.unit; state.scale = 'auto'; state.yMin = state.yMax = ''; }
    refresh();
  }));
  document.querySelectorAll('[data-scale]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.scale === 'fix' && state.scale !== 'fix' && lastYr) {
      state.yMin = String(Math.round(lastYr.auto[0] / uf() * 10) / 10);
      state.yMax = String(Math.round(lastYr.auto[1] / uf() * 10) / 10);
      $('yMin').value = state.yMin; $('yMax').value = state.yMax;
    }
    state.scale = b.dataset.scale;
    refresh();
  }));
  $('yMin').addEventListener('input', (e) => { state.yMin = e.target.value; refresh(); });
  $('yMax').addEventListener('input', (e) => { state.yMax = e.target.value; refresh(); });
  $('showTax').addEventListener('change', (e) => { state.showTax = e.target.checked; refresh(); });
  $('showThes').addEventListener('change', (e) => { state.showThes = e.target.checked; refresh(); });
  $('reset').addEventListener('click', () => { state.p = defaults(); state.mx = {}; refresh(); });
  const drawer = $('more'), back = $('moreBackdrop'), opener = $('openMore');
  let timer = null;
  const isOpen = () => !drawer.hidden && drawer.classList.contains('open');
  const setOpen = (on) => {
    clearTimeout(timer);
    back.hidden = !on;
    opener.setAttribute('aria-expanded', String(on));
    if (on) {
      drawer.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => drawer.classList.add('open')));
      $('closeMore').focus();
    } else {
      drawer.classList.remove('open');
      timer = setTimeout(() => { drawer.hidden = true; }, 220);
      opener.focus();
    }
  };
  opener.addEventListener('click', () => setOpen(!isOpen()));
  $('closeMore').addEventListener('click', () => setOpen(false));
  back.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setOpen(false); });
  render();
  if (!window.Plotly) {
    const s = document.querySelector('script[src*="plotly"]');
    s.addEventListener('load', () => render());
  }
}
init();
