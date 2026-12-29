// Excel-Export der Vergleichsrechnung: erzeugt eine .xlsx-Datei mit Formeln, die die Rechnung aus model.js
// Jahr für Jahr nachbildet (KG, Holding, Gewinnverwendung, Vergleich). Ohne externe Bibliothek:
// SpreadsheetML wird als Text erzeugt und unkomprimiert gezippt. Excel rechnet beim Öffnen neu (fullCalcOnLoad).
//
// WICHTIG: Ändert sich die Rechenlogik in model.js, müssen die Formeln hier angepasst werden
// (Abgleich: tests/export.test.mjs prüft Aufbau und Eingaben; der Zahlenabgleich mit LibreOffice ist im README beschrieben).

const NJ = 40;            // Jahreszeilen (T_max höchstens 40)

// ---------------------------------------------------------------------------
// Formate und Stile
// ---------------------------------------------------------------------------
const FMT = {
  EUR: '#,##0 "€";-#,##0 "€";"–"', EUR2: '#,##0.00 "€";-#,##0.00 "€";"–"', PCT: '0.00%;-0.00%;"–"',
  NUM: '#,##0.0000', INT: '0', PCT0: '0%', N1: '0.0', N2: '0.00', N2K: '#,##0.00', GEN: 'General'
};
const COL = { blue: 'FF0000FF', green: 'FF008000', grey: 'FF666666', black: 'FF000000' };
const FILL = { input: 'FFFFF2CC', group: 'FFD9E1F2', header: 'FFEDEDED', result: 'FFE2EFDA' };

function styleRegistry() {
  const fonts = [], fills = [], fmts = [], xfs = [], fKey = new Map(), flKey = new Map(), nKey = new Map(), xKey = new Map();
  const font = (o) => { const k = JSON.stringify(o); if (!fKey.has(k)) { fKey.set(k, fonts.length); fonts.push(o); } return fKey.get(k); };
  const fill = (c) => { if (!c) return 0; if (!flKey.has(c)) { flKey.set(c, fills.length + 2); fills.push(c); } return flKey.get(c); };
  const fmt = (f) => { if (!f || f === 'General') return 0; if (f === '0') return 1; if (!nKey.has(f)) { nKey.set(f, 164 + fmts.length); fmts.push(f); } return nKey.get(f); };
  font({});
  xfs.push({ font: 0, fill: 0, fmt: 0 }); xKey.set('{}', 0);
  const style = (s = {}) => {
    const k = JSON.stringify(s);
    if (xKey.has(k)) return xKey.get(k);
    const x = { font: font({ b: !!s.b, i: !!s.i, sz: s.sz || 10, c: s.c || COL.black }), fill: fill(s.fill), fmt: fmt(s.fmt), wrap: !!s.wrap, border: !!s.border, top: !!s.top };
    xKey.set(k, xfs.length); xfs.push(x);
    return xfs.length - 1;
  };
  const xml = () => {
    const esc = xmlEsc;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<numFmts count="${fmts.length}">` + fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('') + '</numFmts>' +
      `<fonts count="${fonts.length}">` + fonts.map((f) => `<font>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}<sz val="${f.sz || 10}"/><color rgb="${f.c || COL.black}"/><name val="Arial"/><family val="2"/></font>`).join('') + '</fonts>' +
      `<fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
      fills.map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('') + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${xfs.length}">` + xfs.map((x) => `<xf numFmtId="${x.fmt}" fontId="${x.font}" fillId="${x.fill}" borderId="${x.border ? 1 : 0}" xfId="0"` +
        `${x.fmt ? ' applyNumberFormat="1"' : ''} applyFont="1"${x.fill ? ' applyFill="1"' : ''}${x.border ? ' applyBorder="1"' : ''}` +
        (x.wrap || x.top ? ` applyAlignment="1"><alignment${x.wrap ? ' wrapText="1"' : ''}${x.top ? ' vertical="top"' : ''}/></xf>` : '/>')).join('') + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="1"><dxf><font><color rgb="FFA6A6A6"/></font><fill><patternFill patternType="solid"><bgColor rgb="FFF7F7F7"/></patternFill></fill></dxf></dxfs>' +
      '</styleSheet>';
  };
  return { style, xml };
}

export const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const colName = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

// ---------------------------------------------------------------------------
// Arbeitsmappe (Datenstruktur)
// ---------------------------------------------------------------------------
function makeBook() {
  const reg = styleRegistry();
  const book = { sheets: [], names: [], reg };
  book.sheet = (title) => {
    const ws = { title, cells: new Map(), widths: {}, heights: {}, freeze: null, cf: [], dv: [] };
    ws.set = (r, c, v, st = {}) => { ws.cells.set(`${r},${c}`, { r, c, v, s: reg.style(st) }); };
    book.sheets.push(ws);
    return ws;
  };
  book.name = (name, ws, r, c) => book.names.push({ name, ref: `'${ws.title}'!$${colName(c)}$${r}` });
  return book;
}

function sheetXml(ws) {
  const rows = new Map();
  ws.cells.forEach((cell) => { if (!rows.has(cell.r)) rows.set(cell.r, []); rows.get(cell.r).push(cell); });
  const rnums = [...rows.keys()].sort((a, b) => a - b);
  const cellXml = ({ r, c, v, s }) => {
    const ref = colName(c) + r;
    if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${s}"/>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
    if (typeof v === 'string' && v.startsWith('=')) return `<c r="${ref}" s="${s}"><f>${xmlEsc(v.slice(1))}</f></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  };
  let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
  x += '<sheetViews><sheetView workbookViewId="0"' + (ws.active ? ' tabSelected="1"' : '') + '>';
  if (ws.freeze) {
    const [fr, fc] = ws.freeze;
    x += `<pane xSplit="${fc - 1}" ySplit="${fr - 1}" topLeftCell="${colName(fc)}${fr}" activePane="bottomRight" state="frozen"/>`;
  }
  x += '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="13"/>';
  const wc = Object.keys(ws.widths).map(Number).sort((a, b) => a - b);
  if (wc.length) x += '<cols>' + wc.map((c) => `<col min="${c}" max="${c}" width="${ws.widths[c]}" customWidth="1"/>`).join('') + '</cols>';
  x += '<sheetData>' + rnums.map((r) => `<row r="${r}"${ws.heights[r] ? ` ht="${ws.heights[r]}" customHeight="1"` : ''}>` +
    rows.get(r).sort((a, b) => a.c - b.c).map(cellXml).join('') + '</row>').join('') + '</sheetData>';
  ws.cf.forEach((cf, i) => { x += `<conditionalFormatting sqref="${cf.sqref}"><cfRule type="expression" dxfId="0" priority="${i + 1}"><formula>${xmlEsc(cf.formula)}</formula></cfRule></conditionalFormatting>`; });
  if (ws.dv.length) x += `<dataValidations count="${ws.dv.length}">` + ws.dv.map((d) => `<dataValidation type="list" allowBlank="0" showErrorMessage="1" sqref="${d.sqref}"><formula1>${xmlEsc('"' + d.opts.join(',') + '"')}</formula1></dataValidation>`).join('') + '</dataValidations>';
  return x + '</worksheet>';
}

function bookFiles(book) {
  const files = {};
  const n = book.sheets.length;
  files['[Content_Types].xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    book.sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>';
  files['_rels/.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const active = Math.max(0, book.sheets.findIndex((s) => s.active));
  files['xl/workbook.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<bookViews><workbookView activeTab="${active}"/></bookViews><sheets>` + book.sheets.map((s, i) => `<sheet name="${xmlEsc(s.title)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets>' +
    '<definedNames>' + book.names.map((d) => `<definedName name="${d.name}">${xmlEsc(d.ref)}</definedName>`).join('') + '</definedNames>' +
    '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
  files['xl/_rels/workbook.xml.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    book.sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
    `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  files['xl/styles.xml'] = book.reg.xml();
  book.sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s); });
  return files;
}

