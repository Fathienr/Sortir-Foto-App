/* Analisa kode foto: overlap, janggal, format salah. Dipakai Generator & Sortir. */
function parseKodeFoto(k, prefixHint) {
  const s = String(k || "").trim().toUpperCase();
  if (prefixHint && s.startsWith(prefixHint)) {
    const angka = s.slice(prefixHint.length);
    if (!/^\d+$/.test(angka)) return null;
    return { prefix: prefixHint, num: parseInt(angka, 10), digit: angka.length, raw: s };
  }
  const m = s.match(/^([A-Z0-9]*?)(\d{4})$/);
  if (!m) return null;
  return { prefix: m[1], num: parseInt(m[2], 10), digit: 4, raw: s };
}

// rows: [{nama, mode, input}] -> [{level:"ok"|"warn"|"error", pesan:[...]}]
function analisaKode(rows, prefixHint) {
  const hasil = rows.map(() => ({ level: "ok", pesan: [] }));
  const add = (i, level, msg) => {
    hasil[i].pesan.push(msg);
    if (level === "error" || (level === "warn" && hasil[i].level === "ok")) hasil[i].level = level;
  };
  const interval = rows.map(() => null);
  const namaCount = {};
  rows.forEach(r => { const n = (r.nama || "").trim().toLowerCase(); if (n) namaCount[n] = (namaCount[n] || 0) + 1; });

  rows.forEach((r, i) => {
    const raw = String(r.input || "").split(",").map(x => x.trim()).filter(Boolean);
    if ((namaCount[(r.nama || "").trim().toLowerCase()] || 0) > 1) add(i, "warn", "Nama ganda di daftar");
    if (!raw.length) { add(i, "error", "Kode kosong"); return; }
    const kodes = raw.map(k => parseKodeFoto(k, prefixHint));
    const buruk = raw.filter((_, x) => !kodes[x]);
    if (buruk.length) { add(i, "error", "Format kode janggal: " + buruk.slice(0, 2).join(", ")); return; }
    if (prefixHint) {
      const bukan4 = kodes.filter(k => k.prefix === prefixHint && k.digit !== 4);
      if (bukan4.length) add(i, "warn", "Angka kode bukan 4 digit: " + bukan4.slice(0, 2).map(k => k.raw).join(", "));
    }
    const prefixSet = [...new Set(kodes.map(k => k.prefix))];
    if (r.mode === "range") {
      if (kodes.length !== 2) { add(i, "error", `RANGE butuh 2 kode (awal & akhir), ada ${kodes.length}. Ubah ke LIST?`); return; }
      if (prefixSet.length > 1) { add(i, "error", "Awalan kamera beda di dalam range"); return; }
      const [a, b] = kodes;
      if (a.num > b.num) { add(i, "error", `Kode awal (${a.num}) lebih besar dari kode akhir (${b.num})`); return; }
      if (a.num === b.num) add(i, "warn", "Kode awal = akhir (hanya 1 foto)");
      const span = b.num - a.num + 1;
      if (span > 150) add(i, "warn", `Rentang ${span} foto, tidak biasa. Cek salah ketik`);
      interval[i] = { prefix: a.prefix, pts: [[a.num, b.num]] };
    } else {
      const uniq = new Set(kodes.map(k => k.raw));
      if (uniq.size !== kodes.length) add(i, "warn", "Ada kode ganda di dalam list");
      if (kodes.length === 1) add(i, "warn", "LIST hanya berisi 1 kode");
      const byPrefix = {};
      kodes.forEach(k => { (byPrefix[k.prefix] = byPrefix[k.prefix] || []).push([k.num, k.num]); });
      interval[i] = { byPrefix };
    }
  });

  const ranges = (iv) => iv.byPrefix ? iv.byPrefix : { [iv.prefix]: iv.pts };
  const peta = interval.map(iv => iv ? ranges(iv) : null);
  const overlapNote = rows.map(() => []);
  for (let i = 0; i < rows.length; i++) {
    if (!peta[i]) continue;
    for (let j = i + 1; j < rows.length; j++) {
      if (!peta[j]) continue;
      let hit = null;
      for (const p of Object.keys(peta[i])) {
        if (!peta[j][p]) continue;
        for (const [a1, b1] of peta[i][p]) for (const [a2, b2] of peta[j][p]) {
          if (a1 <= b2 && a2 <= b1) hit = hit || Math.max(a1, a2);
        }
      }
      if (hit !== null) {
        overlapNote[i].push(`${rows[j].nama}`);
        overlapNote[j].push(`${rows[i].nama}`);
      }
    }
  }
  overlapNote.forEach((n, i) => {
    if (!n.length) return;
    const tampil = n.slice(0, 2).join(", ") + (n.length > 2 ? ` +${n.length - 2} lainnya` : "");
    add(i, "warn", "Overlap dengan: " + tampil);
  });
  return hasil;
}

function ketBadgeHtml(h) {
  if (!h || h.level === "ok") return `<span class="ket ket-ok">✓ Wajar</span>`;
  const cls = h.level === "error" ? "ket-error" : "ket-warn";
  const ikon = h.level === "error" ? "✖" : "⚠";
  return h.pesan.map(p => `<span class="ket ${cls}" title="${escapeHtml(p)}">${ikon} ${escapeHtml(p)}</span>`).join("");
}
