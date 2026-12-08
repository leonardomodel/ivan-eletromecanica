(function () {
  "use strict";

  var OS = window.IvanOS;
  var App = window.IvanApp;
  var brl = App.brl, esc = App.esc, toast = App.toast;

  var pecas = OS.loadPecas();
  var movs = OS.loadMov();
  function recarregar() { pecas = OS.loadPecas(); movs = OS.loadMov(); }
  function findPeca(id) { return OS.find(pecas, "id", id); }

  var ACENTOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
  function simples(t) { return String(t || "").normalize("NFD").replace(ACENTOS, "").toLowerCase(); }
  function parseValor(v) { return v ? Number(String(v).replace(/\./g, "").replace(",", ".")) || 0 : 0; }
  function fmtValor(n) { return n ? Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""; }
  function un(n) { return n + " un"; }
  var reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

  function infoPeca(p) {
    var qtd = OS.saldo(p.id, movs);
    return { qtd: qtd, custo: OS.custoMedio(p.id, movs), sit: OS.situacaoEstoque(qtd, p.min) };
  }
  function selo(sit) {
    return '<span class="est-status est-status--' + sit + '">' + esc(OS.SITUACAO_ESTOQUE[sit]) + "</span>";
  }

  /* =========================================================
     Indicadores
     Protótipo: base da oficina antes do sistema + peças salvas aqui. TODO: trocar pelos totais da API.
     ========================================================= */
  var BASE = { itens: 177, alerta: 2, valor: 37734 };

  function renderKpis() {
    var alerta = 0, valor = 0;
    pecas.forEach(function (p) {
      var i = infoPeca(p);
      if (i.sit !== "normal") alerta++;
      valor += Math.max(0, i.qtd) * i.custo;
    });
    document.getElementById("kpiItens").textContent = BASE.itens + pecas.length;
    document.getElementById("kpiAlerta").textContent = BASE.alerta + alerta;
    document.getElementById("kpiValor").textContent = reais.format(BASE.valor + valor);
  }

  /* =========================================================
     Tabela
     ========================================================= */
  var body = document.getElementById("estBody");
  var empty = document.getElementById("estEmpty");
  var search = document.getElementById("search");
  var kpiAlertaBtn = document.getElementById("kpiAlertaBtn");
  var ICON_ALERTA = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>';

  // Filtro por situação. "Abaixo do mínimo" junta estoque baixo, crítico e sem estoque (mesmo filtro do indicador de alerta)
  var filtro = App.filtroSituacao(document.getElementById("sitFiltro"),
    [{ valor: "", rotulo: "Todas" }, { valor: "alerta", rotulo: "Abaixo do mínimo", icone: ICON_ALERTA }].concat(
      ["normal", "baixo", "critico", "zero"].map(function (k) {
        return { valor: k, rotulo: OS.SITUACAO_ESTOQUE[k], cor: "est-status--" + k };
      })),
    function () { marcarKpi(); render(); });
  function passa(sitPeca, sit) {
    return !sit || (sit === "alerta" ? sitPeca !== "normal" : sitPeca === sit);
  }
  function marcarKpi() { kpiAlertaBtn.setAttribute("aria-pressed", String(filtro.valor() === "alerta")); }

  function render(highlight) {
    var termos = simples(search.value).trim().split(/\s+/).filter(Boolean), sit = filtro.valor();
    var achadas = pecas.map(function (p) { return { p: p, i: infoPeca(p) }; }).filter(function (x) {
      var alvo = simples(x.p.codigo + " " + x.p.descricao + " " + x.p.categoria + " " + (x.p.local || ""));
      return termos.every(function (t) { return alvo.indexOf(t) !== -1; });
    });
    var contagens = { "": achadas.length, alerta: 0 };
    achadas.forEach(function (x) {
      contagens[x.i.sit] = (contagens[x.i.sit] || 0) + 1;
      if (x.i.sit !== "normal") contagens.alerta++;
    });
    filtro.contar(contagens);
    var linhas = achadas.filter(function (x) { return passa(x.i.sit, sit); });

    body.innerHTML = linhas.map(function (x) {
      var p = x.p, i = x.i;
      return '<tr class="is-clickable' + (p.id === highlight ? " is-new" : "") + '" data-peca="' + esc(p.id) + '" tabindex="0" aria-label="Abrir ' + esc(p.codigo) + " " + esc(p.descricao) + '">' +
        '<td data-col="codigo" class="mono est-codigo">' + esc(p.codigo) + "</td>" +
        '<td data-col="descricao">' + esc(p.descricao) + "</td>" +
        '<td data-col="categoria" class="muted">' + esc(p.categoria) + "</td>" +
        '<td data-col="qtd" class="mono"><span class="est-qtdmin' + (i.sit !== "normal" ? " is-low" : "") + '">' + esc(Math.max(0, i.qtd)) + "</span> / " + esc(p.min) + " un</td>" +
        '<td data-col="situacao">' + selo(i.sit) + "</td>" +
        '<td data-col="preco" class="num mono">' + esc(brl.format(Number(p.preco) || 0)) + "</td>" +
        '<td data-col="abrir"><span class="row-open" aria-hidden="true" title="Abrir peça"><span class="row-open__txt">Abrir</span>' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span></td>' +
        "</tr>";
    }).join("");

    empty.hidden = linhas.length > 0;
    empty.textContent = termos.length ? "Nenhuma peça encontrada para essa busca." :
      sit === "alerta" ? "Nenhuma peça abaixo do estoque mínimo. 👍" :
      sit ? "Nenhuma peça com situação “" + filtro.rotulo(sit) + "”." : "Nenhuma peça cadastrada.";
    renderKpis();
  }

  function setFiltro(sit) {
    filtro.definir(sit);
    marcarKpi();
    render();
  }
  kpiAlertaBtn.addEventListener("click", function () { setFiltro(filtro.valor() === "alerta" ? "" : "alerta"); });
  search.addEventListener("input", function () { render(); });
  body.addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-peca]");
    if (tr) openPeca(findPeca(tr.dataset.peca));
  });
  body.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr[data-peca]")) {
      e.preventDefault();
      openPeca(findPeca(e.target.dataset.peca));
    }
  });

  /* =========================================================
     Popup da peça (cadastrar / abrir)
     ========================================================= */
  var modal = document.getElementById("pecaModal");
  var form = document.getElementById("pecaForm");
  var f = form.elements;
  var codeEl = document.getElementById("pecaModalCode");
  var titleEl = document.getElementById("pecaModalTitle");
  var metaEl = document.getElementById("pecaModalMeta");
  var resumo = document.getElementById("estResumo");
  var movGroup = document.getElementById("movGroup");
  var movList = document.getElementById("movList");
  var qtdHint = document.getElementById("pQtdHint");
  var feedback = document.getElementById("pecaFeedback");
  var submitText = document.getElementById("pecaSubmitText");
  var editing = null;
  var codigoSugerido = "";

  OS.CATEGORIAS.forEach(function (c) { f.categoria.add(new Option(c, c)); });

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }
  function camposNovo(mostrar) {
    form.querySelectorAll("[data-so-novo]").forEach(function (el) { el.hidden = !mostrar; });
    qtdHint.hidden = mostrar;
  }

  function openNew(descricao) {
    editing = null;
    resetForm();
    codigoSugerido = "";
    codeEl.textContent = "Nova peça";
    titleEl.textContent = "Cadastrar peça";
    metaEl.hidden = true;
    resumo.hidden = true;
    movGroup.hidden = true;
    camposNovo(true);
    f.descricao.value = descricao || "";
    submitText.textContent = "Cadastrar peça";
    modal.showModal();
    (descricao ? f.categoria : f.codigo).focus();
  }

  function openPeca(p) {
    if (!p) return;
    editing = p;
    resetForm();
    recarregar();
    codigoSugerido = "";
    codeEl.textContent = p.codigo;
    titleEl.textContent = p.descricao;
    var lista = OS.movsDaPeca(p.id, movs);
    var ultima = lista[lista.length - 1];
    metaEl.textContent = p.categoria + (p.local ? " · " + p.local : "") +
      (ultima ? " · Última movimentação em " + App.fmtDateTime(ultima.em) : "");
    metaEl.hidden = false;
    f.codigo.value = p.codigo;
    f.descricao.value = p.descricao;
    setCategoria(p.categoria);
    f.local.value = p.local || "";
    f.min.value = p.min;
    f.preco.value = fmtValor(p.preco);
    camposNovo(false);
    renderResumo();
    submitText.textContent = "Salvar alterações";
    modal.showModal();
  }
  function setCategoria(c) {
    if (c && !Array.prototype.some.call(f.categoria.options, function (op) { return op.value === c; })) f.categoria.add(new Option(c, c));
    f.categoria.value = c || "";
  }

  // Quantidade, situação, custo médio e histórico de movimentações
  function renderResumo() {
    var p = editing, i = infoPeca(p);
    resumo.hidden = false;
    document.getElementById("resQtd").textContent = un(Math.max(0, i.qtd));
    var sitEl = document.getElementById("resSit");
    sitEl.className = "est-status est-status--" + i.sit;
    sitEl.textContent = OS.SITUACAO_ESTOQUE[i.sit];
    document.getElementById("resMin").textContent = un(p.min);
    document.getElementById("resCusto").textContent = brl.format(i.custo);
    document.getElementById("resValor").textContent = brl.format(Math.max(0, i.qtd) * i.custo);
    resumo.classList.toggle("is-low", i.sit !== "normal");

    var lista = OS.movsDaPeca(p.id, movs), saldoAte = 0;
    var linhas = lista.map(function (m) {
      saldoAte += (m.tipo === "entrada" ? 1 : -1) * (Number(m.qtd) || 0);
      return { m: m, saldo: saldoAte };
    }).reverse();
    movGroup.hidden = false;
    movList.innerHTML = linhas.length ? linhas.map(function (x) {
      var m = x.m, entrada = m.tipo === "entrada";
      var motivo = (OS.MOTIVOS[m.tipo] || {})[m.motivo] || m.motivo || "";
      var ref = m.os ? ' <a class="mono est-movs__os" href="painel.html?abrir=' + encodeURIComponent(m.os) + '">' + esc(m.os) + "</a>" : "";
      return '<li class="est-movs__item">' +
        '<span class="mono est-movs__data">' + esc(App.fmtDateTime(m.em)) + "</span>" +
        '<span class="est-mov est-mov--' + m.tipo + '">' + (entrada ? "Entrada" : "Saída") + "</span>" +
        '<span class="mono est-movs__qtd est-movs__qtd--' + m.tipo + '">' + (entrada ? "+" : "−") + esc(m.qtd) + " un</span>" +
        '<span class="est-movs__desc">' + esc(motivo) + ref +
          (m.obs ? '<small>' + esc(m.obs) + "</small>" : "") +
          (entrada && m.custo && m.motivo !== "retorno" ? "<small>Custo " + esc(brl.format(m.custo)) + " / un</small>" : "") + "</span>" +
        '<span class="mono est-movs__saldo">Saldo ' + esc(x.saldo) + "</span>" +
        "</li>";
    }).join("") : '<li class="est-movs__empty">Nenhuma movimentação ainda. Registre a primeira entrada desta peça.</li>';
  }

  document.getElementById("newPecaBtn").addEventListener("click", function () { openNew(""); });
  [modal, document.getElementById("movModal")].forEach(function (m) {
    m.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", function () { m.close(); }); });
    m.addEventListener("click", function (e) { if (e.target === m) m.close(); });
  });
  resumo.addEventListener("click", function (e) {
    var b = e.target.closest("[data-mov]");
    if (b) openMov(b.dataset.mov, editing);
  });

  /* ---------- Código sugerido pela categoria (PC-CP-01, PC-FR-25...) ---------- */
  var PREFIXO = { "Carga e partida": "CP", "Injeção eletrônica": "INJ", "Freios": "FR", "Motor e transmissão": "MOT", "Suspensão": "SUS",
    "Arrefecimento": "ARR", "Elétrica e iluminação": "ELE", "Filtros e lubrificantes": "FIL", "Outros": "OUT" };
  function sugerirCodigo(cat) {
    var pre = "PC-" + (PREFIXO[cat] || "OUT") + "-";
    var max = pecas.reduce(function (m, p) {
      return p.codigo.indexOf(pre) === 0 ? Math.max(m, parseInt(p.codigo.slice(pre.length), 10) || 0) : m;
    }, 0);
    return pre + String(max + 1).padStart(2, "0");
  }
  f.categoria.addEventListener("change", function () {
    if (editing) return;
    if (!f.codigo.value || f.codigo.value === codigoSugerido) {
      codigoSugerido = f.categoria.value ? sugerirCodigo(f.categoria.value) : "";
      f.codigo.value = codigoSugerido;
      f.codigo.classList.remove("is-invalid");
    }
  });

  /* ---------- Máscaras ---------- */
  function mascaraInteiro(el, max) {
    el.addEventListener("input", function () { this.value = this.value.replace(/\D/g, "").slice(0, max || 5); });
  }
  function mascaraValor(el) {
    el.addEventListener("input", function () {
      var d = this.value.replace(/\D/g, "").slice(0, 9);
      this.value = d ? (Number(d) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
    });
  }
  f.codigo.addEventListener("input", function () { this.value = this.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""); });
  mascaraInteiro(f.min, 4); mascaraInteiro(f.qtd, 5);
  mascaraValor(f.preco); mascaraValor(f.custo);
  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) e.target.classList.remove("is-invalid");
  });

  /* ---------- Salvar peça ---------- */
  function validate() {
    var invalid = [];
    if (!f.codigo.value.trim()) invalid.push(f.codigo);
    if (!f.descricao.value.trim()) invalid.push(f.descricao);
    if (!f.categoria.value) invalid.push(f.categoria);
    if (f.min.value === "") invalid.push(f.min);
    if (!(parseValor(f.preco.value) > 0)) invalid.push(f.preco);
    var qtd = Number(f.qtd.value) || 0;
    if (!editing && qtd > 0 && !(parseValor(f.custo.value) > 0)) invalid.push(f.custo);
    [f.codigo, f.descricao, f.categoria, f.min, f.preco, f.custo].forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });

    var outra = OS.pecaPorCodigo(f.codigo.value, pecas.filter(function (p) { return p !== editing; }));
    if (invalid.length || outra) {
      feedback.textContent = outra && !invalid.length
        ? "O código " + outra.codigo + " já está em uso (" + outra.descricao + ")."
        : invalid.indexOf(f.custo) !== -1 && invalid.length === 1
          ? "Informe o custo unitário da quantidade inicial (usado no valor do estoque)."
          : "Confira os campos destacados: código, descrição, categoria, estoque mínimo e preço de venda.";
      if (outra && !invalid.length) f.codigo.classList.add("is-invalid");
      (invalid[0] || f.codigo).focus();
      return false;
    }
    feedback.textContent = "";
    return true;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) return;
    recarregar();
    var agora = App.nowLocalISO();
    var dados = {
      codigo: f.codigo.value.trim(), descricao: f.descricao.value.trim(), categoria: f.categoria.value,
      local: f.local.value.trim(), min: Number(f.min.value) || 0, preco: parseValor(f.preco.value)
    };
    var p, criada = !editing;
    if (criada) {
      p = dados;
      p.id = OS.nextPecaId(pecas);
      p.criadoEm = agora;
      pecas.unshift(p);
      OS.savePecas(pecas);
      var qtd = Number(f.qtd.value) || 0;
      if (qtd > 0) OS.registrarMov({ pecaId: p.id, tipo: "entrada", qtd: qtd, custo: parseValor(f.custo.value), motivo: "compra", em: agora, obs: "Estoque inicial" });
    } else {
      p = findPeca(editing.id) || editing;
      Object.keys(dados).forEach(function (k) { p[k] = dados[k]; });
      p.atualizadoEm = agora;
      OS.savePecas(pecas);
    }
    recarregar();
    search.value = "";
    if (!passa(infoPeca(p).sit, filtro.valor())) setFiltro(""); // a peça salva precisa aparecer na lista
    render(p.id);
    modal.close();
    toast(criada ? p.codigo + " cadastrada" + (Number(f.qtd.value) > 0 ? " com " + un(Number(f.qtd.value)) + " em estoque." : ". Registre a entrada quando a peça chegar.") : p.codigo + " atualizada.", 5000);
  });

  /* =========================================================
     Entrada / Saída
     ========================================================= */
  var movModal = document.getElementById("movModal");
  var movForm = document.getElementById("movForm");
  var m = movForm.elements;
  var movPeca = null;
  var pecaInfo = document.getElementById("mPecaInfo");
  var preview = document.getElementById("movPreview");
  var movFeedback = document.getElementById("movFeedback");
  var custoField = document.getElementById("mCustoField");

  function tipoMov() { return m.tipo.value; }

  function openMov(tipo, peca) {
    movForm.reset();
    movFeedback.textContent = "";
    movForm.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
    recarregar();
    m.tipo.value = tipo || "entrada";
    movPeca = peca ? findPeca(peca.id) : null;
    m.peca.value = movPeca ? movPeca.descricao : "";
    atualizarTipo();
    movModal.showModal();
    (movPeca ? m.qtd : m.peca).focus();
  }

  function atualizarTipo() {
    var tipo = tipoMov();
    var motivos = OS.MOTIVOS[tipo];
    m.motivo.innerHTML = Object.keys(motivos).filter(function (k) { return k !== "os" && k !== "retorno"; }).map(function (k) {
      return '<option value="' + k + '">' + esc(motivos[k]) + "</option>";
    }).join("");
    custoField.hidden = tipo !== "entrada";
    document.getElementById("movSubmitText").textContent = tipo === "entrada" ? "Registrar entrada" : "Registrar saída";
    if (tipo === "entrada" && movPeca && !m.custo.value) m.custo.value = fmtValor(OS.custoMedio(movPeca.id, movs));
    atualizarPreview();
  }
  movForm.addEventListener("change", function (e) { if (e.target.name === "tipo") atualizarTipo(); });

  function atualizarPreview() {
    if (!movPeca) {
      pecaInfo.textContent = m.peca.value.trim() ? "Escolha a peça na lista." : "Comece a digitar e escolha a peça na lista.";
      preview.hidden = true;
      return;
    }
    var i = infoPeca(movPeca);
    pecaInfo.innerHTML = '<span class="mono">' + esc(movPeca.codigo) + "</span> · Em estoque: <strong>" + esc(un(Math.max(0, i.qtd))) +
      "</strong> · mínimo " + esc(un(movPeca.min)) + " · " + selo(i.sit);
    var q = Number(m.qtd.value) || 0;
    preview.hidden = !q;
    if (!q) return;
    var entrada = tipoMov() === "entrada";
    var depois = i.qtd + (entrada ? q : -q);
    var falta = !entrada && depois < 0;
    preview.className = "est-preview" + (falta ? " is-error" : "");
    preview.innerHTML = falta
      ? "Estoque insuficiente: há só <strong>" + esc(un(Math.max(0, i.qtd))) + "</strong> de " + esc(movPeca.descricao) + "."
      : "Estoque de <strong>" + esc(movPeca.codigo) + "</strong>: " + esc(un(Math.max(0, i.qtd))) + " → <strong>" + esc(un(depois)) + "</strong> " +
        selo(OS.situacaoEstoque(depois, movPeca.min));
  }

  window.IvanPecaPicker.attach({
    input: m.peca,
    wrap: document.getElementById("mPecaBox"),
    permitirSemEstoque: true,
    selecionado: function () { return movPeca ? movPeca.id : null; },
    onPick: function (p) {
      movPeca = findPeca(p.id) || p;
      m.peca.value = p.descricao;
      m.peca.classList.remove("is-invalid");
      if (tipoMov() === "entrada") m.custo.value = fmtValor(OS.custoMedio(p.id, movs));
      atualizarPreview();
      m.qtd.focus();
    }
  });
  m.peca.addEventListener("input", function () {
    if (movPeca && m.peca.value !== movPeca.descricao) movPeca = null;
    atualizarPreview();
  });
  mascaraInteiro(m.qtd, 5);
  mascaraValor(m.custo);
  m.qtd.addEventListener("input", function () { m.qtd.classList.remove("is-invalid"); atualizarPreview(); });

  movForm.addEventListener("submit", function (e) {
    e.preventDefault();
    recarregar();
    if (movPeca) movPeca = findPeca(movPeca.id);
    var q = Number(m.qtd.value) || 0, entrada = tipoMov() === "entrada";
    var invalid = [];
    if (!movPeca) invalid.push(m.peca);
    if (!(q > 0)) invalid.push(m.qtd);
    if (entrada && !(parseValor(m.custo.value) > 0)) invalid.push(m.custo);
    [m.peca, m.qtd, m.custo].forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });
    if (invalid.length) {
      movFeedback.textContent = !movPeca ? "Escolha a peça na lista (busque pelo código ou nome)."
        : !(q > 0) ? "Informe a quantidade." : "Informe o custo unitário da compra (usado no custo médio).";
      invalid[0].focus();
      return;
    }
    var tem = OS.saldo(movPeca.id, movs);
    if (!entrada && q > tem) {
      movFeedback.textContent = "Estoque insuficiente: há só " + un(Math.max(0, tem)) + " de " + movPeca.descricao + ". Não é possível dar saída de " + un(q) + ".";
      m.qtd.classList.add("is-invalid");
      m.qtd.focus();
      return;
    }
    OS.registrarMov({ pecaId: movPeca.id, tipo: tipoMov(), qtd: q, custo: entrada ? parseValor(m.custo.value) : 0,
      motivo: m.motivo.value, em: App.nowLocalISO(), obs: m.obs.value.trim() });
    recarregar();
    var p = movPeca, i = infoPeca(p);
    movModal.close();
    render(p.id);
    if (modal.open && editing && editing.id === p.id) renderResumo();
    toast((entrada ? "Entrada" : "Saída") + " registrada: " + p.codigo + " agora tem " + un(Math.max(0, i.qtd)) + " em estoque.", 5000);
  });

  document.getElementById("movBtn").addEventListener("click", function () { openMov("entrada", null); });

  /* ---------- Início ---------- */
  render();

  // estoque.html?abrir=PEC-0012 | ?entrada=PEC-0006 (registrar chegada da peça) | ?nova=descrição | ?alerta=1
  var abrir = App.param("abrir"), entradaDe = App.param("entrada"), nova = App.param("nova"), alerta = App.param("alerta");
  if (abrir || entradaDe || nova !== null || alerta) history.replaceState(null, "", "estoque.html");
  if (alerta) setFiltro("alerta");
  if (abrir) openPeca(findPeca(abrir));
  else if (entradaDe) openMov("entrada", findPeca(entradaDe));
  else if (nova !== null) openNew(nova);
})();
