// Prüffälle aus dem Konzept (Abschnitt Validierung). Ausführen: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { est, kgNetto, kapGesSatz, satz8b, KONST, simulate, defaults, breakEven, SATZ_ETF_PRIVAT, satzEtfHolding, optimalGfG, gehaltsGrenze, depotFaktoren, neuesDepot, depotJahr, depotNetto, schwellenRendite, simulateSteuereffekt } from '../js/model.js';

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
  const base = { q: 0, retf: 0, KE: 0, aus: 'Abgeltung', Tmax: 10, gfgMode: 'manuell', infl: 0 };
  const lang = simulate(base).years;
  let summe = 0;
  for (let j = 0; j < 10; j++) summe += simulate(Object.assign({}, base, { Tmax: 1, start: 2027 + j })).years[0].dV;
  near(lang[9].dV, summe, 1, 'ΔV(10) = Σ Einperioden-Differenzen');
});

test('Zuführung je Struktur = gleich (min), solange q keine Struktur begrenzt', () => {
  const a = simulate({ q: 2, zuf: 'je Struktur', Tmax: 40 }).years, b = simulate({ q: 2, zuf: 'gleich (min)', Tmax: 40 }).years;
  near(a[39].dV, b[39].dV, 1, 'ΔV(40)');
});

test('Zuführung je Struktur: Holding führt bei hohem q mehr zu als die KG', () => {
  const y = simulate({ q: 5, zuf: 'je Struktur', gfgMode: 'manuell', GfG: 70000 }).years[0];
  assert.ok(y.IH > y.IK + 1000, `IH ${y.IH} vs IK ${y.IK}`);
});

test('Gewinnverwendung in t₀ summiert sich auf den Gewinn', () => {
  const d = simulate({}).years[0].detail;
  for (const s of [d.kg, d.h]) {
    const summe = s.steuern + s.konsum + s.zufuehrung + s.anlage + s.kosten;
    near(summe, s.G, 1, 'Summe der Verwendung');
  }
});

test('Standardfall: Zeitraum 20 Jahre, Break-even innerhalb des Zeitraums', () => {
  const y = simulate({}).years;
  assert.equal(y.length, 20);
  const T = breakEven(y);
  assert.ok(T !== null && T > 1 && T <= 20, `T* = ${T}`);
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
  const auto = simulate({ Tmax: 40 });
  assert.ok(auto.gfgOpt >= 0 && auto.gfgOpt <= 280000, `GfG ${auto.gfgOpt}`);
  for (const g of [0, 30000, 50000, 70000, 90000, 120000, 150000, 200000]) {
    const man = simulate({ gfgMode: 'manuell', GfG: g, Tmax: 40 }).years;
    for (const t of [5, 10, 20, 40]) assert.ok(auto.years[t - 1].dV >= man[t - 1].dV - 1, `T ${t}, GfG ${g}: ${man[t - 1].dV} > automatisch ${auto.years[t - 1].dV}`);
  }
});

test('GF-Gehalt automatisch: Höchstgehalt und Gewinn begrenzen das Gehalt in jedem Jahr', () => {
  assert.ok(optimalGfG({ GfGmax: 40000 }) <= 40000);
  for (const o of [{ G0: 50000 }, { G0: 150000 }, { G0: 300000, gfgMode: 'manuell', GfG: 300000 }, { G0: 900000, gfgMode: 'manuell', GfG: 400000 }]) {
    const s = simulate(o);
    for (const y of s.years) assert.ok(y.geh <= gehaltsGrenze(y.GH, s.p) + 1e-6, `Jahr ${y.t}: ${y.geh} > ${gehaltsGrenze(y.GH, s.p)}`);
  }
});

test('Gehaltsgrenze: 50 % des Gewinns, höchstens 280 T€, unter 200 T€ Gewinn Fremdvergleich 100 T€ (höchstens Gewinn − K_lfd)', () => {
  const p = defaults();
  assert.equal(gehaltsGrenze(300000, p), 150000);
  assert.equal(gehaltsGrenze(1000000, p), 280000);
  assert.equal(gehaltsGrenze(200000, p), 100000);
  assert.equal(gehaltsGrenze(150000, p), 100000);
  assert.equal(gehaltsGrenze(60000, p), 55000);   // 60 T€ Gewinn − 5 T€ K_lfd (Standard)
  assert.equal(gehaltsGrenze(0, p), 0);
});

