// Prüffälle aus dem Konzept (Abschnitt Validierung). Ausführen: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { est, kgNetto, kapGesSatz, satz8b, KONST, simulate, defaults, breakEven, SATZ_ETF_PRIVAT, satzEtfHolding, optimalGfG, gehaltsGrenze } from '../js/model.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} statt ${b} (± ${tol})`);
const p0 = defaults();

test('ESt-Tarif 2026: Kontrollwerte der Excel-Datei', () => {
  assert.equal(est(50000, p0), 10548);
  assert.equal(est(300000, p0), 115529);
  assert.equal(est(12348, p0), 0);
});

test('Splitting: Zusammenveranlagung = 2 × ESt auf das halbe zvE', () => {
  const p = Object.assign(defaults(), { ver: 'Zusammen' });
  assert.equal(est(100000, p), 2 * est(50000, p0));
});

test('Fall 1: KG-Grenzbelastung im 45-%-Bereich ≈ 46,71 %', () => {
  const G = 400000, dG = 10000;
  const m = 1 - (kgNetto(G + dG, p0).net - kgNetto(G, p0).net) / dG;
  near(m, 0.4671, 0.0015, 'Grenzbelastung KG');
});

test('Fall 2: op. GmbH thesauriert 29,83 % (2027) / 24,55 % (ab 2032)', () => {
  near(kapGesSatz(2027, 400), 0.29825, 1e-6, '2027');
  near(kapGesSatz(2032, 400), 0.24550, 1e-6, '2032');
});

test('Fall 3: Holding thesauriert inkl. § 8b ≈ 30,87 % (2027)', () => {
  const s = kapGesSatz(2027, 400);
  near(s + (1 - s) * satz8b(2027, 400), 0.3087, 0.0005, 'Holding thesauriert');
});

test('Fall 4: op. GmbH → Holding → A ≈ 49,1 % (2027) / 45,1 % (ab 2032)', () => {
  for (const [jahr, soll] of [[2027, 0.491], [2032, 0.451]]) {
    const s = kapGesSatz(jahr, 400);
    const holding = s + (1 - s) * satz8b(jahr, 400);
    near(1 - (1 - holding) * (1 - KONST.abgeltung), soll, 0.001, String(jahr));
  }
});

test('Fall 5: Ausschüttung direkt ohne Holding ≈ 48,33 % (2027)', () => {
  const s = kapGesSatz(2027, 400);
  near(1 - (1 - s) * (1 - KONST.abgeltung), 0.4833, 0.0005, 'direkt');
});

test('Steuersätze Kapitalmarktanlage: privat 18,46 %, Holding 11,57 % (2027) → 10,51 % (ab 2032)', () => {
  near(SATZ_ETF_PRIVAT, 0.18463, 1e-4, 'privat');
  near(satzEtfHolding(2027, 400), 0.1157, 1e-4, 'Holding 2027');
  near(satzEtfHolding(2032, 400), 0.1051, 1e-4, 'Holding 2032');
});

test('Fall 8: Additivität bei q = 0 und r_K = 0', () => {
  const base = { q: 0, retf: 0, KE: 0, aus: 'Abgeltung', Tmax: 10, gfgMode: 'manuell' };
  const lang = simulate(base).years;
  let summe = 0;
  for (let j = 0; j < 10; j++) summe += simulate(Object.assign({}, base, { Tmax: 1, start: 2027 + j })).years[0].dV;
  near(lang[9].dV, summe, 1, 'ΔV(10) = Σ Einperioden-Differenzen');
});

test('Zuführung je Struktur = gleich (min), solange q keine Struktur begrenzt', () => {
  const a = simulate({ q: 2 }).years, b = simulate({ q: 2, zuf: 'gleich (min)' }).years;
  near(a[39].dV, b[39].dV, 1, 'ΔV(40)');
});

test('Zuführung je Struktur: Holding führt bei hohem q mehr zu als die KG', () => {
  const y = simulate({ q: 5 }).years[0];
  assert.ok(y.IH > y.IK + 1000, `IH ${y.IH} vs IK ${y.IK}`);
});

