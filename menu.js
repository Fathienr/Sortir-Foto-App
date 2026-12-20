/* Menu bar, tema, dan shortcut */
const TEMA_LIST = ["biru", "terang", "gelap", "hijau", "glass"];

function setTema(nama) {
  if (!TEMA_LIST.includes(nama)) nama = "biru";
  document.documentElement.setAttribute("data-theme", nama);
  try { localStorage.setItem("sortirfoto.tema", nama); } catch (e) {}
  document.querySelectorAll("[data-tema]").forEach(b => {
    b.querySelector(".menu-check").textContent = b.dataset.tema === nama ? "✓" : "";
  });
  tutupMenu();
}

function tutupMenu() {
  document.querySelectorAll(".menu.open").forEach(m => m.classList.remove("open"));
}

function menuAksi(aksi) {
  tutupMenu();
  switch (aksi) {
    case "generator": pindahTab("generator"); break;
    case "sortir": pindahTab("sortir"); break;
    case "import": pindahTab("sortir"); importCsv(); break;
    case "simpan": pindahTab("sortir"); simpanCsv(); break;
    case "fullscreen": apiSiap(() => window.pywebview.api.toggle_fullscreen()); break;
    case "keluar": apiSiap(() => window.pywebview.api.keluar()); break;
    case "panduan": bukaPanduan(); break;
    case "tentang":
      tampilkanModalInfo("Sortir Foto App v2.1", "Developed by Fathi Nurfaizi", "sukses");
      break;
  }
}

function posisiThumbPanduan() {
  const aktif = document.querySelector("#panduanSeg .seg-btn.active");
  const th = document.getElementById("panduanThumb");
  if (!aktif || !th) return;
  th.style.width = aktif.offsetWidth + "px";
  th.style.transform = `translateX(${aktif.offsetLeft}px)`;
}
function panduanTab(p) {
  document.querySelectorAll("#panduanSeg .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.p === p));
  document.querySelectorAll(".panduan-pane").forEach(s => s.classList.toggle("active", s.dataset.p === p));
  posisiThumbPanduan();
}
function bukaPanduan() {
  document.getElementById("modalPanduan").classList.add("open");
  panduanTab("alur");
  requestAnimationFrame(posisiThumbPanduan);
}
function tutupPanduan() { document.getElementById("modalPanduan").classList.remove("open"); }

(function initMenu() {
  const menus = Array.from(document.querySelectorAll(".menu"));
  menus.forEach(m => {
    m.querySelector(".menu-btn").addEventListener("click", ev => {
      ev.stopPropagation();
      const buka = !m.classList.contains("open");
      tutupMenu();
      if (buka) m.classList.add("open");
    });
    m.addEventListener("mouseenter", () => {
      if (document.querySelector(".menu.open") && !m.classList.contains("open")) {
        tutupMenu(); m.classList.add("open");
      }
    });
  });
  document.addEventListener("click", tutupMenu);
  document.addEventListener("keydown", ev => {
    if (ev.key === "Escape") { tutupMenu(); tutupPanduan(); }
    if (ev.key === "F11") { ev.preventDefault(); menuAksi("fullscreen"); return; }
    if (!ev.ctrlKey) return;
    const k = ev.key.toLowerCase();
    if (k === "1") { ev.preventDefault(); menuAksi("generator"); }
    else if (k === "2") { ev.preventDefault(); menuAksi("sortir"); }
    else if (k === "o") { ev.preventDefault(); menuAksi("import"); }
    else if (k === "s") { ev.preventDefault(); menuAksi("simpan"); }
  });
  let tema = "biru";
  try { tema = localStorage.getItem("sortirfoto.tema") || "biru"; } catch (e) {}
  setTema(tema);
})();
