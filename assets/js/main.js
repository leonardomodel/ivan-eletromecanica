(function () {
  "use strict";

  var WHATSAPP = "5545998465881";

  /* ---------- Ano no rodapé ---------- */
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Menu mobile ---------- */
  var toggle = document.getElementById("navToggle");
  var nav = document.getElementById("nav");

  function setMenu(open) {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  }

  toggle.addEventListener("click", function () {
    setMenu(!nav.classList.contains("is-open"));
  });
  nav.addEventListener("click", function (e) {
    if (e.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") setMenu(false);
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth > 1100) setMenu(false);
  });

  /* ---------- Consulta de status (dados de demonstração) ----------
     Substituir por uma chamada à API do sistema da oficina quando existir. */
  var ORDERS = [
    {
      os: "OS-2026-0412", placa: "ABC-1D23", veiculo: "VW Gol 1.6 MSI • 2019", etapa: 3,
      texto: "Substituição do alternador e revisão de chicote em andamento. Previsão: hoje, 17h30."
    },
    {
      os: "OS-2026-0398", placa: "QWE-4F56", veiculo: "Fiat Strada 1.4 • 2017", etapa: 2,
      texto: "Leitura com scanner concluída. Orçamento enviado pelo WhatsApp, aguardando aprovação."
    },
    {
      os: "OS-2026-0385", placa: "RTY-7G89", veiculo: "Chevrolet Onix 1.0 • 2020", etapa: 4,
      texto: "Troca de pastilhas e discos dianteiros finalizada. Veículo pronto para retirada."
    }
  ];
  var STEPS = ["Recebido", "Diagnóstico", "Em conserto", "Pronto"];

  var statusForm = document.getElementById("statusForm");
  var statusQuery = document.getElementById("statusQuery");
  var statusError = document.getElementById("statusError");
  var statusCard = document.getElementById("statusCard");

  function normalize(v) {
    return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function renderOrder(o) {
    document.getElementById("statusMeta").textContent = o.os + " • Placa " + o.placa;
    document.getElementById("statusVehicle").textContent = o.veiculo;
    document.getElementById("statusText").textContent = o.texto;

    var done = o.etapa === STEPS.length;
    var badge = document.getElementById("statusBadge");
    badge.classList.toggle("badge--green", done);
    document.getElementById("statusBadgeText").textContent = STEPS[o.etapa - 1];

    var items = document.querySelectorAll("#statusSteps .progress__step");
    items.forEach(function (li, i) {
      var n = i + 1;
      li.classList.toggle("is-done", n < o.etapa || (done && n === o.etapa));
      li.classList.toggle("is-current", n === o.etapa && !done);
    });

    document.getElementById("statusContact").href =
      "https://wa.me/" + WHATSAPP + "?text=" +
      encodeURIComponent("Olá! Gostaria de falar sobre a " + o.os + " (placa " + o.placa + ").");
  }

  statusForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = normalize(statusQuery.value);
    statusError.hidden = true;

    if (!q) {
      statusError.textContent = "Informe a placa ou o número da OS.";
      statusError.hidden = false;
      return;
    }

    var found = ORDERS.find(function (o) {
      return normalize(o.os) === q || normalize(o.placa) === q;
    });

    if (!found) {
      statusError.textContent = "Nenhuma ordem de serviço encontrada. Confira os dados ou fale com a oficina.";
      statusError.hidden = false;
      return;
    }

    statusCard.classList.add("is-loading");
    setTimeout(function () {
      renderOrder(found);
      statusCard.classList.remove("is-loading");
    }, 250);
  });

  /* ---------- Máscara de telefone ---------- */
  var phone = document.getElementById("qWhats");
  phone.addEventListener("input", function () {
    var d = phone.value.replace(/\D/g, "").slice(0, 11);
    var out = d;
    if (d.length > 2) out = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 7) out = "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    phone.value = out;
  });

  /* ---------- Formulário de orçamento → WhatsApp ---------- */
  var quoteForm = document.getElementById("quoteForm");
  var feedback = document.getElementById("quoteFeedback");

  quoteForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = quoteForm.elements;
    var required = [f.nome, f.whatsapp, f.veiculo];
    var invalid = required.filter(function (el) { return !el.value.trim(); });

    required.forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });
    if (phone.value.replace(/\D/g, "").length < 10 && invalid.indexOf(phone) === -1) {
      phone.classList.add("is-invalid");
      invalid.push(phone);
    }

    if (invalid.length) {
      feedback.textContent = "Preencha os campos destacados.";
      invalid[0].focus();
      return;
    }
    feedback.textContent = "";

    var msg =
      "Olá, Ivan! Gostaria de solicitar um orçamento.\n\n" +
      "*Nome:* " + f.nome.value.trim() + "\n" +
      "*WhatsApp:* " + f.whatsapp.value.trim() + "\n" +
      "*Veículo:* " + f.veiculo.value.trim() + "\n" +
      "*Serviço:* " + f.servico.value + "\n" +
      (f.mensagem.value.trim() ? "*Problema:* " + f.mensagem.value.trim() : "");

    window.open("https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
  });

  quoteForm.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) {
      e.target.classList.remove("is-invalid");
    }
  });

  /* ---------- Mapa ----------
     O Google não exibe o mapa incorporado quando a página é aberta como arquivo (file://).
     Nesse caso, mostra um aviso com link; no site publicado (http/https) o mapa carrega normalmente. */
  if (location.protocol === "file:") {
    var mapFrame = document.querySelector(".location__map iframe");
    if (mapFrame) {
      var notice = document.createElement("div");
      notice.className = "location__map-notice";
      notice.innerHTML =
        "<p>O mapa do Google aparece quando o site está publicado ou aberto por um servidor local.</p>" +
        "<a class=\"btn btn--white\" href=\"https://www.google.com/maps?q=-24.5388429,-54.067883&z=17&hl=pt-BR\" target=\"_blank\" rel=\"noopener\">Ver no Google Maps</a>";
      mapFrame.replaceWith(notice);
    }
  }
})();
