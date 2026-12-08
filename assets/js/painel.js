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

  var STATUS_EMOJI = { recebido: "📥", diagnostico: "🔍", aprovacao: "🧾", conserto: "🔧", peca: "📦", pronto: "✅", entregue: "🏁" };

  function save() { OS.save(ordens); }

  var ordens = OS.load();
  var orcamentos = OS.loadOrc();
  // Orçamento ligado à OS (pelo campo da OS ou pelo próprio orçamento)
  function orcDa(o) {
    if (!o) return null;
    return (o.orcamento && OS.find(orcamentos, "codigo", o.orcamento)) || OS.find(orcamentos, "os", o.os) || null;
  }
  function findOrdem(code) { return ordens.filter(function (o) { return o.os === code; })[0]; }

  /* ---------- Utilitários (app.js) ---------- */
  var App = window.IvanApp;
  var brl = App.brl, esc = App.esc, fmtDateTime = App.fmtDateTime, nowLocalISO = App.nowLocalISO, toast = App.toast;

  // Mecânico: consulta a OS, muda a etapa do serviço e escreve o diagnóstico técnico
  var Acesso = window.IvanAcesso;
  var somenteEtapa = !Acesso.ehAdmin();
  function quem() { return Acesso.usuario ? Acesso.usuario.nome : ""; }
  if (somenteEtapa) {
    // Sem o faturamento, os indicadores ficam em 3 colunas
    document.getElementById("kpiFaturamento").remove();
    document.getElementById("osKpis").classList.add("kpis--3");
  }

  function norm(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  function veiculoCompleto(o) { return o.veiculo + (o.ano ? " " + o.ano : ""); }

  /* ---------- Tabela ---------- */
  var body = document.getElementById("osBody");
  var empty = document.getElementById("osEmpty");
  var search = document.getElementById("search");

  // Filtro por situação: chips com a contagem de cada etapa
  var filtro = App.filtroSituacao(document.getElementById("sitFiltro"),
    [{ valor: "", rotulo: "Todas" }].concat(Object.keys(STATUS).map(function (k) {
      return { valor: k, rotulo: STATUS[k], cor: "status--" + k };
    })),
    function () { render(); });

  function render(highlight) {
    var q = norm(search.value), sit = filtro.valor();
    var achadas = ordens.filter(function (o) {
      return !q || [o.os, o.placa, o.cliente, o.veiculo].some(function (v) { return norm(v).indexOf(q) !== -1; });
    });
    var contagens = { "": achadas.length };
    achadas.forEach(function (o) { contagens[o.status] = (contagens[o.status] || 0) + 1; });
    filtro.contar(contagens);
    var list = sit ? achadas.filter(function (o) { return o.status === sit; }) : achadas;

    body.innerHTML = list.map(function (o) {
      return '<tr class="is-clickable' + (o.os === highlight ? " is-new" : "") + '" data-os="' + esc(o.os) + '" tabindex="0" aria-label="Abrir ' + esc(o.os) + " de " + esc(o.cliente) + '">' +
        '<td data-col="os"><span class="mono os-code">' + esc(o.os) + "</span></td>" +
        '<td data-col="cliente">' + esc(o.cliente) + "</td>" +
        '<td data-col="veiculo">' + esc(veiculoCompleto(o)) + '<span class="mono placa">' + esc(o.placa) + "</span></td>" +
        '<td data-col="servico" class="muted">' + esc(o.servico) + "</td>" +
        '<td data-col="status"><span class="status status--' + esc(o.status) + '">' + esc(STATUS[o.status] || o.status) + "</span></td>" +
        '<td data-col="valor" class="num mono">' + (o.valor ? '<span class="valor">' + esc(brl.format(o.valor)) + "</span>" : '<span class="valor valor--pendente">A orçar</span>') + "</td>" +
        '<td data-col="abrir"><span class="row-open" aria-hidden="true">Abrir' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span></td>' +
        "</tr>";
    }).join("");

    empty.hidden = list.length > 0;
    empty.textContent = sit && !q ? "Nenhuma OS com situação “" + filtro.rotulo(sit) + "”." : "Nenhuma ordem de serviço encontrada.";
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

  /* =========================================================
     Popup da OS (nova / abrir para editar)
     ========================================================= */
  var modal = document.getElementById("osModal");
  var form = document.getElementById("osForm");
  var f = form.elements;
  var codeEl = document.getElementById("osModalCode");
  var titleEl = document.getElementById("osModalTitle");
  var metaEl = document.getElementById("osModalMeta");
  var stageGroup = document.getElementById("stageGroup");
  var stageTrack = document.getElementById("stageTrack");
  var stageHint = document.getElementById("stageHint");
  var stageActions = document.getElementById("stageActions");
  var stagePending = document.getElementById("stagePending");
  var stagePendingText = document.getElementById("stagePendingText");
  var stageFix = document.getElementById("stageFix");
  var stageOrc = document.getElementById("stageOrc");
  var stageBlock = document.getElementById("stageBlock");
  var valorHint = document.getElementById("valorHint");
  var orcAtual = null;          // orçamento vinculado à OS aberta
  var etapaEscolhida = null;    // última etapa válida escolhida
  var notificarLabel = document.getElementById("notificarLabel");
  var historyGroup = document.getElementById("historyGroup");
  var historyList = document.getElementById("historyList");
  var feedback = document.getElementById("osFeedback");
  var pdfTools = document.getElementById("pdfTools");
  var submitText = document.getElementById("osSubmitText");

  var editing = null; // OS aberta para edição (null = nova)

  function setServico(value) {
    var sel = f.servico;
    if (value && !Array.prototype.some.call(sel.options, function (op) { return op.value === value; })) {
      sel.add(new Option(value, value), sel.options[sel.options.length - 1]); // serviços antigos fora da lista
    }
    sel.value = value || "";
  }

  // Técnico responsável: usuários com acesso liberado
  function opcoesTecnico(valor) {
    var nomes = Acesso.load().filter(function (u) { return u.ativo; }).map(function (u) { return u.nome; });
    if (valor && nomes.indexOf(valor) === -1 && valor !== "A definir") nomes.push(valor);
    nomes.push("A definir");
    f.tecnico.innerHTML = nomes.map(function (n) { return "<option>" + esc(n) + "</option>"; }).join("");
    f.tecnico.value = valor || nomes[0];
  }

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }

  function openNew() {
    if (somenteEtapa) return;
    editing = null;
    resetForm();
    opcoesTecnico(quem());
    clienteBlock.hidden = true;
    f.km.placeholder = "85.000";
    codeEl.textContent = OS.nextOsCode(ordens);
    titleEl.textContent = "Nova ordem de serviço";
    metaEl.hidden = true;
    stageGroup.hidden = true;
    orcAtual = null;
    f.valor.readOnly = false;
    valorHint.hidden = true;
    adicionais = [];
    somaAdicAnterior = 0;
    itensGroup.hidden = true;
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
    notificarLabel.textContent = "Avisar o cliente pelo WhatsApp sobre esta atualização";
    f.notificar.checked = false;

    f.cliente.value = o.cliente || "";
    f.whatsapp.value = o.whatsapp || "";
    f.veiculo.value = o.veiculo || "";
    f.ano.value = o.ano || "";
    f.placa.value = o.placa || "";
    f.km.value = o.km || "";
    setServico(o.servico);
    opcoesTecnico(o.tecnico);
    f.relato.value = o.relato || "";
    f.laudo.value = o.laudo || "";
    f.previsao.value = o.previsao || "";
    f.valor.value = o.valor ? o.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
    f.status.value = o.status;
    etapaEscolhida = o.status;
    stageBlock.hidden = true;

    orcamentos = OS.loadOrc();
    orcAtual = orcDa(o);
    // Com orçamento, o valor da OS é o total do orçamento + itens adicionados (não editável à mão)
    f.valor.readOnly = !!orcAtual;
    adicionais = JSON.parse(JSON.stringify(o.adicionais || []));
    adicionais.forEach(function (it) {
      if (it.tipo === "peca" && !it.pecaId) it.legado = true;          // lançada antes do controle de estoque
      if (it.pecaId) { it.salvo = Number(it.qtd) || 0; it.pecaSalva = it.pecaId; } // já saiu do estoque
    });
    somaAdicAnterior = OS.somaItens(adicionais);
    renderAdicionais();

    renderHistory(o);
    historyGroup.hidden = false;
    pdfTools.hidden = false;
    stageGroup.hidden = false;
    stageFix.open = false;
    modal.classList.toggle("is-leitura", somenteEtapa);
    document.getElementById("osLeitura").hidden = !somenteEtapa;
    renderStage();
    modal.showModal();
  }

  function travarCampos() {
    if (!somenteEtapa) return;
    form.querySelectorAll("input, select, textarea").forEach(function (el) {
      if (el.name !== "status" && el.name !== "notificar" && el.name !== "laudo") el.disabled = true;
    });
  }

  // Etapas da OS + eventos do orçamento vinculado, em ordem de data
  function historicoCompleto(o) {
    var etapas = ((o.historico && o.historico.length) ? o.historico : [hist(o.status, o.criadaEm)])
      .map(function (h, i) { return { tipo: "status", status: h.status, em: h.em, por: h.por, ordem: i }; });
    // No mesmo instante, o evento do orçamento vem antes (ex.: aprovado e logo em seguida "Gerar OS")
    var eventos = OS.eventosOrc(orcDa(o)).map(function (e, i) { e.ordem = -1000 + i; return e; });
    // Itens adicionados no conserto (um evento por vez que foram salvos)
    var porData = {};
    (o.adicionais || []).forEach(function (it) { if (it.em) porData[it.em] = (porData[it.em] || 0) + 1; });
    Object.keys(porData).forEach(function (em) {
      eventos.push({ tipo: "itens", em: em, qtd: porData[em], ordem: -500 });
    });
    return etapas.concat(eventos).sort(function (a, b) {
      return String(a.em || "").localeCompare(String(b.em || "")) || a.ordem - b.ordem;
    });
  }

  function seloHistorico(h) {
    if (h.tipo === "itens") {
      return '<span class="status status--itens">' + (h.qtd === 1 ? "Item adicionado" : h.qtd + " itens adicionados") + "</span>";
    }
    if (h.tipo === "orc") {
      return '<span class="orc-status orc-status--' + esc(h.situacao) + '">' + esc(h.rotulo) + "</span>";
    }
    return '<span class="status status--' + esc(h.status) + '">' + esc(STATUS[h.status] || h.status) + "</span>";
  }

  function renderHistory(o) {
    historyList.innerHTML = historicoCompleto(o).reverse().map(function (h) {
      return '<li class="' + (h.tipo === "orc" ? "is-orc is-orc--" + esc(h.situacao) : h.tipo === "itens" ? "is-itens" : "") + '">' + seloHistorico(h) +
        '<span class="history__quando"><time datetime="' + esc(h.em) + '">' + esc(fmtDateTime(h.em) || "—") + "</time>" +
        (h.por ? '<span class="history__por">por ' + esc(h.por) + "</span>" : "") + "</span></li>";
    }).join("");
  }

  document.getElementById("newOsBtn").addEventListener("click", openNew);
  modal.querySelectorAll("[data-close]").forEach(function (b) {
    b.addEventListener("click", function () { modal.close(); });
  });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });

  /* ---------- Etapa do serviço: fluxo guiado ----------
     O operador vê onde a OS está e um botão com a próxima ação. A troca só é gravada ao salvar. */
  var FLUXO = ["recebido", "diagnostico", "aprovacao", "conserto", "pronto", "entregue"];
  var ROTULO_TRILHA = { aprovacao: "Aprovação" };   // nome curto na trilha

  var ICON_NEXT = '<svg class="icon" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var ICON_PAUSE = '<svg class="icon" viewBox="0 0 24 24"><path d="M10 4H6v16h4zM18 4h-4v16h4z"/></svg>';
  var ICON_CHECK = '<svg class="icon" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
  var ICON_LOCK = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var ICON_DOC = '<svg class="icon" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
  var ICON_BOX = '<svg class="icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 13h6"/></svg>';
  var faltaAtual = [];  // peças sem estoque para iniciar o conserto (OS aberta)

  // O que o operador deve fazer em cada etapa (considerando o orçamento)
  function listaFalta(falta) {
    return falta.map(function (x) {
      return "<strong>" + esc(x.peca.descricao) + "</strong> (precisa de " + x.precisa + ", há " + x.disponivel + ")";
    }).join(", ");
  }
  // Orçamento aprovado, mas sem peça no estoque para começar o conserto
  function semEstoque(cod, falta) {
    return { hint: "O orçamento " + cod + " foi aprovado, mas <strong>falta peça no estoque</strong>: " + listaFalta(falta) +
        ". Marque <strong>Aguardando peça</strong> e " + (somenteEtapa ? "avise o responsável pela oficina para comprar a peça." : "registre a entrada quando a peça chegar."),
      acoes: [{ stage: "peca", label: "Aguardando peça" }, { action: "estoque", label: "Registrar entrada da peça" },
        { stage: "conserto", label: "Iniciar conserto", bloqueado: true, motivo: "estoque" }] };
  }

  function proximo(o, orc, falta) {
    var cod = orc ? "<strong>" + esc(orc.codigo) + "</strong>" : "";
    var aprovado = orc && orc.situacao === "aprovado";
    falta = falta || [];
    switch (o.status) {
      case "recebido":
        if (aprovado && falta.length) return semEstoque(cod, falta);
        return aprovado
          ? { hint: "O orçamento " + cod + " já foi aprovado pelo cliente. Toque em <strong>Iniciar conserto</strong>.",
              acoes: [{ stage: "conserto", label: "Iniciar conserto" }] }
          : { hint: "Veículo na oficina. Quando começar a análise, toque em <strong>Iniciar diagnóstico</strong>.",
              acoes: [{ stage: "diagnostico", label: "Iniciar diagnóstico" }] };
      case "diagnostico":
        return orc
          ? { hint: "O orçamento " + cod + " já foi criado. " + (somenteEtapa ? "Ele aguarda o envio ao cliente." : "Abra o orçamento para conferir e enviar ao cliente."),
              acoes: [{ action: "abrir-orc", label: somenteEtapa ? "Ver orçamento" : "Abrir orçamento" }] }
          : somenteEtapa
            ? { hint: "Terminou o diagnóstico? Escreva o <strong>diagnóstico técnico</strong> abaixo, salve e avise o responsável pela oficina para criar o orçamento. O conserto só começa depois que o cliente aprovar.", acoes: [] }
            : { hint: "Terminou o diagnóstico? Preencha o <strong>diagnóstico técnico</strong> abaixo e toque em <strong>Criar orçamento</strong> para lançar peças e mão de obra. O conserto só começa depois que o cliente aprovar.",
              acoes: [{ action: "criar-orc", label: "Criar orçamento" }] };
      case "aprovacao":
        if (!orc) return somenteEtapa
          ? { hint: "Esta OS ainda não tem orçamento. Avise o responsável pela oficina para criar o orçamento.", acoes: [] }
          : { hint: "Esta OS ainda não tem orçamento. Crie o orçamento para enviar ao cliente.",
            acoes: [{ action: "criar-orc", label: "Criar orçamento" }] };
        if (aprovado && falta.length) return semEstoque(cod, falta);
        if (aprovado) return { hint: "O cliente <strong>aprovou</strong> o orçamento " + cod + ". Pode iniciar o conserto.",
          acoes: [{ stage: "conserto", label: "Iniciar conserto" }, { action: "abrir-orc", label: "Ver orçamento" }] };
        if (orc.situacao === "recusado") return { hint: "O cliente <strong>recusou</strong> o orçamento " + cod + ". Revise o orçamento ou devolva o veículo sem fazer o serviço.",
          acoes: [{ action: "abrir-orc", label: somenteEtapa ? "Ver orçamento" : "Revisar orçamento" }, { stage: "entregue", label: "Devolver veículo ao cliente" }] };
        return { hint: "Aguardando o cliente aprovar o orçamento " + cod + ". " +
            (somenteEtapa ? "Quando ele responder, o responsável registra a aprovação." : "Quando ele responder, registre a aprovação no orçamento.") +
            " <strong>O conserto fica bloqueado até o orçamento ser aprovado.</strong>",
          acoes: [{ action: "abrir-orc", label: somenteEtapa ? "Ver orçamento" : "Abrir orçamento" }, { stage: "conserto", label: "Iniciar conserto", bloqueado: true }] };
      case "conserto":
        return { hint: "Quando o serviço terminar, toque em <strong>Marcar como pronto</strong>. Se faltar peça, use <strong>Aguardando peça</strong>.",
          acoes: [{ stage: "pronto", label: "Marcar como pronto" }, { stage: "peca", label: "Aguardando peça" }] };
      case "peca":
        if (falta.length) return { hint: "Serviço parado esperando peça. Ainda falta no estoque: " + listaFalta(falta) +
            (somenteEtapa ? ". Quando a peça chegar e for registrada no estoque, toque em <strong>Peça chegou</strong>."
              : ". Quando a peça chegar, registre a entrada no Controle de Peças e depois toque em <strong>Peça chegou</strong>."),
          acoes: [{ action: "estoque", label: "Registrar entrada da peça" },
            { stage: "conserto", label: "Peça chegou: retomar conserto", bloqueado: true, motivo: "estoque" }] };
        return { hint: "Serviço parado esperando peça. Quando ela chegar, toque em <strong>Peça chegou</strong> para retomar o conserto.",
          acoes: [{ stage: "conserto", label: "Peça chegou: retomar conserto" }] };
      case "pronto":
        return { hint: "Veículo pronto. Quando o cliente retirar, toque em <strong>Registrar entrega</strong>.",
          acoes: [{ stage: "entregue", label: "Registrar entrega ao cliente" }] };
      default:
        return { hint: "Serviço concluído e veículo entregue ao cliente. Nada mais a fazer nesta OS.", acoes: [] };
    }
  }

  function renderStage() {
    if (!editing) return;
    var atual = editing.status;            // etapa gravada
    var escolhida = f.status.value;        // etapa que será gravada ao salvar
    var pendente = escolhida !== atual;

    // Trilha: "Aguardando peça" ocupa a posição de "Em conserto"
    var pos = FLUXO.indexOf(escolhida === "peca" ? "conserto" : escolhida);
    stageTrack.innerHTML = FLUXO.map(function (st, i) {
      var cls = i < pos ? "is-done" : i === pos ? "is-current" : "";
      if (i === pos && escolhida === "peca") cls += " is-paused";
      if (i === pos && pendente) cls += " is-pending";
      var label = i === pos && escolhida === "peca" ? STATUS.peca : (ROTULO_TRILHA[st] || STATUS[st]);
      var mark = i < pos ? ICON_CHECK : String(i + 1);
      return '<li class="stage-track__step ' + cls + '"' + (i === pos ? ' aria-current="step"' : "") + ">" +
        '<span class="stage-track__dot">' + mark + '</span><span class="stage-track__label">' + esc(label) + "</span></li>";
    }).join("");

    // Orçamento vinculado
    stageOrc.hidden = !orcAtual;
    if (orcAtual) {
      var sit = OS.orcVencido(orcAtual) ? "vencido" : orcAtual.situacao;
      stageOrc.innerHTML = ICON_DOC +
        '<span class="stage-orc__info"><span class="stage-orc__label">Orçamento</span>' +
        '<span class="mono stage-orc__code">' + esc(orcAtual.codigo) + "</span></span>" +
        '<span class="mono stage-orc__total">' + esc(brl.format(OS.totalOrc(orcAtual))) + "</span>" +
        '<span class="orc-status orc-status--' + sit + '">' + (sit === "vencido" ? "Vencido" : esc(OS.ORC_STATUS[sit])) + "</span>";
    }

    // Próxima ação (baseada na etapa gravada)
    var aguardandoConserto = ["recebido", "aprovacao", "peca"].indexOf(editing.status) !== -1 && orcAprovado(orcAtual);
    faltaAtual = aguardandoConserto || editing.status === "peca" ? faltaPara("conserto") : [];
    var info = proximo(editing, orcAtual, faltaAtual);
    if (somenteEtapa) info.acoes = info.acoes.filter(function (a) { return a.action !== "estoque" && a.action !== "criar-orc"; });
    stageHint.innerHTML = info.hint;
    stageActions.innerHTML = info.acoes.map(function (a, i) {
      var ativo = !!a.stage && escolhida === a.stage;
      var cls = a.bloqueado ? "btn--outline is-locked" : (i === 0 ? "btn--navy" : "btn--outline");
      var icon = a.bloqueado ? ICON_LOCK : a.action === "estoque" ? ICON_BOX : a.action ? ICON_DOC : a.stage === "peca" ? ICON_PAUSE : ICON_NEXT;
      return '<button type="button" class="btn ' + cls + (ativo ? " is-selected" : "") + '"' +
        (a.stage ? ' data-stage="' + a.stage + '" aria-pressed="' + ativo + '"' : ' data-action="' + a.action + '"') +
        (a.bloqueado ? ' aria-disabled="true" title="' + (a.motivo === "estoque" ? "Bloqueado: falta peça no estoque" : "Bloqueado até o orçamento ser aprovado") + '"' : "") +
        (a.motivo ? ' data-motivo="' + a.motivo + '"' : "") + ">" +
        icon + esc(a.label) + "</button>";
    }).join("");

    // Aviso de mudança pendente
    stagePending.hidden = !pendente;
    if (pendente) {
      stagePendingText.innerHTML = "A etapa vai mudar de <strong>" + esc(STATUS[atual]) + "</strong> para <strong>" +
        esc(STATUS[escolhida]) + "</strong> quando você salvar.";
    }
    submitText.textContent = pendente ? "Salvar e mudar para " + STATUS[escolhida] : "Salvar alterações";
    renderItensGroup();
  }

  function showBlock(msg) {
    stageBlock.textContent = msg;
    stageBlock.hidden = false;
    stageBlock.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function setStage(value) {
    var bloqueio = value !== editing.status && OS.bloqueioEtapa(editing, value, orcAtual);
    if (bloqueio) {
      f.status.value = etapaEscolhida;   // volta para a última etapa válida
      renderStage();
      showBlock(bloqueio);
      return;
    }
    var falta = value !== editing.status ? faltaPara(value) : [];
    if (falta.length) {
      f.status.value = etapaEscolhida;
      renderStage();
      showBlock(msgFalta(falta));
      return;
    }
    stageBlock.hidden = true;
    etapaEscolhida = value;
    f.status.value = value;
    f.notificar.checked = value !== editing.status; // mudou a etapa: sugere avisar o cliente
    renderStage();
  }

  // Grava os dados digitados (sem mudar a etapa) antes de ir para a tela de orçamento
  function irParaOrcamento(action) {
    if (somenteEtapa) {
      if (action === "abrir-orc" && orcAtual) location.href = "orcamentos.html?abrir=" + encodeURIComponent(orcAtual.codigo);
      return;
    }
    if (!validate()) return;
    var dados = readForm();
    dados.status = editing.status;
    var falta = OS.faltaEstoque(Object.assign({}, editing, dados), orcAtual);
    if (falta.length) { feedback.textContent = msgFalta(falta); return; }
    if (orcAtual) delete dados.valor;
    var agora = nowLocalISO();
    dados.adicionais.forEach(function (it) { if (!it.em) it.em = agora; });
    Object.keys(dados).forEach(function (k) { editing[k] = dados[k]; });
    editing.atualizadaEm = agora;
    save();
    OS.baixarEstoque(editing, orcAtual, agora);
    location.href = action === "estoque"
      ? "estoque.html?entrada=" + encodeURIComponent(faltaAtual.length ? faltaAtual[0].peca.id : "")
      : action === "criar-orc"
        ? "orcamentos.html?nova=" + encodeURIComponent(editing.os)
        : "orcamentos.html?abrir=" + encodeURIComponent(orcAtual.codigo);
  }

  stageActions.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.action) { irParaOrcamento(b.dataset.action); return; }
    if (b.classList.contains("is-locked")) {
      showBlock(b.dataset.motivo === "estoque" ? msgFalta(faltaPara(b.dataset.stage)) : OS.bloqueioEtapa(editing, b.dataset.stage, orcAtual));
      return;
    }
    // Tocar de novo no botão já escolhido desfaz
    setStage(f.status.value === b.dataset.stage ? editing.status : b.dataset.stage);
  });
  document.getElementById("stageUndo").addEventListener("click", function () { setStage(editing.status); });

  // Correção manual pelos chips (respeita a regra do orçamento)
  form.addEventListener("change", function (e) {
    if (editing && e.target.name === "status") setStage(e.target.value);
  });

  /* ---------- Peças e serviços da OS ----------
     A partir do conserto, a OS mostra os itens do orçamento aprovado (fixos: foram aprovados pelo cliente)
     e permite adicionar peças e mão de obra que surgirem durante o serviço. */
  var POS_APROVACAO = ["conserto", "peca", "pronto", "entregue"];
  var itensGroup = document.getElementById("itensGroup");
  var itensOrcEl = document.getElementById("itensOrc");
  var itensAddTitle = document.getElementById("itensAddTitle");
  var itensAddHint = document.getElementById("itensAddHint");
  var osItemsEl = document.getElementById("osItems");
  var adicionais = [];          // itens adicionados na OS aberta
  var somaAdicAnterior = 0;     // OS sem orçamento: o valor digitado é ajustado pela diferença
  var ICON_TRASH = '<svg class="icon" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  var TIPO_ITEM = { peca: "Peça", servico: "Mão de obra" };

  function subtotal(it) { return (Number(it.qtd) || 0) * (Number(it.valor) || 0); }
  function fmtValor(n) { return n ? Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""; }
  function parseValor(v) { return v ? Number(String(v).replace(/\./g, "").replace(",", ".")) || 0 : 0; }
  function orcAprovado(orc) { return orc && orc.situacao === "aprovado" ? orc : null; }
  function itemVazio(it) { return !String(it.descricao || "").trim() && !(it.valor > 0); }
  function mostraItens(o) { return POS_APROVACAO.indexOf(o.status) !== -1 || (o.adicionais || []).length > 0; }

  /* ---------- Estoque das peças ----------
     Cada peça vem do Controle de Peças. Ao salvar a OS, as peças saem do estoque (e voltam se forem retiradas).
     Sem estoque suficiente, não é possível adicionar a peça nem iniciar o conserto. */
  function codigoOs() { return editing ? editing.os : codeEl.textContent; }
  // OS como ficaria ao salvar agora (etapa escolhida + itens da tela)
  function osHipotetica(status) {
    return Object.assign({}, editing || {}, { os: codigoOs(), status: status || f.status.value, adicionais: adicionais });
  }
  function faltaPara(status) {
    return OS.faltaEstoque(Object.assign(osHipotetica(status), { adicionais: adicionaisLimpos() }), orcAtual);
  }
  function msgFalta(falta) {
    if (somenteEtapa) {
      return "Falta peça no estoque: " + OS.textoFalta(falta) + "." +
        (orcAprovado(orcAtual) ? " Marque Aguardando peça e avise o responsável pela oficina." : " Avise o responsável pela oficina.");
    }
    return "Falta peça no estoque: " + OS.textoFalta(falta) + ". Registre a entrada no Controle de Peças" +
      (orcAprovado(orcAtual) ? " ou marque Aguardando peça." : " ou ajuste a quantidade.");
  }
  // Quantas unidades da peça ainda podem ir para este item (estoque + o que esta OS já tirou − outros usos na OS)
  function disponivelPara(pecaId, i, movs) {
    movs = movs || OS.loadMov();
    var hyp = osHipotetica();
    var desejado = OS.consumoDesejado(hyp, orcAtual, movs)[pecaId] || 0;
    var deste = adicionais[i] && adicionais[i].pecaId === pecaId ? Number(adicionais[i].qtd) || 0 : 0;
    var jaSaiu = OS.consumoOs(hyp.os, movs)[pecaId] || 0;
    return OS.saldo(pecaId, movs) + jaSaiu - (desejado - deste);
  }
  function linhaItem(i) { return osItemsEl.querySelector('.orc-item[data-i="' + i + '"]'); }

  // Linha de informação abaixo de cada peça: código, quantidade disponível ou aviso
  function atualizarInfos() {
    var movs = OS.loadMov();
    adicionais.forEach(function (it, i) {
      var row = linhaItem(i);
      var info = row && row.querySelector("[data-info]");
      if (!info) return;
      var qtdEl = row.querySelector("[data-f=qtd]");
      info.className = "peca-pick__info";
      if (!it.pecaId) {
        info.textContent = it.legado ? "Peça lançada antes do controle de estoque (não sai do estoque)."
          : "Busque pelo código ou nome e escolha a peça na lista.";
        return;
      }
      var q = Number(it.qtd) || 0;
      var disp = disponivelPara(it.pecaId, i, movs);
      var cod = '<span class="mono">' + esc(it.codigo || "") + "</span> · ";
      if (q > disp) {
        info.classList.add("is-error");
        info.innerHTML = cod + "Estoque insuficiente: " + (disp > 0 ? "só " + disp + " un " + (disp > 1 ? "disponíveis" : "disponível") : "sem estoque");
        qtdEl.classList.add("is-invalid");
        return;
      }
      if (it.salvo && it.pecaSalva === it.pecaId && q <= it.salvo) {
        info.classList.add("is-ok");
        info.innerHTML = cod + "Saiu do estoque";
      } else {
        info.innerHTML = cod + disp + " un em estoque · sai do estoque ao salvar";
      }
      if (q > 0) qtdEl.classList.remove("is-invalid");
    });
  }

  function escolherPeca(i, p) {
    var it = adicionais[i], row = linhaItem(i);
    it.pecaId = p.id;
    it.codigo = p.codigo;
    it.descricao = p.descricao;
    it.valor = Number(p.preco) || it.valor;
    delete it.legado;
    row.querySelector("[data-f=descricao]").value = p.descricao;
    row.querySelector("[data-f=descricao]").classList.remove("is-invalid");
    row.querySelector("[data-f=valor]").value = fmtValor(it.valor);
    row.querySelector("[data-f=valor]").classList.remove("is-invalid");
    row.querySelector("[data-sub]").textContent = brl.format(subtotal(it));
    atualizarInfos();
    atualizarValor();
    var q = row.querySelector("[data-f=qtd]");
    q.focus();
    q.select();
  }

  function ligarBuscaPecas() {
    osItemsEl.querySelectorAll("[data-pick]").forEach(function (wrap) {
      var i = Number(wrap.closest(".orc-item").dataset.i);
      window.IvanPecaPicker.attach({
        input: wrap.querySelector("input"),
        wrap: wrap,
        selecionado: function () { return adicionais[i] && adicionais[i].pecaId || null; },
        disponivel: function (p) { return disponivelPara(p.id, i); },
        onPick: function (p) { escolherPeca(i, p); }
      });
    });
  }

  function celulaDescricao(it, i) {
    if (it.tipo !== "peca") {
      return '<input type="text" class="input" data-f="descricao" value="' + esc(it.descricao) + '" placeholder="Ex.: Troca da mangueira" aria-label="Descrição do item adicionado ' + (i + 1) + '" />';
    }
    return '<div class="peca-pick" data-pick>' +
      '<svg class="icon combo__icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="text" class="input" data-f="descricao" value="' + esc(it.descricao) + '" placeholder="Buscar peça no estoque" aria-label="Peça do estoque, item adicionado ' + (i + 1) + '" />' +
      '<small class="peca-pick__info" data-info></small></div>';
  }

  function renderItensGroup() {
    var mostra = !!editing && (POS_APROVACAO.indexOf(f.status.value) !== -1 || adicionais.length > 0);
    itensGroup.hidden = !mostra;
    var orc = orcAprovado(orcAtual);
    itensOrcEl.hidden = !orc;
    var consome = OS.CONSOME_ORC.indexOf(f.status.value) !== -1;
    var notaEstoque = !consome ? "As peças saem do estoque quando o conserto começar."
      : editing && OS.CONSOME_ORC.indexOf(editing.status) !== -1 ? "As peças já saíram do estoque."
      : "As peças saem do estoque quando você salvar.";
    if (orc) {
      itensOrcEl.innerHTML = '<div class="itens-orc__head">' + ICON_LOCK +
          '<span>Do orçamento <strong class="mono">' + esc(orc.codigo) + "</strong>, aprovado pelo cliente</span>" +
          '<span class="mono itens-orc__total">' + esc(brl.format(OS.totalOrc(orc))) + "</span></div>" +
        '<ul class="itens-orc__list">' + (orc.itens || []).map(function (it) {
          return '<li><span class="itens-orc__tipo">' + esc(TIPO_ITEM[it.tipo] || it.tipo) + "</span>" +
            '<span class="itens-orc__desc">' + esc(it.descricao) + "</span>" +
            '<span class="mono itens-orc__qtd">' + esc(it.qtd) + " × " + esc(brl.format(Number(it.valor) || 0)) + "</span>" +
            '<span class="mono itens-orc__sub">' + esc(brl.format(subtotal(it))) + "</span></li>";
        }).join("") + "</ul>" +
        '<p class="field-hint">Estes itens foram aprovados no orçamento. ' + notaEstoque + " Para alterá-los, abra o orçamento.</p>";
    }
    itensAddTitle.textContent = orc ? "Adicionados durante o conserto" : "Peças e mão de obra do serviço";
    itensAddHint.textContent = orc
      ? "Precisou de mais alguma peça ou serviço? Adicione aqui. O valor da OS é atualizado e o cliente pode ser avisado pelo WhatsApp."
      : "Adicione as peças e a mão de obra usadas. O valor é somado ao valor da OS e o cliente pode ser avisado pelo WhatsApp.";
    itensAddHint.textContent += " As peças são escolhidas do estoque e saem dele ao salvar.";
    atualizarInfos();
    travarCampos();
  }

  function renderAdicionais() {
    if (!adicionais.length) {
      osItemsEl.innerHTML = '<p class="orc-items__empty">Nenhum item adicionado.</p>';
    } else {
      osItemsEl.innerHTML = '<div class="orc-item orc-item--head" aria-hidden="true"><span>Tipo</span><span>Descrição</span><span>Qtd.</span><span>Valor unit.</span><span>Subtotal</span><span></span></div>' +
        adicionais.map(function (it, i) {
          return '<div class="orc-item' + (it.tipo === "peca" ? " orc-item--peca" : "") + '" data-i="' + i + '">' +
            '<div class="select"><select class="input" data-f="tipo" aria-label="Tipo do item adicionado ' + (i + 1) + '">' +
              '<option value="peca"' + (it.tipo === "peca" ? " selected" : "") + ">Peça</option>" +
              '<option value="servico"' + (it.tipo === "servico" ? " selected" : "") + ">Mão de obra</option></select>" +
              '<svg class="icon" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></div>' +
            celulaDescricao(it, i) +
            '<input type="text" class="input" data-f="qtd" value="' + esc(it.qtd) + '" inputmode="numeric" aria-label="Quantidade do item adicionado ' + (i + 1) + '" />' +
            '<div class="input-prefix"><span>R$</span><input type="text" class="input mono" data-f="valor" value="' + esc(fmtValor(it.valor)) + '" placeholder="0,00" inputmode="numeric" aria-label="Valor unitário do item adicionado ' + (i + 1) + '" /></div>' +
            '<span class="mono orc-item__sub" data-sub>' + esc(brl.format(subtotal(it))) + "</span>" +
            '<button type="button" class="orc-item__remove" data-remove aria-label="Remover item adicionado ' + (i + 1) + '" title="Remover item">' + ICON_TRASH + "</button>" +
            "</div>";
        }).join("");
      ligarBuscaPecas();
    }
    renderItensGroup();
    atualizarValor();
  }

  // Valor da OS: com orçamento = orçamento + adicionados; sem orçamento = valor digitado ajustado pela diferença dos adicionados
  function atualizarValor() {
    var adic = OS.somaItens(adicionais);
    if (orcAtual) {
      f.valor.value = fmtValor(OS.totalOrc(orcAtual) + adic);
    } else if (adic !== somaAdicAnterior) {
      f.valor.value = fmtValor(Math.max(0, parseValor(f.valor.value) + adic - somaAdicAnterior));
    }
    somaAdicAnterior = adic;

    document.getElementById("totOrcRow").hidden = !orcAtual;
    if (orcAtual) {
      document.getElementById("totOrcLabel").textContent = "Orçamento " + orcAtual.codigo;
      document.getElementById("totOrc").textContent = brl.format(OS.totalOrc(orcAtual));
    }
    document.getElementById("totAdic").textContent = brl.format(adic);
    document.getElementById("totOs").textContent = brl.format(parseValor(f.valor.value));

    valorHint.hidden = !orcAtual;
    if (orcAtual) {
      valorHint.textContent = adic
        ? "Orçamento " + orcAtual.codigo + " + itens adicionados. Para alterar, edite os itens."
        : "Valor do orçamento " + orcAtual.codigo + ". Para alterar, edite o orçamento.";
    }
  }

  osItemsEl.addEventListener("input", function (e) {
    var row = e.target.closest(".orc-item[data-i]");
    if (!row) return;
    var it = adicionais[row.dataset.i];
    var campo = e.target.dataset.f;
    if (campo === "qtd") {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 3);
      it.qtd = Number(e.target.value) || 0;
    } else if (campo === "valor") {
      var d = e.target.value.replace(/\D/g, "").slice(0, 9);
      e.target.value = d ? (Number(d) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
      it.valor = parseValor(e.target.value);
    } else if (campo === "descricao") {
      it.descricao = e.target.value;
      if (it.pecaId) { delete it.pecaId; delete it.codigo; } // texto mudou: precisa escolher a peça de novo
    }
    e.target.classList.remove("is-invalid");
    row.querySelector("[data-sub]").textContent = brl.format(subtotal(it));
    atualizarValor();
    if (campo === "qtd" || campo === "descricao") atualizarInfos();
  });
  osItemsEl.addEventListener("change", function (e) {
    var row = e.target.closest(".orc-item[data-i]");
    if (!row || e.target.dataset.f !== "tipo") return;
    var it = adicionais[row.dataset.i];
    it.tipo = e.target.value;
    if (it.tipo !== "peca") { delete it.pecaId; delete it.codigo; delete it.legado; }
    renderAdicionais();
    linhaItem(row.dataset.i).querySelector("[data-f=descricao]").focus();
  });
  osItemsEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-remove]");
    if (!b) return;
    adicionais.splice(Number(b.closest(".orc-item").dataset.i), 1);
    renderAdicionais();
  });
  form.querySelectorAll("[data-add-item]").forEach(function (b) {
    b.addEventListener("click", function () {
      adicionais.push({ tipo: b.dataset.addItem, descricao: "", qtd: 1, valor: 0 });
      renderAdicionais();
      f.notificar.checked = true; // item novo: sugere avisar o cliente
      osItemsEl.querySelector(".orc-item:last-child [data-f=descricao]").focus();
    });
  });

  // Itens preenchidos (linhas totalmente vazias são ignoradas)
  function adicionaisLimpos() {
    return adicionais.filter(function (it) { return !itemVazio(it); }).map(function (it) {
      var c = { tipo: it.tipo, descricao: String(it.descricao).trim(), qtd: Number(it.qtd) || 0, valor: Number(it.valor) || 0 };
      if (it.tipo === "peca" && it.pecaId) { c.pecaId = it.pecaId; c.codigo = it.codigo || ""; }
      if (it.em) c.em = it.em;
      return c;
    });
  }

  /* ---------- Cliente inadimplente: não pode abrir nova OS (somente orçamento) ---------- */
  var clienteBlock = document.getElementById("clienteBlock");
  function clienteBloqueado() {
    if (editing) return null; // só vale para abrir OS nova
    var c = OS.clienteDe({ cliente: f.cliente.value, whatsapp: f.whatsapp.value });
    return c && c.inadimplente ? c : null;
  }
  function checarInadimplente() {
    var c = clienteBloqueado();
    clienteBlock.hidden = !c;
    if (c) {
      clienteBlock.innerHTML = ICON_LOCK + '<span class="cli-block__text"><strong>' + esc(c.nome) + " está como inadimplente.</strong> " +
        "Não é possível abrir nova ordem de serviço para este cliente, somente orçamento." +
        (c.inadimplenciaObs ? '<small>Pendência: ' + esc(c.inadimplenciaObs) + "</small>" : "") + "</span>" +
        '<span class="cli-block__actions">' +
          '<a class="btn btn--outline btn--sm" href="orcamentos.html?cliente=' + encodeURIComponent(c.id) + '">Criar orçamento</a>' +
          '<a class="btn btn--outline btn--sm" href="clientes.html?abrir=' + encodeURIComponent(c.id) + '">Ver cadastro</a>' +
        "</span>";
    }
    return c;
  }
  f.cliente.addEventListener("input", checarInadimplente);
  f.placa.addEventListener("input", function () {
    if (editing) return;
    var v = OS.veiculoPorPlaca(f.placa.value);
    if (!v) return;
    preencherVeiculo(v, false);
  });

  // Preenche veículo e proprietário (sem apagar o que já foi digitado, a não ser que "forcar")
  function preencherVeiculo(v, forcar) {
    var dono = v.clienteId ? OS.find(OS.loadCli(), "id", v.clienteId) : null;
    if (forcar || !f.veiculo.value) f.veiculo.value = v.veiculo || "";
    if (forcar || !f.ano.value) f.ano.value = v.ano || "";
    if (forcar || !f.placa.value) f.placa.value = v.placa;
    if (dono && (forcar || !f.cliente.value)) { f.cliente.value = dono.nome; f.whatsapp.value = dono.whatsapp || ""; }
    var km = OS.kmAtual(v);
    f.km.placeholder = km ? "Último: " + OS.fmtKm(km) : "85.000";
    checarInadimplente();
  }
  f.whatsapp.addEventListener("input", checarInadimplente);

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
    if (e.target.closest(".orc-item")) return; // itens: tratados no próprio campo (estoque)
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
      valor: f.valor.value ? Number(f.valor.value.replace(/\./g, "").replace(",", ".")) : 0,
      adicionais: adicionaisLimpos()
    };
  }

  function validate() {
    var required = [f.cliente, f.whatsapp, f.veiculo, f.placa, f.servico];
    var invalid = required.filter(function (el) { return !el.value.trim(); });
    if (f.whatsapp.value && f.whatsapp.value.replace(/\D/g, "").length < 10) invalid.push(f.whatsapp);
    if (f.placa.value && f.placa.value.replace(/\W/g, "").length !== 7) invalid.push(f.placa);

    required.forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });

    var itensInvalidos = [], semPeca = [], semEstoque = [];
    var movs = OS.loadMov();
    osItemsEl.querySelectorAll(".orc-item[data-i]").forEach(function (row) {
      var i = Number(row.dataset.i), it = adicionais[i];
      if (itemVazio(it)) return; // linha vazia é ignorada ao salvar
      var d = row.querySelector("[data-f=descricao]"), v = row.querySelector("[data-f=valor]"), q = row.querySelector("[data-f=qtd]");
      var precisaPeca = it.tipo === "peca" && !it.pecaId && !it.legado;
      var excede = it.tipo === "peca" && it.pecaId && (Number(it.qtd) || 0) > disponivelPara(it.pecaId, i, movs);
      d.classList.toggle("is-invalid", !String(it.descricao).trim() || precisaPeca);
      v.classList.toggle("is-invalid", !(it.valor > 0));
      q.classList.toggle("is-invalid", !(it.qtd > 0) || excede);
      if (!String(it.descricao).trim() || !(it.valor > 0) || !(it.qtd > 0)) itensInvalidos.push(d);
      else if (precisaPeca) semPeca.push(d);
      else if (excede) semEstoque.push({ el: q, it: it, disp: Math.max(0, disponivelPara(it.pecaId, i, movs)) });
    });

    if (invalid.length || itensInvalidos.length || semPeca.length || semEstoque.length) {
      feedback.textContent = invalid.length
        ? "Confira os campos destacados: cliente, WhatsApp, veículo, placa (7 caracteres) e serviço."
        : itensInvalidos.length ? "Preencha descrição, quantidade e valor de cada item adicionado (ou remova o item)."
        : semPeca.length ? "Escolha cada peça na lista do estoque (busque pelo código ou nome). Se a peça não estiver cadastrada, cadastre-a no Controle de Peças."
        : "Estoque insuficiente: " + semEstoque.map(function (x) { return x.it.descricao + " (pediu " + x.it.qtd + ", há " + x.disp + ")"; }).join("; ") +
          ". Ajuste a quantidade ou registre a entrada da peça no Controle de Peças.";
      (invalid[0] || itensInvalidos[0] || semPeca[0] || semEstoque[0].el).focus();
      return false;
    }
    feedback.textContent = "";
    return true;
  }

  // Mecânico: grava a etapa e o diagnóstico técnico (os outros campos ficam travados)
  function salvarEtapa() {
    var nova = f.status.value;
    var laudo = f.laudo.value.trim();
    var mudouEtapa = nova !== editing.status;
    var mudouLaudo = laudo !== (editing.laudo || "");
    if (!mudouEtapa && !mudouLaudo) {
      feedback.textContent = "Nada foi alterado. Escolha a nova etapa no quadro acima ou escreva o diagnóstico técnico.";
      stageGroup.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (mudouEtapa) {
      var bloqueio = OS.bloqueioEtapa(editing, nova, orcAtual);
      if (bloqueio) { showBlock(bloqueio); return; }
      var falta = faltaPara(nova);
      if (falta.length) { showBlock(msgFalta(falta)); return; }
    }
    var agora = nowLocalISO();
    if (mudouEtapa) {
      if (!editing.historico || !editing.historico.length) editing.historico = [hist(editing.status, editing.criadaEm || agora)];
      editing.historico.push(hist(nova, agora, quem()));
      editing.status = nova;
    }
    editing.laudo = laudo;
    editing.atualizadaEm = agora;
    concluir(editing, false, mudouEtapa, [], agora);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (somenteEtapa) { salvarEtapa(); return; }
    if (!validate()) return;

    var dados = readForm();
    var agora = nowLocalISO();
    var ordem, criada = !editing, mudouStatus = false;

    if (criada && checarInadimplente()) {
      feedback.textContent = "Cliente inadimplente: a OS não pode ser aberta. Crie um orçamento para este cliente.";
      clienteBlock.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }

    if (!criada && dados.status !== editing.status) {
      var bloqueio = OS.bloqueioEtapa(editing, dados.status, orcAtual);
      if (bloqueio) { showBlock(bloqueio); return; }
    }
    // Peças do estoque: sem quantidade suficiente, não salva
    var falta = OS.faltaEstoque(Object.assign({}, editing || {}, dados, { os: criada ? codeEl.textContent : editing.os }), orcAtual);
    if (falta.length) {
      feedback.textContent = msgFalta(falta);
      if (!criada && dados.status !== editing.status) showBlock(msgFalta(falta));
      return;
    }
    var novos = dados.adicionais.filter(function (it) { return !it.em; });
    novos.forEach(function (it) { it.em = agora; });
    if (!criada && orcAtual) { dados.valor = OS.totalOrc(orcAtual) + OS.somaItens(dados.adicionais); dados.orcamento = orcAtual.codigo; }

    if (criada) {
      ordem = dados;
      ordem.os = codeEl.textContent;
      ordem.criadaEm = agora;
      ordem.historico = [hist(dados.status, agora, quem())];
      ordens.unshift(ordem);
      OS.registrarCliente(ordem, agora); // cliente novo entra no cadastro

      var kpi = document.getElementById(dados.status === "peca" ? "kpiPeca" : "kpiAndamento");
      kpi.textContent = String((parseInt(kpi.textContent, 10) || 0) + 1);
    } else {
      ordem = editing;
      mudouStatus = dados.status !== ordem.status;
      if (!ordem.historico || !ordem.historico.length) ordem.historico = [hist(ordem.status, ordem.criadaEm || agora)];
      if (mudouStatus) ordem.historico.push(hist(dados.status, agora, quem()));
      Object.keys(dados).forEach(function (k) { ordem[k] = dados[k]; });
      ordem.atualizadaEm = agora;
      OS.registrarCliente(ordem, agora); // atualiza o km do veículo no cadastro
    }
    concluir(ordem, criada, mudouStatus, novos, agora);
  });

  function concluir(ordem, criada, mudouStatus, novos, agora) {
    save();
    var estoque = OS.baixarEstoque(ordem, orcAtual, agora);
    search.value = "";
    if (filtro.valor() && filtro.valor() !== ordem.status) filtro.definir(""); // a OS salva precisa aparecer na lista
    render(ordem.os);
    modal.close();
    toast((criada ? ordem.os + " aberta para " + ordem.cliente + "." :
      ordem.os + (mudouStatus ? " agora está em: " + STATUS[ordem.status] + "." :
        novos.length ? ": " + (novos.length === 1 ? "1 item adicionado" : novos.length + " itens adicionados") + "." : " atualizada.")) +
      (estoque.saidas ? " Estoque: " + estoque.saidas + " un de peça" + (estoque.saidas > 1 ? "s" : "") + " baixada" + (estoque.saidas > 1 ? "s" : "") + "." : "") +
      (estoque.retornos ? " Estoque: " + estoque.retornos + " un devolvida" + (estoque.retornos > 1 ? "s" : "") + "." : ""), 5000);

    if (f.notificar.checked) {
      var msg = criada ? msgAbertura(ordem) : msgAtualizacao(ordem, mudouStatus, novos);
      window.IvanWhats.open(foneWhats(ordem.whatsapp), msg);
    }
  }

  /* ---------- Mensagens de WhatsApp ---------- */
  function foneWhats(fone) { return "55" + String(fone || "").replace(/\D/g, ""); }
  function primeiroNome(nome) { return String(nome || "").split(" ")[0]; }

  var DIVISOR = "━━━━━━━━━━━━━━━━";
  var ASSINATURA = "*Equipe Ivan Eletromecânica* 🔧⚡";

  function saudacao(o) {
    return ["👋 Olá, *" + primeiroNome(o.cliente) + "*! Tudo bem? 😊", "Aqui é da *" + OFICINA.nome + "* 🚗"];
  }

  function linhasResumo(o) {
    var l = [
      DIVISOR,
      "📋 *OS:* " + o.os,
      "🚗 *Veículo:* " + veiculoCompleto(o),
      "🔢 *Placa:* " + o.placa,
      "🛠️ *Serviço:* " + o.servico,
      "📍 *Etapa atual:* " + (STATUS_EMOJI[o.status] || "") + " " + STATUS[o.status]
    ];
    if (o.previsao && o.status !== "pronto" && o.status !== "entregue") l.push("📅 *Previsão de entrega:* " + fmtDateTime(o.previsao));
    if (o.valor) l.push((o.status === "aprovacao" ? "💰 *Valor do orçamento:* " : "💰 *Valor estimado:* ") + brl.format(o.valor));
    l.push(DIVISOR);
    return l;
  }

  function rodape() {
    return ["", "Qualquer dúvida, é só responder esta mensagem! 😉", ASSINATURA];
  }

  function msgAbertura(o) {
    return saudacao(o)
      .concat(["", "✅ Recebemos o seu veículo e a *ordem de serviço foi aberta*! 🙌", ""])
      .concat(linhasResumo(o))
      .concat(["",
        "📲 Vamos te avisar por aqui a cada etapa do conserto.",
        "🔎 Você também pode acompanhar pelo nosso site, com o número da OS ou a placa."])
      .concat(rodape()).join("\n");
  }

  var NOVIDADE = {
    aprovacao: ["🧾 Diagnóstico concluído! O *orçamento* do seu veículo está pronto e aguardando sua aprovação. 👇"],
    recebido: ["📥 Seu veículo foi *recebido* na oficina e já está na fila de atendimento! 🚗"],
    diagnostico: ["🔍 Seu veículo está em *diagnóstico*! 🖥️",
      "Nosso técnico está analisando tudo com cuidado. Assim que tivermos o resultado, enviamos o orçamento para sua aprovação. 👍"],
    conserto: ["🔧 *Conserto iniciado!* 💪", "Nossa equipe já está trabalhando no seu veículo."],
    peca: ["📦 Estamos *aguardando a chegada de uma peça* para continuar o serviço. ⏳",
      "Assim que ela chegar, retomamos o conserto e te avisamos por aqui! 😉"],
    pronto: ["🎉 *Boa notícia!* Seu veículo está *pronto para retirada*! ✅🚗"],
    entregue: ["🏁 Veículo *entregue*! Muito obrigado pela confiança 🙌💙"]
  };

  function msgAtualizacao(o, mudouStatus, novos) {
    novos = novos || [];
    var abertura = mudouStatus ? NOVIDADE[o.status]
      : novos.length ? ["🔩 Durante o serviço, nosso técnico identificou a necessidade de *" + (novos.length === 1 ? "um item adicional" : "itens adicionais") + "* no seu veículo. Confira: 👇"]
      : ["📝 Atualizamos as informações da sua ordem de serviço. Confira: 👇"];
    var l = saudacao(o).concat([""]).concat(abertura).concat([""]).concat(linhasResumo(o));
    if (novos.length) {
      l.push("", "➕ *Itens adicionados:*");
      novos.forEach(function (it) {
        l.push((it.tipo === "peca" ? "🔩 " : "🛠️ ") + it.descricao + (it.qtd > 1 ? " (" + it.qtd + "x)" : "") + ": " + brl.format(subtotal(it)));
      });
      l.push("💵 *Total adicionado:* " + brl.format(OS.somaItens(novos)) + " (já somado ao valor acima)", "",
        "✅ Se estiver de acordo, responda *OK* para seguirmos com o serviço. 👍");
    }
    if (o.laudo) l.push("", "🧰 *Diagnóstico e serviços:* " + o.laudo);
    if (o.status === "pronto") l.push("", "🕗 *Horário para retirada:*", "Seg a Sex: 08:00–18:00", "Sábado: 08:00–12:00");
    if (o.status === "entregue") l.push("", "⭐ Se puder, conte pra gente como foi o atendimento. Sua opinião ajuda muito!", "🛣️ Boa viagem e até a próxima!");
    return l.concat(rodape()).join("\n");
  }

  function msgPdf(o) {
    var l = ["📄 Olá, *" + primeiroNome(o.cliente) + "*! Tudo bem? 😊",
      "Segue em anexo a *ordem de serviço* do seu veículo 🧾", "",
      DIVISOR,
      "📋 *OS:* " + o.os,
      "🚗 *Veículo:* " + veiculoCompleto(o) + " (" + o.placa + ")",
      "📍 *Etapa atual:* " + (STATUS_EMOJI[o.status] || "") + " " + STATUS[o.status]];
    if (o.valor) l.push("💰 *Valor estimado:* " + brl.format(o.valor));
    l.push(DIVISOR, "", "📎 No PDF estão todos os detalhes: relato, diagnóstico, histórico e valor.");
    return l.concat(rodape()).join("\n");
  }

  /* =========================================================
     PDF A4 da ordem de serviço
     ========================================================= */
  var LOGO = window.IvanPDF.LOGO;

  function docField(label, value, cls) {
    return '<div class="os-doc__field' + (cls ? " " + cls : "") + '"><span>' + esc(label) + "</span><strong>" + (value ? esc(value) : "—") + "</strong></div>";
  }

  // Dados do orçamento vinculado, alinhados nas mesmas colunas do quadro Serviço
  function linhaOrcamento(orc) {
    if (!orc) return "";
    var data = orc.situacao === "aprovado" ? ["Aprovado em", orc.aprovadoEm]
      : orc.situacao === "recusado" ? ["Recusado em", orc.recusadoEm]
      : ["Enviado em", orc.criadoEm];
    return '<div class="os-doc__row os-doc__row--4">' +
      docField("Orçamento", orc.codigo, "is-mono") +
      docField("Situação do orçamento", OS.ORC_STATUS[orc.situacao] || orc.situacao) +
      docField(data[0], fmtDateTime(data[1])) +
      docField("Valor do orçamento", brl.format(OS.totalOrc(orc))) +
    "</div>";
  }

  // Peças e serviços no PDF: itens do orçamento aprovado + adicionados (vão para a página 2)
  function docItens(o) {
    if (!mostraItens(o)) return null;
    var orc = orcAprovado(orcDa(o));
    var doOrc = orc ? orc.itens || [] : [];
    var adic = o.adicionais || [];
    if (!doOrc.length && !adic.length) return null;
    function linha(it, extra) {
      return "<tr><td>" + esc(TIPO_ITEM[it.tipo] || it.tipo) + "</td><td>" + esc(it.descricao) +
        (extra ? ' <span class="os-doc__tag">Adicionado</span>' : "") + "</td>" +
        '<td class="num">' + esc(it.qtd) + '</td><td class="num mono">' + esc(brl.format(Number(it.valor) || 0)) + "</td>" +
        '<td class="num mono">' + esc(brl.format(subtotal(it))) + "</td></tr>";
    }
    return {
      orc: orc, totalOrc: OS.somaItens(doOrc), totalAdic: OS.somaItens(adic), temAdic: adic.length > 0,
      tabela: '<section class="os-doc__box"><h3>Peças e serviços</h3>' +
        '<table class="os-doc__items"><thead><tr><th>Tipo</th><th>Descrição</th><th class="num">Qtd.</th><th class="num">Valor unit.</th><th class="num">Subtotal</th></tr></thead>' +
        "<tbody>" + doOrc.map(function (it) { return linha(it, false); }).join("") +
        adic.map(function (it) { return linha(it, true); }).join("") + "</tbody></table></section>"
    };
  }

  function docHead(o) {
    return '<header class="os-doc__head">' +
        '<div class="os-doc__logo"><img src="' + LOGO + '" alt="" /></div>' +
        '<div class="os-doc__id"><span>Ordem de serviço</span><strong class="mono">' + esc(o.os) + "</strong></div>" +
        '<div class="os-doc__status"><span class="status status--' + esc(o.status) + '">' + esc(STATUS[o.status]) + "</span>" +
          "<small>Emitida em " + esc(fmtDateTime(nowLocalISO())) + "</small></div>" +
      "</header>" +
      '<div class="os-doc__band">' + esc(OFICINA.nome) + " · " + esc(OFICINA.cidade) + " · " + esc(OFICINA.fone) + "</div>";
  }
  function docFoot(o, pagina, total) {
    return '<footer class="os-doc__foot"><span>' + esc(OFICINA.nome) + "</span><span>" + esc(o.os) + " · Página " + pagina + " de " + total + "</span></footer>";
  }
  // Subtotais do quadro azul (orçamento + adicionados)
  function docSubtotais(itensDoc) {
    if (!itensDoc || !itensDoc.temAdic) return "";
    return '<dl class="os-doc__subtotals">' +
      (itensDoc.orc ? "<div><dt>Orçamento " + esc(itensDoc.orc.codigo) + '</dt><dd class="mono">' + esc(brl.format(itensDoc.totalOrc)) + "</dd></div>" : "") +
      '<div><dt>Itens adicionados</dt><dd class="mono">' + esc(brl.format(itensDoc.totalAdic)) + "</dd></div></dl>";
  }

  /* Página 1: dados da OS, histórico e valor. Página 2 (quando há peças e serviços): a lista de itens. */
  function buildDoc(o) {
    var itensDoc = docItens(o);
    var paginas = itensDoc ? 2 : 1;
    var valor = o.valor ? esc(brl.format(o.valor)) : "A orçar";
    var historico = historicoCompleto(o).map(function (h) {
      return "<tr><td>" + esc(fmtDateTime(h.em) || "—") + "</td><td>" + seloHistorico(h) + "</td></tr>";
    }).join("");

    var pagina1 = '<article class="os-doc">' + docHead(o) +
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
          "</div>" + linhaOrcamento(orcDa(o)) + "</section>" +

        '<section class="os-doc__box"><h3>Relato do cliente</h3><p>' + (o.relato ? esc(o.relato) : "—") + "</p></section>" +
        '<section class="os-doc__box"><h3>Diagnóstico técnico e serviços executados</h3><p>' + (o.laudo ? esc(o.laudo) : "—") + "</p></section>" +

        '<div class="os-doc__cols os-doc__cols--total">' +
          '<section class="os-doc__box"><h3>Histórico de status</h3><table class="os-doc__history">' + historico + "</table></section>" +
          '<section class="os-doc__total">' + docSubtotais(itensDoc) +
            "<span>" + (itensDoc ? "Valor total" : "Valor estimado") + '</span><strong class="mono">' + valor + "</strong>" +
            "<small>" + (itensDoc ? "Peças e serviços detalhados na página 2. " : "") +
              "Nenhum serviço adicional é executado sem a aprovação prévia do cliente.</small></section>" +
        "</div>" +

        '<div class="os-doc__signs">' +
          "<div><span></span>Assinatura do cliente</div>" +
          "<div><span></span>" + esc(o.tecnico || "Responsável técnico") + " · Responsável técnico</div>" +
        "</div>" +
      "</div>" + docFoot(o, 1, paginas) +
    "</article>";

    if (!itensDoc) return pagina1;

    var nota = itensDoc.orc
      ? "Os itens do orçamento " + esc(itensDoc.orc.codigo) + " foram aprovados pelo cliente" +
        (itensDoc.orc.aprovadoEm ? " em " + esc(fmtDateTime(itensDoc.orc.aprovadoEm)) : "") + "." +
        (itensDoc.temAdic ? " Os itens marcados como <strong>Adicionado</strong> foram incluídos durante o conserto." : "")
      : "Peças e mão de obra utilizadas no serviço.";

    var pagina2 = '<article class="os-doc">' + docHead(o) +
      '<div class="os-doc__body">' + itensDoc.tabela +
        '<div class="os-doc__cols os-doc__cols--total">' +
          '<section class="os-doc__box"><h3>Observações</h3><p>' + nota + "</p></section>" +
          '<section class="os-doc__total">' + docSubtotais(itensDoc) +
            '<span>Valor total</span><strong class="mono">' + valor + "</strong>" +
            "<small>Nenhum serviço adicional é executado sem a aprovação prévia do cliente.</small></section>" +
        "</div>" +
      "</div>" + docFoot(o, 2, paginas) +
    "</article>";

    return '<div class="os-doc-pages">' + pagina1 + pagina2 + "</div>";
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

  document.getElementById("pdfDownload").addEventListener("click", function () {
    if (!validate()) return;
    var o = currentOrdem();
    window.IvanPDF.download(this, buildDoc(o), pdfFileName(o), "PDF da " + o.os);
  });

  document.getElementById("pdfSend").addEventListener("click", function () {
    if (!validate()) return;
    var o = currentOrdem();
    window.IvanPDF.send(this, buildDoc(o), pdfFileName(o), foneWhats(o.whatsapp), msgPdf(o), o.os);
  });

  /* ---------- Nova OS para um cliente do cadastro: painel.html?cliente=CLI-0342 ---------- */
  var cliParam = App.param("cliente");
  if (cliParam && !somenteEtapa) {
    history.replaceState(null, "", "painel.html");
    var cli = OS.find(OS.loadCli(), "id", cliParam);
    if (cli) {
      openNew();
      f.cliente.value = cli.nome;
      f.whatsapp.value = cli.whatsapp || "";
      var veics = OS.veiculosDoCliente(cli);
      if (veics.length === 1) preencherVeiculo(veics[0], true);
      checarInadimplente();
      (veics.length === 1 ? f.km : f.veiculo).focus();
    }
  }

  /* ---------- Nova OS para um veículo do cadastro: painel.html?veiculo=VEI-0418 ---------- */
  var veiParam = App.param("veiculo");
  if (veiParam && !somenteEtapa) {
    history.replaceState(null, "", "painel.html");
    var veiculo = OS.find(OS.loadVei(), "id", veiParam);
    if (veiculo) {
      openNew();
      preencherVeiculo(veiculo, true);
      f.km.focus();
    }
  }

  /* ---------- Abrir OS pelo endereço: painel.html?abrir=OS-2026-0412 ---------- */
  var abrirOs = App.param("abrir");
  if (abrirOs) {
    history.replaceState(null, "", "painel.html");
    openOs(findOrdem(abrirOs));
  }
})();
