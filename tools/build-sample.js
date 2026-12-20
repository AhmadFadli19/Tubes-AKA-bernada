/**
 * Skrip pembangun file sampel asli data/uber-sample.js (50.000 baris acak dari uber-raw-data-apr14.csv).
 * Jalankan: node tools/build-sample.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var QSData = require(path.join(__dirname, '..', 'js', 'dataset.js'));

var csvPath = path.join(__dirname, '..', 'uber-raw-data-apr14.csv');
var outPath = path.join(__dirname, '..', 'data', 'uber-sample.js');
var SAMPLE_SIZE = 50000;
var SEED = 2014;

console.log('Membaca CSV:', csvPath);
var t0 = Date.now();
var text = fs.readFileSync(csvPath, 'utf8');
var parsed = QSData.parseUberCSV(text);
console.log('Total baris terbaca:', parsed.totalLines, '| Valid:', parsed.rows.length, '| Dibuang:', parsed.invalid, '| Waktu parse:', (Date.now() - t0) + ' ms');

var rng = QSData.mulberry32(SEED);
var rows = parsed.rows;
var n = rows.length;
var take = Math.min(SAMPLE_SIZE, n);

// Partial Fisher-Yates untuk memilih 50.000 indeks secara acak tanpa pengembalian
var indices = new Int32Array(n);
for (var i = 0; i < n; i++) indices[i] = i;

var sampledRows = new Array(take);
for (var j = 0; j < take; j++) {
  var pick = j + Math.floor(rng() * (n - j));
  var tmp = indices[j];
  indices[j] = indices[pick];
  indices[pick] = tmp;

  var r = rows[indices[j]];
  sampledRows[j] = [r.dt, r.lat, r.lon, r.base];
}

var payload = {
  source: 'Kaggle Uber Pickups NYC — uber-raw-data-apr14.csv (sampel acak ' + take.toLocaleString('en-US').replace(/,/g, '.') + ' dari ' + parsed.rows.length.toLocaleString('en-US').replace(/,/g, '.') + ' baris valid)',
  seed: SEED,
  columns: ['Date/Time', 'Lat', 'Lon', 'Base'],
  rows: sampledRows
};

var output = '// Dihasilkan otomatis oleh tools/build-sample.js dari uber-raw-data-apr14.csv\n' +
             'window.UBER_SAMPLE = ' + JSON.stringify(payload) + ';\n';

fs.writeFileSync(outPath, output, 'utf8');
var stats = fs.statSync(outPath);
console.log('Berhasil menulis', outPath, '(' + (stats.size / (1024 * 1024)).toFixed(2) + ' MB)');
