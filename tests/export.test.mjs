// Excel-Export: Aufbau der .xlsx-Datei. Der Zahlenabgleich mit model.js (Neuberechnung in LibreOffice) ist im README beschrieben.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, simulate } from '../js/model.js';
import { buildXlsx, buildWorkbookFiles, crc32, colName } from '../js/export.js';

// Minimaler Leser für unkomprimierte ZIP-Dateien
function unzip(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), dec = new TextDecoder(), out = {};
  let i = 0;
  while (dv.getUint32(i, true) === 0x04034b50) {
    assert.equal(dv.getUint16(i + 8, true), 0, 'Methode stored');
    const crc = dv.getUint32(i + 14, true), size = dv.getUint32(i + 18, true), nlen = dv.getUint16(i + 26, true), xlen = dv.getUint16(i + 28, true);
    const name = dec.decode(buf.subarray(i + 30, i + 30 + nlen)), data = buf.subarray(i + 30 + nlen + xlen, i + 30 + nlen + xlen + size);
    assert.equal(crc32(data), crc, `CRC ${name}`);
    out[name] = dec.decode(data);
    i += 30 + nlen + xlen + size;
  }
  assert.equal(dv.getUint32(i, true), 0x02014b50, 'Zentralverzeichnis folgt');
  return out;
}
const meta = { gfg: 76000, gfgAuto: true, stand: '17.12.2026' };

test('Export: gültiges ZIP mit allen Teilen', () => {
  const files = unzip(buildXlsx(defaults(), meta));
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml']) assert.ok(files[n], n);
  const sheets = [...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(sheets, ['Erläuterungen', 'Eingaben', 'Vergleich', 'Gewinnverwendung', 'KG', 'Holding', 'TEV', 'Hilfsrechnungen']);
  sheets.forEach((_, i) => assert.ok(files[`xl/worksheets/sheet${i + 1}.xml`], `Blatt ${i + 1}`));
  assert.match(files['xl/workbook.xml'], /fullCalcOnLoad="1"/);
});

test('Export: alle Platzhalter aufgelöst, Formeln je Jahresblatt für 40 Jahre', () => {
  const files = buildWorkbookFiles(defaults(), meta);
  const all = Object.values(files).join('');
  assert.ok(!/<f>[^<]*\{/.test(all), 'kein {Platzhalter} in Formeln');
  const kg = files['xl/worksheets/sheet5.xml'];
  assert.match(kg, /<c r="A44"[^>]*><f>A43\+1<\/f>/);
  assert.ok((kg.match(/<f>/g) || []).length > 40 * 40);
});

test('Export: Eingaben übernehmen die Website-Einstellungen (Prozent als Anteil)', () => {
  const p = Object.assign(defaults(), { G0: 450000, ROI: 6.5, H: 480, Tmax: 30, roimMode: 'eigener Wert', ROIm: 5, aus: 'TEV', tarif: '2027' });
  const files = buildWorkbookFiles(p, Object.assign({}, meta, { gfg: 91000 }));
  const wbx = files['xl/workbook.xml'], ein = files['xl/worksheets/sheet2.xml'];
  const wert = (name) => {
    const ref = wbx.match(new RegExp(`<definedName name="${name}">'Eingaben'!\\$([A-Z]+)\\$(\\d+)</definedName>`));
    assert.ok(ref, name);
    const c = ein.match(new RegExp(`<c r="${ref[1]}${ref[2]}"[^>]*>(?:<v>([^<]*)</v>|<is><t[^>]*>([^<]*)</t></is>)`));
    return c[1] !== undefined ? Number(c[1]) : c[2];
  };
  assert.equal(wert('p_G0'), 450000);
  assert.equal(wert('p_ROI'), 0.065);
  assert.equal(wert('p_H'), 4.8);
  assert.equal(wert('p_Tmax'), 30);
  assert.equal(wert('p_roimMode'), 'eigener Wert');
  assert.equal(wert('p_ROIm'), 0.05);
  assert.equal(wert('p_aus'), 'TEV');
  assert.equal(wert('p_tarif'), '2027');
  assert.equal(wert('p_GfG'), 91000);
  assert.equal(wert('p_roimMode') === 'eigener Wert', true);
  assert.equal(wert('p_zuf'), 'nur wenn lohnend');
});

test('Export: Modus „= ROI“ wird als „gleich ROI“ geschrieben, GF-Gehalt automatisch = optimales Gehalt für T_max', () => {
  const p = defaults(), sim = simulate(p);
  const files = buildWorkbookFiles(p, { gfg: sim.gfgOpt, gfgAuto: true, stand: 'x' });
  assert.match(files['xl/worksheets/sheet2.xml'], /<t xml:space="preserve">gleich ROI<\/t>/);
  assert.match(files['xl/worksheets/sheet2.xml'], new RegExp(`<v>${sim.gfgOpt}</v>`));
});

test('Spaltennamen', () => {
  assert.deepEqual([1, 26, 27, 52, 53, 703].map(colName), ['A', 'Z', 'AA', 'AZ', 'BA', 'AAA']);
});
