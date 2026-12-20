/**
 * Skrip Benchmark Empiris via Node.js (mesin V8) menggunakan modul yang sama dengan browser.
 * Membaca dataset lengkap uber-raw-data-apr14.csv, menjalankan ketiga skenario
 * (Acak, Hampir Terurut, Sudah Terurut + Stress Test), menyimpan hasil/hasil_benchmark_node.csv,
 * dan menghasilkan 3 grafik SVG di folder hasil/.
 *
 * Jalankan: node benchmark/benchmark-node.js
 */
'use strict';

var fs = require('fs');
var path = require('path');

var QSData = require(path.join(__dirname, '..', 'js', 'dataset.js'));
var QSBench = require(path.join(__dirname, '..', 'js', 'benchmark.js'));

var ROOT_DIR = path.join(__dirname, '..');
var CSV_PATH = path.join(ROOT_DIR, 'uber-raw-data-apr14.csv');
var OUT_DIR = path.join(ROOT_DIR, 'hasil');
var SEED = 42;
var RUNS = 5;

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

var SCENARIO_LABELS = {
  acak: 'Acak (Average Case)',
  hampir: 'Hampir Terurut (5% ditukar)',
  terurut: 'Sudah Terurut (Worst Case)'
};

function renderSvgChart(title, rows) {
  var width = 820;
  var height = 430;
  var padL = 78;
  var padR = 30;
  var padT = 56;
  var padB = 64;
  var plotW = width - padL - padR;
  var plotH = height - padT - padB;

  var maxN = 1;
  var maxY = 0.001;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].n > maxN) maxN = rows[i].n;
    if (rows[i].iterMs !== null && rows[i].iterMs > maxY) maxY = rows[i].iterMs;
    if (rows[i].recMs !== null && rows[i].recMs > maxY) maxY = rows[i].recMs;
  }
  maxY = maxY * 1.12;

  function xPos(n) {
    return padL + (n / maxN) * plotW;
  }
  function yPos(ms) {
    return padT + plotH - (ms / maxY) * plotH;
  }

  var lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">');
  lines.push('<rect width="100%" height="100%" fill="#ffffff"/>');
  lines.push('<text x="' + (width / 2) + '" y="26" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="bold" fill="#202124">' + title + '</text>');

  // Grid horizontal (5 garis)
  for (var g = 0; g <= 5; g++) {
    var valY = (maxY * g) / 5;
    var py = yPos(valY);
    lines.push('<line x1="' + padL + '" y1="' + py.toFixed(1) + '" x2="' + (width - padR) + '" y2="' + py.toFixed(1) + '" stroke="#eeeeee" stroke-width="1"/>');
    lines.push('<text x="' + (padL - 8) + '" y="' + (py + 4).toFixed(1) + '" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#5f6368">' + valY.toFixed(valY >= 10 ? 1 : 3) + '</text>');
  }

  // Grid vertikal berdasarkan titik N unik
  var prevLabelX = -100;
  for (var j = 0; j < rows.length; j++) {
    var px = xPos(rows[j].n);
    lines.push('<line x1="' + px.toFixed(1) + '" y1="' + padT + '" x2="' + px.toFixed(1) + '" y2="' + (padT + plotH) + '" stroke="#f5f5f5" stroke-width="1"/>');
    if (px - prevLabelX >= 36) {
      lines.push('<text x="' + px.toFixed(1) + '" y="' + (padT + plotH + 18) + '" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#5f6368">' + rows[j].n + '</text>');
      prevLabelX = px;
    }
  }

  // Sumbu X & Y
  lines.push('<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (padT + plotH) + '" stroke="#202124" stroke-width="1.5"/>');
  lines.push('<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (width - padR) + '" y2="' + (padT + plotH) + '" stroke="#202124" stroke-width="1.5"/>');

  // Label sumbu
  lines.push('<text x="' + (padL + plotW / 2) + '" y="' + (height - 14) + '" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="bold" fill="#202124">Ukuran Input (N)</text>');
  lines.push('<text x="20" y="' + (padT + plotH / 2) + '" text-anchor="middle" transform="rotate(-90 20 ' + (padT + plotH / 2) + ')" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="bold" fill="#202124">Running Time (ms)</text>');

  // Kurva Iteratif (hitam solid)
  var iterPts = [];
  for (var a = 0; a < rows.length; a++) {
    if (rows[a].iterMs !== null) {
      iterPts.push(xPos(rows[a].n).toFixed(1) + ',' + yPos(rows[a].iterMs).toFixed(1));
    }
  }
  if (iterPts.length > 0) {
    lines.push('<polyline fill="none" stroke="#202124" stroke-width="2.2" points="' + iterPts.join(' ') + '"/>');
  }
  for (var a2 = 0; a2 < rows.length; a2++) {
    if (rows[a2].iterMs !== null) {
      lines.push('<circle cx="' + xPos(rows[a2].n).toFixed(1) + '" cy="' + yPos(rows[a2].iterMs).toFixed(1) + '" r="4" fill="#202124"/>');
    }
  }

  // Kurva Rekursif (abu putus-putus) - titik Stack Overflow diabaikan
  var recPts = [];
  for (var b = 0; b < rows.length; b++) {
    if (rows[b].recMs !== null && rows[b].recStatus !== 'Stack Overflow') {
      recPts.push(xPos(rows[b].n).toFixed(1) + ',' + yPos(rows[b].recMs).toFixed(1));
    }
  }
  if (recPts.length > 0) {
    lines.push('<polyline fill="none" stroke="#8a8a8a" stroke-width="2.2" stroke-dasharray="6,4" points="' + recPts.join(' ') + '"/>');
  }
  for (var b2 = 0; b2 < rows.length; b2++) {
    if (rows[b2].recMs !== null && rows[b2].recStatus !== 'Stack Overflow') {
      var rx = xPos(rows[b2].n);
      var ry = yPos(rows[b2].recMs);
      lines.push('<polygon points="' + rx.toFixed(1) + ',' + (ry - 4.5).toFixed(1) + ' ' + (rx - 4).toFixed(1) + ',' + (ry + 3.5).toFixed(1) + ' ' + (rx + 4).toFixed(1) + ',' + (ry + 3.5).toFixed(1) + '" fill="#8a8a8a"/>');
    }
  }

  // Legenda
  var hasOverflow = false;
  for (var ov = 0; ov < rows.length; ov++) {
    if (rows[ov].recStatus === 'Stack Overflow') {
      hasOverflow = true;
      break;
    }
  }
  var recLegend = hasOverflow ? 'Rekursif (gagal saat Stack Overflow)' : 'Rekursif';
  var legendW = hasOverflow ? 278 : 202;
  lines.push('<rect x="' + (padL + 14) + '" y="' + (padT + 8) + '" width="' + legendW + '" height="46" rx="6" fill="#f7f7f7" stroke="#e0e0e0"/>');
  lines.push('<line x1="' + (padL + 26) + '" y1="' + (padT + 24) + '" x2="' + (padL + 52) + '" y2="' + (padT + 24) + '" stroke="#202124" stroke-width="2.2"/>');
  lines.push('<text x="' + (padL + 60) + '" y="' + (padT + 28) + '" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#202124">Iteratif (Stack Eksplisit)</text>');
  lines.push('<line x1="' + (padL + 26) + '" y1="' + (padT + 42) + '" x2="' + (padL + 52) + '" y2="' + (padT + 42) + '" stroke="#8a8a8a" stroke-width="2.2" stroke-dasharray="6,4"/>');
  lines.push('<text x="' + (padL + 60) + '" y="' + (padT + 46) + '" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#202124">' + recLegend + '</text>');

  lines.push('</svg>');
  return lines.join('\n');
}

console.log('Node.js:', process.version, '| V8:', process.versions.v8, '| OS:', process.platform, process.arch);
console.log('Membaca dataset lengkap:', CSV_PATH);
var csvText = fs.readFileSync(CSV_PATH, 'utf8');
var parsed = QSData.parseUberCSV(csvText);
var stats = QSData.computeStats(parsed.distances);
console.log('Valid:', parsed.rows.length, '| Dibuang:', parsed.invalid, '| Jarak min/max/rata2/median (km):',
  stats.min.toFixed(4), stats.max.toFixed(4), stats.mean.toFixed(4), stats.median.toFixed(4));

var suite = [
  { scenario: 'acak', nList: QSBench.N_ACAK.slice(), svgFile: 'grafik_acak.svg', svgTitle: 'Running Time Quick Sort — Skenario Acak (Average Case)' },
  { scenario: 'hampir', nList: QSBench.N_HAMPIR.slice(), svgFile: 'grafik_hampir_terurut.svg', svgTitle: 'Running Time Quick Sort — Skenario Hampir Terurut (5% Ditukar)' },
  { scenario: 'terurut', nList: QSBench.N_TERURUT.concat(QSBench.N_STRESS), svgFile: 'grafik_terurut.svg', svgTitle: 'Running Time Quick Sort — Skenario Sudah Terurut (Worst Case)' }
];

var allRows = [];
for (var s = 0; s < suite.length; s++) {
  var item = suite[s];
  var scenRows = [];
  for (var i = 0; i < item.nList.length; i++) {
    var n = item.nList[i];
    var caseSeed = (SEED + n * 31 + item.scenario.charCodeAt(0) * 997) >>> 0;
    var rng = QSData.mulberry32(caseSeed);
    var sampled = QSData.sampleDistances(parsed.distances, n, rng);
    var base = QSData.buildScenario(sampled.values, item.scenario, rng);

    var res = QSBench.runCase({
      base: base,
      scenario: item.scenario,
      algorithms: 'keduanya',
      runs: RUNS,
      warmup: true
    });
    allRows.push(res);
    scenRows.push(res);
  }
  var svgContent = renderSvgChart(item.svgTitle, scenRows);
  fs.writeFileSync(path.join(OUT_DIR, item.svgFile), svgContent, 'utf8');
}

// Tulis hasil/hasil_benchmark_node.csv
var csvHeaders = [
  'Ukuran Input (N)',
  'Skenario',
  'Iteratif (ms)',
  'Rekursif (ms)',
  'Status Validasi',
  'Keterangan / Selisih',
  'Jumlah Perbandingan',
  'Kedalaman Rekursi Maks',
  'Ukuran Stack Eksplisit Maks',
  'Batch k (Iter/Rek)',
  'Rasio comparisons/(n*log2(n))',
  'Rasio comparisons/(n^2)'
];
var csvLines = [csvHeaders.join(',')];

function csvEsc(v) {
  var str = String(v === null || v === undefined ? '' : v);
  if (str.indexOf(',') !== -1 || str.indexOf('"') !== -1) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

console.log('\n| N | Skenario | Iteratif (ms) | Rekursif (ms) | Status Validasi | Perbandingan | Depth Maks | Stack Maks | Batch k (Iter/Rek) | C/(n log2 n) | C/n² |');
console.log('|---:|---|---:|---:|---|---:|---:|---:|---|---:|---:|');

for (var r = 0; r < allRows.length; r++) {
  var row = allRows[r];
  var nLog2n = row.n > 1 ? row.n * Math.log2(row.n) : 1;
  var nSq = row.n * row.n;
  var ratioNLogN = (row.comparisons / nLog2n).toFixed(4);
  var ratioNSq = (row.comparisons / nSq).toFixed(4);

  var iterStr = row.iterMs !== null ? row.iterMs.toFixed(4) : '';
  var recStr = row.recStatus === 'Stack Overflow' ? 'Stack Overflow' : (row.recMs !== null ? row.recMs.toFixed(4) : '');
  var validSummary = QSBench.validationSummary(row);
  var diffDesc = QSBench.describeDiff(row);
  var batchStr = (row.repsIter !== null ? row.repsIter : '-') + '/' + (row.repsRec !== null ? row.repsRec : '-');

  csvLines.push([
    row.n,
    SCENARIO_LABELS[row.scenario],
    iterStr,
    recStr,
    validSummary,
    diffDesc,
    row.comparisons,
    row.maxDepthRec,
    row.maxStackIter,
    batchStr,
    ratioNLogN,
    ratioNSq
  ].map(csvEsc).join(','));

  console.log('| ' + row.n + ' | ' + SCENARIO_LABELS[row.scenario] + ' | ' + iterStr + ' | ' + recStr + ' | ' + validSummary + ' | ' + row.comparisons + ' | ' + row.maxDepthRec + ' | ' + row.maxStackIter + ' | ' + batchStr + ' | ' + ratioNLogN + ' | ' + ratioNSq + ' |');
}

var outCsvPath = path.join(OUT_DIR, 'hasil_benchmark_node.csv');
fs.writeFileSync(outCsvPath, '\uFEFF' + csvLines.join('\r\n'), 'utf8');
console.log('\nSelesai. CSV disimpan di:', outCsvPath);
console.log('Grafik SVG disimpan di:', OUT_DIR);
