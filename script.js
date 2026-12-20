let daftarSiswa = [];
let previewData = []; // hasil preview_kecocokan (sementara, dipakai modal preview)
const KAMERA_LIST = ["Z4DA", "ZADA", "ZZDA"];

function apiSiap(cb) {
  if (window.pywebview && window.pywebview.api) return cb();
  window.addEventListener("pywebviewready", cb);
}

function renderTabel() {
  const body = document.getElementById("tabelBody");
  const selectAll = document.getElementById("selectAllCheck");
  if (selectAll) selectAll.checked = false;
  if (daftarSiswa.length === 0) {
    body.innerHTML = `<tr class="empty-row"><td colspan="6">Belum ada data. Import CSV atau klik "Tambah Manual".</td></tr>`;
    return;
  }
  const ket = analisaKode(daftarSiswa);
  body.innerHTML = daftarSiswa.map((e, i) => {
    const status = e.status || "";
    const isError = status.startsWith("ERROR") || status.includes("TIDAK KETEMU");
    const badgeClass = e.mode === "range" ? "badge-range" : "badge-list";
    let statusHtml = `<span class="status-ok">Belum dicek</span>`;
    if (status) {
      statusHtml = isError
        ? `<span class="status-error">⚠ ${escapeHtml(status)}</span>`
        : `<span class="status-ok">✓ ${escapeHtml(status)}</span>`;
    }
    return `
      <tr data-idx="${i}">
        <td><input type="checkbox" class="row-check" data-idx="${i}"> <span class="nama-cell ${isError ? 'error' : ''}">${escapeHtml(e.nama)}</span></td>
        <td><span class="badge ${badgeClass}">${e.mode}</span></td>
        <td class="input-cell" title="${escapeHtml(e.input)}">${escapeHtml(ringkasInput(e))}</td>
        <td class="ket-cell">${ketBadgeHtml(ket[i])}</td>
        <td>${statusHtml}</td>
        <td class="row-menu">
          <button class="row-menu-btn" onclick="toggleRowMenu(event, ${i})">⋮</button>
          <div class="row-menu-dropdown" id="rowMenu${i}">
            <button onclick="bukaModalEdit(${i})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              Edit
            </button>
            <button class="danger" onclick="hapusSatuBaris(${i})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
              Hapus
            </button>
          </div>
        </td>
      </tr>`;
  }).join("");
}

// Tampilan ringkas kolom INPUT (isi lengkap tetap ada di tooltip)
function ringkasInput(e) {
  const k = String(e.input || "").split(",").map(x => x.trim()).filter(Boolean);
  if (k.length === 0) return "-";
  if (e.mode === "range" && k.length === 2) return `${k[0]} → ${k[1]}`;
  if (k.length <= 2) return k.join(", ");
  return `${k.slice(0, 2).join(", ")}  +${k.length - 2} lagi`;
}

function toggleRowMenu(ev, i) {
  ev.stopPropagation();
  document.querySelectorAll(".row-menu-dropdown.open").forEach(el => {
    if (el.id !== `rowMenu${i}`) el.classList.remove("open");
  });
  document.getElementById(`rowMenu${i}`).classList.toggle("open");
}
document.addEventListener("click", () => {
  document.querySelectorAll(".row-menu-dropdown.open").forEach(el => el.classList.remove("open"));
});

function hapusSatuBaris(i) {
  daftarSiswa.splice(i, 1);
  renderTabel();
}

function escapeHtml(s) {
  const d = document.createElement("div");
  d.innerText = s;
  return d.innerHTML;
}

function setStatusPill(text, warna) {
  const pill = document.getElementById("statusPill");
  pill.innerHTML = `<span class="status-dot"></span> ${text}`;
}

async function pilihFolder(jenis) {
  apiSiap(async () => {
    const path = await window.pywebview.api.pilih_folder();
    if (path) {
      document.getElementById(jenis === "sumber" ? "folderSumber" : "folderTujuan").value = path;
    }
  });
}