test('GF-Gehalt automatisch: höherer Konsum führt nicht zu niedrigerem Gehalt', () => {
  assert.ok(optimalGfG({ C: 120000 }) >= optimalGfG({ C: 40000 }));
});

// ---------------- Review 14.12.2026 ----------------
test('ROIₘ standardmäßig gleich ROI; ROI-Regler bei festem G₀ ohne Hebel über ein riesiges K₀', () => {
  const a = simulate({ ROI: 2 }), b = simulate({ ROI: 2, roimMode: 'eigener Wert', ROIm: 2 });
  near(a.years[19].dV, b.years[19].dV, 1, 'gekoppelt = manuell mit ROIₘ = ROI');
  // Niedrigere Rendite darf die Holding nicht vorteilhafter machen als im Standardfall
  assert.ok(simulate({ ROI: 2 }).years[19].dV <= simulate({}).years[19].dV + 1);
});

test('„nur wenn lohnend“: keine Zuführung, wenn sie sich nicht lohnt (ROIₘ = 0 wirkt wie q = 0)', () => {
  const a = simulate({ roimMode: 'eigener Wert', ROIm: 0, Tmax: 40 }).years, b = simulate({ q: 0, Tmax: 40 }).years;
  near(a[39].dV, b[39].dV, 1, 'ΔV(40)');
  assert.ok(a.every((y) => y.IK === 0 && y.IH === 0));
});

test('Einmalkosten: Aufzinsung wie die private Kapitalmarktanlage mit Steuerstundung', () => {
  const p = defaults(), f = depotFaktoren(Object.assign({}, p, { infl: 0 }), 40);
  const d = neuesDepot(150000);
  for (let t = 1; t <= 40; t++) depotJahr(d, 0.05, 0.032, SATZ_ETF_PRIVAT, 0, 0);
  near(150000 * f[39], depotNetto(d, SATZ_ETF_PRIVAT), 1, 'Faktor = Depot');
  near(f[39], 5.539, 0.01, 'Faktor nach 40 Jahren (Review: 5,54 statt 4,95)');
  const a = simulate({ Tmax: 40 }).years[39], b = simulate({ Tmax: 40, KE: 150000 }).years[39];
  near(a.dV - b.dV, 150000 * b.fE, 1, 'ΔV sinkt um K_E × Faktor');
});

test('Monotonie: ΔV fällt mit Einmalkosten und laufenden Mehrkosten', () => {
  let prev = Infinity;
  for (const KE of [0, 50000, 100000, 200000]) { const v = simulate({ KE }).years[19].dV; assert.ok(v < prev + 1e-6); prev = v; }
  prev = Infinity;
  for (const Klfd of [0, 5000, 10000, 20000]) { const v = simulate({ Klfd }).years[19].dV; assert.ok(v < prev + 1e-6, `K_lfd ${Klfd}`); prev = v; }
});

test('Laufende Mehrkosten mindern die Steuer der op. GmbH', () => {
  const a = simulate({ Klfd: 0, gfgMode: 'manuell', GfG: 70000 }).years[0], b = simulate({ Klfd: 10000, gfgMode: 'manuell', GfG: 70000 }).years[0];
  assert.ok(b.detail.h.steuern < a.detail.h.steuern - 2500, `Steuern ${a.detail.h.steuern} → ${b.detail.h.steuern}`);
});

test('Inflation: π = 0 besteuert reale Gewinne; π > 0 besteuert nominal (mehr Steuer im Depot)', () => {
  const lauf = (pi) => { const d = neuesDepot(1); for (let t = 1; t <= 20; t++) depotJahr(d, 0.05, 0.032, SATZ_ETF_PRIVAT, 0, pi); return depotNetto(d, SATZ_ETF_PRIVAT); };
  assert.ok(lauf(0.02) < lauf(0) - 0.01);
  // Bei r = 0 und Inflation entsteht ein nominaler Scheingewinn, der besteuert wird
  const d = neuesDepot(1); for (let t = 1; t <= 10; t++) depotJahr(d, 0, 0, SATZ_ETF_PRIVAT, 0, 0.02);
  assert.ok(depotNetto(d, SATZ_ETF_PRIVAT) < 1);
});

