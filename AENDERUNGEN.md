# Änderungen (werden nachts automatisch abgearbeitet)

Trage unter „Offen" je Wunsch einen Punkt ein. Jede Nacht werden die Punkte umgesetzt und
als Pull Request vorgeschlagen; umgesetzte Punkte verschwinden dabei aus dieser Datei.
Unklare Punkte landen mit einer Rückfrage unter „Rückfragen" – beantworte sie direkt darunter
und verschiebe den Punkt zurück nach „Offen".

Tipp: Je konkreter (Datei/Bereich, gewünschtes Verhalten), desto besser das Ergebnis.

## Offen

- [ ] Layout-Sprung beheben: Bei der Einstellung „gleich ROI" verschiebt sich der untere Teil der Ansicht hin und her, wenn man den Regler „Kapitalrendite vor Steuern" bewegt. Ursache ist ein wechselnder Zeilenumbruch bei der Anzeige „Rendite auf zugeführtes Kapital ROIₘ" (je nach Länge des angezeigten Werts bricht die Zeile mal um, mal nicht). Ziel: Die Höhe dieses Bereichs bleibt beim Verschieben des Reglers konstant, nichts darunter springt mehr – z. B. durch festen Platz für den Wert (feste/minimale Breite, tabellarische Ziffern) oder eine Anordnung, die immer gleich umbricht. Nur Darstellung ändern, keine Rechenlogik.

- [ ] **(Wichtigster Punkt) Zuführungsentscheidung „nur wenn lohnend" direkt treffen statt über die Schwellenformel.** Problem: Die Schwellen-Grenzrendite der KG trifft nicht den Punkt, an dem sich Zuführen im Modell tatsächlich lohnt. Direkter Vergleich V_KG mit/ohne Zuführung: T_max 20 → Indifferenz ≈ 7,6 % (Formel 7,71 %; bei ROI 7,7 % entgehen der KG 16 T€); T_max 40 → ≈ 7,9 % (Formel 8,03 %; beim Standard-ROI 8 % entgehen der KG 58 T€). Ursache: Die Formel nutzt nur die Grenzbelastung des ersten Jahres (G₀) und denselben Horizont T_max für alle Investitionsjahre. Lösung: Je Struktur (KG und Holding) einmal mit und einmal ohne Zuführung rechnen und den Lauf mit dem höheren Endvermögen nehmen. Die Schwellen-Grenzrendite darf als Kennzahl angezeigt bleiben, steuert aber nicht mehr die Entscheidung. Erwartung zur Kontrolle (Standardwerte, T_max 40, ROI 8 %): KG führt zu, ΔV(40) ≈ 1,85 Mio. € (statt 1,92), T* = 13 (statt 11). Außerdem sollen die Sprünge an der Schwelle weitgehend verschwinden (bisher T_max 20: ROI 7,7 → 7,8 % ΔV(20) 183 → 165 T€, T* 12 → 13; T_max 40: ROI 8,0 → 8,1 % ΔV(40) 1,92 → 1,85 Mio. €, T* 11 → 13). Tests ergänzen: (a) gewählter Lauf ist nie schlechter als der jeweils andere, (b) ΔV ändert sich bei ROI-Schritten von 0,1 Pp. um 7,5–8,5 % nicht sprunghaft. Bestehende Tests, die alte Formelwerte fest erwarten, an das neue Verhalten anpassen und im PR benennen. Annahmenliste/Texte auf der Seite anpassen, falls sie die Formel als Entscheidungsregel beschreiben.

- [ ] **Abhängigkeit der Ergebnisse vom Regler T_max auf der Seite nennen.** Die Zuführungsentscheidung wird für den ganzen Zeitraum bis T_max getroffen. Dadurch verändert T_max auch die Werte für kürzere Zeiträume (Beispiel bisher: ΔV(15) = 37 T€ bei T_max 15–35, aber 67 T€ bei T_max 40; T* springt von 13 auf 11). Einen kurzen, gut sichtbaren Hinweis in der Nähe des T_max-Reglers bzw. der ΔV-Kurve und in der Annahmenliste ergänzen. Keine Änderung der Rechenlogik in diesem Punkt (Zahlen im Hinweistext nicht fest einbauen).

- [ ] **Linie „nur Steuereffekt" korrigieren.** (1) Der Modus „gleich (min)" prüft nicht, ob sich die Zuführung lohnt, und erzwingt sie (Beispiel ROIₘ = 0: Linie +112 T€, Hauptkurve −34 T€). Lösung: Die Prüfung „lohnend" auch dort anwenden – Zuführung in gleicher Höhe nur, wenn sie für beide Strukturen lohnend ist (gleiche Entscheidungslogik wie im Punkt oben: direkter Vergleich mit/ohne). (2) Die Linie rechnet mit einem festen Gehalt (optimiert für T_max), die Hauptkurve mit dem Gehalt je T (obere Hülle). Dadurch steckt bis etwa T = 8 ein Gehaltseffekt in der Differenz (ΔV(5): −34,9 vs. −40,9 T€). Lösung: Für die Linie ebenfalls das Gehalt je T verwenden. Test ergänzen: bei ROIₘ = 0 liegt die Linie nicht über der Hauptkurve.

- [ ] **Gehaltsgrenze um laufende Mehrkosten K_lfd ergänzen.** Die Gehaltsgrenze berücksichtigt K_lfd nicht; die op. GmbH kann dadurch einen Verlust machen, der im Modell nicht vorgetragen wird (Beispiel: G₀ 50 T€, Gehalt = Gewinn, K_lfd 30 T€). Lösung: Gehaltsgrenze so begrenzen, dass Gehalt + K_lfd den Gewinn vor Gehalt nicht übersteigt (Gehalt ≥ 0). Keine Verlustvortragslogik einbauen. Test ergänzen.

- [ ] **Warnung im Modus „je Struktur" ergänzen.** In diesem Modus wird weiterhin bis q zugeführt, unabhängig davon, ob sich die Zuführung lohnt (alter ROIₘ-Fehler: bei ROIₘ = 0 zeigt sich +112 T€ Vorteil). Wenn dieser Modus gewählt ist, einen Warnhinweis anzeigen, dass die Zuführung hier nicht auf Lohnen geprüft wird und der Holding-Vorteil bei niedriger ROIₘ überschätzt sein kann. Rechenlogik des Modus nicht ändern.

<!-- Beispiel:
- [ ] Eingabefeld für den Gewerbesteuer-Hebesatz ergänzen (Standard 400 %)
-->

## Rückfragen

