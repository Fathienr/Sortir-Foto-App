/* Generator CSV - data diproses lokal di browser */
let generatorRows = [];

let tabAktif = "generator";
let tabToken = 0;
function posisiIndikatorTab() {
  const ind = document.getElementById("tabIndicator");
  const btn = document.getElementById(tabAktif === "generator" ? "tabGenerator" : "tabSortir");
  if (!ind || !btn) return;
  ind.style.width = btn.offsetWidth + "px";
  ind.style.transform = `translateX(${btn.offsetLeft}px)`;
}
function pindahTab(tab) {
  if (tab === tabAktif) return;
  const token = ++tabToken;
  const arah = tab === "sortir" ? 1 : -1;
  const idKeluar = tabAktif === "generator" ? "halamanGenerator" : "halamanSortir";
  const idMasuk = tab === "generator" ? "halamanGenerator" : "halamanSortir";
  const keluar = document.getElementById(idKeluar), masuk = document.getElementById(idMasuk);
  const tampil = tab === "generator" ? "block" : "flex";
  tabAktif = tab;
  document.getElementById("tabGenerator").classList.toggle("active", tab === "generator");
  document.getElementById("tabSortir").classList.toggle("active", tab === "sortir");
  posisiIndikatorTab();
  keluar.style.setProperty("--dir", arah);
  masuk.style.setProperty("--dir", arah);
  keluar.classList.remove("tab-in"); keluar.classList.add("tab-out");
  setTimeout(() => {
    if (token !== tabToken) return;
    keluar.style.display = "none"; keluar.classList.remove("tab-out");
    masuk.style.display = tampil;
    masuk.classList.remove("tab-in"); void masuk.offsetWidth; masuk.classList.add("tab-in");
    setTimeout(() => masuk.classList.remove("tab-in"), 520);
  }, 150);
}
window.addEventListener("resize", posisiIndikatorTab);
window.addEventListener("load", () => { posisiIndikatorTab(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(posisiIndikatorTab); });
function setGeneratorNotice(msg, type="") {
  const el=document.getElementById("generatorNotice"); el.textContent=msg; el.className="generator-notice "+type;
}
function bersihkanGenerator() {
  document.getElementById("pasteData").value="";
  document.getElementById("generatorResults").style.display="none";
  document.getElementById("generatorEmpty").style.display="flex";
  generatorRows=[]; setGeneratorNotice("");
}
function normalizeKode(raw,prefix) {
  const tokens=String(raw||"").match(/[A-Za-z0-9]+/g)||[];
  return tokens.map(token=>{
    const upper=token.toUpperCase();
    return /^[A-Z]/.test(upper) ? (upper.startsWith(prefix)?upper:prefix+upper) : prefix+upper;
  });
}
function bacaDataGenerator() {
  const prefix=document.getElementById("prefixKode").value.trim().toUpperCase();
  const raw=document.getElementById("pasteData").value.trim();
  if(!prefix) return setGeneratorNotice("Prefix kode wajib diisi.","error");
  if(!/^[A-Z0-9]+$/.test(prefix)) return setGeneratorNotice("Prefix hanya boleh huruf dan angka.","error");
  if(!raw) return setGeneratorNotice("Tempel data Google Sheets terlebih dahulu.","error");
  const parsed=[];
  for(const line of raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
    let cols=line.split("\t").map(x=>x.trim());
    if(cols.length<2){
      const m=line.match(/^(.+?)\s{2,}(.+)$/);
      if(m) cols=[m[1].trim(),m[2].trim()]; else continue;
    }
    const nama=cols[0].trim(), codeText=cols.slice(1).join(" ").trim();
    if(!nama||!codeText||/^(nama(_siswa)?|name)$/i.test(nama)) continue;
    if(/^(kode(_foto)?|input)$/i.test(codeText)) continue;
    const codes=normalizeKode(codeText,prefix);
    if(codes.length) parsed.push({nama,mode:"range",input:codes.join(",")});
  }
  if(!parsed.length) return setGeneratorNotice("Tidak ada baris valid. Pastikan data terdiri dari kolom Nama dan Kode Foto.","error");
  generatorRows=parsed; renderGeneratorRows();
  document.getElementById("generatorResults").style.display="flex";
  document.getElementById("generatorEmpty").style.display="none";
  setGeneratorNotice(`${parsed.length} data berhasil dibaca. Semua mode dimulai dari RANGE.`,"success");
}
function renderGeneratorRows(){
  const prefix=document.getElementById("prefixKode").value.trim().toUpperCase();
  const ket=analisaKode(generatorRows,prefix);
  const nBermasalah=ket.filter(k=>k.level!=="ok").length;
  document.getElementById("generatorBody").innerHTML=generatorRows.map((r,i)=>`
    <tr class="${ket[i].level==="ok"?"":"row-"+ket[i].level}">
      <td><input class="nama-input" value="${escapeHtml(r.nama)}" onchange="ubahGenerator(${i},'nama',this.value)"></td>
      <td><select onchange="ubahGenerator(${i},'mode',this.value)">
        <option value="range" ${r.mode==="range"?"selected":""}>range</option>
        <option value="list" ${r.mode==="list"?"selected":""}>list</option>
      </select></td>
      <td><input class="kode-input" value="${escapeHtml(r.input)}" onchange="ubahGenerator(${i},'input',this.value)"></td>
      <td class="ket-cell">${ketBadgeHtml(ket[i])}</td>
      <td><button class="generator-delete" onclick="hapusGeneratorRow(${i})">Hapus</button></td>
    </tr>`).join("");
  document.getElementById("generatorCount").textContent=`${generatorRows.length} data`+(nBermasalah?` · ${nBermasalah} baris perlu dicek`:" · semua kode wajar");
}
function ubahGenerator(i,k,v){generatorRows[i][k]=k==="mode"?v:v.trim();renderGeneratorRows();}
function hapusGeneratorRow(i){generatorRows.splice(i,1);renderGeneratorRows();}
function csvEscape(v){const s=String(v??"");return /[",\r\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}
function downloadGeneratorCsv(){
  if(!generatorRows.length)return setGeneratorNotice("Tidak ada data untuk diekspor.","error");
  if(generatorRows.some(r=>!r.nama.trim()||!["range","list"].includes(r.mode)||!r.input.trim()))
    return setGeneratorNotice("Nama, mode, dan input tidak boleh kosong.","error");
  const rows=[["nama_siswa","mode","input"],...generatorRows.map(r=>[r.nama.trim(),r.mode,r.input.trim()])];
  const csv="\uFEFF"+rows.map(r=>r.map(csvEscape).join(",")).join("\r\n");
  const nMasalah=analisaKode(generatorRows,document.getElementById("prefixKode").value.trim().toUpperCase()).filter(k=>k.level!=="ok").length;
  const catatan=nMasalah?` (${nMasalah} baris masih bertanda peringatan)`:"";
  if(window.pywebview&&window.pywebview.api&&window.pywebview.api.simpan_teks_dialog){
    window.pywebview.api.simpan_teks_dialog("daftar_sortir.csv",csv).then(h=>{
      if(!h||!h.ok) return setGeneratorNotice("Penyimpanan dibatalkan.","");
      setGeneratorNotice("CSV tersimpan di: "+h.path+catatan,"success");
    }).catch(e=>setGeneratorNotice("Gagal menyimpan CSV: "+e,"error"));
    return;
  }
  // Fallback bila dibuka di browser biasa
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="daftar_sortir.csv";
  document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  setGeneratorNotice("CSV berhasil diunduh. Silakan import ke menu Sortir Foto.","success");
}
