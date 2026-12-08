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

  /* ---------- Consulta de status ----------
     Lê as OS cadastradas no painel (assets/js/os-data.js).
     TODO: substituir por uma chamada à API do sistema da oficina quando existir. */
  var STEPS = ["Recebido", "Diagnóstico", "Em conserto", "Pronto"];
  // Status do painel -> etapa da barra de progresso (1 a 4)
  var ETAPA = { recebido: 1, diagnostico: 2, aprovacao: 2, conserto: 3, peca: 3, pronto: 4, entregue: 4 };
  var TEXTO_PADRAO = {
    recebido: "Veículo recebido na oficina. Em breve ele entra em diagnóstico.",
    diagnostico: "Diagnóstico em andamento. Assim que concluído, enviamos o orçamento pelo WhatsApp para aprovação.",
    aprovacao: "Diagnóstico concluído. O orçamento foi enviado pelo WhatsApp e aguarda a sua aprovação para iniciarmos o conserto.",
    conserto: "Serviço em andamento.",
    peca: "Aguardando a chegada de peça para continuar o serviço.",
    pronto: "Serviço finalizado. Veículo pronto para retirada.",
    entregue: "Veículo entregue. Obrigado pela confiança!"
  };

  var statusForm = document.getElementById("statusForm");
  var statusQuery = document.getElementById("statusQuery");
  var statusError = document.getElementById("statusError");
  var statusCard = document.getElementById("statusCard");

  function normalize(v) {
    return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  // Por segurança, mostra só a primeira letra e os dois últimos caracteres: ABC-1D23 -> A••-••23
  function maskPlaca(placa) {
    var p = normalize(placa);
    if (p.length < 7) return "•••-••••";
    return p[0] + "••-••" + p.slice(5);
  }

  // Primeiro nome + inicial do sobrenome: "Marcos Ferreira" -> "Marcos F."
  function shortName(nome) {
    var parts = String(nome || "").trim().split(/\s+/);
    return parts.length > 1 ? parts[0] + " " + parts[parts.length - 1][0] + "." : parts[0];
  }

  function fmtPrevisao(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d)) return "";
    var hoje = new Date(), amanha = new Date();
    amanha.setDate(hoje.getDate() + 1);
    var hora = String(d.getHours()).padStart(2, "0") + "h" + String(d.getMinutes()).padStart(2, "0");
    if (d.toDateString() === hoje.toDateString()) return "hoje, " + hora;
    if (d.toDateString() === amanha.toDateString()) return "amanhã, " + hora;
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + ", " + hora;
  }

  function renderOrder(o) {
    var etapa = ETAPA[o.status] || 1;
    var done = etapa === STEPS.length;

    document.getElementById("statusMeta").textContent = o.os + " • Placa " + maskPlaca(o.placa);
    document.getElementById("statusVehicle").textContent = o.veiculo + (o.ano ? " • " + o.ano : "");
    document.getElementById("statusClient").textContent = "Cliente: " + shortName(o.cliente);

    var texto = o.laudo || TEXTO_PADRAO[o.status] || "";
    var prev = !done && fmtPrevisao(o.previsao);
    if (prev) texto += (texto && !/[.!?]$/.test(texto) ? "." : "") + " Previsão: " + prev + ".";
    document.getElementById("statusText").textContent = texto;

    var badge = document.getElementById("statusBadge");
    badge.classList.toggle("badge--green", done);
    badge.classList.toggle("badge--red", o.status === "peca");
    badge.classList.toggle("badge--warning", o.status === "diagnostico" || o.status === "aprovacao");
    document.getElementById("statusBadgeText").textContent = window.IvanOS.STATUS[o.status] || STEPS[etapa - 1];

    var items = document.querySelectorAll("#statusSteps .progress__step");
    items.forEach(function (li, i) {
      var n = i + 1;
      li.classList.toggle("is-done", n < etapa || (done && n === etapa));
      li.classList.toggle("is-current", n === etapa && !done);
    });

    document.getElementById("statusContact").href = window.IvanWhats.link(WHATSAPP, [
      "👋 Olá! Gostaria de falar sobre o conserto do meu veículo 🚗🔧",
      "",
      "📋 *OS:* " + o.os,
      "🚘 *Veículo:* " + o.veiculo + (o.ano ? " " + o.ano : ""),
      "📍 *Etapa atual:* " + (window.IvanOS.STATUS[o.status] || ""),
      "",
      "Fico no aguardo! 🙏"
    ].join("\n"));
  }

  function findOrder(q) {
    // Lido a cada busca para refletir o que acabou de ser salvo no painel
    var list = window.IvanOS.load();
    var byOs = list.filter(function (o) { return normalize(o.os) === q; })[0];
    if (byOs) return byOs;
    // Mesma placa em várias OS: mostra a mais recente
    return list.filter(function (o) { return normalize(o.placa) === q; })
      .sort(function (a, b) { return String(b.criadaEm).localeCompare(String(a.criadaEm)); })[0];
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

    var found = findOrder(q);

    if (!found) {
      statusError.textContent = "Nenhuma ordem de serviço encontrada. Confira os dados ou fale com a oficina.";
      statusError.hidden = false;
      return;
    }

    statusCard.classList.add("is-loading");
    setTimeout(function () {
      renderOrder(found);
      document.getElementById("statusEmpty").hidden = true;
      document.getElementById("statusResult").hidden = false;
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

    var linhas = [
      "👋 Olá, Ivan! Vim pelo site e gostaria de um *orçamento* 🔧✨",
      "",
      "👤 *Nome:* " + f.nome.value.trim(),
      "📱 *WhatsApp:* " + f.whatsapp.value.trim(),
      "🚗 *Veículo:* " + f.veiculo.value.trim(),
      "🛠️ *Serviço:* " + f.servico.value
    ];
    if (f.mensagem.value.trim()) linhas.push("📝 *O que está acontecendo:* " + f.mensagem.value.trim());
    linhas.push("", "Fico no aguardo do retorno! 🙏😊");

    window.IvanWhats.open(WHATSAPP, linhas.join("\n"));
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
