(function () {
  'use strict';

  var QSData = window.QSData;
  var QSBench = window.QSBench;

  var VALID_TABS = ['ringkasan', 'dataset', 'eksperimen', 'teori'];

  var SCENARIO_LABELS = {
    acak: 'Acak (Average Case)',
    hampir: 'Hampir terurut (5% ditukar)',
    terurut: 'Sudah terurut (Worst Case)'
  };

  var state = {
    dataset: null,
    colSummary: null,
    activeSource: 'sample',
    fullCsvPath: null,
    results: [],
    activeTab: 'ringkasan',
    activeChartTab: 'acak',
    logScale: false,
    isRunning: false,
    chart: null
  };

  var el = {};
  var resizeTimer = null;

  function cacheElements() {
    el.sidenav = document.getElementById('sidenav');
    el.sidebarOverlay = document.getElementById('sidebar-overlay');
    el.btnMenuToggle = document.getElementById('btn-menu-toggle');
    el.coverCanvas = document.getElementById('cover-canvas');

    el.navLinks = document.querySelectorAll('.sidenav-link');
    el.tabItems = document.querySelectorAll('.tab-item');
    el.tabPanels = {
      ringkasan: document.getElementById('panel-ringkasan'),
      dataset: document.getElementById('panel-dataset'),
      eksperimen: document.getElementById('panel-eksperimen'),
      teori: document.getElementById('panel-teori')
    };

    el.datasetFileTitle = document.getElementById('dataset-file-title');
    el.datasetFileMeta = document.getElementById('dataset-file-meta');
    el.dropzone = document.getElementById('dropzone');
    el.csvFileInput = document.getElementById('csv-file-input');
    el.datasetAlert = document.getElementById('dataset-alert');
    el.sourceList = document.getElementById('source-list');
    el.btnSourceFull = document.getElementById('btn-source-full');
    el.fullCsvNote = document.getElementById('full-csv-note');

    el.histDt = document.getElementById('hist-dt');
    el.histLat = document.getElementById('hist-lat');
    el.histLon = document.getElementById('hist-lon');
    el.histDist = document.getElementById('hist-dist');
    el.footDt = document.getElementById('foot-dt');
    el.footLat = document.getElementById('foot-lat');
    el.footLon = document.getElementById('foot-lon');
    el.footDist = document.getElementById('foot-dist');
    el.listBase = document.getElementById('list-base');
    el.previewTbody = document.getElementById('preview-tbody');

    el.colHeadDt = document.getElementById('col-head-dt');
    el.colHeadLat = document.getElementById('col-head-lat');
    el.colHeadLon = document.getElementById('col-head-lon');
    el.colHeadBase = document.getElementById('col-head-base');
    el.colHeadVal = document.getElementById('col-head-val');

    el.thDt = document.getElementById('th-dt');
    el.thLat = document.getElementById('th-lat');
    el.thLon = document.getElementById('th-lon');
    el.thBase = document.getElementById('th-base');
    el.thVal = document.getElementById('th-val');

    el.statValid = document.getElementById('stat-valid');
    el.statInvalid = document.getElementById('stat-invalid');
    el.statMin = document.getElementById('stat-min');
    el.statMax = document.getElementById('stat-max');
    el.statMean = document.getElementById('stat-mean');
    el.statMedian = document.getElementById('stat-median');
    el.lblStatMin = document.getElementById('lbl-stat-min');
    el.lblStatMax = document.getElementById('lbl-stat-max');
    el.lblStatMean = document.getElementById('lbl-stat-mean');
    el.lblStatMedian = document.getElementById('lbl-stat-median');
    el.lblRefPoint = document.getElementById('lbl-ref-point');
    el.valRefPoint = document.getElementById('val-ref-point');

    el.selectScenario = document.getElementById('select-scenario');
    el.inputN = document.getElementById('input-n');
    el.inputRuns = document.getElementById('input-runs');
    el.inputSeed = document.getElementById('input-seed');
    el.inputNListNormal = document.getElementById('input-n-list-normal');
    el.inputNListSorted = document.getElementById('input-n-list-sorted');
    el.chkStressTest = document.getElementById('chk-stress-test');
    el.controlAlert = document.getElementById('control-alert');

    el.btnRunSingle = document.getElementById('btn-run-single');
    el.btnRunMulti = document.getElementById('btn-run-multi');
    el.btnClearResults = document.getElementById('btn-clear-results');
    el.progressWrapper = document.getElementById('progress-wrapper');
    el.progressText = document.getElementById('progress-text');
    el.progressPct = document.getElementById('progress-pct');
    el.progressFill = document.getElementById('progress-fill');

    el.btnExportCsv = document.getElementById('btn-export-csv');
    el.btnCopyTable = document.getElementById('btn-copy-table');
    el.tableAlert = document.getElementById('table-alert');
    el.resultsTbody = document.getElementById('results-tbody');

    el.btnDownloadPng = document.getElementById('btn-download-png');
    el.chartTabs = document.getElementById('chart-tabs');
    el.chkLogScale = document.getElementById('chk-log-scale');
    el.chartCanvas = document.getElementById('runtime-chart');
    el.chartFallback = document.getElementById('chart-fallback');
  }

  function formatInt(num) {
    return Number(num).toLocaleString('id-ID');
  }

  function formatNum(num, decimals) {
    return Number(num).toFixed(decimals).replace('.', ',');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showAlert(box, message) {
    if (!message) {
      box.className = 'alert hidden';
      box.textContent = '';
      return;
    }
    box.className = 'alert';
    box.textContent = message;
  }

  function yieldToUI() {
    return new Promise(function (resolve) {
      setTimeout(resolve, 0);
    });
  }

  /* ======================== NAVIGASI & SIDEBAR ======================== */

  function closeSidebar() {
    document.body.classList.remove('nav-open');
    if (el.btnMenuToggle) {
      el.btnMenuToggle.setAttribute('aria-expanded', 'false');
    }
  }

  function toggleSidebar() {
    var open = document.body.classList.toggle('nav-open');
    if (el.btnMenuToggle) {
      el.btnMenuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  function resolveHashTab() {
    var raw = (window.location.hash || '').replace('#', '').toLowerCase();
    return VALID_TABS.indexOf(raw) !== -1 ? raw : 'ringkasan';
  }

  function setActivePageTab(tabKey, updateHash) {
    if (VALID_TABS.indexOf(tabKey) === -1) tabKey = 'ringkasan';
    state.activeTab = tabKey;

    if (updateHash && window.location.hash !== '#' + tabKey) {
      window.location.hash = '#' + tabKey;
    }

    for (var i = 0; i < el.navLinks.length; i++) {
      var nl = el.navLinks[i];
      nl.classList.toggle('active', nl.getAttribute('data-nav') === tabKey);
    }

    for (var j = 0; j < el.tabItems.length; j++) {
      var ti = el.tabItems[j];
      var active = ti.getAttribute('data-tab-target') === tabKey;
      ti.classList.toggle('active', active);
      ti.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    for (var k = 0; k < VALID_TABS.length; k++) {
      var key = VALID_TABS[k];
      var panel = el.tabPanels[key];
      var isMatch = key === tabKey;
      panel.classList.toggle('active', isMatch);
      panel.hidden = !isMatch;
    }

    if (tabKey === 'dataset') {
      drawAllMiniVisuals();
    } else if (tabKey === 'eksperimen' && state.chart) {
      state.chart.resize();
    }
  }

  /* ======================== MINI HISTOGRAM & COVER ======================== */

  function drawBarCanvas(canvas, values) {
    if (!canvas || !canvas.getContext) return;
    var parent = canvas.parentElement;
    var cssW = parent ? parent.clientWidth : 150;
    if (cssW <= 0) cssW = 150;
    var cssH = 56;
    var dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Garis dasar
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cssH - 1);
    ctx.lineTo(cssW, cssH - 1);
    ctx.stroke();

    if (!values || values.length === 0) return;
    var maxVal = 0;
    for (var i = 0; i < values.length; i++) {
      if (values[i] > maxVal) maxVal = values[i];
    }
    if (maxVal === 0) return;

    var count = values.length;
    var step = cssW / count;
    var barW = Math.max(1, step - 1);
    var maxBarH = cssH - 6;

    ctx.fillStyle = '#9e9e9e';
    for (var j = 0; j < count; j++) {
      var h = (values[j] / maxVal) * maxBarH;
      if (values[j] > 0 && h < 1) h = 1;
      var x = j * step;
      var y = cssH - 1 - h;
      ctx.fillRect(x, y, barW, h);
    }
  }

  function drawCoverScatter(ds) {
    var canvas = el.coverCanvas;
    if (!canvas || !canvas.getContext) return;
    var cssW = 220;
    var cssH = 124;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#f7f7f7';
    ctx.fillRect(0, 0, cssW, cssH);

    var rows = ds && ds.rows ? ds.rows : null;
    if (!rows || rows.length === 0) return;

    // Jika dataset non-koordinat, tampilkan histogram distribusi nilai monokrom
    if (ds.hasGeo === false) {
      var bins = state.colSummary && state.colSummary.distHist ? state.colSummary.distHist.bins : null;
      if (!bins || bins.length === 0) return;
      var maxB = 0;
      for (var b = 0; b < bins.length; b++) {
        if (bins[b] > maxB) maxB = bins[b];
      }
      if (maxB === 0) return;
      var padH = 14;
      var drawW0 = cssW - padH * 2;
      var drawH0 = cssH - padH * 2;
      var step0 = drawW0 / bins.length;
      var barW0 = Math.max(1.5, step0 - 1.5);
      ctx.fillStyle = '#5f6368';
      for (var j = 0; j < bins.length; j++) {
        var h0 = (bins[j] / maxB) * drawH0;
        if (bins[j] > 0 && h0 < 2) h0 = 2;
        ctx.fillRect(padH + j * step0, cssH - padH - h0, barW0, h0);
      }
      return;
    }

    var minLat = 40.55;
    var maxLat = 40.95;
    var minLon = -74.10;
    var maxLon = -73.70;
    var inNyc = false;
    var step = Math.max(1, Math.floor(rows.length / 5000));

    var dataMinLat = Infinity, dataMaxLat = -Infinity;
    var dataMinLon = Infinity, dataMaxLon = -Infinity;
    for (var s = 0; s < rows.length; s += step) {
      var sr = rows[s];
      if (sr.lat === null || sr.lon === null) continue;
      if (sr.lat >= minLat && sr.lat <= maxLat && sr.lon >= minLon && sr.lon <= maxLon) {
        inNyc = true;
      }
      if (sr.lat < dataMinLat) dataMinLat = sr.lat;
      if (sr.lat > dataMaxLat) dataMaxLat = sr.lat;
      if (sr.lon < dataMinLon) dataMinLon = sr.lon;
      if (sr.lon > dataMaxLon) dataMaxLon = sr.lon;
    }

    if (!inNyc && Number.isFinite(dataMinLat) && Number.isFinite(dataMinLon)) {
      minLat = dataMinLat;
      maxLat = dataMaxLat > dataMinLat ? dataMaxLat : dataMinLat + 0.1;
      minLon = dataMinLon;
      maxLon = dataMaxLon > dataMinLon ? dataMaxLon : dataMinLon + 0.1;
    }

    var pad = 8;
    var drawW = cssW - pad * 2;
    var drawH = cssH - pad * 2;

    ctx.fillStyle = 'rgba(32, 33, 36, 0.35)';
    for (var i = 0; i < rows.length; i += step) {
      var r = rows[i];
      if (r.lat === null || r.lon === null) continue;
      if (r.lat < minLat || r.lat > maxLat || r.lon < minLon || r.lon > maxLon) continue;
      var x = pad + ((r.lon - minLon) / (maxLon - minLon)) * drawW;
      var y = pad + ((maxLat - r.lat) / (maxLat - minLat)) * drawH;
      ctx.fillRect(x, y, 1, 1);
    }

    // Penanda Times Square bila koordinat berada di area NYC
    if (inNyc) {
      var tsX = pad + ((QSData.TIMES_SQUARE.lon - minLon) / (maxLon - minLon)) * drawW;
      var tsY = pad + ((maxLat - QSData.TIMES_SQUARE.lat) / (maxLat - minLat)) * drawH;
      ctx.strokeStyle = '#202124';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(tsX, tsY, 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function renderColumnSummary(summary, ds) {
    if (!summary) return;
    var hasDay = false;
    for (var d = 0; d < summary.dayCounts.length; d++) {
      if (summary.dayCounts[d] > 0) { hasDay = true; break; }
    }
    drawBarCanvas(el.histDt, summary.dayCounts);
    el.footDt.innerHTML = hasDay ? '<span>Hari 1</span><span>Hari 31</span>' : '<span>-</span><span>-</span>';

    if (summary.latHist) {
      drawBarCanvas(el.histLat, summary.latHist.bins);
      el.footLat.innerHTML = '<span>' + summary.latHist.lo.toFixed(2) + '</span><span>' + summary.latHist.hi.toFixed(2) + '</span>';
    } else {
      drawBarCanvas(el.histLat, []);
      el.footLat.innerHTML = '<span>-</span><span>-</span>';
    }

    if (summary.lonHist) {
      drawBarCanvas(el.histLon, summary.lonHist.bins);
      el.footLon.innerHTML = '<span>' + summary.lonHist.lo.toFixed(2) + '</span><span>' + summary.lonHist.hi.toFixed(2) + '</span>';
    } else {
      drawBarCanvas(el.histLon, []);
      el.footLon.innerHTML = '<span>-</span><span>-</span>';
    }

    drawBarCanvas(el.histDist, summary.distHist.bins);
    var distDec = (ds && ds.mode === 'numeric' && Math.abs(summary.distHist.hi) >= 100) ? 0 : 1;
    el.footDist.innerHTML = '<span>' + formatNum(summary.distHist.lo, distDec) + '</span><span>' + formatNum(summary.distHist.hi, distDec) + '</span>';

    var baseHtml = '';
    for (var i = 0; i < summary.baseTop.length; i++) {
      var b = summary.baseTop[i];
      baseHtml += '<div class="base-row"><span>' + escapeHtml(b.base) + '</span><span>' + b.pct + '%</span></div>';
    }
    if (summary.baseOther && summary.baseOther.count > 0) {
      baseHtml += '<div class="base-row muted"><span>Lainnya (' + formatInt(summary.baseOther.count) + ')</span><span>' + summary.baseOther.pct + '%</span></div>';
    }
    el.listBase.innerHTML = baseHtml || '<div class="muted">-</div>';
  }

  function drawAllMiniVisuals() {
    drawCoverScatter(state.dataset);
    if (state.colSummary && state.activeTab === 'dataset') {
      renderColumnSummary(state.colSummary, state.dataset);
    }
  }

  /* ======================== DATASET ======================== */

  function markActiveSource(sourceKey) {
    state.activeSource = sourceKey;
    var items = el.sourceList.querySelectorAll('.source-item');
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      it.classList.toggle('active', it.getAttribute('data-source') === sourceKey);
    }
  }

  function formatValueCell(val, mode) {
    if (!Number.isFinite(val)) return '-';
    if (mode === 'geo') return val.toFixed(4);
    if (Math.floor(val) === val) return formatInt(val);
    return val.toFixed(4);
  }

  function formatStatValue(val, unit, mode) {
    var suffix = unit ? (' ' + unit) : '';
    if (mode === 'numeric' && Math.abs(val) >= 100 && Math.abs(val - Math.round(val)) < 1e-6) {
      return formatInt(Math.round(val)) + suffix;
    }
    return formatNum(val, 3) + suffix;
  }

  function renderPreview(rows, ds) {
    var list = (ds && ds.previewRows && ds.previewRows.length > 0) ? ds.previewRows : (rows || []);
    var count = Math.min(20, list.length);
    if (count === 0) {
      el.previewTbody.innerHTML = '<tr><td colspan="6" class="text-center muted">Tidak ada baris valid.</td></tr>';
      return;
    }
    var mode = ds && ds.mode ? ds.mode : 'geo';
    var html = '';
    for (var i = 0; i < count; i++) {
      var r = list[i];
      var latCell = (r.lat !== null && r.lat !== undefined && Number.isFinite(r.lat)) ? r.lat.toFixed(4) : '-';
      var lonCell = (r.lon !== null && r.lon !== undefined && Number.isFinite(r.lon)) ? r.lon.toFixed(4) : '-';
      html += '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(r.dt || '-') + '</td>' +
        '<td class="text-right">' + latCell + '</td>' +
        '<td class="text-right">' + lonCell + '</td>' +
        '<td>' + escapeHtml(r.base || '-') + '</td>' +
        '<td class="text-right">' + formatValueCell(r.dist, mode) + '</td>' +
        '</tr>';
    }
    el.previewTbody.innerHTML = html;
  }

  function setActiveDataset(ds, title, metaText, sourceKey, alertMsg) {
    state.dataset = ds;
    state.colSummary = ds.colSummary || QSData.computeColumnSummary(ds.rows);
    markActiveSource(sourceKey);

    var mode = ds.mode || 'geo';
    var unit = ds.valueUnit !== undefined ? ds.valueUnit : 'km';
    var headers = ds.colHeaders || {
      dt: 'Date/Time',
      lat: 'Lat',
      lon: 'Lon',
      base: 'Base',
      value: 'Jarak ke Times Square (km)'
    };

    if (el.colHeadDt) el.colHeadDt.textContent = headers.dt;
    if (el.colHeadLat) el.colHeadLat.textContent = headers.lat;
    if (el.colHeadLon) el.colHeadLon.textContent = headers.lon;
    if (el.colHeadBase) el.colHeadBase.textContent = headers.base;
    if (el.colHeadVal) el.colHeadVal.textContent = ds.valueShortLabel || headers.value;

    if (el.thDt) el.thDt.textContent = headers.dt;
    if (el.thLat) el.thLat.textContent = headers.lat;
    if (el.thLon) el.thLon.textContent = headers.lon;
    if (el.thBase) el.thBase.textContent = headers.base;
    if (el.thVal) el.thVal.textContent = ds.valueLabel || headers.value;

    var isGeo = mode === 'geo';
    if (el.lblStatMin) el.lblStatMin.textContent = isGeo ? 'Jarak minimum' : 'Nilai minimum';
    if (el.lblStatMax) el.lblStatMax.textContent = isGeo ? 'Jarak maksimum' : 'Nilai maksimum';
    if (el.lblStatMean) el.lblStatMean.textContent = isGeo ? 'Rata-rata jarak' : 'Rata-rata';
    if (el.lblStatMedian) el.lblStatMedian.textContent = isGeo ? 'Median jarak' : 'Median';
    if (el.lblRefPoint) el.lblRefPoint.textContent = isGeo ? 'Titik acuan' : 'Kolom diurutkan';
    if (el.valRefPoint) el.valRefPoint.textContent = isGeo ? '40.7580, -73.9855' : (ds.valueLabel || '-');

    var stats = QSData.computeStats(ds.distances);
    el.datasetFileTitle.textContent = title;
    el.datasetFileMeta.textContent = metaText;

    el.statValid.textContent = formatInt(stats.count);
    el.statInvalid.textContent = formatInt(ds.invalid);
    el.statMin.textContent = formatStatValue(stats.min, unit, mode);
    el.statMax.textContent = formatStatValue(stats.max, unit, mode);
    el.statMean.textContent = formatStatValue(stats.mean, unit, mode);
    el.statMedian.textContent = formatStatValue(stats.median, unit, mode);

    el.inputN.max = String(ds.distances.length);
    if (Number(el.inputN.value) > ds.distances.length) {
      el.inputN.value = String(ds.distances.length);
    }

    renderPreview(ds.rows, ds);
    drawCoverScatter(ds);
    renderColumnSummary(state.colSummary, ds);
    showAlert(el.datasetAlert, alertMsg || '');
  }

  function loadDefaultDataset() {
    if (window.UBER_SAMPLE && Array.isArray(window.UBER_SAMPLE.rows) && window.UBER_SAMPLE.rows.length > 0) {
      var ds = QSData.fromSampleObject(window.UBER_SAMPLE);
      setActiveDataset(
        ds,
        'uber-sample.js (Sampel Kaggle)',
        formatInt(ds.rows.length) + ' baris valid · 5 kolom terhitung',
        'sample',
        ''
      );
    } else {
      var sim = QSData.generateSimulatedData(20000, 2014);
      setActiveDataset(
        sim,
        'data-simulasi-nyc (Fallback)',
        formatInt(sim.rows.length) + ' titik simulasi NYC',
        'sim',
        'File sampel tidak ditemukan; menggunakan data simulasi NYC (20.000 titik).'
      );
    }
  }

  async function probeFullCsvAvailability() {
    if (window.location.protocol === 'file:') {
      el.btnSourceFull.disabled = true;
      el.fullCsvNote.classList.remove('hidden');
      return;
    }
    var candidates = ['uber-raw-data-apr14.csv', 'data/uber-raw-data-apr14.csv'];
    for (var i = 0; i < candidates.length; i++) {
      try {
        var res = await fetch(candidates[i], { method: 'HEAD' });
        if (res.ok) {
          state.fullCsvPath = candidates[i];
          el.btnSourceFull.disabled = false;
          el.fullCsvNote.classList.add('hidden');
          return;
        }
      } catch (e) {
        // lanjut kandidat berikutnya
      }
    }
    el.btnSourceFull.disabled = true;
    el.fullCsvNote.classList.remove('hidden');
  }

  async function loadFullCsvFromServer() {
    if (state.isRunning || !state.fullCsvPath) return;
    showAlert(el.datasetAlert, 'Mengunduh dan memproses ' + state.fullCsvPath + '...');
    el.btnSourceFull.disabled = true;

    try {
      var res = await fetch(state.fullCsvPath);
      if (!res.ok) {
        showAlert(el.datasetAlert, 'Kesalahan: Gagal memuat CSV lengkap dari server.');
        return;
      }
      var text = await res.text();
      await yieldToUI();
      var parsed = QSData.parseUberCSV(text);
      if (parsed.distances.length === 0) {
        showAlert(el.datasetAlert, 'Kesalahan: File CSV tidak memiliki baris data yang valid.');
        return;
      }
      setActiveDataset(
        parsed,
        'uber-raw-data-apr14.csv',
        formatInt(parsed.distances.length) + ' baris valid · ' + formatInt(parsed.invalid) + ' dibuang',
        'full',
        'CSV lengkap berhasil dimuat (' + formatInt(parsed.distances.length) + ' baris valid).'
      );
    } catch (err) {
      showAlert(el.datasetAlert, 'Kesalahan: ' + err.message);
    } finally {
      if (state.fullCsvPath) {
        el.btnSourceFull.disabled = false;
      }
    }
  }

  async function handleCsvFile(file) {
    if (!file || state.isRunning) return;
    showAlert(el.datasetAlert, 'Membaca file "' + file.name + '"...');

    try {
      var parsed;
      if (typeof QSData.parseCsvFileStream === 'function' && typeof file.slice === 'function') {
        parsed = await QSData.parseCsvFileStream(file, function (pct, count) {
          showAlert(
            el.datasetAlert,
            'Memproses "' + file.name + '" (' + pct + '% · ' + formatInt(count) + ' baris)...'
          );
        });
      } else {
        var text = await file.text();
        parsed = QSData.parseUberCSV(text);
      }

      if (!parsed || parsed.distances.length === 0) {
        showAlert(el.datasetAlert, 'Kesalahan: File "' + file.name + '" tidak berisi baris data yang dapat dibaca.');
        return;
      }

      var validN = parsed.distances.length;
      var truncNote = parsed.truncated ? ' (dibatasi ' + formatInt(validN) + ' baris dari file besar)' : '';
      var metaText = formatInt(validN) + ' baris valid · ' + formatInt(parsed.invalid) + ' dibuang';
      var okMsg = 'File "' + file.name + '" berhasil dimuat (' + formatInt(validN) + ' baris valid' + truncNote + ').';

      setActiveDataset(parsed, file.name, metaText, 'upload', okMsg);
    } catch (err) {
      showAlert(el.datasetAlert, 'Kesalahan saat membaca "' + file.name + '": ' + (err && err.message ? err.message : String(err)));
    }
  }

  /* ======================== EKSPERIMEN & TABEL ======================== */

  function getSelectedAlgorithm() {
    var checked = document.querySelector('input[name="algorithm"]:checked');
    return checked ? checked.value : 'keduanya';
  }

  function parseNList(str, maxPool) {
    var tokens = String(str || '').split(/[,;\s]+/);
    var list = [];
    var seen = {};
    var clampedAny = false;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i].trim();
      if (!t) continue;
      var val = parseInt(t, 10);
      if (!Number.isFinite(val) || val < 1) continue;
      if (val > maxPool) {
        val = maxPool;
        clampedAny = true;
      }
      if (!seen[val]) {
        seen[val] = true;
        list.push(val);
      }
    }
    list.sort(function (a, b) { return a - b; });
    return { list: list, clampedAny: clampedAny };
  }

  function setRunningUI(running) {
    state.isRunning = running;
    el.btnRunSingle.disabled = running;
    el.btnRunMulti.disabled = running;
    el.btnClearResults.disabled = running;
    if (running) {
      el.progressWrapper.classList.remove('hidden');
    }
  }

  function updateProgress(current, total, text) {
    var pct = total > 0 ? Math.round((current / total) * 100) : 0;
    el.progressText.textContent = text;
    el.progressPct.textContent = pct + '%';
    el.progressFill.style.width = pct + '%';
  }

  async function executeTasks(tasks) {
    if (!state.dataset || state.dataset.distances.length === 0) {
      showAlert(el.controlAlert, 'Kesalahan: Dataset belum tersedia.');
      return;
    }

    var algorithms = getSelectedAlgorithm();
    var runs = Math.max(1, Math.min(20, parseInt(el.inputRuns.value, 10) || 3));
    el.inputRuns.value = String(runs);
    var seedBase = parseInt(el.inputSeed.value, 10) || 42;
    el.inputSeed.value = String(seedBase);

    var hasLargeSorted = tasks.some(function (t) {
      return t.scenario === 'terurut' && t.n > 20000;
    });
    if (hasLargeSorted) {
      var ok = window.confirm(
        'Skenario Sudah Terurut dengan N > 20.000 berisiko memakan waktu lama (O(n²)) dan memicu stack overflow pada versi rekursif. Lanjutkan?'
      );
      if (!ok) return;
    }

    showAlert(el.controlAlert, '');
    setRunningUI(true);

    try {
      for (var i = 0; i < tasks.length; i++) {
        var task = tasks[i];
        updateProgress(
          i,
          tasks.length,
          'Menjalankan (' + (i + 1) + '/' + tasks.length + '): ' + SCENARIO_LABELS[task.scenario] + ', N = ' + formatInt(task.n)
        );
        await yieldToUI();

        var caseSeed = (seedBase + task.n * 31 + task.scenario.charCodeAt(0) * 997) >>> 0;
        var rng = QSData.mulberry32(caseSeed);
        var sampled = QSData.sampleDistances(state.dataset.distances, task.n, rng);
        var base = QSData.buildScenario(sampled.values, task.scenario, rng);

        var res = QSBench.runCase({
          base: base,
          scenario: task.scenario,
          algorithms: algorithms,
          runs: runs,
          warmup: true
        });
        state.results.push(res);

        renderTable();
        if (tasks.length === 1) {
          setActiveChartTab(task.scenario);
        } else {
          renderChart();
        }
      }

      updateProgress(tasks.length, tasks.length, 'Selesai menjalankan ' + tasks.length + ' kasus.');
      if (tasks.length > 1 && el.selectScenario.value === 'semua') {
        setActiveChartTab('semua');
      } else if (tasks.length > 1) {
        setActiveChartTab(tasks[0].scenario);
      }
    } catch (err) {
      showAlert(el.controlAlert, 'Kesalahan: ' + err.message);
    } finally {
      setRunningUI(false);
    }
  }

  function handleRunSingle() {
    if (state.isRunning || !state.dataset) return;
    var poolSize = state.dataset.distances.length;
    var rawN = parseInt(el.inputN.value, 10);
    if (!Number.isFinite(rawN) || rawN < 1) rawN = 1;
    var clampMsg = '';
    if (rawN > poolSize) {
      rawN = poolSize;
      clampMsg = 'Ukuran N disesuaikan ke jumlah data valid (' + formatInt(poolSize) + ').';
    }
    el.inputN.value = String(rawN);

    var scen = el.selectScenario.value;
    var scenarios = (scen === 'semua') ? ['acak', 'hampir', 'terurut'] : [scen];
    var tasks = scenarios.map(function (s) {
      return { scenario: s, n: rawN };
    });

    showAlert(el.controlAlert, clampMsg);
    executeTasks(tasks);
  }

  function handleRunMulti() {
    if (state.isRunning || !state.dataset) return;
    var poolSize = state.dataset.distances.length;
    var parsedNormal = parseNList(el.inputNListNormal.value, poolSize);
    var parsedSorted = parseNList(el.inputNListSorted.value, poolSize);

    var scen = el.selectScenario.value;
    var scenarios = (scen === 'semua') ? ['acak', 'hampir', 'terurut'] : [scen];
    var tasks = [];

    for (var s = 0; s < scenarios.length; s++) {
      var sc = scenarios[s];
      var nList = (sc === 'terurut') ? parsedSorted.list.slice() : parsedNormal.list.slice();
      if (sc === 'terurut' && el.chkStressTest.checked) {
        for (var k = 0; k < QSBench.N_STRESS.length; k++) {
          var sn = QSBench.N_STRESS[k];
          if (sn <= poolSize && nList.indexOf(sn) === -1) {
            nList.push(sn);
          }
        }
        nList.sort(function (a, b) { return a - b; });
      }
      for (var i = 0; i < nList.length; i++) {
        tasks.push({ scenario: sc, n: nList[i] });
      }
    }

    if (tasks.length === 0) {
      showAlert(el.controlAlert, 'Kesalahan: Daftar ukuran N kosong atau tidak valid.');
      return;
    }

    if (parsedNormal.clampedAny || parsedSorted.clampedAny) {
      showAlert(el.controlAlert, 'Sebagian nilai N dibatasi ke kapasitas dataset (' + formatInt(poolSize) + ').');
    }
    executeTasks(tasks);
  }

  function handleClearResults() {
    if (state.isRunning) return;
    state.results = [];
    el.progressWrapper.classList.add('hidden');
    showAlert(el.tableAlert, '');
    renderTable();
    renderChart();
  }

  function renderTable() {
    var hasData = state.results.length > 0;
    el.btnExportCsv.disabled = !hasData;
    el.btnCopyTable.disabled = !hasData;
    el.btnDownloadPng.disabled = !hasData || (typeof window.Chart === 'undefined');

    if (!hasData) {
      el.resultsTbody.innerHTML =
        '<tr><td colspan="9" class="text-center muted">Belum ada hasil pengujian. Jalankan Uji Tunggal atau Benchmark Multi-N untuk memulai.</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < state.results.length; i++) {
      var row = state.results[i];
      var iterText = (row.iterMs !== null) ? formatNum(row.iterMs, 4) : '-';
      var recText;
      if (row.recStatus === 'Stack Overflow') {
        recText = '<span class="status-tag status-tag-solid">Stack overflow</span>';
      } else if (row.recMs !== null) {
        recText = formatNum(row.recMs, 4);
      } else {
        recText = '-';
      }

      var validText = QSBench.validationSummary(row);
      var isSolidStatus = (row.recStatus === 'Stack Overflow' || row.iterValid === false || row.recValid === false);
      var statusClass = isSolidStatus ? 'status-tag status-tag-solid' : 'status-tag';

      var maxDepthText;
      if (row.maxDepthRec === null || row.maxDepthRec === undefined) {
        maxDepthText = '-';
      } else if (row.maxDepthRec === 'Stack Overflow') {
        maxDepthText = '<span class="status-tag status-tag-solid">Stack overflow</span>';
      } else {
        maxDepthText = formatInt(row.maxDepthRec);
      }

      var maxStackText = (row.maxStackIter === null || row.maxStackIter === undefined)
        ? '-'
        : formatInt(row.maxStackIter);

      html += '<tr>' +
        '<td class="text-right">' + formatInt(row.n) + '</td>' +
        '<td>' + escapeHtml(SCENARIO_LABELS[row.scenario] || row.scenario) + '</td>' +
        '<td class="text-right">' + iterText + '</td>' +
        '<td class="text-right">' + recText + '</td>' +
        '<td><span class="' + statusClass + '">' + escapeHtml(validText) + '</span></td>' +
        '<td>' + escapeHtml(QSBench.describeDiff(row)) + '</td>' +
        '<td class="text-right">' + (row.comparisons !== null ? formatInt(row.comparisons) : '-') + '</td>' +
        '<td class="text-right">' + maxDepthText + '</td>' +
        '<td class="text-right">' + maxStackText + '</td>' +
        '</tr>';
    }
    el.resultsTbody.innerHTML = html;
  }

  /* ======================== GRAFIK MONOKROM ======================== */

  function getLatestSeries(scenarioKey) {
    var byN = {};
    for (var i = 0; i < state.results.length; i++) {
      var r = state.results[i];
      if (r.scenario !== scenarioKey) continue;
      if (!byN[r.n]) {
        byN[r.n] = { n: r.n, iterMs: null, recMs: null };
      }
      if (r.iterMs !== null) byN[r.n].iterMs = r.iterMs;
      if (r.recStatus === 'Stack Overflow') {
        byN[r.n].recMs = null;
      } else if (r.recMs !== null) {
        byN[r.n].recMs = r.recMs;
      }
    }

    var nValues = Object.keys(byN).map(Number).sort(function (a, b) { return a - b; });
    var iterPoints = [];
    var recPoints = [];
    for (var j = 0; j < nValues.length; j++) {
      var n = nValues[j];
      iterPoints.push({ x: n, y: byN[n].iterMs, scenario: SCENARIO_LABELS[scenarioKey] });
      recPoints.push({ x: n, y: byN[n].recMs, scenario: SCENARIO_LABELS[scenarioKey] });
    }
    return { iterPoints: iterPoints, recPoints: recPoints };
  }

  function buildChartDatasets() {
    if (state.activeChartTab !== 'semua') {
      var s = getLatestSeries(state.activeChartTab);
      return [
        {
          label: 'Iteratif (Stack Eksplisit)',
          data: s.iterPoints,
          borderColor: '#202124',
          backgroundColor: '#202124',
          pointStyle: 'circle',
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.1,
          spanGaps: false
        },
        {
          label: 'Rekursif',
          data: s.recPoints,
          borderColor: '#8a8a8a',
          backgroundColor: '#8a8a8a',
          pointStyle: 'triangle',
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 4.5,
          pointHoverRadius: 6.5,
          tension: 0.1,
          spanGaps: false
        }
      ];
    }

    var styles = [
      { key: 'acak', label: 'Acak', dash: [] },
      { key: 'hampir', label: 'Hampir terurut', dash: [6, 4] },
      { key: 'terurut', label: 'Terurut', dash: [2, 3] }
    ];
    var datasets = [];
    for (var i = 0; i < styles.length; i++) {
      var st = styles[i];
      var series = getLatestSeries(st.key);
      if (series.iterPoints.length === 0 && series.recPoints.length === 0) continue;
      datasets.push({
        label: 'Iteratif — ' + st.label,
        data: series.iterPoints,
        borderColor: '#202124',
        backgroundColor: '#202124',
        pointStyle: 'circle',
        borderDash: st.dash,
        borderWidth: 2,
        pointRadius: 3.5,
        tension: 0.1,
        spanGaps: false
      });
      datasets.push({
        label: 'Rekursif — ' + st.label,
        data: series.recPoints,
        borderColor: '#8a8a8a',
        backgroundColor: '#8a8a8a',
        pointStyle: 'triangle',
        borderDash: st.dash,
        borderWidth: 2,
        pointRadius: 4,
        tension: 0.1,
        spanGaps: false
      });
    }
    return datasets;
  }

  var whiteBgPlugin = {
    id: 'customWhiteBg',
    beforeDraw: function (chart) {
      var ctx = chart.canvas.getContext('2d');
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, chart.width, chart.height);
      ctx.restore();
    }
  };

  function renderChart() {
    if (typeof window.Chart === 'undefined') {
      el.chartCanvas.classList.add('hidden');
      el.chartFallback.classList.remove('hidden');
      el.btnDownloadPng.disabled = true;
      return;
    }

    el.chartCanvas.classList.remove('hidden');
    el.chartFallback.classList.add('hidden');

    var datasets = buildChartDatasets();
    var yScaleType = state.logScale ? 'logarithmic' : 'linear';

    if (!state.chart) {
      state.chart = new window.Chart(el.chartCanvas.getContext('2d'), {
        type: 'line',
        data: { datasets: datasets },
        plugins: [whiteBgPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 150 },
          interaction: { mode: 'nearest', intersect: false },
          plugins: {
            legend: {
              position: 'top',
              labels: {
                usePointStyle: true,
                color: '#202124',
                font: { family: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif', size: 12 }
              }
            },
            tooltip: {
              backgroundColor: '#202124',
              titleColor: '#ffffff',
              bodyColor: '#ffffff',
              callbacks: {
                title: function (items) {
                  if (!items || !items.length) return '';
                  return 'N = ' + formatInt(items[0].parsed.x);
                },
                label: function (ctx) {
                  var val = ctx.parsed.y;
                  if (val === null || val === undefined) return ctx.dataset.label + ': Stack overflow';
                  var sc = ctx.raw && ctx.raw.scenario ? ' [' + ctx.raw.scenario + ']' : '';
                  return ctx.dataset.label + sc + ': ' + val.toFixed(4) + ' ms';
                }
              }
            }
          },
          scales: {
            x: {
              type: 'linear',
              grid: { color: '#eeeeee' },
              title: {
                display: true,
                text: 'Ukuran Input (N)',
                color: '#5f6368',
                font: { weight: '600', family: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }
              },
              ticks: {
                color: '#5f6368',
                callback: function (val) { return formatInt(val); }
              }
            },
            y: {
              type: yScaleType,
              beginAtZero: !state.logScale,
              grid: { color: '#eeeeee' },
              title: {
                display: true,
                text: 'Running Time (ms)' + (state.logScale ? ' [Log]' : ''),
                color: '#5f6368',
                font: { weight: '600', family: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }
              },
              ticks: { color: '#5f6368' }
            }
          }
        }
      });
    } else {
      state.chart.data.datasets = datasets;
      state.chart.options.scales.y.type = yScaleType;
      state.chart.options.scales.y.beginAtZero = !state.logScale;
      state.chart.options.scales.y.title.text = 'Running Time (ms)' + (state.logScale ? ' [Log]' : '');
      state.chart.update();
    }
  }

  function setActiveChartTab(tabKey) {
    state.activeChartTab = tabKey;
    var buttons = el.chartTabs.querySelectorAll('.seg-btn');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var isActive = btn.getAttribute('data-tab') === tabKey;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
    renderChart();
  }

  /* ======================== EKSPOR ======================== */

  function exportResultsCsv() {
    if (state.results.length === 0) return;
    var headers = [
      'Ukuran Input (N)',
      'Skenario',
      'Iteratif (ms)',
      'Rekursif (ms)',
      'Status Validasi',
      'Keterangan / Selisih',
      'Jumlah Perbandingan',
      'Kedalaman Rekursi Maks',
      'Ukuran Stack Eksplisit Maks',
      'Batch k Iteratif',
      'Batch k Rekursif'
    ];
    var lines = [headers.join(',')];

    function csvCell(val) {
      var s = String(val === null || val === undefined ? '' : val);
      if (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    }

    for (var i = 0; i < state.results.length; i++) {
      var r = state.results[i];
      var recCell = (r.recStatus === 'Stack Overflow')
        ? 'Stack Overflow'
        : (r.recMs !== null ? r.recMs.toFixed(4) : '');
      var rowArr = [
        r.n,
        SCENARIO_LABELS[r.scenario] || r.scenario,
        r.iterMs !== null ? r.iterMs.toFixed(4) : '',
        recCell,
        QSBench.validationSummary(r),
        QSBench.describeDiff(r),
        r.comparisons !== null ? r.comparisons : '',
        r.maxDepthRec !== null && r.maxDepthRec !== undefined ? r.maxDepthRec : '',
        r.maxStackIter !== null && r.maxStackIter !== undefined ? r.maxStackIter : '',
        r.repsIter !== null && r.repsIter !== undefined ? r.repsIter : '',
        r.repsRec !== null && r.repsRec !== undefined ? r.repsRec : ''
      ];
      lines.push(rowArr.map(csvCell).join(','));
    }

    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'hasil_running_time_quicksort.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showAlert(el.tableAlert, 'File hasil_running_time_quicksort.csv berhasil diunduh.');
  }

  async function copyTableToClipboard() {
    if (state.results.length === 0) return;
    var headers = [
      'Ukuran Input (N)',
      'Skenario',
      'Iteratif (ms)',
      'Rekursif (ms)',
      'Status Validasi',
      'Keterangan / Selisih',
      'Jumlah Perbandingan',
      'Kedalaman Rekursi Maks',
      'Stack Eksplisit Maks',
      'Batch k Iteratif',
      'Batch k Rekursif'
    ];
    var lines = [headers.join('\t')];
    for (var i = 0; i < state.results.length; i++) {
      var r = state.results[i];
      var recCell = (r.recStatus === 'Stack Overflow')
        ? 'Stack Overflow'
        : (r.recMs !== null ? formatNum(r.recMs, 4) : '-');
      lines.push([
        r.n,
        SCENARIO_LABELS[r.scenario] || r.scenario,
        r.iterMs !== null ? formatNum(r.iterMs, 4) : '-',
        recCell,
        QSBench.validationSummary(r),
        QSBench.describeDiff(r),
        r.comparisons !== null ? r.comparisons : '-',
        r.maxDepthRec !== null && r.maxDepthRec !== undefined ? r.maxDepthRec : '-',
        r.maxStackIter !== null && r.maxStackIter !== undefined ? r.maxStackIter : '-',
        r.repsIter !== null && r.repsIter !== undefined ? r.repsIter : '-',
        r.repsRec !== null && r.repsRec !== undefined ? r.repsRec : '-'
      ].join('\t'));
    }
    var text = lines.join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API tidak tersedia');
      }
    } catch (e) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showAlert(el.tableAlert, 'Tabel hasil disalin ke clipboard (format TSV).');
  }

  function downloadChartPng() {
    if (!state.chart) return;
    var url = state.chart.toBase64Image('image/png', 1.0);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'grafik_running_time_' + state.activeChartTab + '.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  /* ======================== EVENT BINDING ======================== */

  function bindEvents() {
    el.btnMenuToggle.addEventListener('click', toggleSidebar);
    el.sidebarOverlay.addEventListener('click', closeSidebar);
    document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape') closeSidebar();
    });

    for (var i = 0; i < el.navLinks.length; i++) {
      el.navLinks[i].addEventListener('click', function () {
        closeSidebar();
      });
    }

    window.addEventListener('hashchange', function () {
      setActivePageTab(resolveHashTab(), false);
    });

    el.sourceList.addEventListener('click', function (evt) {
      var btn = evt.target.closest('.source-item');
      if (!btn || btn.disabled) return;
      var src = btn.getAttribute('data-source');
      if (src === 'sample') {
        loadDefaultDataset();
      } else if (src === 'full') {
        loadFullCsvFromServer();
      } else if (src === 'upload') {
        el.csvFileInput.click();
      } else if (src === 'sim') {
        if (state.isRunning) return;
        var sim = QSData.generateSimulatedData(20000, 2014);
        setActiveDataset(
          sim,
          'data-simulasi-nyc',
          formatInt(sim.rows.length) + ' titik simulasi NYC',
          'sim',
          'Dataset simulasi NYC (20.000 titik) dimuat.'
        );
      }
    });

    el.csvFileInput.addEventListener('change', function (evt) {
      if (evt.target.files && evt.target.files[0]) {
        handleCsvFile(evt.target.files[0]);
      }
      evt.target.value = '';
    });

    el.dropzone.addEventListener('click', function (evt) {
      if (evt.target && (evt.target.tagName === 'LABEL' || evt.target.tagName === 'INPUT')) return;
      el.csvFileInput.click();
    });
    el.dropzone.addEventListener('dragover', function (evt) {
      evt.preventDefault();
      el.dropzone.classList.add('drag-over');
    });
    el.dropzone.addEventListener('dragleave', function () {
      el.dropzone.classList.remove('drag-over');
    });
    el.dropzone.addEventListener('drop', function (evt) {
      evt.preventDefault();
      el.dropzone.classList.remove('drag-over');
      if (evt.dataTransfer && evt.dataTransfer.files && evt.dataTransfer.files[0]) {
        handleCsvFile(evt.dataTransfer.files[0]);
      }
    });

    el.btnRunSingle.addEventListener('click', handleRunSingle);
    el.btnRunMulti.addEventListener('click', handleRunMulti);
    el.btnClearResults.addEventListener('click', handleClearResults);

    el.btnExportCsv.addEventListener('click', exportResultsCsv);
    el.btnCopyTable.addEventListener('click', copyTableToClipboard);
    el.btnDownloadPng.addEventListener('click', downloadChartPng);

    el.chartTabs.addEventListener('click', function (evt) {
      var btn = evt.target.closest('.seg-btn');
      if (!btn) return;
      setActiveChartTab(btn.getAttribute('data-tab'));
    });

    el.chkLogScale.addEventListener('change', function () {
      state.logScale = el.chkLogScale.checked;
      renderChart();
    });

    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(drawAllMiniVisuals, 150);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    cacheElements();
    bindEvents();
    loadDefaultDataset();
    probeFullCsvAvailability();
    renderTable();
    renderChart();
    setActivePageTab(resolveHashTab(), false);
  });
}());