// ---------------------------------------------------------------------------
// ZIP (Methode „stored“, ohne Kompression)
// ---------------------------------------------------------------------------
const CRC_TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TAB[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  const u16 = (v) => [v & 0xFF, (v >>> 8) & 0xFF], u32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
  const time = 0, date = ((2026 - 1980) << 9) | (12 << 5) | 17;
  for (const [name, content] of Object.entries(files)) {
    const nb = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length)];
    const local = new Uint8Array([...u32(0x04034b50), ...common, ...u16(0)]);
    parts.push(local, nb, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += local.length + nb.length + data.length;
  }
  const cdSize = central.reduce((s, b) => s + b.length, 0), count = Object.keys(files).length;
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(count), ...u16(count), ...u32(cdSize), ...u32(off), ...u16(0)]);
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let pos = 0; all.forEach((b) => { out.set(b, pos); pos += b.length; });
  return out;
}

// ---------------------------------------------------------------------------
// Inhalt der Arbeitsmappe
// ---------------------------------------------------------------------------
const tarifF = (x) => {
  const y = `(${x}-t_G)/10000`, z = `(${x}-t_Z2)/10000`;
  return `IF(${x}<=t_G,0,IF(${x}<=t_Z2,(t_A1*${y}+t_B1)*${y},IF(${x}<=t_Z3,(t_A2*${z}+t_B2)*${z}+t_C2,` +
    `IF(${x}<=t_Z4,t_R4*${x}-t_C4,IF(${x}<=t_Z5,t_R5*${x}-t_C5,t_R6*${x}-t_C6)))))`;
};
const soliF = (e) => `MAX(0,MIN(k_soli*${e},(${e}-d_soliFG)*k_soliMild))`;

/** Eingabewerte für Excel aus den Website-Parametern (Prozentwerte als Anteile). */
export function excelInputs(p, gfg) {
  return {
    G0: p.G0, ROI: p.ROI / 100, roimMode: p.roimMode === '= ROI' ? 'gleich ROI' : 'eigener Wert', ROIm: p.ROIm / 100, q: p.q / 100, H: p.H / 100,
    C: p.C, zvE: p.zvE, retf: p.retf / 100, KE: p.KE, Klfd: p.Klfd, Tmax: p.Tmax, zuf: p.zuf, kz: p.kz / 100, GfG: gfg,
    GfGmax: p.GfGmax, mRend: p.mRend / 100, htGrenze: p.htGrenze, ver: p.ver, tarif: String(p.tarif), aus: p.aus,
    iB: p.iB / 100, infl: p.infl / 100, start: p.start
  };
}

const TARIF = [['G', 12348, 12564], ['Z2', 17799, 17799], ['A1', 914.51, 952.24], ['B1', 1400, 1400], ['Z3', 69878, 70600],
  ['A2', 173.1, 170.74], ['B2', 2397, 2397], ['C2', 1034.87, 993.86], ['Z4', 277825, 249999], ['R4', 0.42, 0.42],
  ['C4', 11135.63, 11241.73], ['Z5', 1e15, 279999], ['R5', 0.45, 0.45], ['C5', 19470.38, 18741.7],
  ['R6', 0.45, 0.47], ['C6', 19470.38, 24341.68]];

/**
 * Baut die Arbeitsmappe. p: Website-Parameter (vollständig), meta: { gfg, gfgAuto, stand }.
 * Rückgabe: Dateien der .xlsx (Name → XML-Text).
 */