function importCsv() {
  apiSiap(async () => {
    const hasil = await window.pywebview.api.import_csv();
    if (!hasil) return;
    if (hasil.error) {
      alert("Gagal import CSV:\n" + hasil.error);
      return;
    }
    if (hasil.entries && hasil.entries.length > 0) {
      daftarSiswa = daftarSiswa.concat(hasil.entries);
      renderTabel();
    } else if (hasil.entries) {
      alert("File CSV terbaca, tapi tidak ada baris data valid.\nPastikan header kolom persis: nama_siswa, mode, input (kolom nama_siswa = nama folder)\ndan kolom 'mode' berisi 'range' atau 'list'.");
    }
  });
}

let editingIndex = null;

function toggleKameraLain() {
  const lain = document.getElementById("mKamera").value === "__other__";
  document.getElementById("mKameraLain").style.display = lain ? "" : "none";
  if (lain) document.getElementById("mKameraLain").focus();
}

function bukaModalTambah() {
  editingIndex = null;
  document.getElementById("mKameraLain").value = "";
  document.getElementById("mKameraLain").style.display = "none";
  tampilInfoKode("");
  document.getElementById("modalTambahTitle").innerText = "Tambah Data";
  document.getElementById("btnSimpanManual").innerText = "Tambah";
  document.getElementById("mNama").value = "";
  document.getElementById("mKamera").value = "";
  document.getElementById("mMode").value = "range";
  document.getElementById("mKode").value = "";
  document.getElementById("modalTambah").classList.add("open");
}

function bukaModalEdit(i) {
  document.querySelectorAll(".row-menu-dropdown.open").forEach(el => el.classList.remove("open"));
  editingIndex = i;
  const e = daftarSiswa[i];
  document.getElementById("modalTambahTitle").innerText = "Edit Data";
  document.getElementById("btnSimpanManual").innerText = "Simpan";
  document.getElementById("mNama").value = e.nama;
  document.getElementById("mMode").value = e.mode;
  const parsed = pisahkanKameraKode(e.input);
  if (parsed.lain) {
    document.getElementById("mKamera").value = "__other__";
    document.getElementById("mKameraLain").value = parsed.kamera;
  } else {
    document.getElementById("mKamera").value = parsed.kamera;
    document.getElementById("mKameraLain").value = "";
  }
  toggleKameraLain();
  document.getElementById("mKode").value = parsed.kode;
  document.getElementById("modalTambah").classList.add("open");
}

/* ---------- Kamera + Kode 4-digit (revisi fitur 1) ---------- */

function filterKodeInput() {
  const el = document.getElementById("mKode");
  // spasi, titik koma, atau baris baru dianggap pemisah (sama seperti koma)
  let val = el.value.replace(/[\s;]+/g, ",").replace(/[^0-9,]/g, "");
  val = val.split(",").map(seg => seg.slice(0, 4)).join(",");
  el.value = val;
}

// Tampilkan info singkat hasil deteksi kode
function tampilInfoKode(pesan) {
  const el = document.getElementById("kodeInfo");
  if (!el) return;
  el.textContent = pesan || "";
  el.style.display = pesan ? "" : "none";
}

// Tempel pilihan customer, misalnya:
//   92
//   192
//   84
//   220
// -> 0092,0192,0084,0220 dan mode otomatis LIST bila lebih dari 2 kode.
function kodePaste(ev) {
  const teks = (ev.clipboardData || window.clipboardData).getData("text");
  const grup = (teks.match(/\d+/g) || []);
  if (!grup.length) return; // bukan angka: biarkan filter biasa bekerja
  ev.preventDefault();
  const baru = grup.map(g => g.slice(-4).padStart(4, "0"));
  const el = document.getElementById("mKode");
  const lama = el.value.split(",").map(s => s.trim()).filter(Boolean);
  const semua = lama.concat(baru);
  el.value = semua.join(",");
  if (semua.length > 2) document.getElementById("mMode").value = "list";
  const unik = new Set(semua);
  let info = `${semua.length} kode terdeteksi`;
  if (semua.length > 2) info += ", mode otomatis LIST";
  if (unik.size !== semua.length) info += `, ${semua.length - unik.size} kode ganda (cek lagi)`;
  tampilInfoKode(info);
}

