// Rechenmodell KG (Regelbesteuerung) vs. GmbH-Holding – Modellstufe 1
// Alle Beträge real in € (Preisstand 2026). Reine Funktionen, keine Abhängigkeit vom Browser.

// ---------------------------------------------------------------------------
// Einkommensteuer § 32a EStG
// 2026: § 32a Abs. 1 EStG i. d. F. StFeG (VZ 2026)
// 2027: Kabinettsentwurf Einkommensteuerreformgesetz 2027 (Stand 02.09.2026, noch nicht verkündet)
// ---------------------------------------------------------------------------
export const TARIFE = {
  '2026': { G: 12348, Z2: 17799, A1: 914.51, B1: 1400, Z3: 69878, A2: 173.1, B2: 2397, C2: 1034.87,
            Z4: 277825, R4: 0.42, C4: 11135.63, Z5: Infinity, R5: 0.45, C5: 19470.38, R6: 0.45, C6: 19470.38 },
  '2027': { G: 12564, Z2: 17799, A1: 952.24, B1: 1400, Z3: 70600, A2: 170.74, B2: 2397, C2: 993.86,
            Z4: 249999, R4: 0.42, C4: 11241.73, Z5: 279999, R5: 0.45, C5: 18741.7, R6: 0.47, C6: 24341.68 }
};

export const KONST = {
  soli: 0.055,          // § 4 SolZG
  soliFG: 20350,        // Freigrenze § 3 Abs. 3 SolZG (VZ 2026), Zusammenveranlagung doppelt
  soliMild: 0.119,      // Milderungszone
  gewMesszahl: 0.035,   // § 11 Abs. 2 GewStG
  gewFB: 24500,         // Freibetrag Personengesellschaft § 11 Abs. 1 Nr. 1 GewStG
  f35: 4.0,             // § 35 EStG: 4,0 × Messbetrag
  pb8b: 0.05,           // § 8b Abs. 5 KStG
  abgeltung: 0.25 * 1.055, // § 32d EStG + Soli = 26,375 %
  tevAnteil: 0.6,       // § 3 Nr. 40 EStG
  anPausch: 1230,       // § 9a Nr. 1a EStG
  tfPrivat: 0.3,        // Teilfreistellung Aktienfonds privat § 20 Abs. 1 InvStG
  tfKSt: 0.8,           // Teilfreistellung Aktienfonds Körperschaft (KSt)
  tfGewSt: 0.4,         // Teilfreistellung Aktienfonds GewSt (§ 20 Abs. 5 InvStG) – vor Zitieren absichern
  vapFaktor: 0.7        // § 18 Abs. 1 InvStG
};

const tarifHalbe = (x, T) => {
  if (x <= T.G) return 0;
  if (x <= T.Z2) { const y = (x - T.G) / 1e4; return (T.A1 * y + T.B1) * y; }
  if (x <= T.Z3) { const z = (x - T.Z2) / 1e4; return (T.A2 * z + T.B2) * z + T.C2; }
  if (x <= T.Z4) return T.R4 * x - T.C4;
  if (x <= T.Z5) return T.R5 * x - T.C5;
  return T.R6 * x - T.C6;
};

/** Tarifliche ESt (abgerundet auf volle Euro, Splitting bei Zusammenveranlagung). */
export function est(zvE, p) {
  const s = p.ver === 'Zusammen' ? 2 : 1;
  const x = Math.floor(Math.max(0, zvE) / s);
  return s * Math.floor(tarifHalbe(x, TARIFE[p.tarif] || TARIFE['2026']));
}

/** Solidaritätszuschlag mit Freigrenze und Milderungszone. */
export function soli(e, p) {
  const fg = KONST.soliFG * (p.ver === 'Zusammen' ? 2 : 1);
  return Math.max(0, Math.min(KONST.soli * e, (e - fg) * KONST.soliMild));
}

/** ESt + Soli auf einen Zusatzbetrag über dem übrigen zvE (Differenzmethode). */
export function estSoliDiff(basis, zusatz, p) {
  const e0 = est(basis, p), e1 = est(basis + zusatz, p);
  return (e1 - e0) + (soli(e1, p) - soli(e0, p));
}

/** KSt-Satz nach § 23 Abs. 1 KStG: 15 % bis 2027, je −1 Punkt, 10 % ab 2032. */
export function kstSatz(jahr) {
  if (jahr <= 2027) return 0.15;
  if (jahr >= 2032) return 0.10;
  return 0.15 - 0.01 * (jahr - 2027);
}

