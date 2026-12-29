# Steuervergleich: GmbH-Holding vs. GmbH & Co. KG

Interaktives Dashboard zur Frage, ab welchem Anlagezeitraum eine GmbH-Holding-Struktur für den Gesellschafter A ein höheres Endvermögen nach Vollausschüttung bringt als die GmbH & Co. KG mit Regelbesteuerung. Es setzt Modellstufe 1 des Konzepts „Vergleichsmodell KG vs. GmbH-Holding“ um (Stand 08.12.2026), mit den Korrekturen aus dem Review vom 14.12.2026 (siehe unten).

## Bedienung

- **2D-Kurve:** Auf der x-Achse stehen die Jahre nach t₀, auf der y-Achse ΔV = V<sub>Holding</sub> − V<sub>KG</sub>. Der Break-even-Horizont T\* ist gestrichelt markiert.
- **3D-Fläche:** ΔV über den Anlagezeitraum × einen wählbaren Parameter (dritte Dimension). Die Fläche lässt sich mit der Maus drehen. Die schwarze Linie auf der Fläche ist die Break-even-Linie ΔV = 0.
- **Y-Achse:** wahlweise in € oder in % von V<sub>KG</sub>. Die Skalierung ist automatisch oder fest; bei „fest“ werden Min/Max eingetragen, damit die Achse beim Verschieben der Parameter stehen bleibt.
- **Zusatzlinien (2D):** „nur Steuereffekt“ rechnet mit gleicher Kapitalzuführung in beiden Strukturen. Die Differenz zur Hauptkurve ist der Reinvestitionseffekt. „Holding thesauriert“ ist nachrichtlich, ohne Ausschüttung an A.
- **Erklärung:** Ein aufklappbarer Kasten oben erklärt den Vergleich, die Annahmen und was nicht enthalten ist.
- **Parameter:** Alle Regler stehen unter der Grafik. Rechts unter jedem Regler lässt sich der Maximalwert eintragen. Weitere Annahmen öffnen sich über das Icon oben rechts als Seitenleiste: Kapitalzuführung (nur wenn lohnend / je Struktur / gleich), Zinsaufschlag auf Fehlbeträge, GF-Gehalt (automatisch / manuell, Höchstgehalt, Mindestrendite der GmbH, Halbteilung), Veranlagung, ESt-Tarif, Ausschüttung an A, Basiszins der Vorabpauschale, Inflation und Startjahr. Eine Zahl am Icon zeigt, wie viele davon vom Standard abweichen.
- **Gewinnverwendung in t₀ und Vermögen nach Stufen bei T:** Tabellen unter den Parametern.
- **Excel-Export:** Die Schaltfläche „Excel“ oben rechts lädt eine .xlsx-Datei mit den eingestellten Werten herunter. Sie rechnet beide Strukturen Jahr für Jahr mit Formeln nach (Blätter KG, Holding, Gewinnverwendung mit Summenkontrolle, Vergleich; Nebenrechnungen TEV und Hilfsrechnungen). Die Eingaben stehen im Blatt „Eingaben“ und lassen sich dort ändern. Abweichung zur Website: Bei „GF-Gehalt automatisch“ rechnet die Datei einen Lauf mit dem für T_max optimalen Gehalt; ΔV(T_max) ist identisch, für kürzere T wählt die Website je T ein eigenes Gehalt.

## Modell (Kurzfassung)

