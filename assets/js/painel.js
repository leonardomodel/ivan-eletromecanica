(function () {
  "use strict";

  var OS = window.IvanOS;
  var STATUS = OS.STATUS;
  var hist = OS.hist;

  var OFICINA = {
    nome: "Eletromecânica Automotiva Ivan",
    cidade: "Marechal Cândido Rondon - PR",
    fone: "(45) 99846-5881"
  };

  var STATUS_EMOJI = { recebido: "📥", diagnostico: "🔍", conserto: "🔧", peca: "📦", pronto: "✅", entregue: "🏁" };

  function save() { OS.save(ordens); }

  var ordens = OS.load();
  function findOrdem(code) { return ordens.filter(function (o) { return o.os === code; })[0]; }

  /* ---------- Utilitários ---------- */
  var brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  function fmtDateTime(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }
  function veiculoCompleto(o) { return o.veiculo + (o.ano ? " " + o.ano : ""); }
  function nowLocalISO() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  }

  var toastEl = document.getElementById("toast");
  var toastTimer;
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 3500);
  }

  /* ---------- Tabela ---------- */
  var body = document.getElementById("osBody");
  var empty = document.getElementById("osEmpty");
  var search = document.getElementById("search");

  function render(highlight) {
    var q = norm(search.value);
    var list = ordens.filter(function (o) {
      return !q || [o.os, o.placa, o.cliente, o.veiculo].some(function (v) { return norm(v).indexOf(q) !== -1; });
    });

    body.innerHTML = list.map(function (o) {
      return '<tr class="is-clickable' + (o.os === highlight ? " is-new" : "") + '" data-os="' + esc(o.os) + '" tabindex="0" aria-label="Abrir ' + esc(o.os) + " de " + esc(o.cliente) + '">' +
        '<td data-col="os"><span class="mono os-code">' + esc(o.os) + "</span></td>" +
        '<td data-col="cliente">' + esc(o.cliente) + "</td>" +
        '<td data-col="veiculo">' + esc(veiculoCompleto(o)) + " · " + esc(o.placa) + "</td>" +
        '<td data-col="servico" class="muted">' + esc(o.servico) + "</td>" +
        '<td data-col="status"><span class="status status--' + esc(o.status) + '">' + esc(STATUS[o.status] || o.status) + "</span></td>" +
        '<td data-col="valor" class="num mono">' + (o.valor ? esc(brl.format(o.valor)) : "A orçar") + "</td>" +
        "</tr>";
    }).join("");

    empty.hidden = list.length > 0;
  }

  search.addEventListener("input", function () { render(); });
  render();

  // Abrir OS: clique ou Enter/Espaço na linha
  body.addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-os]");
    if (tr) openOs(findOrdem(tr.dataset.os));
  });
  body.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr[data-os]")) {
      e.preventDefault();
      openOs(findOrdem(e.target.dataset.os));
    }
  });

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

  /* =========================================================
     Popup da OS (nova / abrir para editar)
     ========================================================= */
  var modal = document.getElementById("osModal");
  var form = document.getElementById("osForm");
  var f = form.elements;
  var codeEl = document.getElementById("osModalCode");
  var titleEl = document.getElementById("osModalTitle");
  var metaEl = document.getElementById("osModalMeta");
  var statusLegend = document.getElementById("statusLegend");
  var notificarLabel = document.getElementById("notificarLabel");
  var historyGroup = document.getElementById("historyGroup");
  var historyList = document.getElementById("historyList");
  var feedback = document.getElementById("osFeedback");
  var pdfTools = document.getElementById("pdfTools");
  var submitText = document.getElementById("osSubmitText");

  var editing = null; // OS aberta para edição (null = nova)

  function nextCode() {
    var year = new Date().getFullYear();
    var max = ordens.reduce(function (m, o) {
      var parts = o.os.split("-");
      return parts[1] === String(year) ? Math.max(m, parseInt(parts[2], 10) || 0) : m;
    }, 0);
    if (!max) max = ordens.reduce(function (m, o) { return Math.max(m, parseInt(o.os.split("-")[2], 10) || 0); }, 0);
    return "OS-" + year + "-" + String(max + 1).padStart(4, "0");
  }

  function setServico(value) {
    var sel = f.servico;
    if (value && !Array.prototype.some.call(sel.options, function (op) { return op.value === value; })) {
      sel.add(new Option(value, value), sel.options[sel.options.length - 1]); // serviços antigos fora da lista
    }
    sel.value = value || "";
  }

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }

  function openNew() {
    editing = null;
    resetForm();
    codeEl.textContent = nextCode();
    titleEl.textContent = "Nova ordem de serviço";
    metaEl.hidden = true;
    statusLegend.textContent = "Etapa inicial";
    notificarLabel.textContent = "Avisar o cliente pelo WhatsApp";
    f.notificar.checked = true;
    historyGroup.hidden = true;
    pdfTools.hidden = true;
    submitText.textContent = "Abrir ordem de serviço";
    modal.showModal();
    f.cliente.focus();
  }

  function openOs(o) {
    if (!o) return;
    editing = o;
    resetForm();
    codeEl.textContent = o.os;
    titleEl.textContent = o.cliente;
    metaEl.textContent = "Aberta em " + (fmtDateTime(o.criadaEm) || "—") +
      (o.atualizadaEm ? " · Atualizada em " + fmtDateTime(o.atualizadaEm) : "");
    metaEl.hidden = false;
    statusLegend.textContent = "Status da OS";
    notificarLabel.textContent = "Avisar o cliente pelo WhatsApp sobre esta atualização";
    f.notificar.checked = false;

    f.cliente.value = o.cliente || "";
    f.whatsapp.value = o.whatsapp || "";
    f.veiculo.value = o.veiculo || "";
    f.ano.value = o.ano || "";
    f.placa.value = o.placa || "";
    f.km.value = o.km || "";
    setServico(o.servico);
    f.tecnico.value = o.tecnico || "Ivan Oliveira";
    f.relato.value = o.relato || "";
    f.laudo.value = o.laudo || "";
    f.previsao.value = o.previsao || "";
    f.valor.value = o.valor ? o.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
    f.status.value = o.status;

    renderHistory(o);
    historyGroup.hidden = false;
    pdfTools.hidden = false;
    submitText.textContent = "Salvar alterações";
    modal.showModal();
  }

  function renderHistory(o) {
    var items = (o.historico && o.historico.length) ? o.historico : [hist(o.status, o.criadaEm)];
    historyList.innerHTML = items.slice().reverse().map(function (h) {
      return '<li><span class="status status--' + esc(h.status) + '">' + esc(STATUS[h.status] || h.status) + "</span>" +
        '<time datetime="' + esc(h.em) + '">' + esc(fmtDateTime(h.em) || "—") + "</time></li>";
    }).join("");
  }

  document.getElementById("newOsBtn").addEventListener("click", openNew);
  modal.querySelectorAll("[data-close]").forEach(function (b) {
    b.addEventListener("click", function () { modal.close(); });
  });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });

  // Ao trocar o status de uma OS existente, já sugere avisar o cliente
  form.addEventListener("change", function (e) {
    if (editing && e.target.name === "status") f.notificar.checked = e.target.value !== editing.status;
  });

  /* Máscaras */
  f.whatsapp.addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 11), out = d;
    if (d.length > 2) out = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 6) out = "(" + d.slice(0, 2) + ") " + d.slice(2, d.length - 4) + "-" + d.slice(d.length - 4);
    this.value = out;
  });
  f.placa.addEventListener("input", function () {
    var v = this.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
    this.value = v.length > 3 ? v.slice(0, 3) + "-" + v.slice(3) : v;
  });
  f.ano.addEventListener("input", function () { this.value = this.value.replace(/\D/g, "").slice(0, 4); });
  f.km.addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 7);
    this.value = d ? Number(d).toLocaleString("pt-BR") : "";
  });
  f.valor.addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 9);
    this.value = d ? (Number(d) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
  });

  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) e.target.classList.remove("is-invalid");
  });

  // Valores atuais do formulário (usados para salvar e para o PDF)
  function readForm() {
    return {
      cliente: f.cliente.value.trim(),
      whatsapp: f.whatsapp.value.trim(),
      veiculo: f.veiculo.value.trim(),
      ano: f.ano.value,
      placa: f.placa.value,
      km: f.km.value,
      servico: f.servico.value,
      relato: f.relato.value.trim(),
      laudo: f.laudo.value.trim(),
      tecnico: f.tecnico.value,
      previsao: f.previsao.value,
      status: f.status.value,
      valor: f.valor.value ? Number(f.valor.value.replace(/\./g, "").replace(",", ".")) : 0
    };
  }

  function validate() {
    var required = [f.cliente, f.whatsapp, f.veiculo, f.placa, f.servico];
    var invalid = required.filter(function (el) { return !el.value.trim(); });
    if (f.whatsapp.value && f.whatsapp.value.replace(/\D/g, "").length < 10) invalid.push(f.whatsapp);
    if (f.placa.value && f.placa.value.replace(/\W/g, "").length !== 7) invalid.push(f.placa);

    required.forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });
    if (invalid.length) {
      feedback.textContent = "Confira os campos destacados: cliente, WhatsApp, veículo, placa (7 caracteres) e serviço.";
      invalid[0].focus();
      return false;
    }
    feedback.textContent = "";
    return true;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) return;

    var dados = readForm();
    var agora = nowLocalISO();
    var ordem, criada = !editing, mudouStatus = false;

    if (criada) {
      ordem = dados;
      ordem.os = codeEl.textContent;
      ordem.criadaEm = agora;
      ordem.historico = [hist(dados.status, agora)];
      ordens.unshift(ordem);

      var kpi = document.getElementById(dados.status === "peca" ? "kpiPeca" : "kpiAndamento");
      kpi.textContent = String((parseInt(kpi.textContent, 10) || 0) + 1);
    } else {
      ordem = editing;
      mudouStatus = dados.status !== ordem.status;
      if (!ordem.historico || !ordem.historico.length) ordem.historico = [hist(ordem.status, ordem.criadaEm || agora)];
      if (mudouStatus) ordem.historico.push(hist(dados.status, agora));
      Object.keys(dados).forEach(function (k) { ordem[k] = dados[k]; });
      ordem.atualizadaEm = agora;
    }

    save();
    search.value = "";
    render(ordem.os);
    modal.close();
    toast(criada ? ordem.os + " aberta para " + ordem.cliente + "." :
      ordem.os + (mudouStatus ? " agora está em: " + STATUS[ordem.status] + "." : " atualizada."));

    if (f.notificar.checked) {
      var msg = criada ? msgAbertura(ordem) : msgAtualizacao(ordem, mudouStatus);
      window.open("https://wa.me/" + foneWhats(ordem.whatsapp) + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
    }
  });

  /* ---------- Mensagens de WhatsApp ---------- */
  function foneWhats(fone) { return "55" + String(fone || "").replace(/\D/g, ""); }
  function primeiroNome(nome) { return String(nome || "").split(" ")[0]; }

  function linhasResumo(o) {
    var l = [
      "📋 *OS:* " + o.os,
      "🚗 *Veículo:* " + veiculoCompleto(o),
      "🔢 *Placa:* " + o.placa,
      "🛠️ *Serviço:* " + o.servico,
      "📍 *Etapa atual:* " + (STATUS_EMOJI[o.status] || "") + " " + STATUS[o.status]
    ];
    if (o.previsao && o.status !== "pronto" && o.status !== "entregue") l.push("📅 *Previsão de entrega:* " + fmtDateTime(o.previsao));
    if (o.valor) l.push("💰 *Valor estimado:* " + brl.format(o.valor));
    return l;
  }

  function msgAbertura(o) {
    return ["👋 Olá, *" + primeiroNome(o.cliente) + "*! Aqui é da *" + OFICINA.nome + "* ⚡🔧", "",
      "✅ Sua ordem de serviço foi aberta:", ""]
      .concat(linhasResumo(o))
      .concat(["", "📲 Vamos te avisar a cada etapa do conserto. Você também pode acompanhar o status pelo nosso site com o número da OS ou a placa.",
        "", "Qualquer dúvida, é só responder esta mensagem! 😉"]).join("\n");
  }

  function msgAtualizacao(o, mudouStatus) {
    var abertura = {
      diagnostico: "🔍 Seu veículo está em *diagnóstico*. Assim que tivermos o resultado, enviamos o orçamento para sua aprovação.",
      conserto: "🔧 O conserto do seu veículo *começou*!",
      peca: "📦 Estamos *aguardando a chegada de uma peça* para continuar o serviço.",
      pronto: "✅ Boa notícia: seu veículo está *pronto para retirada*! 🎉",
      entregue: "🏁 Veículo *entregue*. Obrigado pela confiança!",
      recebido: "📥 Seu veículo foi *recebido* na oficina."
    };
    var l = ["👋 Olá, *" + primeiroNome(o.cliente) + "*! Aqui é da *" + OFICINA.nome + "* ⚡🔧", "",
      mudouStatus ? abertura[o.status] : "📝 Atualizamos as informações da sua ordem de serviço.", ""]
      .concat(linhasResumo(o));
    if (o.laudo) l.push("", "🧰 *Diagnóstico/serviços:* " + o.laudo);
    if (o.status === "pronto") l.push("", "🕗 Atendimento: Seg a Sex 08:00–18:00 | Sáb 08:00–12:00");
    l.push("", "Qualquer dúvida, é só responder esta mensagem! 😉");
    return l.join("\n");
  }

  /* =========================================================
     PDF A4 da ordem de serviço
     ========================================================= */
  var docHost = document.getElementById("osDocHost");
  var LOGO = "assets/img/logo-ivan-horizontal.png";

  function docField(label, value, cls) {
    return '<div class="os-doc__field' + (cls ? " " + cls : "") + '"><span>' + esc(label) + "</span><strong>" + (value ? esc(value) : "—") + "</strong></div>";
  }

  function buildDoc(o) {
    var items = (o.historico && o.historico.length) ? o.historico : [hist(o.status, o.criadaEm)];
    var historico = items.map(function (h) {
      return "<tr><td>" + esc(fmtDateTime(h.em) || "—") + '</td><td><span class="status status--' + esc(h.status) + '">' + esc(STATUS[h.status]) + "</span></td></tr>";
    }).join("");

    return '<article class="os-doc">' +
      '<header class="os-doc__head">' +
        '<div class="os-doc__logo"><img src="' + LOGO + '" alt="" /></div>' +
        '<div class="os-doc__id"><span>Ordem de serviço</span><strong class="mono">' + esc(o.os) + "</strong></div>" +
        '<div class="os-doc__status"><span class="status status--' + esc(o.status) + '">' + esc(STATUS[o.status]) + "</span>" +
          "<small>Emitida em " + esc(fmtDateTime(nowLocalISO())) + "</small></div>" +
      "</header>" +
      '<div class="os-doc__band">' + esc(OFICINA.nome) + " · " + esc(OFICINA.cidade) + " · " + esc(OFICINA.fone) + "</div>" +

      '<div class="os-doc__body">' +
        '<div class="os-doc__cols">' +
          '<section class="os-doc__box"><h3>Cliente</h3>' +
            docField("Nome", o.cliente) + docField("WhatsApp", o.whatsapp) + "</section>" +
          '<section class="os-doc__box"><h3>Veículo</h3>' +
            '<div class="os-doc__row">' + docField("Marca e modelo", o.veiculo) + docField("Ano", o.ano) + "</div>" +
            '<div class="os-doc__row">' + docField("Placa", o.placa, "is-mono") + docField("Quilometragem", o.km ? o.km + " km" : "") + "</div></section>" +
        "</div>" +

        '<section class="os-doc__box"><h3>Serviço</h3>' +
          '<div class="os-doc__row os-doc__row--4">' +
            docField("Serviço principal", o.servico) + docField("Técnico responsável", o.tecnico) +
            docField("Abertura", fmtDateTime(o.criadaEm)) + docField("Previsão de entrega", fmtDateTime(o.previsao)) +
          "</div></section>" +

        '<section class="os-doc__box"><h3>Relato do cliente</h3><p>' + (o.relato ? esc(o.relato) : "—") + "</p></section>" +
        '<section class="os-doc__box"><h3>Diagnóstico técnico e serviços executados</h3><p>' + (o.laudo ? esc(o.laudo) : "—") + "</p></section>" +

        '<div class="os-doc__cols os-doc__cols--total">' +
          '<section class="os-doc__box"><h3>Histórico de status</h3><table class="os-doc__history">' + historico + "</table></section>" +
          '<section class="os-doc__total"><span>Valor estimado</span><strong class="mono">' + (o.valor ? esc(brl.format(o.valor)) : "A orçar") + "</strong>" +
            "<small>Nenhum serviço adicional é executado sem a aprovação prévia do cliente.</small></section>" +
        "</div>" +

        '<div class="os-doc__signs">' +
          "<div><span></span>Assinatura do cliente</div>" +
          "<div><span></span>" + esc(o.tecnico || "Responsável técnico") + " · Responsável técnico</div>" +
        "</div>" +
      "</div>" +

      '<footer class="os-doc__foot"><span>' + esc(OFICINA.nome) + "</span><span>" + esc(o.os) + " · Página 1 de 1</span></footer>" +
    "</article>";
  }

  // Carrega a biblioteca de PDF só quando necessário
  var pdfLibPromise;
  function loadPdfLib() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (pdfLibPromise) return pdfLibPromise;
    pdfLibPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/html2pdf.js@0.14.0/dist/html2pdf.bundle.min.js";
      s.integrity = "sha384-EaWTV/aVUkLz3tfwg3+5ycX7Q/d9ET9ruOKUgUuFIRUCfzHO1eo2J62a844iWPmY";
      s.crossOrigin = "anonymous";
      s.onload = function () { resolve(window.html2pdf); };
      s.onerror = function () { pdfLibPromise = null; reject(new Error("Falha ao carregar o gerador de PDF")); };
      document.head.appendChild(s);
    });
    return pdfLibPromise;
  }

  function waitImages(root) {
    return Promise.all(Array.prototype.map.call(root.querySelectorAll("img"), function (img) {
      return img.complete ? null : new Promise(function (r) { img.onload = img.onerror = r; });
    }));
  }

  // Dados atuais (inclui alterações ainda não salvas no formulário)
  function currentOrdem() {
    var o = Object.assign({}, editing, readForm());
    if (editing && o.status !== editing.status) {
      o.historico = (editing.historico || []).concat([hist(o.status, nowLocalISO())]);
    }
    return o;
  }

  function pdfFileName(o) { return o.os + " - " + o.placa + ".pdf"; }

  function generatePdf(o) {
    docHost.innerHTML = buildDoc(o);
    var el = docHost.firstElementChild;
    // O reset do site usa img{display:block}; o html2canvas mede a linha de base do texto com uma
    // <img> inserida direto no body e, com isso, desenhava todo o texto deslocado para baixo.
    document.documentElement.classList.add("is-rendering-pdf");
    return Promise.all([loadPdfLib(), waitImages(el), document.fonts ? document.fonts.ready : null])
      .then(function (r) {
        var html2pdf = r[0];
        return html2pdf().set({
          margin: 0,
          filename: pdfFileName(o),
          image: { type: "jpeg", quality: 0.96 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#FFFFFF", scrollX: 0, scrollY: 0, windowWidth: 1200 },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          pagebreak: { mode: ["css", "legacy"] }
        }).from(el).outputPdf("blob");
      })
      .then(function (blob) {
        cleanup();
        return blob;
      }, function (err) {
        cleanup();
        throw err;
      });
    function cleanup() {
      docHost.innerHTML = "";
      document.documentElement.classList.remove("is-rendering-pdf");
    }
  }

  // Alternativa: janela de impressão do navegador ("Salvar como PDF")
  function printDoc(o) {
    docHost.innerHTML = buildDoc(o);
    document.body.classList.add("is-printing-doc");
    var done = function () {
      document.body.classList.remove("is-printing-doc");
      docHost.innerHTML = "";
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    waitImages(docHost).then(function () { window.print(); });
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function busy(btn, on) {
    btn.disabled = on;
    btn.classList.toggle("is-busy", on);
  }

  var btnDownload = document.getElementById("pdfDownload");
  var btnSend = document.getElementById("pdfSend");

  btnDownload.addEventListener("click", function () {
    if (!validate()) return;
    var o = currentOrdem();
    busy(btnDownload, true);
    generatePdf(o).then(function (blob) {
      downloadBlob(blob, pdfFileName(o));
      toast("PDF da " + o.os + " baixado.");
    }).catch(function () {
      toast("Não foi possível gerar o arquivo aqui. Abrindo a impressão: escolha \"Salvar como PDF\".", 6000);
      printDoc(o);
    }).then(function () { busy(btnDownload, false); });
  });

  btnSend.addEventListener("click", function () {
    if (!validate()) return;
    var o = currentOrdem();
    var texto = "📄 Olá, " + primeiroNome(o.cliente) + "! Segue a ordem de serviço *" + o.os + "* do seu " + veiculoCompleto(o) +
      " (placa " + o.placa + ").\n📍 Etapa atual: " + (STATUS_EMOJI[o.status] || "") + " " + STATUS[o.status] +
      "\n\nQualquer dúvida, é só responder! 😉\n— " + OFICINA.nome;

    var probe = typeof File === "function" ? new File([""], "teste.pdf", { type: "application/pdf" }) : null;
    var canShareFiles = !!(probe && navigator.canShare && navigator.canShare({ files: [probe] }));

    // Sem compartilhamento de arquivos: abre a conversa já (evita bloqueio de pop-up) e baixa o PDF para anexar
    var win = canShareFiles ? null : window.open("about:blank", "_blank");
    busy(btnSend, true);

    generatePdf(o).then(function (blob) {
      var file = new File([blob], pdfFileName(o), { type: "application/pdf" });
      if (canShareFiles) {
        return navigator.share({ files: [file], title: o.os, text: texto }).catch(function (err) {
          if (err && err.name === "AbortError") return; // usuário cancelou
          downloadBlob(blob, file.name);
          window.open("https://wa.me/" + foneWhats(o.whatsapp) + "?text=" + encodeURIComponent(texto + "\n\n(PDF em anexo)"), "_blank", "noopener");
          toast("PDF baixado. Anexe o arquivo na conversa do WhatsApp.", 6000);
        });
      }
      downloadBlob(blob, file.name);
      if (win) {
        win.opener = null;
        win.location.href = "https://wa.me/" + foneWhats(o.whatsapp) + "?text=" + encodeURIComponent(texto + "\n\n(PDF em anexo)");
      }
      toast("PDF baixado. Anexe o arquivo na conversa do WhatsApp que abriu.", 6000);
    }).catch(function () {
      if (win) win.close();
      toast("Não foi possível gerar o arquivo aqui. Abrindo a impressão: escolha \"Salvar como PDF\" e envie pelo WhatsApp.", 7000);
      printDoc(o);
    }).then(function () { busy(btnSend, false); });
  });
})();
