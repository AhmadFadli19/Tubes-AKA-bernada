# Quick Sort Iteratif (Stack Eksplisit) vs Rekursif — Uber Pickups NYC

Aplikasi web statis dan perangkat benchmark empiris untuk membandingkan efisiensi **Quick Sort Iteratif (Stack Eksplisit)** dan **Quick Sort Rekursif** pada studi kasus **Transportasi & Jaringan Jalan** (pengurutan jarak titik penjemputan Uber New York City terhadap Times Square menggunakan rumus Haversine).

- **Mata Kuliah:** Analisis Kompleksitas Algoritma (Semester Ganjil 2026/2027)
- **Kelas / Dosen:** IF-49-09 / YRM
- **Topik (#150):** Quick Sort — Iteratif (Stack Eksplisit) vs Rekursif
- **Anggota Kelompok:**
  1. `103012500157` — Muhammad Wildan Al Fattah
  2. `103012500003` — Muhammad Raudhan Alfarizi
  3. `103012500042` — Ahmad Fadli

---

## Fitur Utama

1. **Antarmuka Minimalis Monokrom:** Tata letak terstruktur 4 tab (`#ringkasan`, `#dataset`, `#eksperimen`, `#teori`) responsif untuk desktop dan perangkat mobile.
2. **Pengolahan Dataset Uber NYC:** Otomatis memuat 50.000 baris sampel asli (`data/uber-sample.js`), mendukung pemuatan penuh `uber-raw-data-apr14.csv` (564.516 baris valid), unggah CSV fleksibel (*drag & drop* dengan deteksi kolom header otomatis), serta *fallback* data simulasi 20.000 titik.
3. **Pilihan Algoritma & Skenario Uji:** Jalankan **Keduanya**, **Iteratif**, atau **Rekursif** pada tiga skenario: **Acak (*Average Case*)**, **Hampir Terurut (5% ditukar)**, dan **Sudah Terurut (*Worst Case* + opsi Stress Test `N = 10.000–30.000`)**.
4. **Pengukuran Akurat & Aman:** *Deep copy* di luar timer `performance.now()`, *warm-up*, *batch timing* adaptif untuk `N` kecil, validasi `isSorted()`, serta penanganan aman `RangeError` (*Stack Overflow*) tanpa membuat halaman crash.
5. **Ekspor Siap Laporan:** Unduh tabel (**Export CSV** / **Salin Tabel**) dan unduh grafik (**Unduh PNG**) berbasis Chart.js v4.4.1 lokal (berjalan offline).

---

## Cara Menjalankan Lokal

### 1. Menggunakan Laragon
1. Salin folder `quicksort-uber-nyc` ke `C:\laragon\www\quicksort-uber-nyc`.
2. Klik **Start All** di Laragon.
3. Buka `http://localhost/quicksort-uber-nyc/` atau `http://quicksort-uber-nyc.test`.

### 2. Menggunakan VS Code / Python
Jalankan di terminal dari dalam folder `quicksort-uber-nyc`:
```bash
python -m http.server 8000
```
Lalu buka `http://localhost:8000/index.html` (atau jalankan `start-server.bat`, atau gunakan ekstensi **Live Server** pada `index.html`).

---

## Pengujian & Benchmark (Node.js)

```bash
# Jalankan seluruh unit test (edge cases, 200 array acak, worst case, Haversine, parser CSV, Stack Overflow)
node tests/test-algorithms.js

# Jalankan benchmark penuh 564.516 baris (memperbarui hasil/hasil_benchmark_node.csv & 3 grafik SVG)
node benchmark/benchmark-node.js

# Bangun paket statis ringan (folder dist/) untuk shared hosting / cPanel
node tools/build-dist.js
node tools/build-dist.js --with-csv
```

---

## Push ke GitHub & Deploy ke GitHub Pages

Seluruh path pada proyek ini bersifat relatif dan telah menyertakan `.nojekyll` serta `.gitignore`, sehingga langsung berfungsi saat di-push ke GitHub dan diaktifkan di GitHub Pages:

```bash
cd quicksort-uber-nyc
git init
git add .
git commit -m "Initial commit: Quick Sort Iteratif vs Rekursif (Uber NYC)"
git branch -M main
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```

Untuk mengaktifkan **GitHub Pages**:
1. Buka repository di GitHub → **Settings → Pages**.
2. Pada bagian **Source**, pilih **Deploy from a branch**.
3. Pilih branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
4. Setelah 1–2 menit, aplikasi dapat langsung diakses di `https://<username>.github.io/<nama-repo>/`.

---

## Struktur Folder

```text
quicksort-uber-nyc/
├── index.html                   # Halaman utama aplikasi web
├── favicon.svg                  # Ikon aplikasi monokrom
├── start-server.bat             # Peluncur server lokal cepat (Windows)
├── .gitignore                   # Konfigurasi file yang diabaikan Git
├── .nojekyll                    # Penanda statis untuk GitHub Pages
├── uber-raw-data-apr14.csv      # Dataset asli Kaggle Uber Pickups NYC (564.516 baris)
├── css/
│   └── style.css                # Gaya monokrom responsif
├── js/
│   ├── algorithms.js            # Lomuto partition, Quick Sort Iteratif & Rekursif, isSorted()
│   ├── dataset.js               # Parser CSV, rumus Haversine, ringkasan kolom, pembentuk skenario
│   ├── benchmark.js             # Pengukuran batch adaptif & penanganan Stack Overflow
│   ├── app.js                   # Kontroler UI, tabel, Chart.js, ekspor CSV/PNG
│   └── vendor/
│       └── chart.umd.min.js     # Chart.js v4.4.1 lokal
├── data/
│   └── uber-sample.js           # Sampel asli 50.000 baris dari CSV Kaggle
├── tests/
│   └── test-algorithms.js       # Pengujian otomatis
├── benchmark/
│   └── benchmark-node.js        # Benchmark Node.js + generator SVG
├── hasil/                       # Hasil CSV & 3 grafik SVG monokrom
└── tools/
    ├── build-sample.js          # Generator data/uber-sample.js
    └── build-dist.js            # Builder paket hosting dist/
```
