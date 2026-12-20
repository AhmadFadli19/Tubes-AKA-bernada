/**
 * Modul Pengolahan Dataset CSV & Perhitungan Jarak Haversine
 * Mendukung berbagai format CSV (GPS Haversine, kolom numerik umum, timestamp,
 * pemisah koma/titik-koma/tab, tanda kutip RFC-4180, BOM UTF-8, dan streaming file besar).
 * Mengikuti pola UMD agar dapat dijalankan di browser maupun Node.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QSData = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TIMES_SQUARE = { lat: 40.7580, lon: -73.9855 };
  var EARTH_RADIUS_KM = 6371;
  var DEG_TO_RAD = Math.PI / 180;
  var MAX_STREAM_ROWS = 1050000;
  var MAX_SCATTER_POINTS = 5000;
  var PREVIEW_LIMIT = 20;

  /**
   * Menghitung jarak permukaan bumi (km) antara dua koordinat menggunakan rumus Haversine.
   */
  function haversine(lat1, lon1, lat2, lon2) {
    var dLat = (lat2 - lat1) * DEG_TO_RAD;
    var dLon = (lon2 - lon1) * DEG_TO_RAD;
    var rLat1 = lat1 * DEG_TO_RAD;
    var rLat2 = lat2 * DEG_TO_RAD;

    var sinHalfLat = Math.sin(dLat / 2);
    var sinHalfLon = Math.sin(dLon / 2);
    var a = sinHalfLat * sinHalfLat +
            Math.cos(rLat1) * Math.cos(rLat2) * sinHalfLon * sinHalfLon;
    if (a < 0) a = 0;
    if (a > 1) a = 1;
    var c = 2 * Math.asin(Math.sqrt(a));
    return EARTH_RADIUS_KM * c;
  }

  /**
   * PRNG deterministik Mulberry32 berbasis seed integer.
   */
  function mulberry32(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function stripBOM(s) {
    if (s && s.charCodeAt(0) === 0xFEFF) {
      return s.slice(1);
    }
    return s;
  }

  function stripQuotes(s) {
    if (!s) return '';
    var trimmed = s.trim();
    if (trimmed.length >= 2 && trimmed.charCodeAt(0) === 34 && trimmed.charCodeAt(trimmed.length - 1) === 34) {
      return trimmed.slice(1, -1).replace(/""/g, '"').trim();
    }
    return trimmed;
  }

  function isValidCoord(lat, lon) {
    return Number.isFinite(lat) && Number.isFinite(lon) &&
           lat >= -90 && lat <= 90 &&
           lon >= -180 && lon <= 180;
  }

  /**
   * Memecah satu baris CSV dengan menghormati tanda kutip ganda (RFC-4180).
   * Menggunakan jalur cepat line.split(delim) bila tidak terdapat tanda kutip.
   */
  function splitCsvLine(line, delim) {
    if (line.indexOf('"') === -1) {
      return line.split(delim);
    }
    var out = [];
    var cur = '';
    var inQuotes = false;
    var len = line.length;
    for (var i = 0; i < len; i++) {
      var ch = line.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < len && line.charAt(i + 1) === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  }

  /**
   * Mendeteksi karakter pemisah kolom (koma, titik-koma, tab, atau pipe) secara otomatis.
   */
  function detectDelimiter(sampleLines) {
    var candidates = [',', ';', '\t', '|'];
    var bestDelim = ',';
    var bestScore = -1;
    var checkCount = Math.min(sampleLines.length, 10);

    for (var c = 0; c < candidates.length; c++) {
      var d = candidates[c];
      var counts = [];
      var sum = 0;
      for (var i = 0; i < checkCount; i++) {
        var cols = splitCsvLine(sampleLines[i], d).length;
        counts.push(cols);
        sum += cols;
      }
      if (counts.length === 0) continue;
      var first = counts[0];
      if (first <= 1) continue;

      var consistent = 0;
      for (var j = 0; j < counts.length; j++) {
        if (counts[j] === first) consistent++;
      }
      var score = (consistent / counts.length) * 100 + Math.min(first, 20);
      if (d === ',') score += 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestDelim = d;
      }
    }
    return bestDelim;
  }

  /**
   * Parsing angka ketat yang menolak teks tanggal/waktu, mendukung pemisah ribuan ("1,234")
   * serta koma desimal Eropa bila delimiter berupa titik-koma (";").
   */
  function parseStrictNumber(raw, delim) {
    var s = stripQuotes(raw);
    if (!s) return NaN;
    // Tolak teks yang mengandung slash/titik-dua/huruf selain eksponen ilmiah (e/E)
    if (/[/:]/.test(s)) return NaN;
    // Hapus spasi pemisah ribuan (mis. "1 234")
    s = s.replace(/\s+/g, '');

    if (delim === ';') {
      // Format Eropa: "1.234,56" atau "12,34"
      if (/^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else if (/^[+-]?\d+,\d+$/.test(s)) {
        s = s.replace(',', '.');
      }
    } else {
      // Format internasional: "1,234" atau "1,234.56"
      if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
        s = s.replace(/,/g, '');
      }
    }

    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) {
      return NaN;
    }
    var n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  /**
   * Mengekstrak hari ke-1..31 dari string tanggal format M/D/YYYY atau YYYY-MM-DD.
   */
  function extractDayOfMonth(dtStr) {
    if (!dtStr) return 0;
    var s = String(dtStr).trim();
    if (!s) return 0;

    // Format ISO: YYYY-MM-DD...
    var iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (iso) {
      var dIso = parseInt(iso[3], 10);
      return (dIso >= 1 && dIso <= 31) ? dIso : 0;
    }

    // Format US/Slash: M/D/YYYY... atau D/M/YYYY
    var sl = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
    if (sl) {
      var a = parseInt(sl[1], 10);
      var b = parseInt(sl[2], 10);
      var day = (a > 12 && b <= 12) ? a : b;
      return (day >= 1 && day <= 31) ? day : 0;
    }

    return 0;
  }

  /**
   * Mengonversi string tanggal dan/atau waktu menjadi menit (untuk fallback CSV log waktu).
   */
  function parseDateTimeToMinutes(dtStr) {
    if (!dtStr) return NaN;
    var s = String(dtStr).trim();
    if (!s) return NaN;

    // Cek format jam saja: HH:MM(:SS)? (AM|PM)?
    var timeOnly = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(s);
    if (timeOnly) {
      var h = parseInt(timeOnly[1], 10);
      var m = parseInt(timeOnly[2], 10);
      var sec = timeOnly[3] ? parseInt(timeOnly[3], 10) : 0;
      var ampm = timeOnly[4] ? timeOnly[4].toUpperCase() : '';
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      if (h >= 0 && h <= 24 && m >= 0 && m < 60 && sec >= 0 && sec < 60) {
        return h * 60 + m + sec / 60;
      }
      return NaN;
    }

    // Cek ISO: YYYY-MM-DD[ T]HH:MM(:SS)?
    var iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?/i.exec(s);
    if (iso) {
      var yr = parseInt(iso[1], 10);
      var mo = parseInt(iso[2], 10) - 1;
      var da = parseInt(iso[3], 10);
      var hr = iso[4] ? parseInt(iso[4], 10) : 0;
      var mi = iso[5] ? parseInt(iso[5], 10) : 0;
      var se = iso[6] ? parseInt(iso[6], 10) : 0;
      var ap = iso[7] ? iso[7].toUpperCase() : '';
      if (ap === 'PM' && hr < 12) hr += 12;
      if (ap === 'AM' && hr === 12) hr = 0;
      var ms = Date.UTC(yr, mo, da, hr, mi, se);
      return Number.isFinite(ms) ? ms / 60000 : NaN;
    }

    // Cek M/D/YYYY H:MM(:SS)? (AM|PM)?
    var us = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?/i.exec(s);
    if (us) {
      var p1 = parseInt(us[1], 10);
      var p2 = parseInt(us[2], 10);
      var y = parseInt(us[3], 10);
      if (y < 100) y += 2000;
      var monthIdx = (p1 > 12 && p2 <= 12) ? (p2 - 1) : (p1 - 1);
      var dayNum = (p1 > 12 && p2 <= 12) ? p1 : p2;
      var hh = us[4] ? parseInt(us[4], 10) : 0;
      var mm = us[5] ? parseInt(us[5], 10) : 0;
      var ss = us[6] ? parseInt(us[6], 10) : 0;
      var meridiem = us[7] ? us[7].toUpperCase() : '';
      if (meridiem === 'PM' && hh < 12) hh += 12;
      if (meridiem === 'AM' && hh === 12) hh = 0;
      var utcMs = Date.UTC(y, monthIdx, dayNum, hh, mm, ss);
      return Number.isFinite(utcMs) ? utcMs / 60000 : NaN;
    }

    var parsed = Date.parse(s);
    return Number.isFinite(parsed) ? parsed / 60000 : NaN;
  }

  function normHeaderName(raw) {
    return stripQuotes(stripBOM(raw)).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  function scoreLatHeader(norm) {
    if (norm === 'lat' || norm === 'latitude' || norm === 'lintang') return 100;
    if (norm === 'start_lat' || norm === 'pickup_lat' || norm === 'pickup_latitude' || norm === 'start_latitude') return 95;
    if (norm === 'dropoff_lat' || norm === 'dropoff_latitude' || norm === 'end_lat') return 80;
    if (/(^|_)lat(itude)?($|_)/.test(norm) && norm.indexOf('plate') === -1 && norm.indexOf('relat') === -1) return 70;
    return 0;
  }

  function scoreLonHeader(norm) {
    if (norm === 'lon' || norm === 'lng' || norm === 'long' || norm === 'longitude' || norm === 'bujur') return 100;
    if (norm === 'start_lng' || norm === 'start_lon' || norm === 'pickup_lon' || norm === 'pickup_lng' || norm === 'pickup_longitude') return 95;
    if (norm === 'dropoff_lon' || norm === 'dropoff_lng' || norm === 'dropoff_longitude' || norm === 'end_lng' || norm === 'end_lon') return 80;
    if (/(^|_)(lon|lng|longitude)($|_)/.test(norm) && norm.indexOf('belong') === -1) return 70;
    return 0;
  }

  function scoreNumericHeader(norm) {
    if (!norm) return 0;
    if (/(dist|jarak|km|mile|trip|fare|price|harga|amount|cost|biaya|duration|durasi|value|nilai|score|skor)/.test(norm)) {
      return 60;
    }
    if (/(vehicle|kendaraan|speed|kecepatan|total|count|jumlah|qty|weight|berat|revenue|sales)/.test(norm)) {
      return 45;
    }
    if (/(location|zone|area|id|no|num|number|kode|code|rank|index)/.test(norm)) {
      return 25;
    }
    return 10;
  }

  /**
   * Menganalisis sampel baris awal CSV untuk menentukan pemisah, header, dan mode pembacaan:
   * - 'geo'     : kolom lintang & bujur (Haversine ke Times Square, km)
   * - 'numeric' : kolom numerik utama (mis. trips, locationID, Number of Trips, dll.)
   * - 'time'    : kolom tanggal/waktu dikonversi menjadi menit
   * - 'derived' : fallback kunci numerik dari angka pertama atau teks baris
   */
  function detectCsvSchema(sampleLines) {
    var delim = detectDelimiter(sampleLines);
    var firstParts = splitCsvLine(sampleLines[0], delim);
    var colCount = firstParts.length;

    // Tentukan apakah baris pertama adalah header
    var firstNumCount = 0;
    var firstDateCount = 0;
    var hasAlphaHeader = false;
    for (var h0 = 0; h0 < colCount; h0++) {
      var cell0 = stripQuotes(stripBOM(firstParts[h0]));
      if (!cell0) continue;
      if (Number.isFinite(parseStrictNumber(cell0, delim))) {
        firstNumCount++;
      } else if (Number.isFinite(parseDateTimeToMinutes(cell0))) {
        firstDateCount++;
      } else if (/[a-zA-Z]/.test(cell0)) {
        hasAlphaHeader = true;
      }
    }

    var hasHeader = hasAlphaHeader && (firstNumCount + firstDateCount === 0);
    if (!hasHeader && sampleLines.length >= 2) {
      // Cek apakah baris pertama memiliki nama header koordinat/waktu meski ada kolom kosong
      for (var hChk = 0; hChk < colCount; hChk++) {
        var nChk = normHeaderName(firstParts[hChk]);
        if (scoreLatHeader(nChk) > 0 || scoreLonHeader(nChk) > 0 ||
            nChk === 'date' || nChk === 'time' || nChk === 'date_time' || nChk === 'trips' || nChk === 'locationid') {
          hasHeader = true;
          break;
        }
      }
    }

    var headers = [];
    for (var c = 0; c < colCount; c++) {
      var hName = hasHeader ? stripQuotes(stripBOM(firstParts[c])) : '';
      headers.push(hName || ('Kolom ' + (c + 1)));
    }

    var dataStart = hasHeader ? 1 : 0;
    var sampleData = [];
    var maxSample = Math.min(sampleLines.length, dataStart + 120);
    for (var r = dataStart; r < maxSample; r++) {
      var p = splitCsvLine(sampleLines[r], delim);
      if (p.length > colCount) {
        for (var extra = colCount; extra < p.length; extra++) {
          headers.push('Kolom ' + (extra + 1));
        }
        colCount = p.length;
      }
      sampleData.push(p);
    }

    // Identifikasi kolom tanggal, waktu, base/kategori, serta kandidat Lat/Lon dari header
    var bestLatIdx = -1, bestLatScore = 0;
    var bestLonIdx = -1, bestLonScore = 0;
    var dtIdx = -1, timeIdx = -1, baseIdx = -1;

    if (hasHeader) {
      for (var i = 0; i < headers.length; i++) {
        var norm = normHeaderName(headers[i]);
        var ls = scoreLatHeader(norm);
        if (ls > bestLatScore) { bestLatScore = ls; bestLatIdx = i; }
        var lons = scoreLonHeader(norm);
        if (lons > bestLonScore) { bestLonScore = lons; bestLonIdx = i; }

        if (norm === 'time' || norm === 'pickup_time' || norm === 'waktu') {
          if (timeIdx === -1) timeIdx = i;
        } else if (norm.indexOf('date') !== -1 || norm.indexOf('time') !== -1 || norm.indexOf('tgl') !== -1) {
          if (dtIdx === -1) dtIdx = i;
        }

        if (baseIdx === -1 && /(base|dispatch|vendor|company|cab|name|nama|city|state|address|alamat|street|status|kategori|category)/.test(norm)) {
          baseIdx = i;
        }
      }
    } else if (colCount >= 2) {
      // Headerless: deteksi pasangan Lat/Lon otomatis dari pola desimal koordinat
      for (var ca = 0; ca < colCount && bestLatIdx === -1; ca++) {
        for (var cb = 0; cb < colCount; cb++) {
          if (ca === cb) continue;
          var validGeo = 0;
          var hasDecimal = false;
          for (var sIdx = 0; sIdx < sampleData.length; sIdx++) {
            var va = parseStrictNumber(sampleData[sIdx][ca], delim);
            var vb = parseStrictNumber(sampleData[sIdx][cb], delim);
            if (isValidCoord(va, vb)) {
              validGeo++;
              if (Math.floor(va) !== va || Math.floor(vb) !== vb) hasDecimal = true;
            }
          }
          if (validGeo >= Math.max(1, sampleData.length * 0.6) && hasDecimal) {
            bestLatIdx = ca;
            bestLonIdx = cb;
            break;
          }
        }
      }
      // Cari kolom tanggal untuk headerless
      for (var cd = 0; cd < colCount; cd++) {
        if (cd === bestLatIdx || cd === bestLonIdx) continue;
        if (sampleData.length > 0 && Number.isFinite(parseDateTimeToMinutes(stripQuotes(sampleData[0][cd])))) {
          dtIdx = cd;
          break;
        }
      }
      for (var cb2 = 0; cb2 < colCount; cb2++) {
        if (cb2 !== bestLatIdx && cb2 !== bestLonIdx && cb2 !== dtIdx) {
          baseIdx = cb2;
          break;
        }
      }
    }

    // Verifikasi apakah pasangan Lat/Lon benar-benar berisi koordinat valid
    if (bestLatIdx !== -1 && bestLonIdx !== -1 && bestLatIdx !== bestLonIdx) {
      var geoHits = 0;
      for (var g = 0; g < sampleData.length; g++) {
        var glat = parseStrictNumber(sampleData[g][bestLatIdx], delim);
        var glon = parseStrictNumber(sampleData[g][bestLonIdx], delim);
        if (isValidCoord(glat, glon)) geoHits++;
      }
      if (geoHits > 0) {
        return {
          delim: delim,
          hasHeader: hasHeader,
          headers: headers,
          mode: 'geo',
          latIdx: bestLatIdx,
          lonIdx: bestLonIdx,
          dtIdx: dtIdx,
          timeIdx: timeIdx,
          baseIdx: baseIdx,
          valIdx: -1,
          valueLabel: 'Jarak ke Times Square (km)',
          valueShortLabel: 'Jarak (km)',
          valueUnit: 'km',
          timeOriginMin: 0
        };
      }
    }

    // Mode 2: Cari kolom numerik terbaik pada sampel data
    var bestValIdx = -1;
    var bestValScore = -1;
    for (var col = 0; col < colCount; col++) {
      if (col === dtIdx || col === timeIdx) continue;
      var nonEmpty = 0;
      var numValid = 0;
      var seenVals = Object.create(null);
      var distinct = 0;
      for (var k = 0; k < sampleData.length; k++) {
        var raw = sampleData[k][col];
        var cleaned = stripQuotes(raw);
        if (!cleaned) continue;
        nonEmpty++;
        var num = parseStrictNumber(cleaned, delim);
        if (Number.isFinite(num)) {
          numValid++;
          var key = String(num);
          if (!seenVals[key]) {
            seenVals[key] = true;
            distinct++;
          }
        }
      }
      if (nonEmpty > 0 && numValid >= Math.max(1, nonEmpty * 0.5)) {
        var normCol = normHeaderName(headers[col]);
        var sc = scoreNumericHeader(normCol) + (distinct > 1 ? 30 : 0) + Math.log(distinct + 1) * 5;
        if (sc > bestValScore) {
          bestValScore = sc;
          bestValIdx = col;
        }
      }
    }

    // Pastikan baseIdx tidak bentrok dengan valIdx/dtIdx; jika belum ada, ambil kolom teks pertama
    if (baseIdx === bestValIdx || baseIdx === dtIdx || baseIdx === timeIdx) {
      baseIdx = -1;
    }
    if (baseIdx === -1) {
      for (var bt = 0; bt < colCount; bt++) {
        if (bt === bestValIdx || bt === dtIdx || bt === timeIdx) continue;
        if (sampleData.length > 0 && stripQuotes(sampleData[0][bt]) !== '') {
          baseIdx = bt;
          break;
        }
      }
    }

    if (bestValIdx !== -1) {
      var valName = headers[bestValIdx] || ('Kolom ' + (bestValIdx + 1));
      return {
        delim: delim,
        hasHeader: hasHeader,
        headers: headers,
        mode: 'numeric',
        latIdx: -1,
        lonIdx: -1,
        dtIdx: dtIdx,
        timeIdx: timeIdx,
        baseIdx: baseIdx,
        valIdx: bestValIdx,
        valueLabel: valName,
        valueShortLabel: valName,
        valueUnit: '',
        timeOriginMin: 0
      };
    }

    // Mode 3: Fallback ke timestamp tanggal/waktu (mis. file log alamat tanpa Lat/Lon)
    if (dtIdx === -1 && timeIdx === -1) {
      for (var dc = 0; dc < colCount; dc++) {
        if (sampleData.length > 0 && Number.isFinite(parseDateTimeToMinutes(stripQuotes(sampleData[0][dc])))) {
          dtIdx = dc;
          break;
        }
      }
    }

    if (dtIdx !== -1 || timeIdx !== -1) {
      var timeHits = 0;
      var minTime = Infinity;
      for (var t = 0; t < sampleData.length; t++) {
        var combined = combineDateTimeCells(sampleData[t], dtIdx, timeIdx);
        var mins = parseDateTimeToMinutes(combined);
        if (Number.isFinite(mins)) {
          timeHits++;
          if (mins < minTime) minTime = mins;
        }
      }
      if (timeHits > 0) {
        // Normalkan terhadap awal hari tanggal terkecil agar nilainya ringkas (menit)
        var originMin = minTime > 1440 ? Math.floor(minTime / 1440) * 1440 : 0;
        return {
          delim: delim,
          hasHeader: hasHeader,
          headers: headers,
          mode: 'time',
          latIdx: -1,
          lonIdx: -1,
          dtIdx: dtIdx,
          timeIdx: timeIdx,
          baseIdx: baseIdx,
          valIdx: -1,
          valueLabel: 'Waktu (menit)',
          valueShortLabel: 'Waktu (mnt)',
          valueUnit: 'mnt',
          timeOriginMin: originMin
        };
      }
    }

    // Mode 4: Fallback terakhir untuk CSV teks murni (ekstrak angka pertama atau panjang/kode teks)
    var fallbackCol = baseIdx !== -1 ? baseIdx : 0;
    return {
      delim: delim,
      hasHeader: hasHeader,
      headers: headers,
      mode: 'derived',
      latIdx: -1,
      lonIdx: -1,
      dtIdx: dtIdx,
      timeIdx: timeIdx,
      baseIdx: fallbackCol,
      valIdx: fallbackCol,
      valueLabel: 'Nilai Ekstraksi (' + (headers[fallbackCol] || 'Kolom 1') + ')',
      valueShortLabel: 'Nilai',
      valueUnit: '',
      timeOriginMin: 0
    };
  }

  function combineDateTimeCells(parts, dtIdx, timeIdx) {
    var d = (dtIdx !== -1 && dtIdx < parts.length) ? stripQuotes(parts[dtIdx]) : '';
    var t = (timeIdx !== -1 && timeIdx < parts.length) ? stripQuotes(parts[timeIdx]) : '';
    if (d && t && dtIdx !== timeIdx) return d + ' ' + t;
    return d || t;
  }

  function extractRowBySchema(parts, schema) {
    var dt = combineDateTimeCells(parts, schema.dtIdx, schema.timeIdx);
    var base = (schema.baseIdx !== -1 && schema.baseIdx < parts.length) ? stripQuotes(parts[schema.baseIdx]) : '';

    if (schema.mode === 'geo') {
      if (parts.length <= schema.latIdx || parts.length <= schema.lonIdx) return null;
      var lat = parseStrictNumber(parts[schema.latIdx], schema.delim);
      var lon = parseStrictNumber(parts[schema.lonIdx], schema.delim);
      if (!isValidCoord(lat, lon)) return null;
      var dist = haversine(lat, lon, TIMES_SQUARE.lat, TIMES_SQUARE.lon);
      if (!Number.isFinite(dist)) return null;
      return { dt: dt, lat: lat, lon: lon, base: base, dist: dist };
    }

    if (schema.mode === 'numeric') {
      if (parts.length <= schema.valIdx) return null;
      var val = parseStrictNumber(parts[schema.valIdx], schema.delim);
      if (!Number.isFinite(val)) return null;
      return { dt: dt, lat: null, lon: null, base: base, dist: val };
    }

    if (schema.mode === 'time') {
      var mins = parseDateTimeToMinutes(dt);
      if (!Number.isFinite(mins)) return null;
      var rel = mins - schema.timeOriginMin;
      return { dt: dt, lat: null, lon: null, base: base, dist: rel };
    }

    // Mode derived: ekstrak angka pertama di baris atau skor karakter teks
    var txt = (schema.valIdx !== -1 && schema.valIdx < parts.length) ? stripQuotes(parts[schema.valIdx]) : '';
    if (!txt) {
      for (var i = 0; i < parts.length; i++) {
        var s = stripQuotes(parts[i]);
        if (s) { txt = s; break; }
      }
    }
    if (!txt) return null;
    var numMatch = /-?\d+(?:\.\d+)?/.exec(txt);
    var derivedVal;
    if (numMatch) {
      derivedVal = Number(numMatch[0]);
    } else {
      var acc = 0;
      var lim = Math.min(txt.length, 6);
      for (var ch = 0; ch < lim; ch++) {
        acc = acc * 256 + (txt.charCodeAt(ch) & 0xFF);
      }
      derivedVal = acc;
    }
    if (!Number.isFinite(derivedVal)) return null;
    return { dt: dt, lat: null, lon: null, base: base || txt, dist: derivedVal };
  }

  function buildDatasetMeta(schema, validCount, totalLines, invalid, truncated) {
    return {
      totalLines: totalLines,
      invalid: invalid,
      validCount: validCount,
      truncated: Boolean(truncated),
      mode: schema.mode,
      hasGeo: schema.mode === 'geo',
      missingLatLon: schema.mode !== 'geo',
      valueLabel: schema.valueLabel,
      valueShortLabel: schema.valueShortLabel,
      valueUnit: schema.valueUnit,
      colHeaders: {
        dt: schema.dtIdx !== -1 ? schema.headers[schema.dtIdx] : (schema.timeIdx !== -1 ? schema.headers[schema.timeIdx] : 'Date/Time'),
        lat: schema.latIdx !== -1 ? schema.headers[schema.latIdx] : 'Lat',
        lon: schema.lonIdx !== -1 ? schema.headers[schema.lonIdx] : 'Lon',
        base: schema.baseIdx !== -1 ? schema.headers[schema.baseIdx] : 'Kategori',
        value: schema.valueLabel
      }
    };
  }

  /**
   * Parser universal CSV (sinkron) — mendukung GPS Haversine (Uber, Lyft, dll.),
   * kolom numerik umum (FOIL, Jan-June 2015, FHV, dll.), log waktu, serta delimiter otomatis.
   */
  function parseUberCSV(text) {
    var cleanText = stripBOM(String(text || ''));
    var lines = cleanText.split(/\r?\n/);

    var sampleLines = [];
    var firstNonEmptyIdx = -1;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (ln.trim() === '') continue;
      if (firstNonEmptyIdx === -1) firstNonEmptyIdx = i;
      sampleLines.push(ln);
      if (sampleLines.length >= 125) break;
    }

    if (sampleLines.length === 0) {
      return {
        rows: [],
        previewRows: [],
        distances: new Float64Array(0),
        totalLines: 0,
        invalid: 0,
        validCount: 0,
        truncated: false,
        mode: 'geo',
        hasGeo: false,
        missingLatLon: true,
        valueLabel: 'Jarak ke Times Square (km)',
        valueShortLabel: 'Jarak (km)',
        valueUnit: 'km',
        colHeaders: { dt: 'Date/Time', lat: 'Lat', lon: 'Lon', base: 'Base', value: 'Jarak ke Times Square (km)' }
      };
    }

    var schema = detectCsvSchema(sampleLines);
    var startIdx = schema.hasHeader ? (firstNonEmptyIdx + 1) : firstNonEmptyIdx;
    var rows = [];
    var rawDistances = [];
    var totalLines = 0;
    var invalid = 0;

    for (var r = startIdx; r < lines.length; r++) {
      var line = lines[r];
      if (!line || line.trim() === '') continue;
      totalLines++;
      var parts = splitCsvLine(line, schema.delim);
      var item = extractRowBySchema(parts, schema);
      if (!item) {
        invalid++;
        continue;
      }
      rows.push(item);
      rawDistances.push(item.dist);
    }

    var meta = buildDatasetMeta(schema, rows.length, totalLines, invalid, false);
    meta.rows = rows;
    meta.previewRows = rows.slice(0, PREVIEW_LIMIT);
    meta.distances = Float64Array.from(rawDistances);
    return meta;
  }

  /**
   * Parser streaming berbasis potongan (chunk 4 MB) untuk unggahan file CSV browser
   * berukuran kecil hingga sangat besar (> 500 MB) tanpa membekukan tab atau kehabisan RAM.
   */
  async function parseCsvFileStream(file, onProgress) {
    var CHUNK_SIZE = 4 * 1024 * 1024;
    var totalSize = file.size || 0;
    var offset = 0;
    var decoder = new TextDecoder('utf-8');
    var leftover = '';
    var isFirstChunk = true;

    // Tahap 1: baca sampel awal untuk mendeteksi skema kolom secara akurat
    var headSlice = file.slice(0, Math.min(totalSize, 256 * 1024));
    var headBuf = await headSlice.arrayBuffer();
    var headText = stripBOM(decoder.decode(headBuf, { stream: false }));
    var headRawLines = headText.split(/\r?\n/);
    var sampleLines = [];
    for (var sh = 0; sh < headRawLines.length; sh++) {
      if (headRawLines[sh].trim() !== '') {
        sampleLines.push(headRawLines[sh]);
        if (sampleLines.length >= 125) break;
      }
    }

    if (sampleLines.length === 0) {
      return parseUberCSV('');
    }

    var schema = detectCsvSchema(sampleLines);
    var skipHeaderPending = schema.hasHeader;

    // Buffer ringan: nilai sort di Float64Array, pratinjau 20 baris, sampel visual <= 5000 baris,
    // dan ringkasan kolom dihitung langsung (tanpa menyimpan 1 juta objek JS di heap)
    var cap = 65536;
    var distBuf = new Float64Array(cap);
    var validCount = 0;
    var totalLines = 0;
    var invalid = 0;
    var truncated = false;

    var previewRows = [];
    var scatterRows = [];
    var latSample = [];
    var lonSample = [];
    var dayCounts = new Array(31);
    for (var d = 0; d < 31; d++) dayCounts[d] = 0;
    var baseMap = Object.create(null);
    var baseKeyCount = 0;
    var baseOverflowCount = 0;

    function appendDistance(val) {
      if (validCount >= cap) {
        var nextCap = Math.min(MAX_STREAM_ROWS, cap * 2);
        var grown = new Float64Array(nextCap);
        grown.set(distBuf);
        distBuf = grown;
        cap = nextCap;
      }
      distBuf[validCount] = val;
      validCount++;
    }

    function processLine(rawLine) {
      if (!rawLine) return;
      var line = rawLine.charCodeAt(rawLine.length - 1) === 13 ? rawLine.slice(0, -1) : rawLine;
      if (line.trim() === '') return;

      if (skipHeaderPending) {
        skipHeaderPending = false;
        return;
      }

      if (validCount >= MAX_STREAM_ROWS) {
        truncated = true;
        return;
      }

      totalLines++;
      var parts = splitCsvLine(line, schema.delim);
      var item = extractRowBySchema(parts, schema);
      if (!item) {
        invalid++;
        return;
      }

      appendDistance(item.dist);

      if (previewRows.length < PREVIEW_LIMIT) {
        previewRows.push(item);
      }

      // Reservoir sampling ringan untuk peta sebaran & histogram lat/lon
      if (scatterRows.length < MAX_SCATTER_POINTS) {
        scatterRows.push(item);
        if (item.lat !== null && item.lon !== null) {
          latSample.push(item.lat);
          lonSample.push(item.lon);
        }
      } else if ((validCount & 63) === 0) {
        var slot = validCount % MAX_SCATTER_POINTS;
        scatterRows[slot] = item;
        if (item.lat !== null && item.lon !== null) {
          latSample[slot] = item.lat;
          lonSample[slot] = item.lon;
        }
      }

      var dayNum = extractDayOfMonth(item.dt);
      if (dayNum >= 1 && dayNum <= 31) {
        dayCounts[dayNum - 1]++;
      }

      var b = item.base || '(kosong)';
      if (baseMap[b] !== undefined) {
        baseMap[b]++;
      } else if (baseKeyCount < 500) {
        baseMap[b] = 1;
        baseKeyCount++;
      } else {
        baseOverflowCount++;
      }
    }

    // Tahap 2: streaming seluruh berkas per chunk 4 MB
    var streamDecoder = new TextDecoder('utf-8');
    while (offset < totalSize && !truncated) {
      var end = Math.min(offset + CHUNK_SIZE, totalSize);
      var slice = file.slice(offset, end);
      var buf = await slice.arrayBuffer();
      var textChunk = streamDecoder.decode(buf, { stream: end < totalSize });
      if (isFirstChunk) {
        textChunk = stripBOM(textChunk);
        isFirstChunk = false;
      }

      var combined = leftover + textChunk;
      var start = 0;
      var nlIdx = combined.indexOf('\n');
      while (nlIdx !== -1 && !truncated) {
        processLine(combined.slice(start, nlIdx));
        start = nlIdx + 1;
        nlIdx = combined.indexOf('\n', start);
      }
      leftover = combined.slice(start);
      offset = end;

      if (typeof onProgress === 'function') {
        var pct = totalSize > 0 ? Math.min(99, Math.round((offset / totalSize) * 100)) : 100;
        onProgress(pct, validCount);
      }
      await new Promise(function (resolve) { setTimeout(resolve, 0); });
    }

    if (!truncated && leftover.trim() !== '') {
      processLine(leftover);
    }

    var distances = distBuf.subarray(0, validCount);
    // Buat salinan ketat agar memori berlebih dilepas
    var exactDistances = new Float64Array(validCount);
    exactDistances.set(distances);

    // Susun ringkasan base/kategori
    var baseEntries = Object.keys(baseMap).map(function (k) {
      return {
        base: k,
        count: baseMap[k],
        pct: validCount > 0 ? Math.round((baseMap[k] / validCount) * 100) : 0
      };
    });
    baseEntries.sort(function (a, b) { return b.count - a.count; });
    var baseTop = baseEntries.slice(0, 2);
    var otherCount = baseOverflowCount;
    for (var j = 2; j < baseEntries.length; j++) {
      otherCount += baseEntries[j].count;
    }

    var colSummary = {
      dayCounts: dayCounts,
      latHist: schema.mode === 'geo' ? buildHistogram(latSample, 30) : null,
      lonHist: schema.mode === 'geo' ? buildHistogram(lonSample, 30) : null,
      distHist: buildHistogram(exactDistances, 30),
      baseTop: baseTop,
      baseOther: {
        count: otherCount,
        pct: validCount > 0 ? Math.round((otherCount / validCount) * 100) : 0
      }
    };

    var meta = buildDatasetMeta(schema, validCount, totalLines, invalid, truncated);
    meta.rows = scatterRows;
    meta.previewRows = previewRows;
    meta.distances = exactDistances;
    meta.colSummary = colSummary;
    return meta;
  }

  /**
   * Mengonversi objek sampel prabangun (window.UBER_SAMPLE) menjadi struktur dataset standar.
   */
  function fromSampleObject(obj) {
    var srcRows = (obj && Array.isArray(obj.rows)) ? obj.rows : [];
    var rows = new Array(srcRows.length);
    var distances = new Float64Array(srcRows.length);
    var validIdx = 0;
    var invalid = 0;
    var tsLat = TIMES_SQUARE.lat;
    var tsLon = TIMES_SQUARE.lon;

    for (var i = 0; i < srcRows.length; i++) {
      var r = srcRows[i];
      var dt = String(r[0]);
      var lat = Number(r[1]);
      var lon = Number(r[2]);
      var base = String(r[3]);
      if (!isValidCoord(lat, lon)) {
        invalid++;
        continue;
      }
      var dist = haversine(lat, lon, tsLat, tsLon);
      rows[validIdx] = { dt: dt, lat: lat, lon: lon, base: base, dist: dist };
      distances[validIdx] = dist;
      validIdx++;
    }

    if (validIdx !== srcRows.length) {
      rows.length = validIdx;
      distances = distances.slice(0, validIdx);
    }

    return {
      rows: rows,
      previewRows: rows.slice(0, PREVIEW_LIMIT),
      distances: distances,
      totalLines: srcRows.length,
      invalid: invalid,
      validCount: validIdx,
      truncated: false,
      mode: 'geo',
      hasGeo: true,
      missingLatLon: false,
      valueLabel: 'Jarak ke Times Square (km)',
      valueShortLabel: 'Jarak (km)',
      valueUnit: 'km',
      colHeaders: { dt: 'Date/Time', lat: 'Lat', lon: 'Lon', base: 'Base', value: 'Jarak ke Times Square (km)' }
    };
  }

  /**
   * Menghasilkan distribusi normal standar menggunakan metode Box-Muller.
   */
  function gaussianRandom(rng) {
    var u1 = rng();
    var u2 = rng();
    if (u1 < 1e-12) u1 = 1e-12;
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  /**
   * Menghasilkan data simulasi koordinat penjemputan Uber di New York City
   * (klaster Midtown, Downtown, Brooklyn, Queens/LGA, dan JFK) sebagai fallback.
   */
  function generateSimulatedData(count, seed) {
    var n = (typeof count === 'number' && count >= 1) ? Math.floor(count) : 20000;
    var rng = mulberry32(seed !== undefined ? seed : 2014);

    var clusters = [
      { lat: 40.7580, lon: -73.9855, sdLat: 0.015, sdLon: 0.015, weight: 0.42 },
      { lat: 40.7180, lon: -74.0020, sdLat: 0.014, sdLon: 0.014, weight: 0.23 },
      { lat: 40.6892, lon: -73.9650, sdLat: 0.020, sdLon: 0.022, weight: 0.17 },
      { lat: 40.7680, lon: -73.8800, sdLat: 0.016, sdLon: 0.020, weight: 0.10 },
      { lat: 40.6413, lon: -73.7781, sdLat: 0.012, sdLon: 0.015, weight: 0.08 }
    ];

    var rows = new Array(n);
    var distances = new Float64Array(n);
    var tsLat = TIMES_SQUARE.lat;
    var tsLon = TIMES_SQUARE.lon;

    for (var i = 0; i < n; i++) {
      var p = rng();
      var acc = 0;
      var chosen = clusters[0];
      for (var c = 0; c < clusters.length; c++) {
        acc += clusters[c].weight;
        if (p <= acc) {
          chosen = clusters[c];
          break;
        }
      }

      var lat = chosen.lat + gaussianRandom(rng) * chosen.sdLat;
      var lon = chosen.lon + gaussianRandom(rng) * chosen.sdLon;
      if (lat < 40.50) lat = 40.50;
      if (lat > 40.95) lat = 40.95;
      if (lon < -74.30) lon = -74.30;
      if (lon > -73.70) lon = -73.70;

      lat = Math.round(lat * 10000) / 10000;
      lon = Math.round(lon * 10000) / 10000;

      var day = 1 + (i % 30);
      var hour = (i * 7) % 24;
      var minute = (i * 13) % 60;
      var dt = '4/' + day + '/2014 ' + hour + ':' + (minute < 10 ? '0' + minute : minute) + ':00';
      var dist = haversine(lat, lon, tsLat, tsLon);

      rows[i] = { dt: dt, lat: lat, lon: lon, base: 'SIM', dist: dist };
      distances[i] = dist;
    }

    return {
      rows: rows,
      previewRows: rows.slice(0, PREVIEW_LIMIT),
      distances: distances,
      totalLines: n,
      invalid: 0,
      validCount: n,
      truncated: false,
      mode: 'geo',
      hasGeo: true,
      missingLatLon: false,
      valueLabel: 'Jarak ke Times Square (km)',
      valueShortLabel: 'Jarak (km)',
      valueUnit: 'km',
      colHeaders: { dt: 'Date/Time', lat: 'Lat', lon: 'Lon', base: 'Base', value: 'Jarak ke Times Square (km)' }
    };
  }

  /**
   * Mengambil n sampel jarak secara acak tanpa pengembalian (partial Fisher-Yates).
   */
  function sampleDistances(pool, n, rng) {
    var total = pool.length;
    var clamped = false;
    var targetN = Math.floor(n);
    if (targetN < 0) targetN = 0;
    if (targetN > total) {
      targetN = total;
      clamped = true;
    }

    var randomFn = typeof rng === 'function' ? rng : Math.random;
    var indices = new Int32Array(total);
    for (var i = 0; i < total; i++) {
      indices[i] = i;
    }

    var result = new Array(targetN);
    for (var j = 0; j < targetN; j++) {
      var pick = j + Math.floor(randomFn() * (total - j));
      var tmp = indices[j];
      indices[j] = indices[pick];
      indices[pick] = tmp;
      result[j] = pool[indices[j]];
    }

    return {
      values: result,
      clamped: clamped,
      requestedN: n,
      actualN: targetN
    };
  }

  /**
   * Fisher-Yates shuffle di tempat untuk plain Array.
   */
  function shuffleInPlace(arr, rng) {
    var randomFn = typeof rng === 'function' ? rng : Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(randomFn() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Membentuk array uji sesuai skenario:
   * - 'acak'    : urutan diacak (Average Case)
   * - 'hampir'  : diurutkan naik terlebih dahulu, lalu ~5% elemen ditukar posisinya
   * - 'terurut' : diurutkan menaik (Worst Case untuk pivot elemen terakhir)
   */
  function buildScenario(sample, scenario, rng) {
    var randomFn = typeof rng === 'function' ? rng : Math.random;
    var n = sample.length;
    if (n === 0) return [];

    if (scenario === 'acak') {
      var arrAcak = sample.slice();
      return shuffleInPlace(arrAcak, randomFn);
    }

    var sortedTyped = Float64Array.from(sample).sort();
    var arr = Array.from(sortedTyped);

    if (scenario === 'terurut') {
      return arr;
    }

    if (scenario === 'hampir') {
      if (n >= 2) {
        var k = Math.max(1, Math.round((0.05 * n) / 2));
        for (var s = 0; s < k; s++) {
          var idxA = Math.floor(randomFn() * n);
          var idxB = Math.floor(randomFn() * n);
          if (idxA === idxB) {
            idxB = (idxA + 1) % n;
          }
          var tmp = arr[idxA];
          arr[idxA] = arr[idxB];
          arr[idxB] = tmp;
        }
      }
      return arr;
    }

    throw new Error('Skenario tidak dikenal: ' + scenario);
  }

  /**
   * Menghitung statistik deskriptif (min, max, rata-rata, median).
   */
  function computeStats(distances) {
    var n = distances.length;
    if (n === 0) {
      return { count: 0, min: 0, max: 0, mean: 0, median: 0 };
    }
    var sum = 0;
    var min = distances[0];
    var max = distances[0];
    for (var i = 0; i < n; i++) {
      var v = distances[i];
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    var sorted = Float64Array.from(distances).sort();
    var mid = Math.floor(n / 2);
    var median = (n % 2 === 1) ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return {
      count: n,
      min: min,
      max: max,
      mean: sum / n,
      median: median
    };
  }

  function buildHistogram(values, binCount) {
    var n = values.length;
    var bins = new Array(binCount);
    for (var b = 0; b < binCount; b++) bins[b] = 0;
    if (n === 0) {
      return { bins: bins, min: 0, max: 0, lo: 0, hi: 0 };
    }

    var sorted = Float64Array.from(values).sort();
    var min = sorted[0];
    var max = sorted[n - 1];
    var loIdx = Math.floor((n - 1) * 0.01);
    var hiIdx = Math.floor((n - 1) * 0.99);
    var lo = sorted[loIdx];
    var hi = sorted[hiIdx];
    if (hi <= lo) {
      lo = min;
      hi = max;
    }
    var span = hi - lo;

    for (var i = 0; i < n; i++) {
      var v = values[i];
      var idx = 0;
      if (span > 0) {
        idx = Math.floor(((v - lo) / span) * binCount);
        if (idx < 0) idx = 0;
        if (idx >= binCount) idx = binCount - 1;
      }
      bins[idx]++;
    }

    return { bins: bins, min: min, max: max, lo: lo, hi: hi };
  }

  /**
   * Menghitung ringkasan distribusi kolom untuk tampilan Data Explorer ala Kaggle.
   */
  function computeColumnSummary(rows) {
    var n = rows.length;
    var dayCounts = new Array(31);
    for (var d = 0; d < 31; d++) dayCounts[d] = 0;

    var lats = [];
    var lons = [];
    var dists = new Float64Array(n);
    var baseMap = Object.create(null);

    for (var i = 0; i < n; i++) {
      var r = rows[i];
      if (r.lat !== null && r.lat !== undefined && Number.isFinite(r.lat)) lats.push(r.lat);
      if (r.lon !== null && r.lon !== undefined && Number.isFinite(r.lon)) lons.push(r.lon);
      dists[i] = r.dist;

      var dayNum = extractDayOfMonth(r.dt);
      if (dayNum >= 1 && dayNum <= 31) {
        dayCounts[dayNum - 1]++;
      }

      var b = r.base || '(kosong)';
      baseMap[b] = (baseMap[b] || 0) + 1;
    }

    var baseEntries = Object.keys(baseMap).map(function (k) {
      return {
        base: k,
        count: baseMap[k],
        pct: n > 0 ? Math.round((baseMap[k] / n) * 100) : 0
      };
    });
    baseEntries.sort(function (a, b) { return b.count - a.count; });

    var baseTop = baseEntries.slice(0, 2);
    var otherCount = 0;
    for (var j = 2; j < baseEntries.length; j++) {
      otherCount += baseEntries[j].count;
    }
    var baseOther = {
      count: otherCount,
      pct: n > 0 ? Math.round((otherCount / n) * 100) : 0
    };

    return {
      dayCounts: dayCounts,
      latHist: lats.length > 0 ? buildHistogram(lats, 30) : null,
      lonHist: lons.length > 0 ? buildHistogram(lons, 30) : null,
      distHist: buildHistogram(dists, 30),
      baseTop: baseTop,
      baseOther: baseOther
    };
  }

  return {
    TIMES_SQUARE: TIMES_SQUARE,
    EARTH_RADIUS_KM: EARTH_RADIUS_KM,
    MAX_STREAM_ROWS: MAX_STREAM_ROWS,
    haversine: haversine,
    mulberry32: mulberry32,
    parseUberCSV: parseUberCSV,
    parseCsvFileStream: parseCsvFileStream,
    fromSampleObject: fromSampleObject,
    generateSimulatedData: generateSimulatedData,
    sampleDistances: sampleDistances,
    buildScenario: buildScenario,
    computeStats: computeStats,
    computeColumnSummary: computeColumnSummary
  };
}));
