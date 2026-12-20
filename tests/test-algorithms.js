/**
 * Pengujian Unit & Integrasi Algoritma Quick Sort, Haversine, dan Pengolahan Dataset.
 * Jalankan: node tests/test-algorithms.js
 */
'use strict';

var assert = require('assert');
var path = require('path');

var QSAlgo = require(path.join(__dirname, '..', 'js', 'algorithms.js'));
var QSData = require(path.join(__dirname, '..', 'js', 'dataset.js'));
var QSBench = require(path.join(__dirname, '..', 'js', 'benchmark.js'));

function assertArrayEquals(actual, expected, msg) {
  assert.strictEqual(actual.length, expected.length, (msg || '') + ' (panjang berbeda)');
  for (var i = 0; i < expected.length; i++) {
    assert.strictEqual(actual[i], expected[i], (msg || '') + ' pada indeks ' + i);
  }
}

console.log('1. Menguji kasus tepi (edge cases) & variasi array...');
var edgeCases = [
  [],
  [42],
  [2, 1],
  [1, 2],
  [5, 5, 5, 5, 5],
  [3, 1, 2, 3, 2, 1, 3, 2, 1],
  [1, 2, 3, 4, 5, 6, 7, 8],
  [8, 7, 6, 5, 4, 3, 2, 1]
];

for (var e = 0; e < edgeCases.length; e++) {
  var base = edgeCases[e];
  var ref = Array.from(Float64Array.from(base).sort());
  var cIter = base.slice();
  var cRec = base.slice();
  QSAlgo.quickSortIterative(cIter);
  QSAlgo.quickSortRecursive(cRec);
  assertArrayEquals(cIter, ref, 'Iteratif gagal pada edgeCase #' + e);
  assertArrayEquals(cRec, ref, 'Rekursif gagal pada edgeCase #' + e);
  assert.strictEqual(QSAlgo.isSorted(cIter), true);
  assert.strictEqual(QSAlgo.isSorted(cRec), true);
}

assert.strictEqual(QSAlgo.isSorted([1, 3, 2]), false, 'isSorted harus false untuk [1,3,2]');
assert.strictEqual(QSAlgo.isSorted([1, 1, 2, 3]), true, 'isSorted harus true untuk duplikat terurut');

console.log('2. Menguji 200 kasus acak seeded (ukuran 1..2000)...');
var rng = QSData.mulberry32(123456);
for (var t = 0; t < 200; t++) {
  var len = 1 + Math.floor(rng() * 2000);
  var arr = new Array(len);
  for (var k = 0; k < len; k++) {
    arr[k] = Math.round(rng() * 500) / 10;
  }
  var refRandom = Array.from(Float64Array.from(arr).sort());
  var aIter = arr.slice();
  var aRec = arr.slice();
  QSAlgo.quickSortIterative(aIter);
  QSAlgo.quickSortRecursive(aRec);
  assertArrayEquals(aIter, refRandom, 'Iteratif gagal pada kasus acak #' + t);
  assertArrayEquals(aRec, refRandom, 'Rekursif gagal pada kasus acak #' + t);
}

console.log('3. Menguji kemurnian iteratif (tanpa rekursi) & kesamaan partisi...');
var iterSrc = QSAlgo.quickSortIterative.toString();
var bodyStart = iterSrc.indexOf('{');
var iterBody = iterSrc.slice(bodyStart);
assert.strictEqual(iterBody.indexOf('quickSortIterative('), -1, 'quickSortIterative tidak boleh memanggil dirinya sendiri');
assert.strictEqual(iterBody.indexOf('quickSortRecursive'), -1, 'quickSortIterative tidak boleh memanggil quickSortRecursive');

// Kesamaan jumlah comparisons pada input acak yang identik
var sampleArr = [];
for (var s = 0; s < 500; s++) sampleArr.push(rng() * 100);
var instIter = QSAlgo.quickSortIterativeInstrumented(sampleArr.slice());
var instRec = QSAlgo.quickSortRecursiveInstrumented(sampleArr.slice());
assert.strictEqual(instIter.comparisons, instRec.comparisons, 'Jumlah comparisons iteratif & rekursif harus identik');
assert.strictEqual(instIter.partitions, instRec.partitions, 'Jumlah partitions iteratif & rekursif harus identik');

console.log('4. Menguji Worst Case terurut (n=1000): comparisons = n(n-1)/2, depth, stack...');
var sorted1000 = [];
for (var i = 0; i < 1000; i++) sorted1000.push(i);
var instSortedRec = QSAlgo.quickSortRecursiveInstrumented(sorted1000.slice());
var instSortedIter = QSAlgo.quickSortIterativeInstrumented(sorted1000.slice());
assert.strictEqual(instSortedRec.comparisons, (1000 * 999) / 2, 'Worst case comparisons harus 499500');
assert.strictEqual(instSortedIter.comparisons, (1000 * 999) / 2, 'Worst case comparisons iteratif harus 499500');
assert.strictEqual(instSortedRec.maxDepth, 999, 'Kedalaman rekursi maksimum pada terurut n=1000 harus n-1 = 999');
assert.strictEqual(instSortedIter.maxStackPairs, 1, 'Stack eksplisit maksimum pada terurut naik harus 1 pasang');

