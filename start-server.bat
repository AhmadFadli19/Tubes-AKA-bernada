@echo off
cd /d "%~dp0"
echo Menjalankan server lokal di http://localhost:8000/index.html ...
echo Tekan Ctrl+C di jendela ini untuk menghentikan server.
start "" http://localhost:8000/index.html
python -m http.server 8000