// Lengkapi tiap kode jadi 4 angka dengan awalan 0 (14 -> 0014)
function padKodeInput() {
  const el = document.getElementById("mKode");
  if (!el) return;
  el.value = el.value.split(",").map(s => {
    const t = s.replace(/\D/g, "");
    return t ? t.padStart(4, "0") : "";
  }).join(",");
}
function kodeKeydown(ev) {
  if (ev.key === "Enter" || ev.key === "Tab") {
    padKodeInput();
    if (ev.key === "Enter") ev.preventDefault();
  } else if (ev.key === " ") {
    ev.preventDefault();
    padKodeInput();
    const el = ev.target;
    if (el.value && !el.value.endsWith(",")) el.value += ",";
  } else if (ev.key === ",") {
    // koma = kode berikutnya: lengkapi dulu kode sebelumnya
    const el = ev.target, pos = el.selectionStart;
    if (pos === el.value.length) { padKodeInput(); }
  }
}

// Coba pisahkan kembali "ZZDA0004,ZZDA0012" jadi kamera "ZZDA" + kode "0004,0012" untuk Edit.
// Kalau tidak cocok dengan salah satu kamera yang ada, kamera dikosongkan dan kode diisi apa adanya.
function pisahkanKameraKode(inputStr) {
  const parts = (inputStr || "").split(",").map(p => p.trim()).filter(Boolean);
  if (parts.length === 0) return { kamera: "", kode: "" };
  for (const k of KAMERA_LIST) {
    if (parts.every(p => p.toUpperCase().startsWith(k))) {
      return { kamera: k, kode: parts.map(p => p.slice(k.length)).join(",") };
    }
  }
  // Kamera "Other": awalan sama di semua kode + 4 digit angka di belakang
  const mm = parts.map(p => p.toUpperCase().match(/^([A-Z0-9]+?)(\d{4})$/));
  if (mm.every(Boolean) && new Set(mm.map(x => x[1])).size === 1) {
    return { kamera: mm[0][1], kode: mm.map(x => x[2]).join(","), lain: true };
  }
  return { kamera: "", kode: inputStr || "" };
}

function tutupModalTambah() {
  document.getElementById("modalTambah").classList.remove("open");
  editingIndex = null;
}
function simpanTambahManual() {
  const nama = document.getElementById("mNama").value.trim();
  let mode = document.getElementById("mMode").value;
  let kamera = document.getElementById("mKamera").value;
  if (kamera === "__other__") kamera = document.getElementById("mKameraLain").value.trim().toUpperCase();
  const kodeRaw = document.getElementById("mKode").value.trim();

  if (!nama) { alert("Nama wajib diisi."); return; }
  if (!kamera) { alert("Pilih kamera dulu (atau isi kode kamera pada pilihan Other)."); return; }
  if (!kodeRaw) { alert("Kode foto wajib diisi (angka, maksimal 4 digit)."); return; }

  padKodeInput();
  tampilInfoKode("");
  const kodeList = document.getElementById("mKode").value.split(",").map(k => k.trim()).filter(Boolean);
  if (kodeList.some(k => !/^\d{1,4}$/.test(k))) {
    alert("Kode foto hanya boleh angka, maksimal 4 digit per kode.");
    return;
  }
  if (mode === "range" && kodeList.length > 2) mode = "list"; // range hanya 2 kode
  const input = kodeList.map(k => kamera + k).join(",");

  if (editingIndex !== null) {
    daftarSiswa[editingIndex] = { ...daftarSiswa[editingIndex], nama, mode, input, status: "" };
  } else {
    daftarSiswa.push({ nama, mode, input, status: "" });
  }
  renderTabel();
  tutupModalTambah();
}

