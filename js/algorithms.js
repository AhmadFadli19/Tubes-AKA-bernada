/**
 * Modul Algoritma Quick Sort: Iteratif (Stack Eksplisit) vs Rekursif
 * Mengikuti pola UMD agar dapat dijalankan langsung di browser maupun Node.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QSAlgo = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Skema Lomuto Partition dengan pivot elemen terakhir arr[high].
   * Digunakan secara identik oleh Quick Sort Rekursif dan Iteratif
   * agar perbandingan efisiensi bersifat adil (fair comparison).
   *
   * @param {number[]} arr
   * @param {number} low
   * @param {number} high
   * @returns {number} indeks akhir pivot
   */
  function partition(arr, low, high) {
    const pivot = arr[high];
    let i = low - 1;
    for (let j = low; j < high; j++) {
      if (arr[j] <= pivot) {
        i++;
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
    }
    const tmp = arr[i + 1];
    arr[i + 1] = arr[high];
    arr[high] = tmp;
    return i + 1;
  }

  /**
   * Quick Sort versi Rekursif.
   * Tidak menelan error di sini; pemanggil/benchmark yang menangani RangeError (Stack Overflow).
   *
   * @param {number[]} arr
   * @param {number} [low=0]
   * @param {number} [high=arr.length - 1]
   * @returns {number[]}
   */
  function quickSortRecursive(arr, low, high) {
    if (low === undefined) low = 0;
    if (high === undefined) high = arr.length - 1;

    if (low < high) {
      const pi = partition(arr, low, high);
      quickSortRecursive(arr, low, pi - 1);
      quickSortRecursive(arr, pi + 1, high);
    }
    return arr;
  }

  /**
   * Quick Sort versi Iteratif menggunakan Stack Eksplisit pada memori heap.
   * Menyimpan pasangan indeks (low, high) secara berurutan di dalam stack array.
   * Tidak ada pemanggilan rekursif maupun optimasi sisi-terkecil-dulu agar
   * urutan partisi identik dengan versi rekursif.
   *
   * @param {number[]} arr
   * @returns {number[]}
   */
  function quickSortIterative(arr) {
    const n = arr.length;
    if (n <= 1) return arr;

    const stack = [];
    stack.push(0, n - 1);

    while (stack.length > 0) {
      const high = stack.pop();
      const low = stack.pop();

      const pi = partition(arr, low, high);

      if (pi - 1 > low) {
        stack.push(low, pi - 1);
      }
      if (pi + 1 < high) {
        stack.push(pi + 1, high);
      }
    }
    return arr;
  }

  /**
   * Memvalidasi apakah array sudah terurut menaik (ascending).
   *
   * @param {ArrayLike<number>} arr
   * @returns {boolean}
   */
  function isSorted(arr) {
    for (let i = 1; i < arr.length; i++) {
      if (arr[i - 1] > arr[i]) {
        return false;
      }
    }
    return true;
  }

  /**
   * Versi partisi terinstrumentasi untuk menghitung jumlah perbandingan,
   * pertukaran (swap), dan jumlah operasi partisi tanpa memengaruhi fungsi benchmark.
   */
  function partitionInstrumented(arr, low, high, counter) {
    counter.partitions++;
    const pivot = arr[high];
    let i = low - 1;
    for (let j = low; j < high; j++) {
      counter.comparisons++;
      if (arr[j] <= pivot) {
        i++;
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
        counter.swaps++;
      }
    }
    const tmp = arr[i + 1];
    arr[i + 1] = arr[high];
    arr[high] = tmp;
    counter.swaps++;
    return i + 1;
  }

  /**
   * Quick Sort Rekursif terinstrumentasi (untuk analisis operasi & kedalaman call stack).
   * Kedalaman 0 berarti pemanggilan awal tanpa partisi; setiap level rekursi menambah depth.
   * Pada data terurut naik sepanjang n, maxDepth mencapai n - 1.
   */
  function quickSortRecursiveInstrumented(arr) {
    const counter = {
      comparisons: 0,
      swaps: 0,
      partitions: 0,
      maxDepth: 0
    };

    function recurse(low, high, depth) {
      if (low < high) {
        if (depth > counter.maxDepth) {
          counter.maxDepth = depth;
        }
        const pi = partitionInstrumented(arr, low, high, counter);
        recurse(low, pi - 1, depth + 1);
        recurse(pi + 1, high, depth + 1);
      }
    }

    if (arr.length > 1) {
      recurse(0, arr.length - 1, 1);
    }
    return counter;
  }

  /**
   * Quick Sort Iteratif terinstrumentasi (untuk analisis operasi & ukuran stack eksplisit).
   * Pada data terurut naik, sub-array kanan selalu kosong sehingga maxStackPairs tetap 1.
   */
  function quickSortIterativeInstrumented(arr) {
    const counter = {
      comparisons: 0,
      swaps: 0,
      partitions: 0,
      maxStackPairs: 0
    };

    const n = arr.length;
    if (n <= 1) return counter;

    const stack = [];
    stack.push(0, n - 1);
    counter.maxStackPairs = 1;

    while (stack.length > 0) {
      const high = stack.pop();
      const low = stack.pop();

      const pi = partitionInstrumented(arr, low, high, counter);

      if (pi - 1 > low) {
        stack.push(low, pi - 1);
      }
      if (pi + 1 < high) {
        stack.push(pi + 1, high);
      }

      const currentPairs = stack.length / 2;
      if (currentPairs > counter.maxStackPairs) {
        counter.maxStackPairs = currentPairs;
      }
    }
    return counter;
  }

  return {
    partition: partition,
    quickSortRecursive: quickSortRecursive,
    quickSortIterative: quickSortIterative,
    isSorted: isSorted,
    quickSortRecursiveInstrumented: quickSortRecursiveInstrumented,
    quickSortIterativeInstrumented: quickSortIterativeInstrumented
  };
}));
