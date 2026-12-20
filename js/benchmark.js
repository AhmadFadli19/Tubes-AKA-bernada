/**
 * Modul Pengukuran Benchmark (Running Time & Validasi)
 * Menggunakan pengukuran batch adaptif agar N kecil tetap terukur akurat
 * meskipun resolusi timer browser dibatasi (~0,1 ms).
 * Mengikuti pola UMD agar dapat dipakai bersama oleh UI browser dan skrip Node.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./algorithms.js'));
  } else {
    root.QSBench = factory(root.QSAlgo);
  }
}(typeof self !== 'undefined' ? self : this, function (QSAlgo) {
  'use strict';

  var N_ACAK = [10, 100, 500, 1000, 2500, 5000, 10000];
  var N_HAMPIR = [10, 100, 500, 1000, 2500, 5000, 10000];
  var N_TERURUT = [10, 100, 500, 1000, 2000, 3500, 5000];
  var N_STRESS = [10000, 15000, 20000, 30000];

  var TARGET_BATCH_MS = 10;
  var MAX_REPS = 500;
  var MAX_BATCH_ELEMENTS = 2000000;

  function now() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function arraysEqual(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  /**
   * Menentukan jumlah repetisi k dalam satu batch agar total durasi batch >= ~10 ms,
   * dibatasi MAX_REPS (500) dan MAX_BATCH_ELEMENTS (2.000.000 elemen total).
   */
  function chooseReps(n, estMs) {
    var est = (estMs > 0) ? estMs : 0.002;
    var k = Math.ceil(TARGET_BATCH_MS / est);
    var maxByElems = Math.max(1, Math.floor(MAX_BATCH_ELEMENTS / Math.max(1, n)));
    if (k > MAX_REPS) k = MAX_REPS;
    if (k > maxByElems) k = maxByElems;
    return Math.max(1, k);
  }

  /**
   * Mengukur waktu eksekusi k salinan identik secara beruntun.
   * Seluruh salinan dibuat SEBELUM timer dimulai.
   */
  function timeBatch(sortFn, base, k) {
    var copies = new Array(k);
    for (var i = 0; i < k; i++) {
      copies[i] = base.slice();
    }
    var t0 = now();
    for (var j = 0; j < k; j++) {
      sortFn(copies[j]);
    }
    var t1 = now();
    return {
      ms: (t1 - t0) / k,
      first: copies[0],
      last: copies[k - 1]
    };
  }

  /**
   * Menjalankan benchmark untuk satu konfigurasi data (base array).
   * - Salinan identik dibuat DI LUAR pengukuran waktu.
   * - Warm-up 1x dijalankan dan diukur untuk memperkirakan jumlah batch k.
   * - Urutan iteratif/rekursif diselang-seling tiap run untuk mengurangi bias JIT/cache.
   * - Error RangeError pada Rekursif ditangkap aman sebagai "Stack Overflow".
   */
  function runCase(opts) {
    var base = opts.base;
    var algorithms = opts.algorithms || 'keduanya';
    var runs = (typeof opts.runs === 'number' && opts.runs >= 1) ? Math.floor(opts.runs) : 3;
    var warmup = opts.warmup !== undefined ? Boolean(opts.warmup) : true;
    var n = base.length;

    var doIter = (algorithms === 'iteratif' || algorithms === 'keduanya');
    var doRec = (algorithms === 'rekursif' || algorithms === 'keduanya');

    // Array referensi terurut untuk memverifikasi kebenaran 100%
    var ref = Float64Array.from(base).sort();

    var iterTimes = [];
    var recTimes = [];
    var iterValid = doIter ? true : null;
    var recValid = doRec ? true : null;
    var iterStatus = doIter ? 'OK' : '-';
    var recStatus = doRec ? 'OK' : '-';
    var recOverflowed = false;

    var estIter = 0;
    var estRec = 0;

    // Warm-up sekaligus estimasi durasi tunggal sebelum menentukan batch k
    if (warmup) {
      if (doIter) {
        var warmIter = base.slice();
        var tw0 = now();
        QSAlgo.quickSortIterative(warmIter);
        estIter = now() - tw0;
      }
      if (doRec) {
        var warmRec = base.slice();
        try {
          var tr0 = now();
          QSAlgo.quickSortRecursive(warmRec);
          estRec = now() - tr0;
        } catch (errWarm) {
          if (errWarm instanceof RangeError) {
            recOverflowed = true;
            recStatus = 'Stack Overflow';
            recValid = false;
          } else {
            throw errWarm;
          }
        }
      }
    }

    var repsIter = doIter ? (warmup ? chooseReps(n, estIter) : 1) : null;
    var repsRec = (doRec && !recOverflowed) ? (warmup ? chooseReps(n, estRec) : 1) : null;

    for (var r = 0; r < runs; r++) {
      var order = (r % 2 === 0) ? ['iter', 'rec'] : ['rec', 'iter'];
      for (var o = 0; o < order.length; o++) {
        var which = order[o];
        if (which === 'iter' && doIter) {
          var batchIter = timeBatch(QSAlgo.quickSortIterative, base, repsIter);
          iterTimes.push(batchIter.ms);
          if (!QSAlgo.isSorted(batchIter.first) || !arraysEqual(batchIter.first, ref) ||
              !QSAlgo.isSorted(batchIter.last) || !arraysEqual(batchIter.last, ref)) {
            iterValid = false;
            iterStatus = 'Gagal Validasi';
          }
        } else if (which === 'rec' && doRec && !recOverflowed) {
          try {
            var batchRec = timeBatch(QSAlgo.quickSortRecursive, base, repsRec);
            recTimes.push(batchRec.ms);
            if (!QSAlgo.isSorted(batchRec.first) || !arraysEqual(batchRec.first, ref) ||
                !QSAlgo.isSorted(batchRec.last) || !arraysEqual(batchRec.last, ref)) {
              recValid = false;
              recStatus = 'Gagal Validasi';
            }
          } catch (err) {
            if (err instanceof RangeError) {
              recOverflowed = true;
              recStatus = 'Stack Overflow';
              recValid = false;
              repsRec = null;
            } else {
              throw err;
            }
          }
        }
      }
    }

    var iterMs = null;
    if (doIter && iterTimes.length > 0) {
      var sumIter = 0;
      for (var i = 0; i < iterTimes.length; i++) sumIter += iterTimes[i];
      iterMs = sumIter / iterTimes.length;
    }

    var recMs = null;
    if (doRec && !recOverflowed && recTimes.length > 0) {
      var sumRec = 0;
      for (var j = 0; j < recTimes.length; j++) sumRec += recTimes[j];
      recMs = sumRec / recTimes.length;
    }

    // Pengukuran metrik struktural (terpisah dari timing)
    var instIter = QSAlgo.quickSortIterativeInstrumented(base.slice());
    var comparisons = instIter.comparisons;
    var swaps = instIter.swaps;
    var partitions = instIter.partitions;
    var maxStackIter = doIter ? instIter.maxStackPairs : null;
    var maxDepthRec = null;

    if (doRec && !recOverflowed) {
      try {
        var instRec = QSAlgo.quickSortRecursiveInstrumented(base.slice());
        maxDepthRec = instRec.maxDepth;
      } catch (errInst) {
        if (errInst instanceof RangeError) {
          maxDepthRec = 'Stack Overflow';
        } else {
          throw errInst;
        }
      }
    } else if (doRec && recOverflowed) {
      maxDepthRec = 'Stack Overflow';
    }

    return {
      n: n,
      scenario: opts.scenario || '-',
      algorithms: algorithms,
      runs: runs,
      repsIter: repsIter,
      repsRec: repsRec,
      iterMs: iterMs,
      recMs: recMs,
      iterValid: iterValid,
      recValid: recValid,
      iterStatus: iterStatus,
      recStatus: recStatus,
      comparisons: comparisons,
      swaps: swaps,
      partitions: partitions,
      maxDepthRec: maxDepthRec,
      maxStackIter: maxStackIter
    };
  }

  function formatMsId(val) {
    return val.toFixed(4).replace('.', ',');
  }

  /**
   * Menghasilkan keterangan / selisih yang ringkas untuk satu baris hasil.
   */
  function describeDiff(row) {
    if (row.algorithms === 'iteratif') {
      return 'Hanya iteratif';
    }
    if (row.algorithms === 'rekursif') {
      if (row.recStatus === 'Stack Overflow') {
        return 'Rekursif stack overflow';
      }
      return 'Hanya rekursif';
    }
    if (row.recStatus === 'Stack Overflow') {
      return 'Rekursif stack overflow, iteratif selesai';
    }
    if (row.iterMs === null || row.recMs === null) {
      return 'Data belum lengkap';
    }
    var diff = row.recMs - row.iterMs;
    var absDiff = Math.abs(diff);
    if (absDiff < 0.0001) {
      return 'Selisih < 0,0001 ms';
    }
    if (diff > 0) {
      var pctIter = row.recMs > 0 ? ((diff / row.recMs) * 100).toFixed(1).replace('.', ',') : '0,0';
      return 'Iteratif lebih cepat ' + formatMsId(absDiff) + ' ms (' + pctIter + '%)';
    }
    var pctRec = row.iterMs > 0 ? ((absDiff / row.iterMs) * 100).toFixed(1).replace('.', ',') : '0,0';
    return 'Rekursif lebih cepat ' + formatMsId(absDiff) + ' ms (' + pctRec + '%)';
  }

  function validationSummary(row) {
    if (row.algorithms === 'iteratif') {
      return row.iterValid ? 'Valid (iteratif)' : 'Tidak valid';
    }
    if (row.algorithms === 'rekursif') {
      if (row.recStatus === 'Stack Overflow') return 'Stack overflow (rekursif)';
      return row.recValid ? 'Valid (rekursif)' : 'Tidak valid';
    }
    if (row.recStatus === 'Stack Overflow') {
      return row.iterValid ? 'Iteratif valid; rekursif stack overflow' : 'Tidak valid';
    }
    if (row.iterValid && row.recValid) {
      return 'Valid';
    }
    return 'Tidak valid';
  }

  return {
    N_ACAK: N_ACAK,
    N_HAMPIR: N_HAMPIR,
    N_TERURUT: N_TERURUT,
    N_STRESS: N_STRESS,
    now: now,
    chooseReps: chooseReps,
    runCase: runCase,
    describeDiff: describeDiff,
    validationSummary: validationSummary
  };
}));