function toggleSelectAll(cb) {
  document.querySelectorAll(".row-check").forEach(c => { c.checked = cb.checked; });
}

function hapusTerpilih() {
  const checked = Array.from(document.querySelectorAll(".row-check:checked")).map(c => parseInt(c.dataset.idx));
  daftarSiswa = daftarSiswa.filter((_, i) => !checked.includes(i));
  renderTabel();
}

function simpanCsv() {
  apiSiap(async () => {
    if (daftarSiswa.length === 0) { tampilkanModalInfo("Daftar kosong", "Belum ada siswa untuk disimpan.", "error"); return; }
    const hasil = await window.pywebview.api.simpan_csv(daftarSiswa);
    if (hasil && hasil.ok) tampilkanModalInfo("CSV tersimpan", "File tersimpan di: " + hasil.path, "sukses");
  });
}

function cekKecocokan() {
  apiSiap(async () => {
    const sumber = document.getElementById("folderSumber").value;
    if (!sumber) { alert("Pilih folder sumber dulu."); return; }
    if (daftarSiswa.length === 0) { alert("Daftar siswa masih kosong."); return; }
    const hasil = await window.pywebview.api.preview_kecocokan(sumber, daftarSiswa);
    if (hasil && hasil.error) { alert(hasil.error); return; }
    if (hasil && hasil.entries) {
      previewData = hasil.entries;
      bukaModalPreview(sumber);
    }
  });
}

/* ---------- Modal Preview Thumbnail (fitur 4) ---------- */

function bukaModalPreview(sumber) {
  const body = document.getElementById("previewBody");

  if (previewData.length === 0) {
    body.innerHTML = `<div class="preview-empty">Tidak ada data untuk dipreview.</div>`;
  } else {
    body.innerHTML = previewData.map((e, i) => {
      const files = e.file_cocok || [];
      return `
      <div class="preview-student" data-idx="${i}">
        <div class="preview-student-title">
          ${escapeHtml(e.nama)}
          <span class="preview-count" id="previewCount${i}">${files.length} foto</span>
        </div>
        <div class="preview-grid" id="previewGrid${i}">
          ${files.map((f, j) => `
            <div class="thumb-item" data-file="${escapeHtml(f)}">
              <img class="thumb-img" id="thumbImg_${i}_${j}" src="" alt="${escapeHtml(f)}">
              <div class="thumb-error" id="thumbErr_${i}_${j}"></div>
              <div class="thumb-name" title="${escapeHtml(f)}">${escapeHtml(f)}</div>
              <label class="thumb-check-wrap">
                <input type="checkbox" class="thumb-check" checked onchange="toggleThumb(${i}, this)"> ikut
              </label>
            </div>`).join("")}
        </div>
      </div>`;
    }).join("");
  }

  document.getElementById("modalPreview").classList.add("open");

  // load thumbnail secara async biar modal langsung kebuka duluan (tidak nge-block)
  previewData.forEach((e, i) => {
    (e.file_cocok || []).forEach((f, j) => {
      apiSiap(async () => {
        const hasil = await window.pywebview.api.get_thumbnail(sumber, f);
        const img = document.getElementById(`thumbImg_${i}_${j}`);
        const errEl = document.getElementById(`thumbErr_${i}_${j}`);
        if (!img) return;
        if (hasil && hasil.ok) {
          img.src = hasil.data;
        } else {
          img.style.display = "none";
          if (errEl) {
            errEl.style.display = "block";
            errEl.innerText = "Gagal load: " + (hasil && hasil.error ? hasil.error : "tidak diketahui");
          }
        }
      });
    });
  });
}