| Baustein | Umsetzung |
|---|---|
| Gewinn | konstanter ROI auf das eingesetzte Kapital, K₀ = G₀ / ROI; zugeführtes Kapital verdient standardmäßig ebenfalls ROI (ROIₘ = ROI), wahlweise eigener Wert mit Warnung bei ROIₘ > ROI |
| Gewinnverwendung | 1. Steuern und laufende Mehrkosten, 2. Konsum aus dem Unternehmen C (nur der Teil, den A nicht aus übrigen Einkünften bezahlt), 3. Kapitalzuführung bis q × K aus den eigenen freien Mitteln, 4. Rest in eine Kapitalmarktanlage |
| Kapitalzuführung | Standard „nur wenn lohnend“: Jede Struktur führt bis q × K aus ihren freien Mitteln zu, aber nur, wenn ROIₘ ihre Schwellen-Grenzrendite (Horizont T_max) erreicht. „je Struktur“: immer bis q × K. „gleich (min)“: reiner Steuersatzvergleich. Fehlbeträge (Konsum nicht gedeckt) machen das Depot negativ; sie werden wie ein Kredit zu r_K + Aufschlag (Standard 2 Pp.) ohne Steuerwirkung verzinst. |
| KG | GewSt mit Freibetrag 24.500 € (nominal fest, real sinkend), ESt § 32a nach der Differenzmethode, § 35 EStG (4,0 × Messbetrag, Höchstbeträge), Soli mit Freigrenze und Milderungszone |
| GF-Gehalt | Standard „automatisch (optimal)“: für jeden Zeitraum T der konstante reale Zielwert, der ΔV(T) maximiert (ΔV-Kurve = obere Hülle); er wägt die Grenzbelastung des Gehalts (ESt + Soli, inkl. Soli-Milderungszone) gegen Thesaurierung und spätere Ausschüttung ab. Alternativ „manuell“. In beiden Modi wird das Gehalt jedes Jahr auf die Gehaltsgrenze gekappt: höchstens 50 % des Gewinns vor Gehalt (Halbteilung, BMF 14.10.2002 Tz. 17; BFH I R 24/02) und höchstens 280.000 € (Fremdvergleich); unter einem Gewinn von 200.000 € wird die Halbteilung wegen des Fremdvergleichs nicht angewandt, die Grenze ist dann 100.000 €, höchstens der Gewinn. Optional bleibt der GmbH eine Mindestrendite auf ihr Kapital (Standard 0 %); Warnung, wenn das Gehalt 50 % des Gewinns übersteigt (vGA-Risiko). |
| Holding | GF-Gehalt und laufende Mehrkosten als Betriebsausgaben der op. GmbH, GewSt, KSt-Pfad § 23 Abs. 1 KStG (15 % bis 2027 → 10 % ab 2032) + Soli, § 8b KStG (5 % mit KSt und GewSt), Konsumlücke über Ausschüttung an A (Abgeltung oder TEV) |
| Kapitalmarktanlage | thesaurierender Aktienfonds i. S. d. InvStG, 5 % real (r_K), Vorabpauschale (Basiszins × 70 %), Teilfreistellung privat 30 %, Holding 80 % (KSt) / 40 % (GewSt), Einzahlung am Jahresende; Besteuerung der nominalen Gewinne (Inflation π, Standard 2 %); Entnahmen realisieren anteilig Gewinne |
| Endbetrachtung | Vollausschüttung bei jedem T. KG: zugeführtes Kapital steuerfrei + private Kapitalmarktanlage netto. Holding: (Kapital × (1 − § 8b) + Kapitalmarktanlage der Holding netto) nach Steuer bei A + private Kapitalmarktanlage. Annahme: Dividende zum Buchwert (kein Verkauf, keine stillen Reserven). |
| Einmalkosten K_E | Alle Kosten des Wechsels fallen bei der op. GmbH in Jahr 1 an und sind voll abziehbar (KSt, Soli, GewSt). Übersteigen sie den Gewinn, wird der Rest vorgetragen (nominal fest, ohne Mindestbesteuerung nach § 10d Abs. 2 EStG). Reichen die freien Mittel nicht, entsteht ein Fehlbetrag im Holding-Depot. Die Gehaltsgrenze rechnet mit dem Gewinn vor Einmalkosten. „Tragbare Einmalkosten“ = K_E, bei dem ΔV(T_max) = 0 ist (numerisch gesucht). |
| Schwellen-Grenzrendite | Rendite vor Steuern auf zusätzliches Kapital, ab der Reinvestieren besser ist als die Kapitalmarktanlage derselben Struktur; Holding mit § 8b auf die sofortige Ausschüttung im Vergleichspfad |

