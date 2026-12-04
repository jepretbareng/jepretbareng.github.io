# jepret.bareng

Photobooth online berdua. Orang pertama foto duluan, kirim link, orang kedua lanjut foto di sebelahnya, jadi satu strip.

- HTML/CSS/JS biasa, tanpa build, tanpa server.
- Foto orang pertama dibawa **di dalam link** (bagian `#...`), jadi nggak ada yang diupload ke server dan gratis selamanya.
- Mode **sendiri** atau **berdua**, total foto 2/4/6/9 (9 = grid 3×3), dan pembagian foto kamu vs dia bisa dipilih.
- **Mode hemat** otomatis nyala di HP yang berat (bisa dimatiin/nyalain manual).
- Frame **vintage** (Kertas Tua, Light Leak 70an, Film 35mm, Garis Retro, Tanggal Jadul) pakai efek film di fotonya.
- Kamera **ngikutin muka** (MediaPipe Face Detector) + slider jauh/dekat.
- Frame, stiker, dan filter semuanya digambar pakai canvas (`themes.js`). Mau nambah frame? Tambahin satu objek di array `THEMES`, kasih `tag: "viral"` biar muncul label VIRAL. Frame viral cuma terinspirasi suasananya (warna, motif), tanpa logo atau karakter resmi.
- Latar belakang virtual (ganti latar di belakang badan) pakai MediaPipe Selfie Segmenter yang jalan di browser. Dimuat dari CDN cuma pas user milih latar, sekitar 3–4 MB sekali muat. Daftar latarnya ada di `BGS` di `app.js`, dan user bisa upload gambar sendiri.

## Deploy ke GitHub Pages

1. Bikin repo baru di GitHub (misal `jepret-bareng`), public.
2. Upload semua file di folder ini ke root repo (`index.html`, `style.css`, `app.js`, `themes.js`, `.nojekyll`).
   Lewat terminal:
   ```bash
   git init
   git add .
   git commit -m "jepret.bareng v1"
   git branch -M main
   git remote add origin https://github.com/USERNAME/jepret-bareng.git
   git push -u origin main
   ```
   Atau lewat web: buka repo → **Add file → Upload files** → drag semua file → Commit.
3. Di repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pilih `main` dan folder `/ (root)`, Save.
4. Tunggu 1–2 menit. Web-nya ada di `https://USERNAME.github.io/jepret-bareng/`.

Kamera cuma jalan di HTTPS, dan GitHub Pages udah HTTPS otomatis.

## Coba di komputer sendiri

```bash
python3 -m http.server 8000
```
Buka `http://localhost:8000`.