function toggleThumb(i, cb) {
  const item = cb.closest(".thumb-item");
  item.classList.toggle("thumb-off", !cb.checked);
  const grid = document.getElementById(`previewGrid${i}`);
  const total = grid.querySelectorAll(".thumb-check").length;
  const aktif = grid.querySelectorAll(".thumb-check:checked").length;
  document.getElementById(`previewCount${i}`).innerText = `${aktif}/${total} foto`;
}

function tutupModalPreview() {
  document.getElementById("modalPreview").classList.remove("open");
}

function simpanPerubahanPreview() {
  apiSiap(async () => {
    const entriesFinal = previewData.map((e, i) => {
      const grid = document.getElementById(`previewGrid${i}`);
      const aktif = grid
        ? Array.from(grid.querySelectorAll(".thumb-item"))
            .filter(item => item.querySelector(".thumb-check").checked)
            .map(item => item.dataset.file)
        : (e.file_cocok || []);
      return { ...e, file_cocok: aktif };
    });
    const hasil = await window.pywebview.api.simpan_perubahan_preview(entriesFinal);
    if (hasil && hasil.entries) {
      daftarSiswa = hasil.entries;
      renderTabel();
      tutupModalPreview();
    }
  });
}

let _confirmResolve = null;

function tampilkanKonfirmasiProses(jumlah, aksi) {
  return new Promise((resolve) => {
    const isMove = aksi === "move";
    document.getElementById("confirmTitle").innerHTML =
      `Proses ${jumlah} data<br>dengan mode <span class="accent">${aksi.toUpperCase()}</span>?`;
    document.getElementById("confirmInfoText").innerText = isMove
      ? "File foto akan dipindahkan dari folder sumber ke folder tujuan sesuai daftar sortir."
      : "File foto akan disalin ke folder tujuan sesuai daftar sortir. File asli tetap ada di folder sumber.";
    document.getElementById("modalKonfirmasi").classList.add("open");
    _confirmResolve = resolve;
  });
}

function tutupModalKonfirmasi(hasil) {
  document.getElementById("modalKonfirmasi").classList.remove("open");
  if (_confirmResolve) {
    _confirmResolve(hasil);
    _confirmResolve = null;
  }
}

function muatPetugas() {
  apiSiap(async () => {
    const daftar = await window.pywebview.api.daftar_petugas();
    const sel = document.getElementById("pNamaPetugas");
    if (sel) {
      sel.innerHTML = `<option value="">-- Pilih Petugas --</option>` +
        (daftar || []).map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
    }

    const hint = document.getElementById("petugasHint");
    if (!hint) return;

    if (daftar && daftar.length > 0) {
      hint.innerText = "Wajib diisi.";
      hint.classList.remove("petugas-hint-warning");
      return;
    }

    // Dropdown kosong -> cari tahu kenapa, jangan gagal diam-diam
    const info = await window.pywebview.api.info_petugas();
    hint.classList.add("petugas-hint-warning");
    if (!info.ada_file) {
      hint.innerHTML = `⚠ <code>petugas.json</code> tidak ditemukan di folder ini:<br><code>${escapeHtml(info.path)}</code><br>Pastikan file <code>petugas.json</code> ada satu folder dengan aplikasi (.exe).`;
    } else if (info.error) {
      hint.innerHTML = `⚠ <code>petugas.json</code> ditemukan tapi gagal dibaca (${escapeHtml(info.error)}). Cek lagi format JSON-nya di:<br><code>${escapeHtml(info.path)}</code>`;
    } else {
      hint.innerHTML = `⚠ <code>petugas.json</code> ada tapi belum berisi data nama petugas.`;
    }
  });
}

function cekPillow() {
  apiSiap(async () => {
    const hasil = await window.pywebview.api.cek_pillow();
    const banner = document.getElementById("pillowWarning");
    if (banner) banner.style.display = (hasil && hasil.ok) ? "none" : "block";
  });
}

