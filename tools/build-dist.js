/**
 * Skrip pembangun paket statis siap upload ke web hosting (folder dist/).
 * Penggunaan:
 *   node tools/build-dist.js             (tanpa CSV 26 MB; ringan untuk hosting gratis)
 *   node tools/build-dist.js --with-csv  (menyertakan uber-raw-data-apr14.csv di dist/data/)
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var DIST = path.join(ROOT, 'dist');
var withCsv = process.argv.indexOf('--with-csv') !== -1;

if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true, force: true });
}
fs.mkdirSync(DIST, { recursive: true });

var filesToCopy = [
  ['index.html', 'index.html'],
  ['favicon.svg', 'favicon.svg'],
  ['css/style.css', 'css/style.css'],
  ['js/algorithms.js', 'js/algorithms.js'],
  ['js/dataset.js', 'js/dataset.js'],
  ['js/benchmark.js', 'js/benchmark.js'],
  ['js/app.js', 'js/app.js'],
  ['js/vendor/chart.umd.min.js', 'js/vendor/chart.umd.min.js'],
  ['data/uber-sample.js', 'data/uber-sample.js']
];

if (withCsv) {
  filesToCopy.push(['uber-raw-data-apr14.csv', 'data/uber-raw-data-apr14.csv']);
}

var totalBytes = 0;
console.log('Membangun paket hosting di:', DIST);

for (var i = 0; i < filesToCopy.length; i++) {
  var src = path.join(ROOT, filesToCopy[i][0]);
  var dst = path.join(DIST, filesToCopy[i][1]);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  var size = fs.statSync(dst).size;
  totalBytes += size;
  console.log('  +', filesToCopy[i][1], '(' + (size / 1024).toFixed(1) + ' KB)');
}

var htaccessContent = [
  'AddType text/csv .csv',
  'AddType image/svg+xml .svg',
  'AddDefaultCharset UTF-8',
  '',
  '<IfModule mod_deflate.c>',
  '  AddOutputFilterByType DEFLATE text/html text/css application/javascript text/javascript text/csv image/svg+xml',
  '</IfModule>',
  ''
].join('\n');

var htaccessPath = path.join(DIST, '.htaccess');
fs.writeFileSync(htaccessPath, htaccessContent, 'utf8');
var htSize = fs.statSync(htaccessPath).size;
totalBytes += htSize;
console.log('  + .htaccess (' + (htSize / 1024).toFixed(1) + ' KB)');
console.log('Total ukuran paket:', (totalBytes / (1024 * 1024)).toFixed(2) + ' MB');