test('Gewinnverwendung in t₀ summiert sich auf den Gewinn', () => {
  const d = simulate({}).years[0].detail;
  for (const s of [d.kg, d.h]) {
    const summe = s.steuern + s.konsum + s.zufuehrung + s.anlage + s.kosten;
    near(summe, s.G, 1, 'Summe der Verwendung');
  }
});

test('Standardfall liefert einen Break-even innerhalb von 40 Jahren', () => {
  const T = breakEven(simulate({}).years);
  assert.ok(T !== null && T > 1 && T < 40, `T* = ${T}`);
});

test('Fall 7: Kapitalmarktanlage 5 % real, 10 Jahre, mit Vorabpauschale ≈ 4,16 % privat / 4,52 % Holding (± 0,1 Pp.)', async () => {
  const { schwellenRendite } = await import('../js/model.js');
  // Über die Schwellenrendite-Hilfsrechnung nicht prüfbar – deshalb direkt: 1 € Einmalanlage
  const r = 0.05, iB = 0.032;
  const lauf = (satz) => { let W = 1, V = 0; for (let t = 1; t <= 10; t++) { const z = W * r, vap = Math.min(W * iB * 0.7, z); V += vap; W = W + z - vap * satz(t); } const s = satz(10); return W - s * Math.max(0, W - 1 - V); };
  const privat = Math.pow(lauf(() => SATZ_ETF_PRIVAT), 0.1) - 1;
  const holding = Math.pow(lauf((t) => satzEtfHolding(2026 + t, 400)), 0.1) - 1;
  near(privat, 0.0416, 0.001, 'privat');
  near(holding, 0.0452, 0.001, 'Holding');
  assert.ok(schwellenRendite({}, 10).h < schwellenRendite({}, 10).kg);
});

test('GF-Gehalt automatisch: mindestens so gut wie jedes Gehalt im Raster und innerhalb der Obergrenze', () => {
  const auto = simulate({});
  assert.ok(auto.gfgOpt >= 0 && auto.gfgOpt <= 280000, `GfG ${auto.gfgOpt}`);
  const dvAuto = auto.years[39].dV;
  for (const g of [0, 30000, 50000, 70000, 90000, 120000, 150000]) {
    const dv = simulate({ gfgMode: 'manuell', GfG: g }).years[39].dV;
    assert.ok(dvAuto >= dv - 1, `GfG ${g}: ${dv} > automatisch ${dvAuto}`);
  }
});

test('GF-Gehalt automatisch: Höchstgehalt und Gewinn begrenzen das Gehalt in jedem Jahr', () => {
  assert.ok(optimalGfG({ GfGmax: 40000 }) <= 40000);
  for (const o of [{ G0: 50000 }, { G0: 150000 }, { G0: 300000, gfgMode: 'manuell', GfG: 300000 }, { G0: 900000, gfgMode: 'manuell', GfG: 400000 }]) {
    const s = simulate(o);
    for (const y of s.years) assert.ok(y.geh <= gehaltsGrenze(y.GH, s.p) + 1e-6, `Jahr ${y.t}: ${y.geh} > ${gehaltsGrenze(y.GH, s.p)}`);
  }
});

test('Gehaltsgrenze: 50 % des Gewinns, höchstens 280 T€, unter 200 T€ Gewinn Fremdvergleich 100 T€ (höchstens Gewinn)', () => {
  const p = defaults();
  assert.equal(gehaltsGrenze(300000, p), 150000);
  assert.equal(gehaltsGrenze(1000000, p), 280000);
  assert.equal(gehaltsGrenze(200000, p), 100000);
  assert.equal(gehaltsGrenze(150000, p), 100000);
  assert.equal(gehaltsGrenze(60000, p), 60000);
  assert.equal(gehaltsGrenze(0, p), 0);
});

test('GF-Gehalt automatisch: höherer Konsum führt nicht zu niedrigerem Gehalt', () => {
  assert.ok(optimalGfG({ C: 120000 }) >= optimalGfG({ C: 40000 }));
});