/** Belastung einer Kapitalgesellschaft (GewSt + KSt + Soli) je € Gewinn. */
export function kapGesSatz(jahr, hebesatz) {
  return KONST.gewMesszahl * hebesatz / 100 + kstSatz(jahr) * (1 + KONST.soli);
}

/** Steuersatz auf die Ausschüttung op. GmbH → Holding (§ 8b Abs. 1, 5 KStG, GewSt auf 5 %). */
export function satz8b(jahr, hebesatz) {
  return KONST.pb8b * kapGesSatz(jahr, hebesatz);
}

/** Steuersatz auf Fondserträge (Vorabpauschale, Veräußerungsgewinn) in der Holding. */
export function satzEtfHolding(jahr, hebesatz) {
  return kstSatz(jahr) * (1 + KONST.soli) * (1 - KONST.tfKSt) + KONST.gewMesszahl * hebesatz / 100 * (1 - KONST.tfGewSt);
}

export const SATZ_ETF_PRIVAT = KONST.abgeltung * (1 - KONST.tfPrivat); // 18,4625 %

/** Gewerbesteuer der KG mit Abrundung auf volle 100 € und Freibetrag. */
function gewStKG(G, H) {
  const ertrag = Math.floor(Math.max(0, G - KONST.gewFB) / 100) * 100;
  const mb = KONST.gewMesszahl * ertrag;
  return { mb: mb, gst: mb * H / 100 };
}

/** Netto der KG für A nach GewSt, ESt (mit § 35) und Soli – Differenzmethode. */
export function kgNetto(G, p) {
  const { mb, gst } = gewStKG(G, p.H);
  const basis = p.zvE;
  const e0 = est(basis, p), eT = est(basis + Math.max(0, G), p);
  const anteil = G > 0 ? Math.max(0, G) / (basis + Math.max(0, G)) : 0;
  const s35 = Math.min(KONST.f35 * mb, gst, eT * anteil);
  const eNach = Math.max(0, eT - s35);
  const estD = eNach - e0, soliD = soli(eNach, p) - soli(e0, p);
  return { net: G - gst - estD - soliD, gst: gst, est: estD, soli: soliD, s35: s35 };
}

/** Bruttoausschüttung an A, damit nach Steuern L übrig bleibt (Abgeltung oder TEV). */
export function bruttoAusschuettung(L, basis, p) {
  if (L <= 0) return { brutto: 0, steuer: 0 };
  if (p.aus !== 'TEV') { const b = L / (1 - KONST.abgeltung); return { brutto: b, steuer: b - L }; }
  let b = L;
  for (let i = 0; i < 40; i++) b = L + estSoliDiff(basis, KONST.tevAnteil * b, p);
  return { brutto: b, steuer: b - L };
}

/** Steuer auf eine Schlussausschüttung D an A. */
function steuerSchluss(D, basis, p) {
  if (D <= 0) return 0;
  if (p.aus !== 'TEV') return D * KONST.abgeltung;
  return estSoliDiff(basis, KONST.tevAnteil * D, p);
}

// Kapitalmarktanlage: thesaurierender Aktienfonds i. S. d. InvStG mit Vorabpauschale, Einzahlung zum Jahresende
const neuesDepot = () => ({ W: 0, AK: 0, VAP: 0 });
function depotJahr(d, r, iB, satz, einzahlung) {
  const zuwachs = d.W * r;
  const vap = Math.max(0, Math.min(d.W * iB * KONST.vapFaktor, zuwachs));
  d.VAP += vap;
  d.W = d.W + zuwachs - vap * satz + einzahlung;
  d.AK += einzahlung;
}
function depotNetto(d, satz) {
  const gewinn = Math.max(0, d.W - d.AK - d.VAP);
  return d.W - satz * gewinn;
}