function filterPinInput() {
  const el = document.getElementById("pPinPetugas");
  el.value = el.value.replace(/[^0-9]/g, "").slice(0, 6);
}

/* ---------- Modal Info (pop up hasil proses, konsisten dgn modal konfirmasi) ---------- */

function tampilkanModalInfo(judul, pesan, tipe) {
  document.getElementById("infoTitle").innerText = judul;
  document.getElementById("infoText").innerText = pesan;
  const sukses = document.getElementById("infoIconSukses");
  const error = document.getElementById("infoIconError");
  const wrap = document.getElementById("infoIconWrap");
  if (tipe === "error") {
    sukses.style.display = "none";
    error.style.display = "";
    wrap.style.background = "#fdecec";
    // retrigger animasi silang setiap kali modal error ditampilkan
    error.classList.remove("anim-silang");
    void error.offsetWidth; // force reflow supaya animasi bisa diulang
    error.classList.add("anim-silang");
  } else {
    sukses.style.display = "";
    error.style.display = "none";
    wrap.style.background = "#eaf1ff";
  }
  document.getElementById("modalInfo").classList.add("open");
}

function tutupModalInfo() {
  document.getElementById("modalInfo").classList.remove("open");
}

function prosesSekarang() {
  apiSiap(async () => {
    const sumber = document.getElementById("folderSumber").value;
    const tujuan = document.getElementById("folderTujuan").value;
    if (!sumber || !tujuan) { alert("Pilih folder sumber & tujuan dulu."); return; }
    if (daftarSiswa.length === 0) { alert("Daftar siswa masih kosong."); return; }

    const namaPetugas = document.getElementById("pNamaPetugas").value;
    const pinPetugas = document.getElementById("pPinPetugas").value;
    if (!namaPetugas || !pinPetugas) {
      tampilkanModalInfo("Data Petugas Belum Lengkap", "Pilih Nama Petugas dan isi PIN dulu sebelum memproses.", "error");
      return;
    }
    if (!/^\d{6}$/.test(pinPetugas)) {
      tampilkanModalInfo("PIN Tidak Valid", "PIN harus 6 digit angka.", "error");
      return;
    }
    const verifikasi = await window.pywebview.api.verifikasi_petugas(namaPetugas, pinPetugas);
    if (!verifikasi || !verifikasi.ok) {
      tampilkanModalInfo("Verifikasi Gagal", "Nama/PIN Petugas Salah", "error");
      return;
    }

    const aksi = document.querySelector('input[name="aksi"]:checked').value;
    const lanjut = await tampilkanKonfirmasiProses(daftarSiswa.length, aksi);
    if (!lanjut) return;

    setStatusPill("Memproses...");
    document.getElementById("progressFill").style.width = "10%";
    document.getElementById("progressPct").innerText = "10%";

    const hasil = await window.pywebview.api.proses(sumber, tujuan, daftarSiswa, aksi, namaPetugas, pinPetugas);

    document.getElementById("progressFill").style.width = "100%";
    document.getElementById("progressPct").innerText = "100%";
    setStatusPill("Siap digunakan");

    if (hasil && hasil.error) {
      tampilkanModalInfo("Proses Dibatalkan", hasil.error, "error");
      return;
    }

    if (hasil && hasil.entries) {
      daftarSiswa = hasil.entries;
      renderTabel();
      document.getElementById("pPinPetugas").value = "";
      const infoNotif = hasil.notif_terkirim
        ? "Riwayat sudah dikirim ke Telegram."
        : `Riwayat GAGAL dikirim ke Telegram (${hasil.notif_error || "cek pengaturan telegram_config.json"}).`;
      tampilkanModalInfo(
        "Selesai!",
        `Diproses oleh: ${namaPetugas}. Total file diproses: ${hasil.total}. Log: ${hasil.log_path}. ${infoNotif}`,
        "sukses"
      );
    }
  });
}

renderTabel();
muatPetugas();
cekPillow();