console.log('5. Menguji Haversine & parser CSV + skenario...');
var dZero = QSData.haversine(QSData.TIMES_SQUARE.lat, QSData.TIMES_SQUARE.lon, QSData.TIMES_SQUARE.lat, QSData.TIMES_SQUARE.lon);
assert.strictEqual(dZero, 0, 'Haversine titik sama harus 0');

var dJfk = QSData.haversine(QSData.TIMES_SQUARE.lat, QSData.TIMES_SQUARE.lon, 40.6413, -73.7781);
assert(dJfk >= 21.0 && dJfk <= 22.5, 'Jarak Times Square -> JFK harus antara 21 dan 22.5 km, aktual: ' + dJfk);

var csvSample = [
  '"Date/Time","Lat","Lon","Base"',
  '"4/1/2014 0:11:00",40.769,-73.9549,"B02512"',
  '"4/1/2014 0:17:00",40.7267,-74.0345,"B02512"',
  '"4/1/2014 0:21:00",NaN,-73.9873,"B02512"',
  '"4/1/2014 0:28:00",40.7588,-73.9776,"B02512"',
  '',
  '"4/1/2014 0:33:00",40.7594,-73.9722,"B02512"'
].join('\n');

var parsed = QSData.parseUberCSV(csvSample);
assert.strictEqual(parsed.rows.length, 4, 'Harus ada 4 baris valid');
assert.strictEqual(parsed.invalid, 1, 'Harus ada 1 baris invalid (NaN)');
assert.strictEqual(parsed.rows[0].dt, '4/1/2014 0:11:00');
assert.strictEqual(parsed.rows[0].base, 'B02512');

var scenSample = QSData.sampleDistances(parsed.distances, 4, QSData.mulberry32(7));
var scenSorted = QSData.buildScenario(scenSample.values, 'terurut', QSData.mulberry32(7));
assert.strictEqual(scenSorted.length, 4);
assert.strictEqual(QSAlgo.isSorted(scenSorted), true);

var scenHampir = QSData.buildScenario(Array.from({ length: 100 }, function (_, idx) { return idx; }), 'hampir', QSData.mulberry32(7));
assert.strictEqual(scenHampir.length, 100);
assert.strictEqual(QSAlgo.isSorted(scenHampir), false, 'Skenario hampir terurut harus memiliki elemen tertukar');

console.log('5b. Menguji deteksi header fleksibel, missingLatLon, computeColumnSummary & batch benchmark...');
var reorderedCsv = [
  '"Base","Lon","Lat","Date/Time"',
  '"B02682",-73.9549,40.769,"4/2/2014 0:11:00"',
  '"B02682",-74.0345,40.7267,"4/2/2014 0:17:00"'
].join('\n');
var parsedReordered = QSData.parseUberCSV(reorderedCsv);
assert.strictEqual(parsedReordered.rows.length, 2);
assert.strictEqual(parsedReordered.rows[0].lat, 40.769);
assert.strictEqual(parsedReordered.rows[0].lon, -73.9549);
assert.strictEqual(parsedReordered.rows[0].base, 'B02682');
assert.strictEqual(parsedReordered.rows[0].dt, '4/2/2014 0:11:00');

var noLatLonCsv = '"ID","Nama","Kota"\n1,"A","Jakarta"\n2,"B","Bandung"\n';
var parsedNumeric = QSData.parseUberCSV(noLatLonCsv);
assert.strictEqual(parsedNumeric.rows.length, 2, 'CSV numerik non-GPS harus terbaca');
assert.strictEqual(parsedNumeric.mode, 'numeric');
assert.strictEqual(parsedNumeric.missingLatLon, true);

// Uji berbagai format CSV Kaggle (Lyft, FOIL, JanJune-15, FHV, American, Excel BOM + ;)
var lyftCsv = 'time_of_trip,start_lat,start_lng,\n9/4/2014 9:51,40.64705,-73.77988,\n8/27/2014 21:13,40.74916,-73.98373,\n';
var pLyft = QSData.parseUberCSV(lyftCsv);
assert.strictEqual(pLyft.mode, 'geo', 'Lyft start_lat/start_lng harus terdeteksi mode geo');
assert.strictEqual(pLyft.rows.length, 2);