// ---------------------------------------------------------------------------
// Parameter
// ---------------------------------------------------------------------------
export const PARAMS = [
  { key: 'G0', sec: 'Unternehmen', label: 'Gewinn Jahr 1 vor GF-Gehalt', sym: 'G₀', min: 50000, max: 1000000, step: 10000, def: 300000, u: 'eur' },
  { key: 'ROI', sec: 'Unternehmen', label: 'Kapitalrendite vor Steuern', sym: 'ROI', min: 1, max: 20, step: 0.5, def: 8, u: 'pct' },
  { key: 'ROIm', sec: 'Unternehmen', label: 'Rendite auf zugeführtes Kapital', sym: 'ROIₘ', min: 0, max: 20, step: 0.5, def: 8, u: 'pct' },
  { key: 'q', sec: 'Unternehmen', label: 'Max. Kapitalzuführung p. a. (von K)', sym: 'q', min: 0, max: 10, step: 0.25, def: 2, u: 'pct' },
  { key: 'H', sec: 'Unternehmen', label: 'Hebesatz', sym: 'H', min: 200, max: 600, step: 10, def: 400, u: 'pct' },
  { key: 'C', sec: 'Privat und Anlage', label: 'Konsum aus dem Unternehmen (netto)', sym: 'C', min: 0, max: 200000, step: 5000, def: 60000, u: 'eur' },
  { key: 'zvE', sec: 'Privat und Anlage', label: 'Übriges zvE von A', sym: '', min: 0, max: 300000, step: 5000, def: 0, u: 'eur' },
  { key: 'retf', sec: 'Privat und Anlage', label: 'Rendite Kapitalmarktanlage real vor Steuern', sym: 'r_K', min: 0, max: 10, step: 0.25, def: 5, u: 'pct' },
  { key: 'KE', sec: 'Kosten und Zeitraum', label: 'Einmalkosten des Wechsels', sym: 'K_E', min: 0, max: 500000, step: 5000, def: 0, u: 'eur' },
  { key: 'Klfd', sec: 'Kosten und Zeitraum', label: 'Laufende Mehrkosten Holding', sym: 'K_lfd', min: 0, max: 30000, step: 1000, def: 5000, u: 'eur' },
  { key: 'Tmax', sec: 'Kosten und Zeitraum', label: 'Anlagezeitraum bis', sym: 'T_max', min: 5, max: 40, step: 1, def: 40, u: 'yr', no3d: true },
  // Weitere Annahmen (Seitenleiste)
  { key: 'zuf', sec: 'Weitere', set: 'Kapitalzuführung', label: 'Kapitalzuführung', opts: ['je Struktur', 'gleich (min)'], def: 'je Struktur' },
  { key: 'gfgMode', sec: 'Weitere', set: 'GF-Gehalt (Holding)', label: 'GF-Gehalt', opts: ['automatisch', 'manuell'], optLabels: ['automatisch (optimal)', 'manuell'], def: 'automatisch' },
  { key: 'GfG', sec: 'Weitere', set: 'GF-Gehalt (Holding)', label: 'GF-Gehalt manuell', sym: 'GfG', min: 0, max: 300000, step: 5000, def: 70000, u: 'eur', auto: true },
  { key: 'GfGmax', sec: 'Weitere', set: 'GF-Gehalt (Holding)', label: 'Höchstgehalt GF (Fremdvergleich)', sym: '', min: 0, max: 400000, step: 5000, def: 280000, u: 'eur', no3d: true },
  { key: 'htGrenze', sec: 'Weitere', set: 'GF-Gehalt (Holding)', label: 'Halbteilung (Gehalt ≤ 50 % des Gewinns) ab Gewinn von', sym: '', min: 0, max: 500000, step: 10000, def: 200000, u: 'eur', no3d: true },
  { key: 'ver', sec: 'Weitere', set: 'Besteuerung von A', label: 'Veranlagung', opts: ['Einzel', 'Zusammen'], def: 'Einzel' },
  { key: 'tarif', sec: 'Weitere', set: 'Besteuerung von A', label: 'ESt-Tarif', opts: ['2026', '2027'], optLabels: ['2026', 'Entwurf 2027'], def: '2026' },
  { key: 'aus', sec: 'Weitere', set: 'Besteuerung von A', label: 'Ausschüttung an A', opts: ['Abgeltung', 'TEV'], def: 'Abgeltung' },
  { key: 'iB', sec: 'Weitere', set: 'Kapitalmarktanlage und Zeitraum', label: 'Basiszins Vorabpauschale', sym: 'i_B', min: 0, max: 5, step: 0.1, def: 3.2, u: 'pct' },
  { key: 'start', sec: 'Weitere', set: 'Kapitalmarktanlage und Zeitraum', label: 'Startjahr t₀', sym: '', min: 2026, max: 2035, step: 1, def: 2027, u: 'yr' }
];

export function defaults() {
  const p = {};
  PARAMS.forEach((d) => { p[d.key] = d.def; });
  return p;
}

/**
 * Obergrenze des GF-Gehalts im Jahr t (Angemessenheit, vGA-Vermeidung):
 * ab einem Gewinn vor Gehalt von htGrenze gilt die Halbteilung (Gehalt ≤ 50 % des Gewinns),
 * darunter wird sie wegen des Fremdvergleichs nicht angewandt: Grenze = 50 % × htGrenze,
 * höchstens der Gewinn (stetiger Übergang). In jedem Fall höchstens GfGmax.
 */
