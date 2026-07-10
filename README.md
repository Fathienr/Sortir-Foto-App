# Sortir Foto Buku Tahunan (v2 — tampilan modern)

Versi ini punya tampilan yang lebih modern (card membulat, badge warna,
progress bar) menggunakan HTML/CSS, tapi tetap berjalan sebagai aplikasi
desktop biasa (bukan browser) lewat library `pywebview`.

## 1. Cara Install (sekali saja)

1. Download & install Python dari https://www.python.org/downloads/
   - Saat instalasi, **centang kotak "Add Python to PATH"** (penting!)
2. Buka Command Prompt di folder ini, lalu jalankan:
   ```
   pip install pywebview pillow
   ```
   (`pillow` wajib supaya fitur **preview thumbnail** foto bisa jalan. Kalau
   belum diinstall, modal preview tetap terbuka tapi gambar tidak muncul.)

## 1b. Setup Nama & PIN Petugas Sortir

Buka file `petugas.json` (satu folder dengan `sortir_foto_app.py`) pakai
Notepad. Formatnya (PIN wajib 6 digit angka):
```json
[
  { "nama": "Budi", "pin": "123456" },
  { "nama": "Siti", "pin": "567890" }
]
```
Tambah/ubah/hapus baris nama & PIN sesuai kebutuhan, lalu **Save**. Tidak
perlu chat developer atau build ulang `.exe` — perubahan langsung kepakai
begitu aplikasi dibuka lagi. Setiap kali proses sortir dijalankan, nama
petugas + PIN akan diverifikasi dulu, dan tercatat permanen (append, tidak
pernah ditimpa) di file `riwayat_sortir.txt` di folder yang sama.

## 1c. Setup Kirim Riwayat Otomatis ke Telegram

Setiap kali proses sortir selesai, riwayatnya (+ file `log_sortir.txt`) otomatis
dikirim ke 1 chat Telegram tetap (misal chat pribadi admin). Setup sekali saja:

1. **Buat bot Telegram:**
   - Di Telegram, cari **@BotFather**, chat, lalu ketik `/newbot`.
   - Ikuti instruksinya (kasih nama bot, misal `Sortir Foto Bot`).
   - BotFather akan kasih **Bot Token**, contoh: `123456789:AAExxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`.
     Copy token ini.
2. **Dapatkan Chat ID admin (tujuan kirim):**
   - Buka chat dengan bot yang baru dibuat tadi, kirim pesan apa saja (misal "halo").
   - Buka di browser (ganti `<TOKEN>` dengan Bot Token tadi):
     `https://api.telegram.org/bot<TOKEN>/getUpdates`
   - Cari angka di bagian `"chat":{"id": ... }` — itu **Chat ID** admin.
3. Buka file `telegram_config.json` (satu folder dengan `sortir_foto_app.py`)
   pakai Notepad, isi:
   ```json
   {
     "aktif": true,
     "bot_token": "123456789:AAExxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
     "chat_id": "987654321"
   }
   ```
   - Set `"aktif": false` kalau sementara mau mematikan fitur ini tanpa menghapus pengaturan.
4. Save. Tidak perlu install apa pun tambahan (tidak pakai library luar, cukup
   Python bawaan) dan tidak perlu build ulang `.exe` — langsung kepakai begitu
   app dibuka lagi.

Kalau pengiriman ke Telegram gagal (misal internet mati, token/chat_id salah),
proses sortir & pencatatan riwayat di `riwayat_sortir.txt` **tetap jalan seperti
biasa** — hanya notifikasi Telegram-nya yang gagal, dan pesan errornya akan
muncul di pop up "Selesai!" supaya bisa langsung dicek.

## 2. Cara Menjalankan

```
python sortir_foto_app.py
```

Jendela aplikasi akan terbuka dengan tampilan card putih, badge warna,
dan header seperti pada desain yang kamu minta.

## 3. Cara Pakai

1. Pilih Folder Sumber & Folder Tujuan.
2. Import daftar siswa dari CSV (format sama seperti `template_siswa.csv`:
   kolom `nama_siswa`, `mode` [`range`/`list`], `input`) atau klik
   "Tambah Manual".
   - Di modal Tambah/Edit, pilih **Kamera** (Z4DA / ZADA / ZZDA) lalu isi
     **Kode** foto — kode hanya boleh angka, maksimal 4 digit per kode
     (contoh: `0004`). Untuk beberapa foto sekaligus, pisahkan dengan koma
     (contoh: `0004,0012`). Kamera + kode akan digabung otomatis jadi nama
     file (`ZZDA0004`, dst) supaya tidak ketuker antar kamera yang
     penamaan filenya mirip-mirip.
3. Klik "Cek Kecocokan & Preview Foto" — aman, tidak memindahkan file.
   Muncul modal berisi grid thumbnail foto per siswa. Kalau ada foto yang
   salah/nyelip, uncheck foto itu lalu klik "Simpan Perubahan" — foto yang
   di-uncheck akan dikeluarkan **permanen** dari daftar siswa tsb.
   - Kalau thumbnail tidak muncul dan tertulis "Gagal load: ...", baca
     pesannya — paling sering karena Pillow belum terinstall (lihat
     langkah 1) atau lokasi file sudah berubah/terhapus. Aplikasi juga
     akan menampilkan peringatan otomatis di atas "Daftar Siswa" kalau
     Pillow belum terpasang.
4. Di bagian "3. Proses", pilih **Nama Petugas** dan isi **PIN** (6 digit
   angka — lihat bagian 1b soal setup petugas.json). Ini wajib diisi dan
   diverifikasi sebelum proses jalan, supaya jelas siapa yang bertanggung
   jawab atas setiap sesi sortir.
5. Pilih Copy / Move, lalu klik "PROSES SEKARANG".
6. Nama file boleh tanpa ekstensi (`Z4DA0292` otomatis cocok dengan
   `Z4DA0292.JPG` dsb).

## 4. Struktur File

```
sortir_foto_app.py     <- backend Python (logika sortir + jembatan ke UI)
index.html              <- struktur tampilan
style.css               <- semua warna & gaya visual
script.js               <- interaksi tombol, tabel, modal
petugas.json            <- daftar nama & PIN petugas (edit manual pakai Notepad)
telegram_config.json    <- pengaturan kirim riwayat otomatis ke Telegram (edit manual pakai Notepad)
riwayat_sortir.txt       <- log permanen siapa memproses apa & kapan (dibuat otomatis)
template_siswa.csv      <- contoh format CSV
```

Kalau mau ubah warna, cukup edit `web/style.css` (semua warna didefinisikan
sebagai hex code yang jelas, misalnya `#3b5bdb` untuk warna biru utama).

## 5. Membuat file .exe (tanpa perlu install Python di komputer lain)

```
pip install pyinstaller
pyinstaller --onefile --windowed --name SortirFotoBukuTahunan ^
  --add-data "web;web" sortir_foto_app.py
```

(tanda `^` di atas artinya baris bersambung di Command Prompt Windows —
boleh juga ditulis dalam 1 baris panjang tanpa `^`)

File `.exe` akan muncul di folder `dist/SortirFotoBukuTahunan.exe` —
tinggal disalin ke komputer lain, tidak perlu install Python lagi di sana.

## 6. Tips

- Selalu "Cek Kecocokan" dulu sebelum proses.
- Gunakan Copy dulu sampai yakin, baru pakai Move.
- File log (`log_sortir.txt`) tersimpan otomatis di folder tujuan setelah
  proses selesai.
