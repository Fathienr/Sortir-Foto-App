"""
=====================================================================
SORTIR FOTO BUKU TAHUNAN - versi tampilan modern (v2.1)
=====================================================================
Aplikasi desktop dengan tampilan berbasis HTML/CSS (dibungkus pywebview)
untuk mengelompokkan ribuan foto ke folder per-nama/folder.

Cara jalankan: python sortir_foto_app.py
(lihat README.md untuk cara install & membuat file .exe)
=====================================================================
"""

import os
import re
import csv
import json
import shutil
import base64
import io
import mimetypes
import sys
import urllib.request
import uuid
from datetime import datetime
import webview

try:
    from PIL import Image
    PILLOW_OK = True
except ImportError:
    PILLOW_OK = False


def app_base_dir():
    """Folder tempat file .exe (kalau sudah dijadikan .exe lewat PyInstaller)
    atau file .py ini berada. Dipakai KHUSUS untuk file yang harus bisa diedit
    manual & tetap ada walau aplikasi di-update (petugas.json,
    telegram_config.json, riwayat_sortir.txt) -- BUKAN untuk asset internal
    (html/css/js/logo), karena itu ada di resource_path()."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def resource_path(nama_file):
    """Path ke asset internal (index.html, style.css, script.js, logo.png) yang
    dibundel di dalam .exe lewat PyInstaller (--add-data). Saat dijalankan
    sebagai .py biasa (belum di-build), ini sama saja dengan folder script."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return os.path.join(sys._MEIPASS, nama_file)
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), nama_file)


BASE_DIR = app_base_dir()
PETUGAS_PATH = os.path.join(BASE_DIR, "petugas.json")
RIWAYAT_PATH = os.path.join(BASE_DIR, "riwayat_sortir.txt")
TELEGRAM_CONFIG_PATH = os.path.join(BASE_DIR, "telegram_config.json")


def _baca_petugas_mentah():
    """Baca petugas.json apa adanya (tanpa filter), buat dipakai bareng oleh
    muat_petugas() dan info_petugas() (diagnostik kalau dropdown kosong).
    Return (data_or_None, pesan_error_or_None)."""
    if not os.path.isfile(PETUGAS_PATH):
        return None, "File tidak ditemukan"
    try:
        # utf-8-sig: tetap kebaca walau file disimpan Notepad dengan BOM
        with open(PETUGAS_PATH, "r", encoding="utf-8-sig") as f:
            data = json.load(f)
    except Exception as ex:
        return None, f"Gagal parsing JSON ({ex})"
    if not isinstance(data, list):
        return None, "Isi file harus berupa list, contoh: [ {\"nama\": \"...\", \"pin\": \"...\"} ]"
    return data, None


def muat_petugas():
    """Baca petugas.json (nama & PIN). File ini boleh diedit manual pakai Notepad."""
    data, _ = _baca_petugas_mentah()
    if data is None:
        return []
    return [p for p in data if isinstance(p, dict) and p.get("nama")]


def catat_riwayat(baris):
    """Catat 1 baris ke log riwayat permanen (append-only, tidak pernah ditimpa)."""
    with open(RIWAYAT_PATH, "a", encoding="utf-8") as f:
        f.write(baris + "\n")