export function gehaltsGrenze(G, p) {
  const g = Math.max(0, G);
  const halb = g >= p.htGrenze ? 0.5 * g : Math.min(g, 0.5 * p.htGrenze);
  return Math.max(0, Math.min(p.GfGmax, halb));
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
/**
 * Rechnet beide Strukturen Jahr für Jahr und für jedes T die Vollausschüttung.
 * Rückgabe je Jahr t = 1 … Tmax: V_KG, V_H, ΔV (nach Einmalkosten), Details.
 */
export function simulate(pIn) {
  const p = Object.assign(defaults(), pIn);
  let gfgOpt = null;
  if (p.gfgMode === 'automatisch') {
    gfgOpt = optimalGfG(p);
    p.GfG = gfgOpt;
  }
  const roi = p.ROI / 100, roiM = p.ROIm / 100, q = p.q / 100, r = p.retf / 100, iB = p.iB / 100;
  const sep = p.zuf !== 'gleich (min)';
  const K0 = p.G0 / roi;
  let KK = K0, KH = K0;
  const dK = neuesDepot(), dH = neuesDepot(), dP = neuesDepot();

  // Gehalt: Zielwert GfG (konstant real), je Jahr gekappt auf die Gehaltsgrenze
  const GfG = Math.max(0, p.GfG);
  const gehaltJahr = (GH) => {
    const geh = Math.min(GfG, gehaltsGrenze(GH, p));
    const zvESal = Math.max(0, geh - KONST.anPausch);
    const salSteuer = estSoliDiff(p.zvE, zvESal, p);
    const N = geh - salSteuer;
    const L = Math.max(0, p.C - N), U = Math.max(0, N - p.C);
    const basisA = p.zvE + zvESal;          // übriges Einkommen von A in der Holding-Struktur
    return { geh, salSteuer, L, U, basisA, DA: bruttoAusschuettung(L, basisA, p) };
  };
  const rNet = r * (1 - SATZ_ETF_PRIVAT);

  const years = [];
  let warnK = false, warnH = false, gehaltGekappt = false;
  for (let t = 1; t <= p.Tmax; t++) {
    const jahr = p.start + t - 1;
    const k = kstSatz(jahr), sKap = kapGesSatz(jahr, p.H), s8 = satz8b(jahr, p.H), sEH = satzEtfHolding(jahr, p.H);
    const gewinn = (K) => roi * K0 + roiM * (K - K0);

    // --- KG
    const GK = gewinn(KK);
    const kg = kgNetto(GK, p);
    const freiK = kg.net - p.C;

    // --- Holding: op. GmbH
    const GH = gewinn(KH);
    const { geh, salSteuer, L, U, basisA, DA } = gehaltJahr(GH);
    if (geh < GfG - 0.5) gehaltGekappt = true;
    const basisOp = Math.max(0, GH - geh);
    const gstOp = KONST.gewMesszahl * p.H / 100 * Math.floor(basisOp / 100) * 100;
    const kstOp = k * (1 + KONST.soli) * basisOp;
    const JU = basisOp - gstOp - kstOp;
    const freiH = JU - (DA.brutto + p.Klfd) / (1 - s8);

    // --- Kapitalzuführung: Konsum zuerst, dann bis q × K aus den eigenen freien Mitteln
    let IK, IH;
    if (sep) {
      IK = Math.max(0, Math.min(q * KK, freiK));
      IH = Math.max(0, Math.min(q * KH, freiH));
    } else {
      IK = IH = Math.max(0, Math.min(q * KK, freiK, freiH));
    }
    if (freiK < 0) warnK = true;
    if (freiH < 0) warnH = true;

    const DH = JU - IH, S8 = DH * s8;
    const einzK = kg.net - p.C - IK;
    const einzH = DH - S8 - DA.brutto - p.Klfd;
    depotJahr(dK, r, iB, SATZ_ETF_PRIVAT, einzK);
    depotJahr(dH, r, iB, sEH, einzH);
    depotJahr(dP, r, iB, SATZ_ETF_PRIVAT, U);
    KK += IK; KH += IH;

    // --- Vollausschüttung bei T = t
    const KopK = KK - K0, KopH = KH - K0;
    const etfK = depotNetto(dK, SATZ_ETF_PRIVAT), etfH = depotNetto(dH, sEH), etfP = depotNetto(dP, SATZ_ETF_PRIVAT);
    const VK = KopK + etfK;
    const vorA = KopH * (1 - s8) + etfH;
    const VH = vorA - steuerSchluss(vorA, basisA, p) + etfP;
    const VHthes = KopH + dH.W + etfP;
    const kE = p.KE * Math.pow(1 + rNet, t);

    years.push({
      t, jahr, GK, GH, IK, IH, KK, KH, geh,
      VK, VH, VHthes, dV: VH - VK - kE, dV0: VH - VK, dVthes: VHthes - VK - kE,
      gebundenK: KopK, gesichertK: etfK, gebundenH: KopH, gesichertH: etfH + etfP,
      detail: t === 1 ? {
        kg: { G: GK, steuern: kg.gst + kg.est + kg.soli, konsum: p.C, zufuehrung: IK, anlage: einzK, kosten: 0 },
        h: { G: GH, steuern: (gstOp + kstOp) + salSteuer + S8 + DA.steuer, konsum: p.C, zufuehrung: IH, anlage: einzH + U, kosten: p.Klfd },
        satzKap: sKap, geh
      } : null
    });
  }
  return { p, years, K0, rNet, warnK, warnH, gehaltGekappt, gfgOpt, gehMin: Math.min(...years.map((y) => y.geh)), gehMax: Math.max(...years.map((y) => y.geh)) };
}

/**
 * Optimales GF-Gehalt: konstanter realer Zielwert zwischen 0 und dem Höchstgehalt, der ΔV bei
 * T_max maximiert (Raster 5.000 €, danach 1.000 € um das beste Raster-Gehalt). In jedem Jahr
 * wird er auf die Gehaltsgrenze gekappt. Verglichen wird damit die Grenzbelastung des Gehalts
 * (ESt + Soli) mit Thesaurierung und späterer Ausschüttung, inkl. Stundungseffekt und KSt-Pfad.
 */
export function optimalGfG(pIn) {
  const p = Object.assign(defaults(), pIn, { gfgMode: 'manuell' });
  const cap = Math.max(0, p.GfGmax);
  const wert = (g) => { const y = simulate(Object.assign({}, p, { GfG: g })).years; return y[y.length - 1].dV; };
  let best = 0, bestV = -Infinity;
  const pruefe = (g) => { g = Math.max(0, Math.min(cap, g)); const v = wert(g); if (v > bestV + 1e-6) { bestV = v; best = g; } };
  for (let g = 0; g <= cap; g += 5000) pruefe(g);
  pruefe(cap);
  const grob = best;
  for (let g = grob - 4000; g <= grob + 4000; g += 1000) pruefe(g);
  return best;
}

/** Erstes T mit ΔV ≥ 0 (Break-even). null = nie. */
export function breakEven(years) {
  const i = years.findIndex((y) => y.dV >= 0);
  return i < 0 ? null : years[i].t;
}

/**
 * Schwellen-Grenzrendite: Rendite vor Steuern auf zusätzliches Kapital, ab der Reinvestieren
 * im Unternehmen besser ist als die Kapitalmarktanlage derselben Struktur (Horizont T).
 */
export function schwellenRendite(pIn, T) {
  const p = Object.assign(defaults(), pIn);
  const r = p.retf / 100, iB = p.iB / 100;
  const bis = (f) => { let lo = 0, hi = 0.5; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m)) hi = m; else lo = m; } return (lo + hi) / 2; };
  // Grenzbelastung KG beim Gewinn des 1. Jahres
  const G = p.G0, dG = 1000;
  const mK = 1 - (kgNetto(G + dG, p).net - kgNetto(G, p).net) / dG;
  const etf = (satzF) => { const d = { W: 1, AK: 1, VAP: 0 }; for (let t = 1; t <= T; t++) depotJahr(d, r, iB, satzF(t), 0); return depotNetto(d, satzF(T)); };
  const eP = etf(() => SATZ_ETF_PRIVAT);
  const eH = etf((t) => satzEtfHolding(p.start + t - 1, p.H));
  const kg = bis((x) => Math.pow(1 + x * (1 - mK), T) >= eP);
  const h = bis((x) => {
    let w = 1; for (let t = 1; t <= T; t++) w *= 1 + x * (1 - kapGesSatz(p.start + t - 1, p.H));
    return w * (1 - satz8b(p.start + T - 1, p.H)) >= eH;
  });
  return { kg: kg * 100, h: h * 100, grenzbelastungKG: mK };
}