export function buildWorkbookFiles(p, meta) {
  const book = makeBook();
  const inp = excelInputs(p, meta.gfg);
  const S = { title: { b: true, sz: 14 }, bold: { b: true }, note: { i: true, sz: 9, c: COL.grey } };
  const notes = [];

  // ---------------- Eingaben
  const E = book.sheet('Eingaben');
  E.active = true;
  E.set(1, 1, 'Vergleichsrechnung GmbH & Co. KG vs. GmbH-Holding – Eingaben', S.title);
  E.set(2, 1, `Export der Website-Einstellungen vom ${meta.stand}. Blaue Werte auf gelbem Grund sind Eingaben und dürfen geändert werden; ` +
    'alle anderen Blätter rechnen mit Formeln. Rechenlogik = js/model.js (Repo twgkrueger3/Steuervergleich). Alle Beträge real, Preisstand 2026.', S.note);
  [46, 16, 16, 16, 16, 70].forEach((w, i) => { E.widths[i + 1] = w; });
  let row = 4;
  const section = (t) => { row++; for (let c = 1; c <= 6; c++) E.set(row, c, c === 1 ? t : '', { b: true, fill: FILL.group }); row++; };
  const input = (name, label, value, fmt, note = '', opts = null) => {
    E.set(row, 1, label);
    E.set(row, 2, value, { c: COL.blue, fill: FILL.input, fmt });
    if (note) E.set(row, 6, note, S.note);
    if (opts) E.dv.push({ sqref: `B${row}`, opts });
    book.name(name, E, row, 2); row++;
  };
  const calc = (name, label, f, fmt, note = '', st = {}) => {
    E.set(row, 1, label); E.set(row, 2, f, Object.assign({ fmt }, st));
    if (note) E.set(row, 6, note, S.note);
    if (name) book.name(name, E, row, 2);
    row++;
  };
  const konst = (name, label, v, fmt, note) => { E.set(row, 1, label); E.set(row, 2, v, { c: COL.blue, fmt }); E.set(row, 6, note, S.note); book.name(name, E, row, 2); row++; };
  const eur = FMT.EUR, pct = FMT.PCT;

  section('Unternehmen');
  input('p_G0', 'Gewinn Jahr 1 vor GF-Gehalt (G₀)', inp.G0, eur);
  input('p_ROI', 'Kapitalrendite vor Steuern (ROI)', inp.ROI, pct);
  input('p_roimMode', 'Rendite auf zugeführtes Kapital – Modus', inp.roimMode, FMT.GEN, '"gleich ROI" oder "eigener Wert"', ['gleich ROI', 'eigener Wert']);
  input('p_ROIm', 'Rendite auf zugeführtes Kapital (nur bei „eigener Wert“) (ROIₘ)', inp.ROIm, pct);
  input('p_q', 'Max. Kapitalzuführung p. a. (Anteil am Kapital K) (q)', inp.q, pct);
  input('p_H', 'Gewerbesteuer-Hebesatz (H)', inp.H, FMT.PCT0);
  section('Privat und Anlage');
  input('p_C', 'Konsum aus dem Unternehmen (netto) (C)', inp.C, eur);
  input('p_zvE', 'Übriges zvE von A', inp.zvE, eur);
  input('p_retf', 'Rendite Kapitalmarktanlage real vor Steuern (r_K)', inp.retf, pct);
  section('Kosten und Zeitraum');
  input('p_KE', 'Einmalkosten des Wechsels (K_E)', inp.KE, eur, 'Betriebsausgabe der op. GmbH in Jahr 1, voll abziehbar; Überhang wird vorgetragen');
  input('p_Klfd', 'Laufende Mehrkosten Holding p. a. (K_lfd)', inp.Klfd, eur);
  input('p_Tmax', 'Anlagezeitraum bis (Jahre, 5–40) (T_max)', inp.Tmax, FMT.INT,
    'Die Blätter rechnen immer 40 Jahre; ausgewertet und für die Zuführungsentscheidung genutzt wird T_max. Zeilen nach T_max sind grau.');
  section('Weitere Annahmen');
  input('p_zuf', 'Kapitalzuführung', inp.zuf, FMT.GEN, '', ['nur wenn lohnend', 'je Struktur', 'gleich (min)']);
  input('p_kz', 'Zinsaufschlag auf Fehlbeträge (über r_K)', inp.kz, pct);
  input('p_GfG', 'GF-Gehalt (konstant real, Zielwert) (GfG)', inp.GfG, eur, meta.gfgAuto
    ? `Website „automatisch“: optimales Gehalt für T = T_max. Die Website-Kurve nutzt je T ein eigenes optimales Gehalt (obere Hülle); ` +
      'diese Datei rechnet einen Lauf mit festem Gehalt. ΔV(T_max) ist identisch, für kürzere T zeigt die Website teils ein höheres ΔV.'
    : 'Website „manuell“: eingestelltes Gehalt.');
  input('p_GfGmax', 'Höchstgehalt GF (Fremdvergleich)', inp.GfGmax, eur);
  input('p_mRend', 'Mindestrendite der op. GmbH nach Gehalt (auf K)', inp.mRend, pct);
  input('p_htGrenze', 'Halbteilung (Gehalt ≤ 50 % des Gewinns) ab Gewinn von', inp.htGrenze, eur);
  input('p_ver', 'Veranlagung', inp.ver, FMT.GEN, '', ['Einzel', 'Zusammen']);
  input('p_tarif', 'ESt-Tarif', inp.tarif, FMT.GEN, '"2026" oder "2027" (Entwurf ESt-ReformG 2027)', ['2026', '2027']);
  input('p_aus', 'Ausschüttung an A', inp.aus, FMT.GEN, '', ['Abgeltung', 'TEV']);
  input('p_iB', 'Basiszins Vorabpauschale (i_B)', inp.iB, pct);
  input('p_infl', 'Inflation (nominale Besteuerung) (π)', inp.infl, pct);
  input('p_start', 'Startjahr t₀', inp.start, FMT.INT);

  section('Abgeleitete Größen');
  calc('d_s', 'Splitting-Divisor (1 = Einzel, 2 = Zusammen)', '=IF(p_ver="Zusammen",2,1)', FMT.INT);
  calc('d_roiM', 'Rendite auf zugeführtes Kapital ROIₘ (wirksam)', '=IF(p_roimMode="gleich ROI",p_ROI,p_ROIm)', pct);
  calc('d_K0', 'Startkapital K₀ = G₀ / ROI', '=p_G0/p_ROI', eur);
  calc('d_soliFG', 'Soli-Freigrenze (Einzel/Zusammen)', '=k_soliFG*d_s', eur);
  calc('d_lohntK', 'Zuführung KG lohnend? (1 = ja)', '=Hilfsrechnungen!C17', FMT.INT, 'Herleitung im Blatt Hilfsrechnungen', { c: COL.green });
  calc('d_lohntH', 'Zuführung Holding lohnend? (1 = ja)', '=Hilfsrechnungen!C24', FMT.INT, 'Herleitung im Blatt Hilfsrechnungen', { c: COL.green });
  calc('d_zufK', 'KG führt zu? (1 = ja)', '=IF(p_zuf="nur wenn lohnend",d_lohntK,1)', FMT.INT);
  calc('d_zufH', 'Holding führt zu? (1 = ja)', '=IF(p_zuf="nur wenn lohnend",d_lohntH,1)', FMT.INT);

  section('Gesetzliche Konstanten (Quelle laut model.js)');
  konst('k_soli', 'Solidaritätszuschlag', 0.055, pct, '§ 4 SolZG');
  konst('k_soliFG', 'Soli-Freigrenze (Einzelveranlagung)', 20350, eur, '§ 3 Abs. 3 SolZG (VZ 2026)');
  konst('k_soliMild', 'Soli-Milderungszone', 0.119, pct, '§ 4 Satz 2 SolZG');
  konst('k_gewMZ', 'Gewerbesteuer-Messzahl', 0.035, pct, '§ 11 Abs. 2 GewStG');
  konst('k_gewFB', 'GewSt-Freibetrag Personengesellschaft (nominal)', 24500, eur, '§ 11 Abs. 1 Satz 3 Nr. 1 GewStG');
  konst('k_f35', 'Faktor § 35 EStG (× Messbetrag)', 4.0, FMT.N1, '§ 35 Abs. 1 EStG');
  konst('k_pb8b', 'Nicht abziehbare Betriebsausgaben § 8b', 0.05, pct, '§ 8b Abs. 5 KStG');
  konst('k_abg', 'Abgeltungsteuer inkl. Soli', '=0.25*(1+k_soli)', pct, '§ 32d EStG + Soli = 26,375 %');
  konst('k_tev', 'Steuerpflichtiger Anteil TEV', 0.6, pct, '§ 3 Nr. 40 EStG');
  konst('k_anP', 'Arbeitnehmer-Pauschbetrag', 1230, eur, '§ 9a Satz 1 Nr. 1a EStG');
  konst('k_tfPriv', 'Teilfreistellung Aktienfonds privat', 0.3, pct, '§ 20 Abs. 1 InvStG');
  konst('k_tfKSt', 'Teilfreistellung Aktienfonds Körperschaft (KSt)', 0.8, pct, '§ 20 Abs. 1 InvStG');
  konst('k_tfGewSt', 'Teilfreistellung Aktienfonds GewSt', 0.4, pct, '§ 20 Abs. 5 InvStG – laut model.js vor Zitieren absichern');
  konst('k_vap', 'Faktor Basisertrag Vorabpauschale', 0.7, pct, '§ 18 Abs. 1 InvStG');
  calc('k_satzPriv', 'Steuersatz Fondserträge privat', '=k_abg*(1-k_tfPriv)', pct, 'entspricht 18,4625 %');

  section('ESt-Tarif § 32a EStG (Koeffizienten)');
  E.set(row, 1, 'Koeffizient', S.bold); E.set(row, 2, '2026', S.bold); E.set(row, 3, '2027 (Entwurf)', S.bold); E.set(row, 4, 'aktiv', S.bold);
  E.set(row, 6, '2026: § 32a Abs. 1 EStG i. d. F. StFeG; 2027: Kabinettsentwurf ESt-ReformG 2027 (Stand 02.09.2026)', S.note);
  row++;
  TARIF.forEach(([k, a, b]) => {
    const f = a < 10 ? FMT.N2 : FMT.N2K;
    E.set(row, 1, k); E.set(row, 2, a, { c: COL.blue, fmt: f }); E.set(row, 3, b, { c: COL.blue, fmt: f });
    E.set(row, 4, `=IF(p_tarif="2027",C${row},B${row})`, { fmt: f });
    book.name('t_' + k, E, row, 4); row++;
  });
  E.set(row, 6, 'Z5 = 10^15 im Tarif 2026 (keine weitere Stufe).', S.note);

  // ---------------- Jahresblätter
  const SHEETS = {};
  class Sheet {
    constructor(title, intro, r0 = 5) {
      this.ws = book.sheet(title); this.cols = {}; this.specs = []; this.r0 = r0;
      this.ws.set(1, 1, title, S.title);
      if (intro) this.ws.set(2, 1, intro, S.note);
      SHEETS[title] = this;
    }
    add(key, header, formula, o = {}) {
      this.cols[key] = this.specs.length + 1;
      this.specs.push(Object.assign({ key, header, formula, fmt: FMT.EUR, group: '', first: null, note: '', width: 13 }, o));
    }
    render(f, r) {
      return f.replace(/\{([A-Za-z0-9_!@]+)\}/g, (m, tok) => {
        let sh = null;
        if (tok.includes('!')) [sh, tok] = tok.split('!');
        const prev = tok.endsWith('@p');
        if (prev) tok = tok.slice(0, -2);
        const target = sh ? SHEETS[sh] : this;
        if (!target || !target.cols[tok]) throw new Error(`Unbekannte Spalte ${m} in ${this.ws.title}`);
        const rr = (prev ? r - 1 : r) - this.r0 + target.r0;
        const a = colName(target.cols[tok]) + rr;
        return sh ? `'${target.ws.title}'!${a}` : a;
      });
    }
    write() {
      const ws = this.ws, r0 = this.r0, rl = r0 + NJ - 1;
      let lastGrp = null;
      this.specs.forEach((s, i) => {
        const c = i + 1;
        ws.widths[c] = s.width;
        ws.set(r0 - 2, c, s.group !== lastGrp ? s.group : '', { b: true, fill: FILL.group });
        lastGrp = s.group;
        ws.set(r0 - 1, c, s.header, { b: true, fill: FILL.header, wrap: true, top: true, border: true });
        if (s.note) notes.push([ws.title, s.header, s.note]);
        const link = typeof s.formula === 'string' && /^\{\w+!\w+\}$/.test(s.formula);
        for (let r = r0; r <= rl; r++) {
          const f = r === r0 && s.first !== null ? s.first : s.formula;
          const v = typeof f === 'string' ? '=' + this.render(f, r) : f;
          ws.set(r, c, v, { fmt: s.fmt, c: link ? COL.green : undefined });
        }
      });
      ws.heights[r0 - 1] = 66;
      ws.freeze = [r0, 3];
      ws.cf.push({ sqref: `A${r0}:${colName(this.specs.length)}${rl}`, formula: `$A${r0}>p_Tmax` });
    }
  }

  const depot = (sh, p, grp, satz, einz, init = 0, kz = 'p_kz') => {
    const d = '(1+p_infl)';
    sh.add(p + 'AK0', 'Anschaffungskosten Jahresbeginn (real)', `{${p}AK@p}/${d}`, { group: grp, first: `${init}/${d}`, note: 'AK nominal fest → real ÷ (1 + π) je Jahr' });
    sh.add(p + 'VAP0', 'Summe Vorabpauschalen Jahresbeginn (real)', `{${p}VAP@p}/${d}`, { first: '0' });
    sh.add(p + 'W0', 'Depotwert Jahresbeginn', `{${p}W@p}`, { first: String(init) });
    sh.add(p + 'vap', 'Vorabpauschale', `IF({${p}W0}>0,MAX(0,MIN({${p}W0}/${d}*p_iB*k_vap,{${p}W0}*(1+p_retf)-{${p}W0}/${d})),0)`,
      { note: '§ 18 InvStG: Wert Jahresbeginn (nominal) × Basiszins × 0,7, höchstens nominaler Wertzuwachs' });
    sh.add(p + 'stVap', 'Steuer auf Vorabpauschale', `{${p}vap}*${satz}`);
    sh.add(p + 'ertr', 'Ertrag vor Steuern (bei Fehlbetrag: Kreditzins)', `IF({${p}W0}>0,{${p}W0}*p_retf,{${p}W0}*(p_retf+${kz}))`,
      { note: 'Negativer Bestand = Fehlbetrag, verzinst mit r_K + Aufschlag, ohne Steuerwirkung' });
    sh.add(p + 'W1', 'Depotwert vor Einzahlung', `{${p}W0}+{${p}ertr}-{${p}stVap}`);
    sh.add(p + 'E', 'Einzahlung (+) / Entnahme (−) zum Jahresende', einz);
    sh.add(p + 'ant', 'Entnahmeanteil', `IF(AND({${p}E}<0,{${p}W1}>0),MIN(1,-{${p}E}/{${p}W1}),0)`, { fmt: FMT.PCT });
    sh.add(p + 'gew', 'Realisierter Gewinn bei Entnahme', `MAX(0,{${p}W1}-{${p}AK0}-({${p}VAP0}+{${p}vap}))*{${p}ant}`);
    sh.add(p + 'stE', 'Steuer auf realisierten Gewinn', `${satz}*{${p}gew}`);
    sh.add(p + 'W', 'Depotwert Jahresende', `{${p}W1}+{${p}E}-{${p}stE}`);
    sh.add(p + 'AK', 'Anschaffungskosten Jahresende', `IF({${p}W}<=0,{${p}W},IF(AND({${p}E}<0,{${p}W1}>0),{${p}AK0}*(1-{${p}ant}),{${p}AK0}+{${p}E}))`);
    sh.add(p + 'VAP', 'Summe Vorabpauschalen Jahresende', `IF({${p}W}<=0,0,({${p}VAP0}+{${p}vap})*(1-{${p}ant}))`);
    sh.add(p + 'net', 'Depot netto nach Verkauf', `{${p}W}-${satz}*MAX(0,{${p}W}-{${p}AK}-{${p}VAP})`,
      { note: 'Verkauf am Jahresende: Steuer auf Wert − AK − bereits versteuerte Vorabpauschalen' });
  };
  const estBlock = (sh, key, label, arg, grp) => {
    sh.add(key + 'x', `zvE (je Splitting-Hälfte) – ${label}`, `INT(MAX(0,${arg})/d_s)`, { group: grp });
    sh.add(key, `ESt tariflich – ${label}`, `d_s*INT(${tarifF(`{${key}x}`)})`, { note: '§ 32a EStG, abgerundet, Splitting über d_s' });
  };
  const jahr = (sh) => {
    sh.add('t', 't', '{t@p}+1', { fmt: FMT.INT, first: 1, group: 'Jahr', width: 5 });
    sh.add('jahr', 'Jahr', 'p_start+{t}-1', { fmt: FMT.INT, width: 7 });
  };

  // ---- KG
  const K = new Sheet('KG', 'GmbH & Co. KG (Regelbesteuerung): Gewinn → GewSt → ESt mit § 35 EStG → Konsum → Kapitalzuführung → private Kapitalmarktanlage. Eine Zeile je Jahr.');
  jahr(K);
  K.add('KA', 'Kapital K Jahresbeginn', '{KE@p}', { first: 'd_K0', group: 'Unternehmen' });
  K.add('G', 'Gewinn G = ROI·K₀ + ROIₘ·(K − K₀)', 'p_ROI*d_K0+d_roiM*({KA}-d_K0)');
  K.add('fb', 'GewSt-Freibetrag real', 'k_gewFB/(1+p_infl)^MAX(0,{jahr}-2026)', { group: 'Gewerbesteuer', note: 'Nominal fest 24.500 €, real sinkend' });
  K.add('ertr', 'Gewerbeertrag (abgerundet auf 100 €)', 'INT(MAX(0,{G}-{fb})/100)*100');
  K.add('mb', 'Steuermessbetrag', 'k_gewMZ*{ertr}');
  K.add('gst', 'Gewerbesteuer', '{mb}*p_H');
  estBlock(K, 'e0', 'ohne Gewinn', 'p_zvE', 'Einkommensteuer (Differenzmethode)');
  estBlock(K, 'eT', 'mit Gewinn', 'p_zvE+MAX(0,{G})', 'Einkommensteuer (Differenzmethode)');
  K.add('ant', 'Anteil gewerbl. Einkünfte', 'IF({G}>0,MAX(0,{G})/(p_zvE+MAX(0,{G})),0)', { fmt: FMT.PCT });
  K.add('s35', 'Ermäßigung § 35 EStG', 'MIN(k_f35*{mb},{gst},{eT}*{ant})', { note: 'min(4,0 × Messbetrag; tatsächliche GewSt; anteilige ESt)' });
  K.add('eN', 'ESt nach § 35', 'MAX(0,{eT}-{s35})');
  K.add('est', 'ESt auf Gewinn (Differenz)', '{eN}-{e0}');
  K.add('soli', 'Soli auf Gewinn (Differenz)', `${soliF('{eN}')}-${soliF('{e0}')}`);
  K.add('steuern', 'Steuern gesamt', '{gst}+{est}+{soli}', { group: 'Verwendung' });
  K.add('net', 'Gewinn nach Steuern', '{G}-{steuern}');
  K.add('C', 'Konsum aus dem Unternehmen', 'p_C');
  K.add('frei', 'Freie Mittel nach Konsum', '{net}-{C}');
  K.add('I', 'Kapitalzuführung', 'IF(p_zuf="gleich (min)",MAX(0,MIN(p_q*{KA},{frei},{Holding!frei})),d_zufK*MAX(0,MIN(p_q*{KA},{frei})))',
    { note: 'bis q × K aus eigenen freien Mitteln; „nur wenn lohnend“: nur wenn sich die Zuführung bis T_max lohnt (Blatt Hilfsrechnungen)' });
  K.add('einz', 'Einzahlung Kapitalmarktanlage (privat)', '{net}-{C}-{I}');
  K.add('KE', 'Kapital K Jahresende', '{KA}+{I}');
  depot(K, 'd', 'Private Kapitalmarktanlage (Aktienfonds, InvStG)', 'k_satzPriv', '{einz}');
  K.add('Kop', 'Gebunden im Unternehmen (K − K₀)', '{KE}-d_K0', { group: 'Endvermögen bei T = t' });
  K.add('V', 'Endvermögen V_KG', '{Kop}+{dnet}', { note: 'Zugeführtes Kapital + Depot netto (Entnahme aus der KG steuerfrei)' });

  // ---- Holding
  const H = new Sheet('Holding', 'GmbH-Holding: op. GmbH zahlt GF-Gehalt und laufende Mehrkosten, GewSt/KSt; Ausschüttung an die Holding (§ 8b), ' +
    'Ausschüttung an A soweit das Nettogehalt den Konsum nicht deckt; Rest in die betriebliche Kapitalmarktanlage der Holding.');
  jahr(H);
  H.add('kst', 'KSt-Satz § 23 KStG', 'IF({jahr}<=2027,0.15,IF({jahr}>=2032,0.1,0.15-0.01*({jahr}-2027)))', { fmt: FMT.PCT, group: 'Steuersätze', note: '15 % bis 2027, je −1 Punkt, 10 % ab 2032' });
  H.add('sKap', 'Belastung Kapitalgesellschaft (GewSt+KSt+Soli)', 'k_gewMZ*p_H+{kst}*(1+k_soli)', { fmt: FMT.PCT });
  H.add('s8', 'Steuersatz § 8b auf Ausschüttung an Holding', 'k_pb8b*{sKap}', { fmt: FMT.PCT });
  H.add('sEH', 'Steuersatz Fondserträge Holding', '{kst}*(1+k_soli)*(1-k_tfKSt)+k_gewMZ*p_H*(1-k_tfGewSt)', { fmt: FMT.PCT });
  H.add('KA', 'Kapital K Jahresbeginn', '{KE@p}', { first: 'd_K0', group: 'Op. GmbH' });
  H.add('G', 'Gewinn vor GF-Gehalt', 'p_ROI*d_K0+d_roiM*({KA}-d_K0)');
  H.add('grenze', 'Gehaltsgrenze', 'MAX(0,MIN(p_GfGmax,IF(MAX(0,{G})>=p_htGrenze,0.5*MAX(0,{G}),MIN(MAX(0,{G}),0.5*p_htGrenze)),MAX(0,{G})-p_mRend*MAX(0,{KA})))',
    { note: 'Halbteilung ab Gewinn htGrenze, darunter 50 % × htGrenze (höchstens Gewinn); höchstens GfGmax; Mindestrendite der GmbH' });
  H.add('geh', 'GF-Gehalt', 'MIN(MAX(0,p_GfG),{grenze})');
  H.add('kos', 'Laufende Mehrkosten', 'p_Klfd');
  H.add('vorSt', 'Gewinn vor Steuern und Einmalkosten', '{G}-{geh}-{kos}');
  H.add('ekZ', 'Einmalkosten des Wechsels (Zahlung)', '0', { first: 'p_KE', note: 'Trägt die op. GmbH in Jahr 1, voll abziehbar bei KSt, Soli und GewSt (Annahme)' });
  H.add('ekV', 'Noch nicht abgezogene Einmalkosten Jahresbeginn (real)', '{ekR@p}/(1+p_infl)', { first: 'p_KE', note: 'Vortrag nominal fest → real ÷ (1 + π) je Jahr' });
  H.add('ekA', 'Steuerlicher Abzug Einmalkosten', 'MIN({ekV},MAX(0,{vorSt}))', { note: 'Höchstens bis zum Gewinn des Jahres, Rest wird vorgetragen' });
  H.add('ekR', 'Vortrag Einmalkosten Jahresende', '{ekV}-{ekA}');
  H.add('basis', 'Bemessungsgrundlage GewSt/KSt', 'MAX(0,{vorSt})-{ekA}');
  H.add('gstOp', 'Gewerbesteuer op. GmbH', 'k_gewMZ*p_H*INT({basis}/100)*100');
  H.add('kstOp', 'KSt + Soli op. GmbH', '{kst}*(1+k_soli)*{basis}');
  H.add('JU', 'Jahresüberschuss op. GmbH', '{vorSt}-{ekZ}-{gstOp}-{kstOp}');
  H.add('zvESal', 'zvE aus Gehalt (− AN-Pauschbetrag)', 'MAX(0,{geh}-k_anP)', { group: 'A: Gehalt und Konsum' });
  estBlock(H, 'e0', 'ohne Gehalt', 'p_zvE', 'A: Gehalt und Konsum');
  estBlock(H, 'e1', 'mit Gehalt', 'p_zvE+{zvESal}', 'A: Gehalt und Konsum');
  H.add('salSt', 'ESt + Soli auf Gehalt', `({e1}-{e0})+(${soliF('{e1}')}-${soliF('{e0}')})`);
  H.add('N', 'Nettogehalt', '{geh}-{salSt}');
  H.add('Ccol', 'Konsum aus dem Unternehmen', 'p_C');
  H.add('L', 'Lücke: Konsum − Nettogehalt', 'MAX(0,{Ccol}-{N})');
  H.add('U', 'Überschuss Nettogehalt → private Anlage', 'MAX(0,{N}-{Ccol})');
  H.add('basisA', 'Übriges Einkommen von A (zvE + Gehalt)', 'p_zvE+{zvESal}');
  H.add('DA', 'Bruttoausschüttung Holding → A', 'IF({L}<=0,0,IF(p_aus="TEV",{TEV!b},{L}/(1-k_abg)))', { group: 'Ausschüttungen', note: 'Abgeltung: L / (1 − 26,375 %); TEV: Iteration im Blatt TEV' });
  H.add('DAst', 'Steuer auf Ausschüttung an A', '{DA}-{L}');
  H.add('frei', 'Freie Mittel op. GmbH (nach Ausschüttung für Konsum)', '{JU}-{DA}/(1-{s8})',
    { note: 'Die op. GmbH muss DA/(1 − s8b) an die Holding ausschütten, damit die Holding DA an A zahlen kann' });
  H.add('I', 'Kapitalzuführung (Thesaurierung in op. GmbH)', 'IF(p_zuf="gleich (min)",MAX(0,MIN(p_q*{KG!KA},{KG!frei},{frei})),d_zufH*MAX(0,MIN(p_q*{KA},{frei})))');
  H.add('DH', 'Ausschüttung op. GmbH → Holding', '{JU}-{I}');
  H.add('S8', 'Steuer § 8b in der Holding', 'MAX(0,{DH})*{s8}');
  H.add('einz', 'Einzahlung Kapitalmarktanlage Holding', '{DH}-{S8}-{DA}');
  H.add('KE', 'Kapital K Jahresende', '{KA}+{I}');
  depot(H, 'h', 'Betriebliche Kapitalmarktanlage der Holding', '{sEH}', '{einz}');
  depot(H, 'p', 'Private Kapitalmarktanlage von A (Überschuss Nettogehalt)', 'k_satzPriv', '{U}');
  H.add('Kop', 'Gebunden in op. GmbH (K − K₀)', '{KE}-d_K0', { group: 'Endvermögen bei T = t (Vollausschüttung)' });
  H.add('vorA', 'Ausschüttungsbetrag an A vor Steuer', '{Kop}*(1-{s8})+{hnet}',
    { note: 'Zugeführtes Kapital als Dividende zum Buchwert über die Holding (§ 8b), Holding-Depot netto nach Verkauf' });
  H.add('stS', 'Steuer Schlussausschüttung', 'IF({vorA}<=0,0,IF(p_aus="TEV",{TEV!stS},{vorA}*k_abg))');
  H.add('V', 'Endvermögen V_Holding', '{vorA}-{stS}+{pnet}');
  H.add('Vthes', 'Vermögen thesauriert (ohne Schlussausschüttung)', '{Kop}+{hW}+{pnet}');

  // ---- TEV
  const T = new Sheet('TEV', 'Nur bei „Ausschüttung an A = TEV“ wirksam: Bruttoausschüttung b mit b = L + ESt/Soli auf 60 % von b (Fixpunkt-Iteration wie in model.js) ' +
    'und Steuer auf die Schlussausschüttung. Bei Abgeltung ohne Einfluss.');
  T.add('t', 't', '{t@p}+1', { fmt: FMT.INT, first: 1, group: 'Jahr', width: 5 });
  T.add('L', 'Lücke L', '{Holding!L}');
  T.add('base', 'Basis zvE', '{Holding!basisA}');
  estBlock(T, 'eb', 'Basis', '{base}', 'ESt auf Basis');
  T.add('sb', 'Soli Basis', soliF('{eb}'));
  let prev = 'L';
  for (let i = 1; i <= 8; i++) {
    estBlock(T, `e${i}`, `Iteration ${i}`, `{base}+k_tev*{${prev}}`, `Iteration ${i}`);
    T.add(`b${i}`, `b nach Iteration ${i}`, `{L}+({e${i}}-{eb})+(${soliF(`{e${i}}`)}-{sb})`);
    prev = `b${i}`;
  }
  T.add('b', 'Bruttoausschüttung b', `{${prev}}`, { group: 'Ergebnis' });
  T.add('vorA', 'Schlussausschüttung vor Steuer', '{Holding!vorA}');
  estBlock(T, 'eS', 'mit Schlussausschüttung', '{base}+k_tev*MAX(0,{vorA})', 'Ergebnis');
  T.add('stS', 'Steuer Schlussausschüttung (TEV)', `({eS}-{eb})+(${soliF('{eS}')}-{sb})`);

  // ---- Hilfsrechnungen (Datenzeilen ab 30)
  const XR0 = 30, XRL = XR0 + NJ - 1;
  const X = new Sheet('Hilfsrechnungen', '', XR0);
  X.ws.set(1, 1, 'Hilfsrechnungen: Zuführungsentscheidung „nur wenn lohnend“', S.title);
  jahr(X);
  X.add('sKap', 'Belastung Kap.-Ges.', '{Holding!sKap}', { fmt: FMT.PCT });
  X.add('s8', 'Satz § 8b', '{Holding!s8}', { fmt: FMT.PCT });
  X.add('sEH', 'Satz Fonds Holding', '{Holding!sEH}', { fmt: FMT.PCT });
  depot(X, 'f', 'Privates Depot mit 1 € Startwert (Schwelle KG)', 'k_satzPriv', '0', 1, '0');
  depot(X, 'g', 'Holding-Depot mit 1 € Startwert (Schwelle Holding)', '{sEH}', '0', 1, '0');
  X.add('wH', 'Reinvestition Holding: ∏(1 + ROIₘ·(1 − Belastung))', '{wH@p}*(1+d_roiM*(1-{sKap}))', { fmt: FMT.NUM, first: '1+d_roiM*(1-{sKap})', group: 'Zuführung Holding' });
  X.specs.forEach((s) => { if (s.fmt === FMT.EUR) s.fmt = FMT.NUM; });

  // ---- Vergleich
  const V = new Sheet('Vergleich', 'Endvermögen von A nach Vollausschüttung bei T = t (wie Website). ΔV = V_Holding − V_KG; die Einmalkosten sind als Betriebsausgabe der op. GmbH in V_Holding enthalten.');
  jahr(V);
  V.add('gebK', 'KG: gebunden im Unternehmen', '{KG!Kop}', { group: 'Vermögen KG' });
  V.add('gesK', 'KG: Kapitalmarktanlage netto', '{KG!dnet}');
  V.add('VK', 'V_KG', '{KG!V}');
  V.add('gebH', 'Holding: gebunden in op. GmbH', '{Holding!Kop}', { group: 'Vermögen Holding' });
  V.add('gesH', 'Holding: Kapitalmarktanlage netto (Holding + privat)', '{Holding!hnet}+{Holding!pnet}');
  V.add('stH', 'Steuern auf Schlussausschüttung (§ 8b + A)', '{Holding!Kop}*{Holding!s8}+{Holding!stS}');
  V.add('VH', 'V_Holding (nach Vollausschüttung)', '{Holding!V}');
  V.add('VHt', 'V_Holding thesauriert', '{Holding!Vthes}');
  V.add('dV', 'ΔV = V_H − V_KG', '{VH}-{VK}', { group: 'Vergleich' });
  V.add('dVt', 'ΔV thesauriert', '{VHt}-{VK}');
  V.add('dVp', 'ΔV in % von V_KG', 'IF({VK}>0,{dV}/{VK},"")', { fmt: FMT.PCT });
  V.add('be', 'Break-even-Hilfe', 'IF(AND({dV}>=0,{t}<=p_Tmax),{t},999)', { fmt: FMT.INT });

  // ---- Gewinnverwendung
  const W = new Sheet('Gewinnverwendung', 'Aufteilung des Gewinns je Jahr (wie Website-Tabelle „Gewinnverwendung“, dort nur Jahr 1). Kontrolle: Summe der Verwendung = Gewinn.');
  jahr(W);
  W.add('kG', 'Gewinn', '{KG!G}', { group: 'GmbH & Co. KG' });
  W.add('kGst', 'Gewerbesteuer', '{KG!gst}');
  W.add('kEst', 'ESt + Soli (nach § 35)', '{KG!est}+{KG!soli}');
  W.add('kC', 'Konsum', '{KG!C}');
  W.add('kI', 'Kapitalzuführung', '{KG!I}');
  W.add('kA', 'Kapitalmarktanlage', '{KG!einz}');
  W.add('kChk', 'Kontrolle (muss 0 sein)', 'ROUND({kG}-{kGst}-{kEst}-{kC}-{kI}-{kA},2)', { fmt: FMT.EUR2 });
  W.add('hG', 'Gewinn vor GF-Gehalt', '{Holding!G}', { group: 'GmbH-Holding' });
  W.add('hGst', 'GewSt op. GmbH', '{Holding!gstOp}');
  W.add('hKst', 'KSt + Soli op. GmbH', '{Holding!kstOp}');
  W.add('hLst', 'ESt + Soli auf GF-Gehalt', '{Holding!salSt}');
  W.add('h8b', 'Steuer § 8b (Holding)', '{Holding!S8}');
  W.add('hAst', 'Steuer auf Ausschüttung an A', '{Holding!DAst}');
  W.add('hSt', 'Steuern gesamt', '{hGst}+{hKst}+{hLst}+{h8b}+{hAst}');
  W.add('hK', 'Laufende Mehrkosten', '{Holding!kos}');
  W.add('hEk', 'Einmalkosten des Wechsels', '{Holding!ekZ}');
  W.add('hC', 'Konsum', '{Holding!Ccol}');
  W.add('hI', 'Kapitalzuführung', '{Holding!I}');
  W.add('hA', 'Kapitalmarktanlage (Holding + privat)', '{Holding!einz}+{Holding!U}');
  W.add('hChk', 'Kontrolle (muss 0 sein)', 'ROUND({hG}-{hSt}-{hK}-{hEk}-{hC}-{hI}-{hA},2)', { fmt: FMT.EUR2 });
  W.add('hGeh', 'nachrichtlich: GF-Gehalt brutto', '{Holding!geh}', { group: 'nachrichtlich' });
  W.add('hDA', 'nachrichtlich: Ausschüttung an A brutto', '{Holding!DA}');
  W.add('hDH', 'nachrichtlich: Ausschüttung op. GmbH → Holding', '{Holding!DH}');

  [K, H, T, X, V, W].forEach((s) => s.write());

  // ---- Hilfsrechnungen: Kopfblock
  const xs = X.ws;
  xs.set(3, 1, 'Grenzbelastung der KG beim Gewinn des 1. Jahres (G₀ und G₀ + 1.000 €, Jahr t₀)', S.bold);
  const estC = (arg) => `=d_s*INT(${tarifF(`INT(MAX(0,${arg})/d_s)`)})`;
  [
    ['GewSt-Freibetrag real in t₀', '=k_gewFB/(1+p_infl)^MAX(0,p_start-2026)', FMT.EUR],
    ['GewSt bei G₀', '=k_gewMZ*INT(MAX(0,p_G0-C4)/100)*100*p_H', FMT.EUR],
    ['GewSt bei G₀ + 1.000', '=k_gewMZ*INT(MAX(0,p_G0+1000-C4)/100)*100*p_H', FMT.EUR],
    ['ESt ohne Gewinn (zvE)', estC('p_zvE'), FMT.EUR],
    ['ESt mit G₀ vor § 35', estC('p_zvE+p_G0'), FMT.EUR],
    ['ESt mit G₀ + 1.000 vor § 35', estC('p_zvE+p_G0+1000'), FMT.EUR],
    ['ESt nach § 35 bei G₀', '=MAX(0,C8-MIN(k_f35*C5/p_H,C5,C8*p_G0/(p_zvE+p_G0)))', FMT.EUR],
    ['ESt nach § 35 bei G₀ + 1.000', '=MAX(0,C9-MIN(k_f35*C6/p_H,C6,C9*(p_G0+1000)/(p_zvE+p_G0+1000)))', FMT.EUR],
    ['Netto KG bei G₀', `=p_G0-C5-(C10-C7)-(${soliF('C10')}-${soliF('C7')})`, FMT.EUR],
    ['Netto KG bei G₀ + 1.000', `=p_G0+1000-C6-(C11-C7)-(${soliF('C11')}-${soliF('C7')})`, FMT.EUR],
    ['Grenzbelastung KG m_K', '=1-(C13-C12)/1000', FMT.PCT]
  ].forEach(([a, f, fmt], i) => { xs.set(4 + i, 1, a); xs.set(4 + i, 3, f, { fmt }); });
  const cF = colName(X.cols.fnet), cG = colName(X.cols.gnet), cW = colName(X.cols.wH), c8 = colName(X.cols.s8);
  const kopf = [
    [15, 'Faktor private Anlage e_P bei T_max (1 € → netto)', `=INDEX(${cF}${XR0}:${cF}${XRL},p_Tmax)`, FMT.NUM],
    [16, 'Reinvestition KG bei T_max: (1 + ROIₘ·(1 − m_K))^T_max', '=(1+d_roiM*(1-C14))^p_Tmax', FMT.NUM],
    [17, 'Zuführung KG lohnend (1 = ja)', '=IF(C16>=C15,1,0)', FMT.INT, true],
    [18, 'Schwellen-Grenzrendite KG (Kennzahl)', '=(C15^(1/p_Tmax)-1)/(1-C14)', FMT.PCT],
    [21, 'Reinvestitionspfad: ∏(1 + ROIₘ·(1 − Belastung_t)) · (1 − s8b_T)', `=INDEX(${cW}${XR0}:${cW}${XRL},p_Tmax)*(1-INDEX(${c8}${XR0}:${c8}${XRL},p_Tmax))`, FMT.NUM],
    [22, 'Faktor Holding-Anlage e_H bei T_max', `=INDEX(${cG}${XR0}:${cG}${XRL},p_Tmax)`, FMT.NUM],
    [23, 'Vergleichspfad: (1 − s8b_t₀) · e_H', `=(1-${c8}${XR0})*C22`, FMT.NUM],
    [24, 'Zuführung Holding lohnend (1 = ja)', '=IF(C21>=C23,1,0)', FMT.INT, true]
  ];
  kopf.forEach(([r, a, f, fmt, res]) => { xs.set(r, 1, a, res ? S.bold : {}); xs.set(r, 3, f, res ? { fmt, fill: FILL.result } : { fmt }); });
  xs.set(20, 1, 'Holding: Reinvestition in op. GmbH bis T_max (§ 8b dann) vs. sofortige Ausschüttung an die Holding (§ 8b heute) und Anlage dort', S.bold);
  xs.set(25, 1, 'Hinweis: Die Website bestimmt die Schwellen-Grenzrendite per Intervallhalbierung und vergleicht ROIₘ damit; hier wird direkt bei ROIₘ geprüft (gleiche Entscheidung).', S.note);
  xs.widths[1] = 9;
  xs.freeze = null;

  // ---- Vergleich: Ergebnisblock
  const vs = V.ws, rc = V.specs.length + 2, R0 = 5, RL = R0 + NJ - 1;
  vs.widths[rc] = 40; vs.widths[rc + 1] = 16;
  const cc = (k) => colName(V.cols[k]);
  const at = (k) => `INDEX(${cc(k)}${R0}:${cc(k)}${RL},p_Tmax)`;
  [
    ['Ergebnis bei T = T_max'],
    ['T_max', '=p_Tmax', FMT.INT],
    ['V_KG (T_max)', '=' + at('VK'), FMT.EUR],
    ['V_Holding (T_max)', '=' + at('VH'), FMT.EUR],
    ['ΔV (T_max)', '=' + at('dV'), FMT.EUR],
    ['Break-even T* (erstes T mit ΔV ≥ 0)', `=IF(MIN(${cc('be')}${R0}:${cc('be')}${RL})=999,"nie",MIN(${cc('be')}${R0}:${cc('be')}${RL}))`, FMT.INT],
    ['Tragbare Einmalkosten (Website beim Export)', meta.tragbar > 0 ? Math.round(meta.tragbar) : 'keine', FMT.EUR],
    ['Zuführung KG / Holding (1 = ja)', '=d_zufK&" / "&d_zufH', FMT.GEN]
  ].forEach(([a, f, fmt], i) => {
    vs.set(4 + i, rc, a, f ? {} : S.bold);
    if (f) vs.set(4 + i, rc + 1, f, { fmt, fill: FILL.result });
  });

  // ---- Erläuterungen
  const ER = book.sheet('Erläuterungen');
  ER.set(1, 1, 'Erläuterungen', S.title);
  ER.widths[1] = 18; ER.widths[2] = 44; ER.widths[3] = 90;
  const txt = [
    ['Zweck', 'Nachvollziehbare Jahr-für-Jahr-Rechnung des Vergleichsrechners (KG vs. GmbH-Holding) mit den auf der Website eingestellten Werten. Alle Jahreswerte sind Formeln; Eingaben im Blatt „Eingaben“ ändern alles.'],
    ['Blätter', 'Eingaben → KG, Holding (je Jahr: Gewinn, Steuern je Ebene, Ausschüttungen, Thesaurierung/Zuführung, Kapitalanlage) → Gewinnverwendung (Aufteilung je Jahr mit Summenkontrolle) → Vergleich (Endvermögen, ΔV, Break-even). TEV und Hilfsrechnungen sind Nebenrechnungen.'],
    ['Zeitachse', 'Zeile t = Jahr t (t₀ = Startjahr). „Endvermögen bei T = t“: alles wird am Ende von Jahr t an A ausgeschüttet bzw. verkauft. Einzahlungen in die Kapitalanlage erfolgen zum Jahresende.'],
    ['GF-Gehalt', 'Bei „automatisch“ optimiert die Website das Gehalt je Zeitraum T (obere Hülle). Diese Datei rechnet einen Lauf mit dem für T_max optimalen Gehalt. Bei T = T_max stimmen die Werte mit der Website überein; für kürzere T zeigt die Website teils ein höheres ΔV, weil sie dort ein anderes Gehalt wählt.'],
    ['Einmalkosten', 'Annahme: Alle Kosten des Wechsels fallen bei der op. GmbH in Jahr 1 an und sind voll abziehbar (KSt, Soli, GewSt). Übersteigen sie den Gewinn, wird der Rest vorgetragen und in den Folgejahren abgezogen. Der Wert „Tragbare Einmalkosten“ im Blatt Vergleich ist der einzige feste Ergebniswert: Er stammt aus der Suche der Website (ΔV = 0 bei T_max) zum Zeitpunkt des Exports und ändert sich nicht mit den Eingaben.'],
    ['Zuführung', '„nur wenn lohnend“ wird wie auf der Website einmal für den ganzen Zeitraum T_max entschieden (Blatt Hilfsrechnungen).'],
    ['Rundung', 'ESt auf volle Euro abgerundet (§ 32a), Gewerbeertrag auf volle 100 € abgerundet; sonst ungerundet.'],
    ['Nicht abgebildet', 'Wie Website: Kirchensteuer, Sparer-Pauschbetrag, Sozialversicherung, § 34a EStG, Verlustjahre, Hallenmiete/Hinzurechnung, Erbschaft-/Schenkungsteuer, Verkauf/Liquidation.'],
    ['Quelle der Logik', 'js/model.js im Repo twgkrueger3/Steuervergleich. Die gesetzlichen Fundstellen stehen neben den Konstanten im Blatt Eingaben und sind vor dem Zitieren zu prüfen.'],
    ['Farben', 'Blau auf Gelb = Eingabe; grün = Verweis auf ein anderes Blatt; grau hinterlegte Zeilen liegen nach T_max.']
  ];
  let er = 3;
  txt.forEach(([a, b]) => { ER.set(er, 1, a, { b: true, top: true }); ER.set(er, 2, b, { wrap: true, top: true }); er++; });
  er++;
  ER.set(er, 1, 'Spaltenerläuterungen', S.bold); er++;
  ER.set(er, 1, 'Blatt', S.bold); ER.set(er, 2, 'Spalte', S.bold); ER.set(er, 3, 'Erläuterung', S.bold); er++;
  notes.forEach(([s, h, n]) => { ER.set(er, 1, s); ER.set(er, 2, h); ER.set(er, 3, n, { wrap: true }); er++; });

  const order = ['Erläuterungen', 'Eingaben', 'Vergleich', 'Gewinnverwendung', 'KG', 'Holding', 'TEV', 'Hilfsrechnungen'];
  book.sheets.sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title));
  return bookFiles(book);
}

/** Fertige .xlsx als Bytes. */
export function buildXlsx(p, meta) {
  return zipStore(buildWorkbookFiles(p, meta));
}