ESt-Tarif 2026: § 32a EStG i. d. F. StFeG. Tarif 2027: Kabinettsentwurf ESt-ReformG 2027 (noch nicht verkündet). Alle Beträge sind real (Preisstand 2026), der Tarif bleibt über den Zeitraum konstant. Standardzeitraum T_max = 20 Jahre.

Weitere Annahmen (auch auf der Seite genannt): gleicher Hebesatz für alle Gesellschaften; Soli und Basiszins über den ganzen Zeitraum; GF ohne Sozialversicherung und Vorsorgeaufwendungen; alle Einmalkosten des Wechsels auf Unternehmensebene und voll abzugsfähig (in der Praxis teils zu aktivieren, z. B. GrESt, oder privat veranlasst).

Nicht enthalten: Kirchensteuer, Hallenmiete und GewSt-Hinzurechnung, § 34a EStG, § 1a KStG, Verlustjahre, Vorsorgeaufwendungen beim Gehalt, Sparer-Pauschbetrag. Das Dashboard ist keine Steuerberatung.

## Aufbau

```
index.html            Seite
css/style.css         Gestaltung
js/model.js           Rechenmodell (reine Funktionen, ohne Browser testbar)
js/app.js             Oberfläche und Diagramme (Plotly)
js/export.js          Excel-Export (Formeln, ohne externe Bibliothek)
tests/model.test.mjs  Prüffälle aus dem Konzept
tests/export.test.mjs Aufbau der Excel-Datei
```

## Tests

```bash
npm test
```

Geprüft werden (32 Prüffälle) unter anderem die ESt-Kontrollwerte (50.000 € → 10.548 €, 300.000 € → 115.529 €), die Grenzbelastung der KG (46,71 %), die Belastung der GmbH bei Thesaurierung (29,83 % / 24,55 %), die Holding inkl. § 8b (30,87 %), die Ausschüttung über die Holding (49,1 % / 45,1 %), die Steuersätze der Kapitalmarktanlage, die Additivität bei q = 0 und r_K = 0 sowie die Gehaltsgrenze; seit dem Review vom 14.12.2026 zusätzlich: ROIₘ-Kopplung, keine Zuführung unter der Schwellen-Grenzrendite, Steuerabzug und Vortrag der Einmalkosten, tragbare Einmalkosten, Monotonie in K_E und K_lfd, Abzug von K_lfd, nominale Besteuerung, GewSt-Freibetrag, Fehlbeträge, anteilige Realisierung, Gehalt optimal je T, Mindestrendite.

**Excel-Export und model.js:** Die Formeln in `js/export.js` bilden `js/model.js` nach. Wer die Rechenlogik in `model.js` ändert, muss die Formeln dort mit anpassen. Abgleich: Datei mit `buildXlsx` erzeugen, in LibreOffice/Excel neu berechnen und V_KG, V_Holding und ΔV je Jahr mit `simulate` (GF-Gehalt manuell = exportiertes Gehalt) vergleichen. Beim Einbau (17.12.2026) stimmten 12 Einstellungen (u. a. TEV, Zusammenveranlagung, Tarif 2027, ROIₘ = 0, „gleich (min)“, „je Struktur“, T_max 40, Fehlbeträge, Mindestrendite) auf unter 1 Cent überein.

## Veröffentlichung über GitHub Pages

Einmalig einrichten: Repository → Settings → Pages → Build and deployment → Source: „Deploy from a branch“, Branch: `main`, Ordner: `/ (root)` → Save. Nach ein bis zwei Minuten ist das Dashboard unter `https://twgkrueger3.github.io/Steuervergleich/` erreichbar und wird bei jedem Push auf `main` aktualisiert.

Lokal ansehen: `python3 -m http.server` im Repository starten und `http://localhost:8000` öffnen.

## Änderungsworkflow

Änderungswünsche werden in AENDERUNGEN.md gesammelt und nachts als Pull Request umgesetzt.