test('GewSt-Freibetrag nominal fest: KG-Steuer steigt real, wenn § 35 nicht voll entlastet (H 500 %)', () => {
  const p = Object.assign(defaults(), { H: 500 });
  assert.ok(kgNetto(300000, p, 2045).net < kgNetto(300000, p, 2027).net);
  assert.equal(kgNetto(300000, Object.assign({}, p, { infl: 0 }), 2045).net, kgNetto(300000, Object.assign({}, p, { infl: 0 }), 2027).net);
});

test('Fehlbetrag: negatives Depot wird mit r_K + Aufschlag verzinst, ohne Steuer', () => {
  const d = neuesDepot(-100); depotJahr(d, 0.05, 0.032, SATZ_ETF_PRIVAT, 0, 0, 0.02);
  near(d.W, -107, 1e-9, 'Schuld nach einem Jahr');
  near(depotNetto(d, SATZ_ETF_PRIVAT), -107, 1e-9, 'keine Steuer');
  const s = simulate({ C: 200000 });
  assert.ok(s.fehlK && s.fehlH);
});

test('Entnahme aus dem Depot realisiert anteilig Gewinn', () => {
  const d = neuesDepot(100); d.W = 200; d.AK = 100; d.VAP = 0;   // 100 Gewinn
  depotJahr(d, 0, 0, 0.2, -100, 0);
  near(d.W, 90, 1e-9, 'Hälfte entnommen: 50 Gewinn × 20 % = 10 Steuer');
  near(d.AK, 50, 1e-9, 'AK anteilig');
});

test('Schwellen-Grenzrendite Holding mit § 8b im Vergleichspfad', () => {
  const s = schwellenRendite({}, 40);
  assert.ok(s.h > 5.9 && s.h < 6.4, `h = ${s.h}`);
  assert.ok(s.kg > 7.5 && s.kg < 8.5, `kg = ${s.kg}`);
});

test('Gehaltsgrenze mit Mindestrendite der GmbH', () => {
  const p = Object.assign(defaults(), { mRend: 4 });
  assert.equal(gehaltsGrenze(100000, p, 1250000), 50000);   // 100 T€ − 4 % × 1,25 Mio. €
  assert.equal(gehaltsGrenze(100000, defaults(), 1250000), 95000);   // 100 T€ − 5 T€ K_lfd
  assert.ok(simulate({ G0: 100000 }).gehaltHoch);
});

// ---------------- Nächtliche Änderungen 15.12.2026 ----------------
const endW = (o) => { const s = simulate(o), y = s.years[s.years.length - 1]; return { VK: y.VK, VH: y.VH, s }; };

test('Zuführung „nur wenn lohnend“: gewählter Lauf nie schlechter als mit bzw. ohne Zuführung', () => {
  const faelle = [{}, { Tmax: 40 }, { ROI: 7.7 }, { ROI: 8, Tmax: 40 }, { ROI: 7.9, Tmax: 40 }, { roimMode: 'eigener Wert', ROIm: 0 },
    { roimMode: 'eigener Wert', ROIm: 6, Tmax: 30 }, { q: 5, gfgMode: 'manuell', GfG: 70000, Tmax: 40 }, { ROI: 12, C: 120000 }];
  for (const o of faelle) {
    const g = endW(o), mit = endW(Object.assign({}, o, { zuf: 'je Struktur' })), ohne = endW(Object.assign({}, o, { q: 0 }));
    assert.ok(g.VK >= Math.max(mit.VK, ohne.VK) - 1, `${JSON.stringify(o)}: V_KG ${g.VK} < mit ${mit.VK} / ohne ${ohne.VK}`);
    assert.ok(g.VH >= Math.max(mit.VH, ohne.VH) - 1, `${JSON.stringify(o)}: V_H ${g.VH} < mit ${mit.VH} / ohne ${ohne.VH}`);
  }
});

test('Zuführung „nur wenn lohnend“: Kontrollwerte Standard, T_max 40, ROI 8 % (KG führt zu, ΔV(40) ≈ 1,85 Mio. €, T* = 13)', () => {
  const s = simulate({ Tmax: 40 });
  assert.ok(s.lohntK && s.lohntH);
  near(s.years[39].dV, 1855000, 15000, 'ΔV(40)');
  assert.equal(breakEven(s.years), 13);
});

