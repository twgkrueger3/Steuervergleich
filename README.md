# Steuervergleich: GmbH-Holding vs. GmbH & Co. KG

Interaktives Dashboard zur Frage, ab welchem Anlagezeitraum eine GmbH-Holding-Struktur für den Gesellschafter A ein höheres Endvermögen nach Vollausschüttung bringt als die GmbH & Co. KG mit Regelbesteuerung. Es setzt Modellstufe 1 des Konzepts „Vergleichsmodell KG vs. GmbH-Holding“ um (Stand 08.12.2026).

## Bedienung

- **2D-Kurve:** Auf der x-Achse stehen die Jahre nach t₀, auf der y-Achse ΔV = V<sub>Holding</sub> − V<sub>KG</sub>. Der Break-even-Horizont T\* ist gestrichelt markiert.
- **3D-Fläche:** ΔV über den Anlagezeitraum × einen wählbaren Parameter (dritte Dimension). Die Fläche lässt sich mit der Maus drehen. Die schwarze Linie auf der Fläche ist die Break-even-Linie ΔV = 0.
- **Y-Achse:** wahlweise in € oder in % von V<sub>KG</sub>. Die Skalierung ist automatisch oder fest; bei „fest“ werden Min/Max eingetragen, damit die Achse beim Verschieben der Parameter stehen bleibt.
- **Zusatzlinien (2D):** „nur Steuereffekt“ rechnet mit gleicher Kapitalzuführung in beiden Strukturen. Die Differenz zur Hauptkurve ist der Reinvestitionseffekt. „Holding thesauriert“ ist nachrichtlich, ohne Ausschüttung an A.
- **Erklärung:** Ein aufklappbarer Kasten oben erklärt den Vergleich, die Annahmen und was nicht enthalten ist.
- **Parameter:** Alle Regler stehen unter der Grafik. Rechts unter jedem Regler lässt sich der Maximalwert eintragen. Weitere Annahmen öffnen sich über das Icon oben rechts als Seitenleiste: Kapitalzuführung (je Struktur / gleich), GF-Gehalt (automatisch / manuell, Höchstgehalt, Halbteilung), Veranlagung, ESt-Tarif, Ausschüttung an A, Basiszins der Vorabpauschale und Startjahr. Eine Zahl am Icon zeigt, wie viele davon vom Standard abweichen.
- **Gewinnverwendung in t₀ und Vermögen nach Stufen bei T:** Tabellen unter den Parametern.

## Modell (Kurzfassung)

| Baustein | Umsetzung |
|---|---|
| Gewinn | konstanter ROI auf das eingesetzte Kapital, K₀ = G₀ / ROI; eigener Parameter ROIₘ für zugeführtes Kapital |
| Gewinnverwendung | 1. Steuern, 2. Konsum aus dem Unternehmen C (nur der Teil, den A nicht aus übrigen Einkünften bezahlt), 3. Kapitalzuführung bis q × K aus den eigenen freien Mitteln, 4. Rest in eine Kapitalmarktanlage |
| Kapitalzuführung | Standard „je Struktur“: Die Holding führt mehr zu, wenn die freien Mittel der KG die Grenze q kappen (Steuerstundung). Alternativ „gleich (min)“ für einen reinen Steuersatzvergleich; der Steuervorteil der Holding fließt dann in ihre Kapitalmarktanlage. |
| KG | GewSt mit Freibetrag 24.500 €, ESt § 32a nach der Differenzmethode, § 35 EStG (4,0 × Messbetrag, Höchstbeträge), Soli mit Freigrenze und Milderungszone |
| GF-Gehalt | Standard „automatisch (optimal)“: konstanter realer Zielwert, der ΔV bei T_max maximiert; er wägt die Grenzbelastung des Gehalts (ESt + Soli, inkl. Soli-Milderungszone) gegen Thesaurierung und spätere Ausschüttung ab. Alternativ „manuell“. In beiden Modi wird das Gehalt jedes Jahr auf die Gehaltsgrenze gekappt: höchstens 50 % des Gewinns vor Gehalt (Halbteilung, BMF 14.10.2002 Tz. 17; BFH I R 24/02) und höchstens 280.000 € (Fremdvergleich); unter einem Gewinn von 200.000 € wird die Halbteilung wegen des Fremdvergleichs nicht angewandt, die Grenze ist dann 100.000 €, höchstens der Gewinn. |
| Holding | GF-Gehalt als Betriebsausgabe, GewSt, KSt-Pfad § 23 Abs. 1 KStG (15 % bis 2027 → 10 % ab 2032) + Soli, § 8b KStG (5 % mit KSt und GewSt), Konsumlücke über Ausschüttung an A (Abgeltung oder TEV) |
| Kapitalmarktanlage | thesaurierender Aktienfonds i. S. d. InvStG, 5 % real (r_K), Vorabpauschale (Basiszins × 70 %), Teilfreistellung privat 30 %, Holding 80 % (KSt) / 40 % (GewSt), Einzahlung am Jahresende |
| Endbetrachtung | Vollausschüttung bei jedem T. KG: zugeführtes Kapital steuerfrei + private Kapitalmarktanlage netto. Holding: (Kapital × (1 − § 8b) + Kapitalmarktanlage der Holding netto) nach Steuer bei A + private Kapitalmarktanlage. Einmalkosten aufgezinst mit der Rendite der privaten Kapitalmarktanlage nach Steuern. |
| Schwellen-Grenzrendite | Rendite vor Steuern auf zusätzliches Kapital, ab der Reinvestieren besser ist als die Kapitalmarktanlage derselben Struktur |

ESt-Tarif 2026: § 32a EStG i. d. F. StFeG. Tarif 2027: Kabinettsentwurf ESt-ReformG 2027 (noch nicht verkündet). Alle Beträge sind real (Preisstand 2026), der Tarif bleibt über den Zeitraum konstant.

Nicht enthalten: Kirchensteuer, Hallenmiete und GewSt-Hinzurechnung, § 34a EStG, § 1a KStG, Verlustjahre, Vorsorgeaufwendungen beim Gehalt, Sparer-Pauschbetrag. Das Dashboard ist keine Steuerberatung.

## Aufbau

```
index.html            Seite
css/style.css         Gestaltung
js/model.js           Rechenmodell (reine Funktionen, ohne Browser testbar)
js/app.js             Oberfläche und Diagramme (Plotly)
tests/model.test.mjs  Prüffälle aus dem Konzept
```

## Tests

```bash
npm test
```

Geprüft werden unter anderem die ESt-Kontrollwerte (50.000 € → 10.548 €, 300.000 € → 115.529 €), die Grenzbelastung der KG (46,71 %), die Belastung der GmbH bei Thesaurierung (29,83 % / 24,55 %), die Holding inkl. § 8b (30,87 %), die Ausschüttung über die Holding (49,1 % / 45,1 %), die Steuersätze der Kapitalmarktanlage, die Additivität bei q = 0 und r_K = 0 sowie die Gehaltsgrenze.

## Veröffentlichung über GitHub Pages

Einmalig einrichten: Repository → Settings → Pages → Build and deployment → Source: „Deploy from a branch“, Branch: `main`, Ordner: `/ (root)` → Save. Nach ein bis zwei Minuten ist das Dashboard unter `https://twgkrueger3.github.io/Steuervergleich/` erreichbar und wird bei jedem Push auf `main` aktualisiert.

Lokal ansehen: `python3 -m http.server` im Repository starten und `http://localhost:8000` öffnen.

## Änderungsworkflow

Änderungswünsche werden in AENDERUNGEN.md gesammelt und nachts als Pull Request umgesetzt.