def muat_telegram_config():
    """Baca telegram_config.json (pengaturan kirim riwayat otomatis lewat bot Telegram).
    File ini boleh diedit manual pakai Notepad, tidak perlu build ulang."""
    if not os.path.isfile(TELEGRAM_CONFIG_PATH):
        return None
    try:
        with open(TELEGRAM_CONFIG_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            return data
        return None
    except Exception:
        return None


def _multipart_encode(fields, files):
    """Bikin body multipart/form-data manual pakai library standar saja
    (tanpa perlu install 'requests'). fields = dict teks biasa,
    files = dict {field_name: (filename, bytes, content_type)}."""
    boundary = uuid.uuid4().hex
    parts = []
    for key, val in fields.items():
        parts.append(f"--{boundary}\r\n".encode())
        parts.append(f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode())
        parts.append(str(val).encode("utf-8"))
        parts.append(b"\r\n")
    for key, (filename, content, content_type) in files.items():
        parts.append(f"--{boundary}\r\n".encode())
        parts.append(
            f'Content-Disposition: form-data; name="{key}"; filename="{filename}"\r\n'.encode()
        )
        parts.append(f"Content-Type: {content_type}\r\n\r\n".encode())
        parts.append(content)
        parts.append(b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)
    content_type_header = f"multipart/form-data; boundary={boundary}"
    return body, content_type_header


NAMA_BULAN_ID = {
    1: "Januari", 2: "Februari", 3: "Maret", 4: "April", 5: "Mei", 6: "Juni",
    7: "Juli", 8: "Agustus", 9: "September", 10: "Oktober", 11: "November", 12: "Desember",
}


def format_tanggal_indonesia(dt):
    return f"{dt.day} {NAMA_BULAN_ID[dt.month]} {dt.year}"


def escape_markdown_legacy(teks):
    """Escape karakter spesial Markdown (legacy) supaya nama petugas/dll yang
    mengandung _ * ` [ tidak merusak format pesan Telegram."""
    teks = str(teks)
    for ch in ["_", "*", "`", "["]:
        teks = teks.replace(ch, "\\" + ch)
    return teks


def format_pesan_laporan(status_ok, waktu_dt, nama_petugas, aksi, total, jumlah_siswa,
                          folder_sumber, folder_tujuan):
    status_teks = "✅ BERHASIL" if status_ok else "❌ GAGAL"
    tanggal = format_tanggal_indonesia(waktu_dt)
    jam = waktu_dt.strftime("%H:%M:%S")
    garis = "━" * 30
    petugas_aman = escape_markdown_legacy(nama_petugas)
    return (
        f"📸 *LAPORAN SORTIR FOTO*\n"
        f"{garis}\n"
        f"*Status* {status_teks}\n"
        f"*Tanggal* {tanggal}\n"
        f"*Waktu* {jam}\n"
        f"*Petugas* {petugas_aman}\n"
        f"*Metode* {aksi.upper()}\n"
        f"{garis}\n"
        f"*Ringkasan*\n"
        f"• Total Foto Diproses : {total}\n"
        f"• Jumlah Folder : {jumlah_siswa}\n"
        f"{garis}\n"
        f"Folder Sumber `{folder_sumber}`\n"
        f"Folder Tujuan `{folder_tujuan}`\n"
        f"{garis}\n"
        f"_Pesan ini dikirim otomatis oleh Aplikasi Sortir Foto Buku Tahunan. "
        f"Mohon jangan membalas pesan ini._"
    )


def _baca_deskripsi_error_telegram(ex):
    """Kalau exception berasal dari HTTPError (status 4xx/5xx dari Telegram),
    coba baca body responnya supaya pesan error lebih jelas (bukan cuma
    'HTTP Error 400: Bad Request')."""
    try:
        import urllib.error
        if isinstance(ex, urllib.error.HTTPError):
            body = json.loads(ex.read().decode("utf-8"))
            return body.get("description") or str(ex)
    except Exception:
        pass
    return str(ex)


def kirim_telegram_laporan(status_ok, waktu_dt, nama_petugas, aksi, total, jumlah_siswa,
                            folder_sumber, folder_tujuan, log_path=None):
    """Kirim laporan hasil sortir ke chat Telegram tetap lewat Bot API, dengan
    format rapi (emoji, garis pemisah, dsb). Tidak pernah melempar exception ke
    pemanggil -- kalau gagal (internet mati, token/chat_id salah, dll), proses
    sortir & pencatatan riwayat lokal tetap jalan seperti biasa. Hasil (ok/error)
    dikembalikan supaya bisa ditampilkan ke user."""
    cfg = muat_telegram_config()
    if not cfg:
        return {"ok": False, "error": "telegram_config.json belum ada/kosong"}
    if not cfg.get("aktif", True):
        return {"ok": False, "error": "Kirim Telegram dinonaktifkan (aktif: false)"}

    bot_token = (cfg.get("bot_token") or "").strip()
    chat_id = str(cfg.get("chat_id") or "").strip()

    if not bot_token or not chat_id:
        return {"ok": False, "error": "bot_token / chat_id belum diisi di telegram_config.json"}

    pesan = format_pesan_laporan(
        status_ok, waktu_dt, nama_petugas, aksi, total, jumlah_siswa,
        folder_sumber, folder_tujuan,
    )

    try:
        # 1) Kirim pesan laporan (pakai parse_mode Markdown supaya bold/kode tampil rapi)
        url_msg = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        data = json.dumps({
            "chat_id": chat_id,
            "text": pesan,
            "parse_mode": "Markdown",
        }).encode("utf-8")
        req = urllib.request.Request(
            url_msg, data=data, headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            hasil = json.loads(resp.read().decode("utf-8"))
        if not hasil.get("ok"):
            return {"ok": False, "error": f"Telegram menolak: {hasil.get('description')}"}

        # 2) Kirim file log_sortir.txt sebagai dokumen (kalau ada)
        if log_path and os.path.isfile(log_path):
            with open(log_path, "rb") as f:
                isi_file = f.read()
            content_type = mimetypes.guess_type(log_path)[0] or "text/plain"
            body, content_type_header = _multipart_encode(
                {"chat_id": chat_id},
                {"document": (os.path.basename(log_path), isi_file, content_type)},
            )
            url_doc = f"https://api.telegram.org/bot{bot_token}/sendDocument"
            req2 = urllib.request.Request(
                url_doc, data=body, headers={"Content-Type": content_type_header}
            )
            with urllib.request.urlopen(req2, timeout=20) as resp2:
                hasil2 = json.loads(resp2.read().decode("utf-8"))
            if not hasil2.get("ok"):
                # pesan teks sudah terkirim, cuma lampiran filenya yang gagal
                return {"ok": True, "error": f"Pesan terkirim, tapi lampiran gagal: {hasil2.get('description')}"}

        return {"ok": True}
    except Exception as ex:
        return {"ok": False, "error": _baca_deskripsi_error_telegram(ex)}


def natural_key(nama_file):
    bagian = re.split(r'(\d+)', nama_file)
    return [int(b) if b.isdigit() else b.lower() for b in bagian]


def bersihkan_nama_folder(nama):
    return re.sub(r'[\\/:*?"<>|]', '_', nama).strip()


def daftar_file_sumber(folder_sumber):
    if not folder_sumber or not os.path.isdir(folder_sumber):
        return None
    files = [f for f in os.listdir(folder_sumber) if os.path.isfile(os.path.join(folder_sumber, f))]
    files.sort(key=natural_key)
    return files


def cari_file(files, nama_target):
    target = nama_target.strip().lower()
    if "." in target:
        for f in files:
            if f.lower() == target:
                return [f]
        return []
    else:
        return [f for f in files if os.path.splitext(f)[0].lower() == target]


def hitung_kecocokan(entry, files):
    mode = entry.get("mode")
    input_str = entry.get("input", "")
    parts = [p.strip() for p in input_str.split(",") if p.strip()]

    if mode == "range":
        if not parts:
            return [], "ERROR: mode range butuh minimal 1 nama file"
        idx_list = []
        hilang = []
        for p in parts:
            cocok = cari_file(files, p)
            if not cocok:
                hilang.append(p)
            else:
                idx_list.extend(files.index(f) for f in cocok)
        if not idx_list:
            return [], f"ERROR: file tidak ditemukan -> {', '.join(hilang)}"
        lo, hi = min(idx_list), max(idx_list)
        hasil = files[lo:hi + 1]
        status = f"OK: {len(hasil)} file"
        if hilang:
            status += f" | TIDAK KETEMU: {', '.join(hilang)}"
        return hasil, status

    elif mode == "list":
        hasil, hilang, ambigu = [], [], []
        for p in parts:
            cocok = cari_file(files, p)
            if not cocok:
                hilang.append(p)
            else:
                if len(cocok) > 1:
                    ambigu.append(p)
                hasil.extend(cocok)
        status = f"OK: {len(hasil)} file"
        if ambigu:
            status += f" | GANDA: {', '.join(ambigu)}"
        if hilang:
            status += f" | TIDAK KETEMU: {', '.join(hilang)}"
        return hasil, status
    else:
        return [], "ERROR: mode tidak dikenali"


class Api:
    def pilih_folder(self):
        result = webview.windows[0].create_file_dialog(webview.FOLDER_DIALOG)
        if result:
            return result[0]
        return None

    def import_csv(self):
        result = webview.windows[0].create_file_dialog(
            webview.OPEN_DIALOG, file_types=("CSV Files (*.csv)",)
        )
        if not result:
            return {"entries": []}
        path = result[0]
        entries = []
        try:
            with open(path, newline="", encoding="utf-8-sig") as f:
                sample = f.read(4096)
                f.seek(0)
                try:
                    dialect = csv.Sniffer().sniff(sample, delimiters=",;")
                except csv.Error:
                    dialect = csv.excel
                    dialect.delimiter = ";"
                reader = csv.DictReader(f, dialect=dialect)
                for row in reader:
                    nama = (row.get("nama_siswa") or row.get("nama") or "").strip()
                    mode = (row.get("mode") or "").strip().lower()
                    input_str = (row.get("input") or "").strip()
                    if nama and mode in ("range", "list") and input_str:
                        entries.append({"nama": nama, "mode": mode, "input": input_str, "status": ""})
        except Exception as e:
            return {"entries": [], "error": str(e)}
        return {"entries": entries}

    def toggle_fullscreen(self):
        webview.windows[0].toggle_fullscreen()

    def keluar(self):
        webview.windows[0].destroy()

    def _pilih_lokasi_simpan(self, nama_file):
        """Dialog 'Simpan sebagai', awal di folder Downloads. Return path atau None."""
        awal = os.path.join(os.path.expanduser("~"), "Downloads")
        if not os.path.isdir(awal):
            awal = os.path.expanduser("~")
        result = webview.windows[0].create_file_dialog(
            webview.SAVE_DIALOG, directory=awal, save_filename=nama_file
        )
        if not result:
            return None
        return result if isinstance(result, str) else result[0]

    def simpan_teks_dialog(self, nama_file, isi):
        """Simpan teks (CSV dari Generator); user memilih lokasi lewat dialog."""
        path = self._pilih_lokasi_simpan(nama_file)
        if not path:
            return {"ok": False}
        with open(path, "w", newline="", encoding="utf-8") as f:
            f.write(isi)
        return {"ok": True, "path": path}

    def simpan_csv(self, entries):
        path = self._pilih_lokasi_simpan("daftar_sortir.csv")
        if not path:
            return {"ok": False}
        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=["nama_siswa", "mode", "input"], delimiter=";")
            writer.writeheader()
            for e in entries:
                writer.writerow({"nama_siswa": e["nama"], "mode": e["mode"], "input": e["input"]})
        return {"ok": True, "path": path}

    def cek_kecocokan(self, folder_sumber, entries):
        files = daftar_file_sumber(folder_sumber)
        if files is None:
            return {"entries": entries, "error": "Folder sumber tidak valid"}
        hasil_entries = []
        for e in entries:
            _, status = hitung_kecocokan(e, files)
            e = dict(e)
            e["status"] = status
            hasil_entries.append(e)
        return {"entries": hasil_entries}

    def daftar_file_kamera(self, folder_sumber, kamera):
        """Daftar nama file di folder sumber yang prefix-nya cocok dengan kamera terpilih.
        Dipakai untuk autocomplete di field 'Input nama file' (Cara B: dropdown kamera tetap)."""
        files = daftar_file_sumber(folder_sumber)
        if files is None:
            return []
        kamera = (kamera or "").strip().lower()
        if not kamera:
            return files
        return [f for f in files if os.path.splitext(f)[0].lower().startswith(kamera)]

    def daftar_petugas(self):
        """Kembalikan daftar nama petugas (tanpa PIN) untuk mengisi dropdown Nama Petugas."""
        return [p.get("nama", "") for p in muat_petugas() if p.get("nama")]

    def info_petugas(self):
        """Diagnostik kenapa dropdown Nama Petugas kosong: file tidak ada di lokasi
        yang diharapkan, gagal di-parse, atau memang belum ada isinya."""
        data, error = _baca_petugas_mentah()
        return {
            "path": PETUGAS_PATH,
            "ada_file": os.path.isfile(PETUGAS_PATH),
            "error": error,
            "jumlah": len(muat_petugas()),
        }

    def cek_pillow(self):
        """Beri tahu frontend apakah Pillow terinstall, supaya bisa menampilkan
        peringatan sejak awal (bukan cuma pas modal preview gagal load)."""
        return {"ok": PILLOW_OK}

    def verifikasi_petugas(self, nama, pin):
        """Cek apakah kombinasi nama + PIN cocok dengan isi petugas.json."""
        for p in muat_petugas():
            if p.get("nama") == nama and str(p.get("pin")) == str(pin):
                return {"ok": True}
        return {"ok": False}

    def get_thumbnail(self, folder_sumber, nama_file):
        """Buat thumbnail kecil (base64) dari 1 file foto untuk modal preview."""
        if not PILLOW_OK:
            return {"ok": False, "error": "Modul Pillow belum terinstall (pip install pillow)."}
        path = os.path.join(folder_sumber, nama_file)
        if not os.path.isfile(path):
            return {"ok": False, "error": "File tidak ditemukan"}
        try:
            img = Image.open(path)
            img.thumbnail((240, 240))
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=78)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return {"ok": True, "data": f"data:image/jpeg;base64,{b64}"}
        except Exception as ex:
            return {"ok": False, "error": str(ex)}

    def preview_kecocokan(self, folder_sumber, entries):
        """Sama seperti cek_kecocokan, tapi juga mengembalikan daftar nama file
        per siswa (file_cocok) supaya bisa ditampilkan sebagai grid thumbnail."""
        files = daftar_file_sumber(folder_sumber)
        if files is None:
            return {"entries": entries, "error": "Folder sumber tidak valid"}
        hasil_entries = []
        for e in entries:
            hasil, status = hitung_kecocokan(e, files)
            e = dict(e)
            e["status"] = status
            e["file_cocok"] = hasil
            hasil_entries.append(e)
        return {"entries": hasil_entries}

    def simpan_perubahan_preview(self, entries):
        """Terima entries hasil koreksi manual di modal preview (foto yang di-uncheck
        sudah dibuang dari file_cocok). Nama file yang tersisa jadi input baru (mode list)
        supaya foto yang dikeluarkan permanen tidak akan ikut lagi saat proses."""
        hasil = []
        for e in entries:
            e = dict(e)
            files_final = e.pop("file_cocok", None)
            if files_final is not None:
                nama_tanpa_ext = [os.path.splitext(f)[0] for f in files_final]
                e["mode"] = "list"
                e["input"] = ",".join(nama_tanpa_ext)
                e["status"] = f"OK: {len(files_final)} file (sudah dikoreksi manual)"
            hasil.append(e)
        return {"entries": hasil}

    def proses(self, folder_sumber, folder_tujuan, entries, aksi, nama_petugas="", pin_petugas=""):
        verifikasi = self.verifikasi_petugas(nama_petugas, pin_petugas)
        if not verifikasi.get("ok"):
            return {
                "entries": entries,
                "error": "Verifikasi petugas gagal: nama/PIN tidak cocok. Proses dibatalkan.",
                "total": 0,
            }

        files = daftar_file_sumber(folder_sumber)
        if files is None:
            return {"entries": entries, "error": "Folder sumber tidak valid", "total": 0}

        os.makedirs(folder_tujuan, exist_ok=True)
        log_lines = []
        total = 0
        hasil_entries = []

        for e in entries:
            hasil, status = hitung_kecocokan(e, files)
            e = dict(e)
            e["status"] = status
            hasil_entries.append(e)

            nama_folder = bersihkan_nama_folder(e["nama"])
            folder_siswa = os.path.join(folder_tujuan, nama_folder)
            os.makedirs(folder_siswa, exist_ok=True)

            for nama_file in hasil:
                src = os.path.join(folder_sumber, nama_file)
                dst = os.path.join(folder_siswa, nama_file)
                try:
                    if aksi == "copy":
                        shutil.copy2(src, dst)
                    else:
                        shutil.move(src, dst)
                    total += 1
                except Exception as ex:
                    log_lines.append(f"[GAGAL] {e['nama']} - {nama_file}: {ex}")

            log_lines.append(f"{e['nama']}: {status}")

        log_path = os.path.join(folder_tujuan, "log_sortir.txt")
        with open(log_path, "w", encoding="utf-8") as f:
            f.write("\n".join(log_lines))

        waktu_dt = datetime.now()
        waktu = waktu_dt.strftime("%Y-%m-%d %H:%M:%S")
        baris_riwayat = (
            f"[{waktu}] Petugas: {nama_petugas} | Aksi: {aksi.upper()} | "
            f"Total file: {total} | Jumlah folder: {len(entries)} | "
            f"Sumber: {folder_sumber} | Tujuan: {folder_tujuan}"
        )
        catat_riwayat(baris_riwayat)

        notif_hasil = kirim_telegram_laporan(
            True, waktu_dt, nama_petugas, aksi, total, len(entries),
            folder_sumber, folder_tujuan, log_path,
        )

        return {
            "entries": hasil_entries,
            "total": total,
            "log_path": log_path,
            "notif_terkirim": bool(notif_hasil.get("ok")),
            "notif_error": None if notif_hasil.get("ok") else notif_hasil.get("error"),
        }


if __name__ == "__main__":
    api = Api()
    window = webview.create_window(
        "Sortir Foto Buku Tahunan",
        resource_path("index.html"),
        js_api=api,
        width=1920,
        height=1080,
        min_size=(1280, 720),
        maximized=True,
    )
    # private_mode=False + storage_path: pilihan tema tersimpan antar sesi
    try:
        webview.start(private_mode=False, storage_path=os.path.join(BASE_DIR, ".webview_data"))
    except TypeError:
        webview.start()
