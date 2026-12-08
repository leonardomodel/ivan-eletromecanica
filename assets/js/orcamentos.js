(function () {
  "use strict";

  var OS = window.IvanOS;
  var App = window.IvanApp;
  var brl = App.brl, esc = App.esc, toast = App.toast;

  // Mecânico: orçamentos somente para consulta
  var Acesso = window.IvanAcesso;
  var somenteLeitura = !Acesso.ehAdmin();
  function quem() { return Acesso.usuario ? Acesso.usuario.nome : ""; }

  var OFICINA = "Eletromecânica Automotiva Ivan";
  var TECNICO_PADRAO = "Ivan Oliveira";

  var orcamentos = OS.loadOrc();
  function saveOrcs() { OS.saveOrc(orcamentos); }
  function findOrc(code) { return OS.find(orcamentos, "codigo", code); }

  function veiculoCompleto(o) { return o.veiculo + (o.ano ? " " + o.ano : ""); }
  function situacaoDe(o) { return OS.orcVencido(o) ? "vencido" : o.situacao; }
  function rotuloSituacao(sit) { return sit === "vencido" ? "Vencido" : OS.ORC_STATUS[sit]; }
  function resumoItens(o) {
    // "Bateria 60Ah + teste de alternador": a partir do 2º item, inicial minúscula (mantém siglas)
    return (o.itens || []).map(function (i, n) {
      var d = i.descricao || "";
      return n && /^[A-ZÀ-Ú][a-zà-ú]/.test(d) ? d.charAt(0).toLowerCase() + d.slice(1) : d;
    }).join(" + ");
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function hojeMais(dias) {
    var d = new Date(); d.setDate(d.getDate() + dias);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function parseValor(v) { return v ? Number(String(v).replace(/\./g, "").replace(",", ".")) || 0 : 0; }
  function fmtValor(n) { return n ? n.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""; }

  /* =========================================================
     Indicadores
     ========================================================= */
  function renderKpis() {
    var agora = new Date();
    var doMes = function (iso) {
      var d = iso ? new Date(iso) : null;
      return d && d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
    };
    var aguardando = orcamentos.filter(function (o) { return situacaoDe(o) === "aguardando"; });
    var criadosMes = orcamentos.filter(function (o) { return doMes(o.criadoEm); });
    var aprovadosMes = orcamentos.filter(function (o) { return o.situacao === "aprovado" && doMes(o.aprovadoEm); });
    var aprovadosDosCriados = criadosMes.filter(function (o) { return o.situacao === "aprovado"; });

    document.getElementById("kpiAguardando").textContent = aguardando.length;
    document.getElementById("kpiAguardandoTotal").textContent = "Totalizando " +
      brl.format(aguardando.reduce(function (t, o) { return t + OS.totalOrc(o); }, 0));
    document.getElementById("kpiAprovados").textContent = aprovadosMes.length;
    document.getElementById("kpiConversao").textContent =
      (criadosMes.length ? Math.round(aprovadosDosCriados.length / criadosMes.length * 100) : 0) + "% de conversão";
    document.getElementById("kpiTicket").textContent = brl.format(
      criadosMes.length ? criadosMes.reduce(function (t, o) { return t + OS.totalOrc(o); }, 0) / criadosMes.length : 0);
  }

  /* =========================================================
     Tabela
     ========================================================= */
  var body = document.getElementById("orcBody");
  var empty = document.getElementById("orcEmpty");
  var search = document.getElementById("search");

  // Cliente inadimplente não pode ter OS gerada (somente orçamento)
  function clienteInadimplente(o) {
    var c = OS.clienteDe(o);
    return c && c.inadimplente ? c : null;
  }
  var ICON_LOCK = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  function acaoHtml(o) {
    if (somenteLeitura && !o.os) return '<span class="row-action row-action--muted">—</span>';
    if (o.os) return '<a class="row-action row-action--navy" href="painel.html?abrir=' + encodeURIComponent(o.os) + '" data-acao="ver-os">Ver OS</a>';
    if (o.situacao === "recusado") return '<span class="row-action row-action--muted">—</span>';
    if (clienteInadimplente(o)) return '<button type="button" class="row-action row-action--locked" data-acao="gerar-os" title="Cliente inadimplente: OS bloqueada">' + ICON_LOCK + "Gerar OS</button>";
    return '<button type="button" class="row-action row-action--red" data-acao="gerar-os">Gerar OS</button>';
  }

  // Filtro por situação: chips com a contagem de cada situação
  var filtro = App.filtroSituacao(document.getElementById("sitFiltro"),
    [{ valor: "", rotulo: "Todos" }].concat(["aguardando", "aprovado", "recusado", "vencido"].map(function (k) {
      return { valor: k, rotulo: rotuloSituacao(k), cor: "orc-status--" + k };
    })),
    function () { render(); });

  function render(highlight) {
    var q = norm(search.value), sit = filtro.valor();
    var achados = orcamentos.filter(function (o) {
      return !q || [o.codigo, o.placa, o.cliente, o.veiculo].some(function (v) { return norm(v).indexOf(q) !== -1; });
    });
    var contagens = { "": achados.length };
    achados.forEach(function (o) { var s = situacaoDe(o); contagens[s] = (contagens[s] || 0) + 1; });
    filtro.contar(contagens);
    var list = sit ? achados.filter(function (o) { return situacaoDe(o) === sit; }) : achados;

    body.innerHTML = list.map(function (o) {
      var sit = situacaoDe(o);
      return '<tr class="is-clickable' + (o.codigo === highlight ? " is-new" : "") + '" data-orc="' + esc(o.codigo) + '" tabindex="0" aria-label="Abrir ' + esc(o.codigo) + " de " + esc(o.cliente) + '">' +
        '<td data-col="codigo"><span class="mono os-code">' + esc(o.codigo) + "</span></td>" +
        '<td data-col="cliente">' + esc(o.cliente) + " · " + esc(o.veiculo) + " (" + esc(o.placa) + ")</td>" +
        '<td data-col="itens" class="muted">' + esc(resumoItens(o)) + "</td>" +
        '<td data-col="validade" class="mono muted">' + esc(App.fmtDate(o.validade)) + "</td>" +
        '<td data-col="situacao"><span class="orc-status orc-status--' + sit + '">' + esc(rotuloSituacao(sit)) + "</span></td>" +
        '<td data-col="total" class="num mono">' + esc(brl.format(OS.totalOrc(o))) + "</td>" +
        '<td data-col="acao" class="num">' + acaoHtml(o) + "</td>" +
        '<td data-col="abrir"><span class="row-open" aria-hidden="true">Abrir' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span></td>' +
        "</tr>";
    }).join("");

    empty.hidden = list.length > 0;
    empty.textContent = sit && !q ? "Nenhum orçamento com situação “" + filtro.rotulo(sit) + "”." : "Nenhum orçamento encontrado.";
    renderKpis();
  }

  search.addEventListener("input", function () { render(); });

  body.addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-orc]");
    if (!tr) return;
    var acao = e.target.closest("[data-acao]");
    if (acao) {
      if (acao.dataset.acao === "gerar-os") { e.preventDefault(); gerarOs(findOrc(tr.dataset.orc)); }
      return; // "Ver OS" segue o link
    }
    openOrc(findOrc(tr.dataset.orc));
  });
  body.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr[data-orc]")) {
      e.preventDefault();
      openOrc(findOrc(e.target.dataset.orc));
    }
  });

  /* =========================================================
     Gerar OS a partir de um orçamento sem OS
     ========================================================= */
  function gerarOs(orc) {
    if (!orc || orc.os || somenteLeitura) return;
    var devedor = clienteInadimplente(orc);
    if (devedor) {
      toast(devedor.nome + " está como inadimplente: não é possível gerar OS. Regularize o cadastro em Clientes para liberar.", 7000);
      return;
    }
    var ordens = OS.load();
    var agora = App.nowLocalISO();
    var code = OS.nextOsCode(ordens);
    // Orçamento já aprovado: a OS fica liberada para o conserto. Senão, aguarda a aprovação.
    var status = orc.situacao === "aprovado" ? "recebido" : "aprovacao";
    var historico = [OS.hist("recebido", agora, quem())];
    if (status === "aprovacao") historico.push(OS.hist("aprovacao", agora, quem()));

    ordens.unshift({
      os: code, cliente: orc.cliente, whatsapp: orc.whatsapp, veiculo: orc.veiculo, ano: orc.ano, placa: orc.placa, km: "",
      servico: orc.servico, relato: orc.obs || "",
      laudo: "Conforme orçamento " + orc.codigo + ": " + resumoItens(orc) + ".",
      tecnico: TECNICO_PADRAO, previsao: "", status: status, valor: OS.totalOrc(orc), orcamento: orc.codigo,
      criadaEm: agora, historico: historico
    });
    OS.save(ordens);
    orc.os = code;
    saveOrcs();
    location.href = "painel.html?abrir=" + encodeURIComponent(code);
  }

  /* =========================================================
     Popup do orçamento
     ========================================================= */
  var modal = document.getElementById("orcModal");
  var form = document.getElementById("orcForm");
  var f = form.elements;
  var codeEl = document.getElementById("orcModalCode");
  var titleEl = document.getElementById("orcModalTitle");
  var metaEl = document.getElementById("orcModalMeta");
  var stageGroup = document.getElementById("orcStage");
  var stageInfo = document.getElementById("orcStageInfo");
  var stageHint = document.getElementById("orcStageHint");
  var stageActions = document.getElementById("orcStageActions");
  var pending = document.getElementById("orcPending");
  var pendingText = document.getElementById("orcPendingText");
  var itemsEl = document.getElementById("orcItems");
  var feedback = document.getElementById("orcFeedback");
  var tools = document.getElementById("orcTools");
  var submitText = document.getElementById("orcSubmitText");
  var notificarWrap = document.getElementById("orcNotificarWrap");
  var notificarLabel = document.getElementById("orcNotificarLabel");

  var editing = null;   // orçamento aberto (null = novo)
  var vinculoOs = null; // OS que pediu este orçamento (novo orçamento vindo do painel)
  var itens = [];

  function setServico(value) {
    var sel = f.servico;
    if (value && !Array.prototype.some.call(sel.options, function (op) { return op.value === value; })) {
      sel.add(new Option(value, value), sel.options[sel.options.length - 1]);
    }
    sel.value = value || "";
  }

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }

  function openNew(os) {
    if (somenteLeitura) return;
    editing = null;
    vinculoOs = os || null;
    resetForm();
    codeEl.textContent = OS.nextOrcCode(orcamentos);
    titleEl.textContent = "Novo orçamento";
    f.validade.value = hojeMais(7);
    f.situacao.value = "aguardando";
    stageGroup.hidden = true;
    tools.hidden = true;
    notificarWrap.hidden = false;
    f.notificar.checked = true;
    notificarLabel.textContent = "Enviar o orçamento ao cliente pelo WhatsApp ao salvar";
    submitText.textContent = "Salvar orçamento";

    if (os) {
      // Orçamento pedido pela OS: já vem com cliente, veículo e serviço
      f.cliente.value = os.cliente || "";
      f.whatsapp.value = os.whatsapp || "";
      f.veiculo.value = os.veiculo || "";
      f.placa.value = os.placa || "";
      f.ano.value = os.ano || "";
      setServico(os.servico);
      f.obs.value = os.laudo ? "Diagnóstico: " + os.laudo : "";
      metaEl.textContent = "Vinculado à " + os.os + " · a OS fica aguardando a aprovação deste orçamento";
      metaEl.hidden = false;
    } else {
      metaEl.hidden = true;
    }
    itens = [{ tipo: "peca", descricao: "", qtd: 1, valor: 0 }, { tipo: "servico", descricao: "", qtd: 1, valor: 0 }];
    renderItens();
    modal.showModal();
    (os ? itemsEl.querySelector("input") : f.cliente).focus();
  }

  function openOrc(o) {
    if (!o) return;
    editing = o;
    vinculoOs = null;
    resetForm();
    codeEl.textContent = o.codigo;
    titleEl.textContent = o.cliente;
    metaEl.textContent = "Criado em " + (App.fmtDateTime(o.criadoEm) || "—") + (o.os ? " · Vinculado à " + o.os : " · Sem OS");
    metaEl.hidden = false;

    f.cliente.value = o.cliente || "";
    f.whatsapp.value = o.whatsapp || "";
    f.veiculo.value = o.veiculo || "";
    f.placa.value = o.placa || "";
    f.ano.value = o.ano || "";
    f.validade.value = o.validade || "";
    setServico(o.servico);
    f.obs.value = o.obs || "";
    f.situacao.value = o.situacao;
    itens = JSON.parse(JSON.stringify(o.itens || []));
    itens.forEach(function (it) { if (it.tipo === "peca" && !it.pecaId) it.legado = true; }); // lançada antes do controle de estoque
    renderItens();

    stageGroup.hidden = false;
    tools.hidden = false;
    modal.classList.toggle("is-leitura", somenteLeitura);
    document.getElementById("orcLeitura").hidden = !somenteLeitura;
    document.getElementById("orcCancel").textContent = somenteLeitura ? "Fechar" : "Cancelar";
    renderStage();
    travarCampos();
    modal.showModal();
  }

  function travarCampos() {
    if (!somenteLeitura) return;
    form.querySelectorAll("input, select, textarea").forEach(function (el) { el.disabled = true; });
  }

  document.getElementById("newOrcBtn").addEventListener("click", function () { openNew(null); });
  modal.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", function () { modal.close(); }); });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });

  /* ---------- Itens (peças e mão de obra) ---------- */
  var ICON_TRASH = '<svg class="icon" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';

  /* Peças vêm do Controle de Peças. No orçamento a peça pode estar sem estoque (será comprada),
     mas o conserto só começa com a peça em estoque. */
  function linhaDoItem(i) { return itemsEl.querySelector('.orc-item[data-i="' + i + '"]'); }
  function itensLimpos() {
    return itens.map(function (it) {
      var c = { tipo: it.tipo, descricao: String(it.descricao).trim(), qtd: it.qtd, valor: it.valor };
      if (it.tipo === "peca" && it.pecaId) { c.pecaId = it.pecaId; c.codigo = it.codigo || ""; }
      return c;
    });
  }
  function celulaDescricao(it, i) {
    if (it.tipo !== "peca") {
      return '<input type="text" class="input" data-f="descricao" value="' + esc(it.descricao) + '" placeholder="Ex.: Troca da bateria e teste de carga" aria-label="Descrição do item ' + (i + 1) + '" />';
    }
    return '<div class="peca-pick" data-pick>' +
      '<svg class="icon combo__icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="text" class="input" data-f="descricao" value="' + esc(it.descricao) + '" placeholder="Buscar peça no estoque" aria-label="Peça do estoque, item ' + (i + 1) + '" />' +
      '<small class="peca-pick__info" data-info></small></div>';
  }
  function atualizarInfos() {
    var movs = OS.loadMov(), pecas = OS.loadPecas();
    itens.forEach(function (it, i) {
      var row = linhaDoItem(i);
      var info = row && row.querySelector("[data-info]");
      if (!info) return;
      info.className = "peca-pick__info";
      if (!it.pecaId) {
        info.textContent = it.legado ? "Peça lançada antes do controle de estoque." : "Busque pelo código ou nome e escolha a peça na lista.";
        return;
      }
      var peca = OS.find(pecas, "id", it.pecaId);
      var tem = Math.max(0, OS.saldo(it.pecaId, movs)), q = Number(it.qtd) || 0;
      var cod = '<span class="mono">' + esc(peca ? peca.codigo : it.codigo || "") + "</span> · ";
      if (q > tem) {
        info.classList.add("is-warn");
        info.innerHTML = cod + (tem ? "Só " + tem + " un em estoque" : "Sem estoque") + ": compre antes de iniciar o conserto";
      } else {
        info.innerHTML = cod + tem + " un em estoque";
      }
    });
  }
  function escolherPeca(i, peca) {
    var it = itens[i], row = linhaDoItem(i);
    it.pecaId = peca.id;
    it.codigo = peca.codigo;
    it.descricao = peca.descricao;
    it.valor = Number(peca.preco) || it.valor;
    delete it.legado;
    row.querySelector("[data-f=descricao]").value = peca.descricao;
    row.querySelector("[data-f=descricao]").classList.remove("is-invalid");
    row.querySelector("[data-f=valor]").value = fmtValor(it.valor);
    row.querySelector("[data-f=valor]").classList.remove("is-invalid");
    row.querySelector("[data-sub]").textContent = brl.format((Number(it.qtd) || 0) * (Number(it.valor) || 0));
    atualizarInfos();
    renderTotais();
    var q = row.querySelector("[data-f=qtd]");
    q.focus();
    q.select();
  }
  function ligarBuscaPecas() {
    itemsEl.querySelectorAll("[data-pick]").forEach(function (wrap) {
      var i = Number(wrap.closest(".orc-item").dataset.i);
      window.IvanPecaPicker.attach({
        input: wrap.querySelector("input"),
        wrap: wrap,
        permitirSemEstoque: true,
        selecionado: function () { return itens[i] && itens[i].pecaId || null; },
        onPick: function (peca) { escolherPeca(i, peca); }
      });
    });
  }

  function renderItens() {
    if (!itens.length) {
      itemsEl.innerHTML = '<p class="orc-items__empty">Nenhum item ainda. Adicione as peças e a mão de obra do serviço.</p>';
    } else {
      itemsEl.innerHTML = '<div class="orc-item orc-item--head" aria-hidden="true"><span>Tipo</span><span>Descrição</span><span>Qtd.</span><span>Valor unit.</span><span>Subtotal</span><span></span></div>' +
        itens.map(function (it, i) {
          return '<div class="orc-item' + (it.tipo === "peca" ? " orc-item--peca" : "") + '" data-i="' + i + '">' +
            '<div class="select"><select class="input" data-f="tipo" aria-label="Tipo do item ' + (i + 1) + '">' +
              '<option value="peca"' + (it.tipo === "peca" ? " selected" : "") + ">Peça</option>" +
              '<option value="servico"' + (it.tipo === "servico" ? " selected" : "") + ">Mão de obra</option></select>" +
              '<svg class="icon" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></div>' +
            celulaDescricao(it, i) +
            '<input type="text" class="input" data-f="qtd" value="' + esc(it.qtd) + '" inputmode="numeric" aria-label="Quantidade do item ' + (i + 1) + '" />' +
            '<div class="input-prefix"><span>R$</span><input type="text" class="input mono" data-f="valor" value="' + esc(fmtValor(it.valor)) + '" placeholder="0,00" inputmode="numeric" aria-label="Valor unitário do item ' + (i + 1) + '" /></div>' +
            '<span class="mono orc-item__sub" data-sub>' + esc(brl.format((Number(it.qtd) || 0) * (Number(it.valor) || 0))) + "</span>" +
            '<button type="button" class="orc-item__remove" data-remove aria-label="Remover item ' + (i + 1) + '" title="Remover item">' + ICON_TRASH + "</button>" +
            "</div>";
        }).join("");
      ligarBuscaPecas();
      atualizarInfos();
    }
    renderTotais();
    travarCampos();
  }

  function renderTotais() {
    var pecas = 0, servicos = 0;
    itens.forEach(function (it) {
      var sub = (Number(it.qtd) || 0) * (Number(it.valor) || 0);
      if (it.tipo === "peca") pecas += sub; else servicos += sub;
    });
    document.getElementById("totPecas").textContent = brl.format(pecas);
    document.getElementById("totServicos").textContent = brl.format(servicos);
    document.getElementById("totGeral").textContent = brl.format(pecas + servicos);
  }

  itemsEl.addEventListener("input", function (e) {
    var row = e.target.closest(".orc-item[data-i]");
    if (!row) return;
    var it = itens[row.dataset.i];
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
    row.querySelector("[data-sub]").textContent = brl.format((Number(it.qtd) || 0) * (Number(it.valor) || 0));
    renderTotais();
    if (campo === "qtd" || campo === "descricao") atualizarInfos();
  });
  itemsEl.addEventListener("change", function (e) {
    var row = e.target.closest(".orc-item[data-i]");
    if (!row || e.target.dataset.f !== "tipo") return;
    var it = itens[row.dataset.i];
    it.tipo = e.target.value;
    if (it.tipo !== "peca") { delete it.pecaId; delete it.codigo; delete it.legado; }
    renderItens();
    linhaDoItem(row.dataset.i).querySelector("[data-f=descricao]").focus();
  });
  itemsEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-remove]");
    if (!b) return;
    itens.splice(Number(b.closest(".orc-item").dataset.i), 1);
    renderItens();
  });
  form.querySelectorAll("[data-add]").forEach(function (b) {
    b.addEventListener("click", function () {
      itens.push({ tipo: b.dataset.add, descricao: "", qtd: 1, valor: 0 });
      renderItens();
      itemsEl.querySelector(".orc-item:last-child [data-f=descricao]").focus();
    });
  });

  /* ---------- Aprovação do cliente (fluxo guiado) ---------- */
  var ICON_CHECK = '<svg class="icon" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
  var ICON_X = '<svg class="icon" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var ICON_UNDO = '<svg class="icon" viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>';
  var ICON_DOC = '<svg class="icon" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';

  function infoEtapa(o) {
    var vencido = OS.orcVencido(o);
    if (o.situacao === "aprovado") {
      return {
        hint: "O cliente <strong>aprovou</strong> este orçamento em " + esc(App.fmtDateTime(o.aprovadoEm) || "—") + "." +
          (o.os ? " A <strong>" + esc(o.os) + "</strong> está liberada para iniciar o conserto." : " Gere a OS quando o veículo chegar à oficina."),
        acoes: [o.os ? { acao: "ver-os", label: "Ver " + o.os, icon: ICON_DOC } : { acao: "gerar-os", label: "Gerar OS", icon: ICON_DOC },
          { situacao: "aguardando", label: "Desfazer aprovação", icon: ICON_UNDO }]
      };
    }
    if (o.situacao === "recusado") {
      return {
        hint: "O cliente <strong>recusou</strong> este orçamento. Se ele mudar de ideia, reabra o orçamento.",
        acoes: [{ situacao: "aguardando", label: "Reabrir orçamento", icon: ICON_UNDO }]
      };
    }
    return {
      hint: (vencido ? "<strong>A validade deste orçamento venceu.</strong> Atualize a data de validade antes de reenviar. " : "") +
        "Envie o orçamento ao cliente pelo WhatsApp. Quando ele responder, registre a decisão aqui." +
        (o.os ? " A <strong>" + esc(o.os) + "</strong> só pode iniciar o conserto depois da aprovação." : ""),
      acoes: [{ situacao: "aprovado", label: "Cliente aprovou", icon: ICON_CHECK },
        { situacao: "recusado", label: "Cliente recusou", icon: ICON_X }]
    };
  }

  function renderStage() {
    var atual = editing.situacao;
    var escolhida = f.situacao.value;
    var mudou = escolhida !== atual;
    var sit = situacaoDe(editing);

    stageInfo.innerHTML = ICON_DOC +
      '<span class="stage-orc__info"><span class="stage-orc__label">Situação atual</span>' +
      '<span class="mono stage-orc__code">' + esc(editing.codigo) + "</span></span>" +
      '<span class="mono stage-orc__total" id="stageTotal">' + esc(document.getElementById("totGeral").textContent) + "</span>" +
      '<span class="orc-status orc-status--' + sit + '">' + esc(rotuloSituacao(sit)) + "</span>";

    var info = infoEtapa(editing);
    if (somenteLeitura) {
      info = {
        hint: sit === "aprovado" ? "O cliente <strong>aprovou</strong> este orçamento" + (editing.os ? ". O serviço segue na <strong>" + esc(editing.os) + "</strong>." : ".")
          : sit === "recusado" ? "O cliente <strong>recusou</strong> este orçamento."
          : sit === "vencido" ? "A validade deste orçamento venceu sem resposta do cliente."
          : "Aguardando a resposta do cliente.",
        acoes: editing.os ? [{ acao: "ver-os", label: "Ver " + editing.os, icon: ICON_DOC }] : []
      };
    }
    stageHint.innerHTML = info.hint;
    stageActions.innerHTML = info.acoes.map(function (a, i) {
      var ativo = a.situacao && escolhida === a.situacao;
      return '<button type="button" class="btn ' + (i === 0 ? "btn--navy" : "btn--outline") + (ativo ? " is-selected" : "") + '"' +
        (a.situacao ? ' data-situacao="' + a.situacao + '" aria-pressed="' + !!ativo + '"' : ' data-acao="' + a.acao + '"') + ">" +
        a.icon + esc(a.label) + "</button>";
    }).join("");

    pending.hidden = !mudou;
    if (mudou) {
      pendingText.innerHTML = "A situação vai mudar de <strong>" + esc(OS.ORC_STATUS[atual]) + "</strong> para <strong>" +
        esc(OS.ORC_STATUS[escolhida]) + "</strong> quando você salvar.";
    }
    submitText.textContent = !mudou ? "Salvar alterações"
      : escolhida === "aprovado" ? "Salvar e aprovar"
      : escolhida === "recusado" ? "Salvar como recusado" : "Salvar e reabrir";

    // Aviso ao cliente: confirmação da aprovação (ao aprovar) ou nada (ao recusar)
    notificarWrap.hidden = somenteLeitura || (mudou ? escolhida !== "aprovado" : false);
    if (mudou && escolhida === "aprovado") {
      notificarLabel.textContent = "Avisar o cliente que o orçamento foi aprovado";
      f.notificar.checked = true;
    } else if (!mudou) {
      notificarLabel.textContent = "Reenviar o orçamento ao cliente pelo WhatsApp ao salvar";
      f.notificar.checked = false;
    }
  }

  stageActions.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.acao === "ver-os") { location.href = "painel.html?abrir=" + encodeURIComponent(editing.os); return; }
    if (b.dataset.acao === "gerar-os") { if (salvar(false)) gerarOs(editing); return; }
    f.situacao.value = f.situacao.value === b.dataset.situacao ? editing.situacao : b.dataset.situacao;
    renderStage();
  });
  document.getElementById("orcUndo").addEventListener("click", function () {
    f.situacao.value = editing.situacao;
    renderStage();
  });

  /* ---------- Máscaras ---------- */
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
  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) e.target.classList.remove("is-invalid");
    if (editing && !stageGroup.hidden) {
      var t = document.getElementById("stageTotal");
      if (t) t.textContent = document.getElementById("totGeral").textContent;
    }
  });

  /* ---------- Validação e gravação ---------- */
  function validate() {
    var required = [f.cliente, f.whatsapp, f.veiculo, f.placa, f.validade, f.servico];
    var invalid = required.filter(function (el) { return !el.value.trim(); });
    if (f.whatsapp.value && f.whatsapp.value.replace(/\D/g, "").length < 10) invalid.push(f.whatsapp);
    if (f.placa.value && f.placa.value.replace(/\W/g, "").length !== 7) invalid.push(f.placa);
    required.forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });

    var itensInvalidos = [], semPeca = [];
    itemsEl.querySelectorAll(".orc-item[data-i]").forEach(function (row) {
      var it = itens[row.dataset.i];
      var d = row.querySelector("[data-f=descricao]"), v = row.querySelector("[data-f=valor]"), q = row.querySelector("[data-f=qtd]");
      var precisaPeca = it.tipo === "peca" && !it.pecaId && !it.legado;
      d.classList.toggle("is-invalid", !it.descricao.trim() || precisaPeca);
      v.classList.toggle("is-invalid", !(it.valor > 0));
      q.classList.toggle("is-invalid", !(it.qtd > 0));
      if (!it.descricao.trim() || !(it.valor > 0) || !(it.qtd > 0)) itensInvalidos.push(d);
      else if (precisaPeca) semPeca.push(d);
    });

    if (invalid.length || itensInvalidos.length || semPeca.length || !itens.length) {
      feedback.textContent = !itens.length ? "Adicione pelo menos uma peça ou mão de obra."
        : invalid.length ? "Confira os campos destacados: cliente, WhatsApp, veículo, placa (7 caracteres), validade e serviço."
        : itensInvalidos.length ? "Preencha descrição, quantidade e valor de cada item (ou remova os itens vazios)."
        : "Escolha cada peça na lista do estoque (busque pelo código ou nome). Se a peça não estiver cadastrada, cadastre-a no Controle de Peças.";
      (invalid[0] || itensInvalidos[0] || semPeca[0] || itemsEl).focus();
      return false;
    }
    feedback.textContent = "";
    return true;
  }

  // Atualiza a OS ligada ao orçamento (valor e, ao criar, a etapa "Aguardando aprovação")
  function sincronizarOs(orc, criado) {
    if (!orc.os) return;
    var ordens = OS.load();
    var os = OS.find(ordens, "os", orc.os);
    if (!os) return;
    var agora = App.nowLocalISO();
    os.orcamento = orc.codigo;
    os.valor = OS.totalOrc(orc) + OS.totalAdicionais(os); // orçamento + itens adicionados no conserto
    if (criado && (os.status === "recebido" || os.status === "diagnostico")) {
      os.status = "aprovacao";
      os.historico = (os.historico || []).concat([OS.hist("aprovacao", agora, quem())]);
    }
    os.atualizadaEm = agora;
    OS.save(ordens);
    OS.baixarEstoque(os, orc, agora); // OS em conserto: peças do orçamento saem (ou voltam) do estoque
  }

  // Grava o formulário. Retorna o orçamento salvo (ou null se inválido).
  function salvar(fecharEAvisar) {
    if (!validate()) return null;
    var agora = App.nowLocalISO();
    var dados = {
      cliente: f.cliente.value.trim(), whatsapp: f.whatsapp.value.trim(), veiculo: f.veiculo.value.trim(),
      placa: f.placa.value, ano: f.ano.value, validade: f.validade.value, servico: f.servico.value,
      obs: f.obs.value.trim(),
      itens: itensLimpos()
    };
    var criado = !editing, orc, mudou = false;

    // OS ligada já em conserto: as peças do orçamento saem do estoque, então precisa haver estoque
    var osLigada = editing && editing.os ? OS.find(OS.load(), "os", editing.os) : null;
    if (osLigada) {
      var falta = OS.faltaEstoque(osLigada, Object.assign({}, editing, dados, { situacao: f.situacao.value }));
      if (falta.length) {
        feedback.textContent = "A " + osLigada.os + " está em " + OS.STATUS[osLigada.status].toLowerCase() +
          " e as peças saem do estoque. Falta: " + OS.textoFalta(falta) + ". Registre a entrada no Controle de Peças ou ajuste os itens.";
        return null;
      }
    }

    if (criado) {
      orc = dados;
      orc.codigo = codeEl.textContent;
      orc.situacao = "aguardando";
      orc.os = vinculoOs ? vinculoOs.os : null;
      orc.criadoEm = agora;
      orc.historico = [{ situacao: "aguardando", em: agora }];
      orcamentos.unshift(orc);
      OS.registrarCliente(orc, agora); // cliente novo entra no cadastro
    } else {
      orc = editing;
      Object.keys(dados).forEach(function (k) { orc[k] = dados[k]; });
      var nova = f.situacao.value;
      var atualAntes = orc.situacao;
      mudou = nova !== orc.situacao;
      if (mudou) {
        var datasAntes = { aprovadoEm: orc.aprovadoEm, recusadoEm: orc.recusadoEm };
        orc.situacao = nova;
        delete orc.aprovadoEm; delete orc.recusadoEm;
        if (nova === "aprovado") orc.aprovadoEm = agora;
        if (nova === "recusado") orc.recusadoEm = agora;
        // Guarda cada decisão (inclusive "reaberto"), para aparecer no histórico da OS
        if (!orc.historico || !orc.historico.length) orc.historico = OS.eventosOrc(Object.assign({}, orc, datasAntes, { historico: null, situacao: atualAntes }))
          .map(function (e) { return { situacao: e.situacao, em: e.em }; });
        orc.historico.push({ situacao: nova, em: agora });
      }
      orc.atualizadoEm = agora;
    }
    saveOrcs();
    sincronizarOs(orc, criado);

    if (fecharEAvisar) {
      var enviar = f.notificar.checked && !notificarWrap.hidden;
      search.value = "";
      if (filtro.valor() && filtro.valor() !== situacaoDe(orc)) filtro.definir(""); // o orçamento salvo precisa aparecer na lista
      render(orc.codigo);
      modal.close();

      if (criado) toast(orc.codigo + " criado" + (orc.os ? " e vinculado à " + orc.os + ". A OS aguarda a aprovação." : "."), 5000);
      else if (mudou && orc.situacao === "aprovado") toast(orc.codigo + " aprovado" + (orc.os ? ". A " + orc.os + " está liberada para o conserto." : "."), 5000);
      else toast(orc.codigo + (mudou ? " agora está: " + OS.ORC_STATUS[orc.situacao] + "." : " atualizado."));

      if (enviar) window.IvanWhats.open(foneWhats(orc.whatsapp), mudou && orc.situacao === "aprovado" ? msgAprovado(orc) : msgOrcamento(orc));
    }
    return orc;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!somenteLeitura) salvar(true);
  });

  /* ---------- PDF A4 do orçamento ---------- */
  // Dados atuais (inclui alterações ainda não salvas no formulário)
  function currentOrc() {
    return Object.assign({}, editing, {
      cliente: f.cliente.value.trim(), whatsapp: f.whatsapp.value.trim(), veiculo: f.veiculo.value.trim(),
      placa: f.placa.value, ano: f.ano.value, validade: f.validade.value, servico: f.servico.value,
      obs: f.obs.value.trim(), situacao: f.situacao.value,
      itens: itensLimpos()
    });
  }
  function pdfFileName(o) { return o.codigo + " - " + o.placa + ".pdf"; }

  function docField(label, value, cls) {
    return '<div class="os-doc__field' + (cls ? " " + cls : "") + '"><span>' + esc(label) + "</span><strong>" + (value ? esc(value) : "—") + "</strong></div>";
  }

  function buildDoc(o) {
    var pecas = 0, servicos = 0;
    var linhas = o.itens.map(function (it) {
      var sub = (Number(it.qtd) || 0) * (Number(it.valor) || 0);
      if (it.tipo === "peca") pecas += sub; else servicos += sub;
      return "<tr><td>" + (it.tipo === "peca" ? "Peça" : "Mão de obra") + "</td><td>" + esc(it.descricao) + "</td>" +
        '<td class="num">' + esc(it.qtd) + '</td><td class="num mono">' + esc(brl.format(Number(it.valor) || 0)) + "</td>" +
        '<td class="num mono">' + esc(brl.format(sub)) + "</td></tr>";
    }).join("");
    var sit = situacaoDe(o);
    var recusado = sit === "recusado";

    return '<article class="os-doc">' +
      '<header class="os-doc__head">' +
        '<div class="os-doc__logo"><img src="' + window.IvanPDF.LOGO + '" alt="" /></div>' +
        '<div class="os-doc__id"><span>Orçamento</span><strong class="mono">' + esc(o.codigo) + "</strong></div>" +
        '<div class="os-doc__status"><span class="status orc-status--' + sit + '">' + esc(rotuloSituacao(sit)) + "</span>" +
          "<small>Emitido em " + esc(App.fmtDateTime(App.nowLocalISO())) + "</small></div>" +
      "</header>" +
      '<div class="os-doc__band">' + esc(OFICINA) + " · Marechal Cândido Rondon - PR · (45) 99846-5881</div>" +

      '<div class="os-doc__body">' +
        '<div class="os-doc__cols">' +
          '<section class="os-doc__box"><h3>Cliente</h3>' +
            docField("Nome", o.cliente) + docField("WhatsApp", o.whatsapp) + "</section>" +
          '<section class="os-doc__box"><h3>Veículo</h3>' +
            '<div class="os-doc__row">' + docField("Marca e modelo", o.veiculo) + docField("Ano", o.ano) + "</div>" +
            '<div class="os-doc__row">' + docField("Placa", o.placa, "is-mono") + docField("Ordem de serviço", o.os || "") + "</div></section>" +
        "</div>" +

        '<section class="os-doc__box"><h3>Orçamento</h3>' +
          '<div class="os-doc__row os-doc__row--4">' +
            docField("Serviço principal", o.servico) + docField("Data do orçamento", App.fmtDateTime(o.criadoEm || App.nowLocalISO())) +
            docField("Válido até", App.fmtDate(o.validade)) + docField("Técnico responsável", TECNICO_PADRAO) +
          "</div></section>" +

        '<section class="os-doc__box"><h3>Peças e mão de obra</h3>' +
          '<table class="os-doc__items"><thead><tr><th>Tipo</th><th>Descrição</th><th class="num">Qtd.</th><th class="num">Valor unit.</th><th class="num">Subtotal</th></tr></thead>' +
          "<tbody>" + linhas + "</tbody></table></section>" +

        '<div class="os-doc__cols os-doc__cols--total">' +
          '<section class="os-doc__box"><h3>Observações e condições</h3><p>' + (o.obs ? esc(o.obs) + "<br /><br />" : "") +
            "Valores válidos até " + esc(App.fmtDate(o.validade) || "—") + ". Se forem identificados outros defeitos durante o serviço, " +
            "um novo orçamento é enviado para aprovação antes de qualquer execução.</p></section>" +
          '<section class="os-doc__total">' +
            '<dl class="os-doc__subtotals"><div><dt>Peças</dt><dd class="mono">' + esc(brl.format(pecas)) + "</dd></div>" +
            '<div><dt>Mão de obra</dt><dd class="mono">' + esc(brl.format(servicos)) + "</dd></div></dl>" +
            '<span>Total do orçamento</span><strong class="mono">' + esc(brl.format(pecas + servicos)) + "</strong>" +
            "<small>" + (recusado
              ? "Orçamento recusado pelo cliente" + (o.recusadoEm ? " em " + esc(App.fmtDate(o.recusadoEm.slice(0, 10))) : "") + "."
              : "Para aprovar, responda APROVADO pelo WhatsApp ou assine abaixo.") + "</small></section>" +
        "</div>" +

        // Orçamento recusado não precisa de assinatura
        (recusado ? "" :
        '<div class="os-doc__signs">' +
          "<div><span></span>Aprovação do cliente (assinatura e data)</div>" +
          "<div><span></span>" + esc(TECNICO_PADRAO) + " · Responsável técnico</div>" +
        "</div>") +
      "</div>" +

      '<footer class="os-doc__foot"><span>' + esc(OFICINA) + "</span><span>" + esc(o.codigo) + " · Página 1 de 1</span></footer>" +
    "</article>";
  }

  document.getElementById("orcPdfDownload").addEventListener("click", function () {
    if (!validate()) return;
    var o = currentOrc();
    window.IvanPDF.download(this, buildDoc(o), pdfFileName(o), "PDF do " + o.codigo);
  });

  document.getElementById("orcPdfSend").addEventListener("click", function () {
    if (!validate()) return;
    var o = currentOrc();
    window.IvanPDF.send(this, buildDoc(o), pdfFileName(o), foneWhats(o.whatsapp), msgOrcamento(o, true), o.codigo);
  });

  /* ---------- Mensagens de WhatsApp ---------- */
  function foneWhats(fone) { return "55" + String(fone || "").replace(/\D/g, ""); }
  function primeiroNome(nome) { return String(nome || "").split(" ")[0]; }
  var DIVISOR = "━━━━━━━━━━━━━━━━";
  var ASSINATURA = "*Equipe Ivan Eletromecânica* 🔧⚡";

  function linhaItem(it) {
    return "• " + (Number(it.qtd) > 1 ? it.qtd + "x " : "") + it.descricao + " — " + brl.format((Number(it.qtd) || 0) * (Number(it.valor) || 0));
  }

  function msgOrcamento(o, comPdf) {
    var pecas = o.itens.filter(function (i) { return i.tipo === "peca"; });
    var servicos = o.itens.filter(function (i) { return i.tipo !== "peca"; });
    var l = ["👋 Olá, *" + primeiroNome(o.cliente) + "*! Tudo bem? 😊",
      "Aqui é da *" + OFICINA + "* 🚗", "",
      comPdf ? "🧾 Segue em anexo o *orçamento* do seu veículo para aprovação 📎" : "🧾 Segue o *orçamento* do seu veículo para aprovação:", "",
      DIVISOR,
      "📋 *Orçamento:* " + o.codigo,
      "🚗 *Veículo:* " + veiculoCompleto(o) + " (" + o.placa + ")"];
    if (pecas.length) l.push("", "🔩 *Peças*");
    pecas.forEach(function (it) { l.push(linhaItem(it)); });
    if (servicos.length) l.push("", "🛠️ *Mão de obra*");
    servicos.forEach(function (it) { l.push(linhaItem(it)); });
    l.push("", "💰 *Total:* " + brl.format(OS.totalOrc(o)));
    if (o.validade) l.push("📅 *Válido até:* " + App.fmtDate(o.validade));
    l.push(DIVISOR, "",
      "✅ Para aprovar, é só responder *APROVADO* por aqui.",
      "❓ Ficou com alguma dúvida? Explicamos cada item, sem compromisso. 😉", "",
      ASSINATURA);
    return l.join("\n");
  }

  function msgAprovado(o) {
    return ["👋 Olá, *" + primeiroNome(o.cliente) + "*! 😊", "",
      "✅ *Orçamento aprovado!* Muito obrigado pela confiança 🙌", "",
      "📋 *Orçamento:* " + o.codigo,
      "🚗 *Veículo:* " + veiculoCompleto(o) + " (" + o.placa + ")",
      "💰 *Total:* " + brl.format(OS.totalOrc(o)), "",
      "🔧 Já vamos programar o serviço e te avisamos por aqui a cada etapa do conserto. 📲", "",
      ASSINATURA].join("\n");
  }

  /* ---------- Início ---------- */
  render();

  // orcamentos.html?abrir=ORC-0198  |  orcamentos.html?nova=OS-2026-0411 (orçamento pedido pela OS)
  var abrir = App.param("abrir"), nova = App.param("nova"), cliParam = App.param("cliente"), veiParam = App.param("veiculo");
  if (abrir || nova || cliParam || veiParam) history.replaceState(null, "", "orcamentos.html");
  if (somenteLeitura) cliParam = veiParam = null;
  // Orçamento para um veículo do cadastro: orcamentos.html?veiculo=VEI-0418
  if (veiParam) {
    var vei = OS.find(OS.loadVei(), "id", veiParam);
    var donoVei = vei && vei.clienteId ? OS.find(OS.loadCli(), "id", vei.clienteId) : null;
    if (vei) {
      openNew(null);
      f.veiculo.value = vei.veiculo || ""; f.placa.value = vei.placa; f.ano.value = vei.ano || "";
      if (donoVei) { f.cliente.value = donoVei.nome; f.whatsapp.value = donoVei.whatsapp || ""; }
      metaEl.textContent = "Veículo " + vei.placa + (donoVei && donoVei.inadimplente ? " · proprietário inadimplente: somente orçamento, a OS fica bloqueada" : "");
      metaEl.hidden = false;
      itemsEl.querySelector("input").focus();
    }
  }
  if (cliParam) {
    var cli = OS.find(OS.loadCli(), "id", cliParam);
    if (cli) {
      openNew(null);
      f.cliente.value = cli.nome;
      f.whatsapp.value = cli.whatsapp || "";
      var veics = OS.veiculosDoCliente(cli);
      if (veics.length === 1) { f.veiculo.value = veics[0].veiculo; f.placa.value = veics[0].placa; f.ano.value = veics[0].ano || ""; }
      metaEl.textContent = "Cliente " + cli.id + (cli.inadimplente ? " · inadimplente: somente orçamento, a OS fica bloqueada" : "");
      metaEl.hidden = false;
      (veics.length === 1 ? itemsEl.querySelector("input") : f.veiculo).focus();
    }
  }
  if (abrir) openOrc(findOrc(abrir));
  if (nova) {
    var os = OS.find(OS.load(), "os", nova);
    var existente = os && OS.find(orcamentos, "os", os.os);
    if (existente) openOrc(existente);
    else if (os) openNew(os);
  }
})();