test('Zuführung „nur wenn lohnend“: ΔV ändert sich bei ROI-Schritten von 0,1 Pp. (7,5–8,5 %) nicht sprunghaft', () => {
  for (const Tmax of [20, 40]) {
    const roi = []; for (let i = 0; i <= 10; i++) roi.push(Math.round(75 + i) / 10);
    const lauf = (o) => roi.map((x) => endW(Object.assign({ ROI: x, Tmax }, o)));
    const g = lauf({}), mit = lauf({ zuf: 'je Struktur' }), ohne = lauf({ q: 0 });
    for (let i = 1; i < roi.length; i++) {
      // V_KG und V_H sind je das Maximum zweier stetiger Läufe: Schritt höchstens so groß wie der größere Schritt der beiden
      for (const k of ['VK', 'VH']) {
        const d = Math.abs(g[i][k] - g[i - 1][k]);
        const grenze = Math.max(Math.abs(mit[i][k] - mit[i - 1][k]), Math.abs(ohne[i][k] - ohne[i - 1][k]));
        assert.ok(d <= grenze + 1000, `T_max ${Tmax}, ROI ${roi[i - 1]} → ${roi[i]}: ${k} springt um ${d} (Grenze ${grenze})`);
      }
    }
  }
  // Frühere Sprünge an der Schwellen-Grenzrendite
  const dv = (ROI, Tmax) => simulate({ ROI, Tmax }).years[Tmax - 1].dV;
  assert.ok(Math.abs(dv(7.8, 20) - dv(7.7, 20)) < 5000, 'T_max 20: 7,7 → 7,8 %');
  assert.ok(Math.abs(dv(8.1, 40) - dv(8.0, 40)) < 20000, 'T_max 40: 8,0 → 8,1 %');
});

test('Modus „gleich (min)“: Zuführung nur, wenn sie für beide Strukturen lohnend ist', () => {
  const a = simulate({ zuf: 'gleich (min)', roimMode: 'eigener Wert', ROIm: 0, Tmax: 40 }).years, b = simulate({ zuf: 'gleich (min)', q: 0, Tmax: 40 }).years;
  assert.ok(a.every((y) => y.IK === 0 && y.IH === 0));
  near(a[39].dV, b[39].dV, 1, 'ΔV(40)');
  const c = simulate({ zuf: 'gleich (min)', Tmax: 40 }).years;
  assert.ok(c.some((y) => y.IK > 0) && c.every((y) => Math.abs(y.IK - y.IH) < 1e-6));
});

test('Linie „nur Steuereffekt“: bei ROIₘ = 0 nicht über der Hauptkurve, gleiches Gehalt je T', () => {
  for (const Tmax of [20, 40]) {
    const o = { roimMode: 'eigener Wert', ROIm: 0, Tmax }, s = simulate(o), l = simulateSteuereffekt(o, s);
    assert.equal(l.length, Tmax);
    l.forEach((y, i) => {
      assert.ok(y.dV <= s.years[i].dV + 1, `T ${i + 1}: Linie ${y.dV} > Hauptkurve ${s.years[i].dV}`);
      assert.equal(y.gfgT, s.gfgJeT[i]);
    });
  }
  // Standardfall: kein Gehaltseffekt in der Differenz bei kurzen Zeiträumen (beide Strukturen führen gleich zu)
  const s = simulate({}), l = simulateSteuereffekt({}, s);
  near(l[4].dV, s.years[4].dV, 1, 'ΔV(5)');
});

test('Gehaltsgrenze: Gehalt + K_lfd höchstens Gewinn vor Gehalt (kein Verlust der op. GmbH)', () => {
  const p = Object.assign(defaults(), { Klfd: 30000 });
  assert.equal(gehaltsGrenze(50000, p), 20000);
  assert.equal(gehaltsGrenze(20000, p), 0);
  const s = simulate({ G0: 50000, gfgMode: 'manuell', GfG: 50000, Klfd: 30000 });
  for (const y of s.years) assert.ok(y.geh + 30000 <= y.GH + 1e-6, `Jahr ${y.t}: Gehalt ${y.geh} + K_lfd > Gewinn ${y.GH}`);
  const a = simulate({ G0: 50000, Klfd: 30000 });
  for (const y of a.years) assert.ok(y.geh + 30000 <= y.GH + 1e-6, `automatisch, Jahr ${y.t}`);
});