var foilCsv = 'dispatching_base_number,date,active_vehicles,trips\nB02512,1/1/2015,190,1132\nB02765,1/1/2015,225,1765\n';
var pFoil = QSData.parseUberCSV(foilCsv);
assert.strictEqual(pFoil.mode, 'numeric', 'FOIL harus terdeteksi mode numeric');
assert.strictEqual(pFoil.valueLabel, 'trips', 'FOIL harus memilih kolom trips');
assert.strictEqual(pFoil.distances[0], 1132);
assert.strictEqual(pFoil.distances[1], 1765);

var janjuneCsv = 'Dispatching_base_num,Pickup_date,Affiliated_base_num,locationID\nB02617,2015-05-17 09:47:00,B02617,141\nB02617,2015-05-17 09:47:00,B02617,65\n';
var pJanJune = QSData.parseUberCSV(janjuneCsv);
assert.strictEqual(pJanJune.mode, 'numeric', 'JanJune-15 harus terdeteksi mode numeric');
assert.strictEqual(pJanJune.valueLabel, 'locationID');
assert.strictEqual(pJanJune.distances[0], 141);
assert.strictEqual(pJanJune.distances[1], 65);

var fhvCsv = 'Base Number,Base Name,Pick Up Date,Number of Trips,Number of Vehicles\nB00013,"LOVE CORP CAR INC",01/01/2015," 1,234 "," 45 "\nB00014,"NY ONE, INC",01/02/2015," 2,500 "," 60 "\n';
var pFhv = QSData.parseUberCSV(fhvCsv);
assert.strictEqual(pFhv.mode, 'numeric', 'FHV harus terdeteksi mode numeric');
assert.strictEqual(pFhv.distances[0], 1234);
assert.strictEqual(pFhv.distances[1], 2500);

var americanCsv = 'DATE,TIME,PICK UP ADDRESS,,,\n7/1/2014,12:00:00 AM,"874 E 139th St Mott Haven, BX",,,\n7/1/2014,12:05:00 AM,"628 E 141st St Mott Haven, BX",,,\n';
var pAmerican = QSData.parseUberCSV(americanCsv);
assert.strictEqual(pAmerican.mode, 'time', 'American log alamat+waktu harus terdeteksi mode time');
assert.strictEqual(pAmerican.rows.length, 2);
assert.strictEqual(pAmerican.distances[1] - pAmerican.distances[0], 5);

var semiBomCsv = '\uFEFFNama;Jarak;Kota\nTitik A;12,5;Bandung\nTitik B;3,25;Jakarta\n';
var pSemi = QSData.parseUberCSV(semiBomCsv);
assert.strictEqual(pSemi.mode, 'numeric', 'CSV Excel BOM + titik-koma harus terbaca');
assert.strictEqual(pSemi.distances[0], 12.5);
assert.strictEqual(pSemi.distances[1], 3.25);

var emptyParsed = QSData.parseUberCSV('   \n\n');
assert.strictEqual(emptyParsed.distances.length, 0);

var summary = QSData.computeColumnSummary(parsed.rows);
assert.strictEqual(summary.baseTop[0].base, 'B02512');
assert.strictEqual(summary.dayCounts[0], 4);

var batchBase = [];
for (var m = 0; m < 200; m++) batchBase.push(rng() * 50);
var batchRes = QSBench.runCase({
  base: batchBase,
  algorithms: 'keduanya',
  scenario: 'acak',
  runs: 3,
  warmup: true
});
assert.strictEqual(batchRes.iterValid, true, 'Batch runCase iterValid harus true');
assert.strictEqual(batchRes.recValid, true, 'Batch runCase recValid harus true');
assert(batchRes.iterMs > 0, 'Batch runCase iterMs harus > 0');
assert(batchRes.repsIter >= 1, 'Batch runCase repsIter harus >= 1');

console.log('6. Menguji penanganan Stack Overflow (n=200000 terurut dalam try/catch)...');
var bigSorted = new Array(200000);
for (var b = 0; b < bigSorted.length; b++) bigSorted[b] = b;
var benchOverflow = QSBench.runCase({
  base: bigSorted.slice(0, 30000),
  algorithms: 'keduanya',
  scenario: 'terurut',
  runs: 1,
  warmup: false
});
console.log('   Hasil stress test n=30000 terurut:', 'iterValid=' + benchOverflow.iterValid, 'recStatus=' + benchOverflow.recStatus);
assert.strictEqual(benchOverflow.iterValid, true, 'Iteratif harus tetap valid pada n=30000 terurut');

try {
  QSAlgo.quickSortRecursive(bigSorted);
  console.log('   Catatan: n=200000 tidak memicu RangeError di lingkungan ini (stack sangat besar).');
} catch (err) {
  assert(err instanceof RangeError, 'Error pada rekursif dalam harus RangeError');
  console.log('   RangeError terkonfirmasi tertangkap pada n=200000:', err.message);
}

console.log('SEMUA TES LULUS');
