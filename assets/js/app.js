/* Estrutura comum da gestão interna (painel de OS e orçamentos):
   aviso rápido, menu lateral em gaveta, módulos em desenvolvimento e sair. */
window.IvanApp = (function () {
  "use strict";

  /* ---------- Aviso rápido ---------- */
  var toastEl = document.getElementById("toast");
  var toastTimer;
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 3500);
  }

  /* ---------- Menu lateral (tablet/celular) ---------- */
  var sidebar = document.getElementById("sidebar");
  var menuBtn = document.getElementById("menuToggle");
  var backdrop = document.getElementById("sidebarBackdrop");

  function setMenu(open) {
    sidebar.classList.toggle("is-open", open);
    backdrop.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  }
  menuBtn.addEventListener("click", function () { setMenu(!sidebar.classList.contains("is-open")); });
  backdrop.addEventListener("click", function () { setMenu(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });
  window.addEventListener("resize", function () { if (window.innerWidth > 1024) setMenu(false); });

  document.querySelectorAll("[data-soon]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      setMenu(false);
      toast("Módulo " + a.textContent.trim() + " em desenvolvimento.");
    });
  });

  document.getElementById("logout").addEventListener("click", function () {
    sessionStorage.removeItem("ivan_sessao");
    localStorage.removeItem("ivan_sessao");
    location.href = "login.html";
  });

  /* ---------- Utilitários ---------- */
  var brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDateTime(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }
  function fmtDate(isoDate) {
    if (!isoDate) return "";
    var p = String(isoDate).slice(0, 10).split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : "";
  }
  function nowLocalISO() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  }
  function param(name) { return new URLSearchParams(location.search).get(name); }

  /* ---------- Filtro por situação (chips acima da tabela) ----------
     opcoes: [{ valor: "", rotulo: "Todas" }, { valor: "pronto", rotulo: "Pronto", cor: "status--pronto" }, ...]
     Cada chip mostra quantos registros há naquela situação (dentro da busca atual). */
  function filtroSituacao(el, opcoes, onChange) {
    var atual = "";
    el.innerHTML = '<span class="sit-filtro__label" aria-hidden="true">Situação:</span>' +
      opcoes.map(function (o) {
        return '<button type="button" class="sit-chip" data-sit="' + esc(o.valor) + '" aria-pressed="' + (o.valor === atual) + '">' +
          (o.cor ? '<span class="sit-chip__dot ' + esc(o.cor) + '" aria-hidden="true"></span>' : "") +
          (o.icone || "") + "<span>" + esc(o.rotulo) + '</span><span class="sit-chip__n" data-n></span></button>';
      }).join("");
    function marcar() {
      el.querySelectorAll(".sit-chip").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.sit === atual)); });
    }
    el.addEventListener("click", function (e) {
      var b = e.target.closest(".sit-chip");
      if (!b) return;
      atual = b.dataset.sit === atual ? "" : b.dataset.sit; // clicar de novo no chip ativo volta para "Todas"
      marcar();
      onChange(atual);
    });
    return {
      valor: function () { return atual; },
      definir: function (v) { atual = v || ""; marcar(); },
      rotulo: function (v) { var o = opcoes.filter(function (x) { return x.valor === v; })[0]; return o ? o.rotulo : ""; },
      // contagens: { "": total, pronto: 2, ... }
      contar: function (contagens) {
        el.querySelectorAll(".sit-chip").forEach(function (b) {
          var n = contagens[b.dataset.sit] || 0;
          b.querySelector("[data-n]").textContent = n;
          b.classList.toggle("is-vazio", !n && b.dataset.sit !== "");
          b.setAttribute("aria-label", b.textContent.replace(/\d+$/, "").trim() + ": " + n);
        });
      }
    };
  }

  return { toast: toast, setMenu: setMenu, brl: brl, esc: esc, fmtDateTime: fmtDateTime, fmtDate: fmtDate, nowLocalISO: nowLocalISO, param: param, filtroSituacao: filtroSituacao };
})();
