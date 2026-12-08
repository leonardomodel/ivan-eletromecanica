(function () {
  "use strict";

  var OS = window.IvanOS;
  var App = window.IvanApp;
  var brl = App.brl, esc = App.esc, toast = App.toast;

  var OFICINA = "Eletromecânica Automotiva Ivan";
  var veiculos = OS.loadVei();
  var clientes = OS.loadCli();
  var ordens = OS.load();
  var orcamentos = OS.loadOrc();
  function saveVeiculos() { OS.saveVei(veiculos); }
  function findVei(id) { return OS.find(veiculos, "id", id); }
  function donoDe(v) { return v && v.clienteId ? OS.find(clientes, "id", v.clienteId) : null; }

  function norm(s) { return String(s || "").normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function kmTexto(n) { return n ? OS.fmtKm(n) + " km" : ""; }
  function primeiroNome(nome) { return String(nome || "").split(" ")[0]; }
  function foneWhats(fone) { return "55" + OS.soDigitos(fone); }

  /* =========================================================
     Indicadores
     Protótipo: base da oficina antes do sistema + dados salvos aqui. TODO: trocar pelos totais da API.
     ========================================================= */
  var BASE = { total: 407, patio: 7, revisoes: 6 };

  function renderKpis() {
    var abertas = ordens.filter(function (o) { return o.status !== "entregue"; }).length;
    document.getElementById("kpiTotal").textContent = BASE.total + veiculos.length;
    document.getElementById("kpiPatio").textContent = BASE.patio + abertas;
    document.getElementById("kpiRevisoes").textContent = BASE.revisoes +
      veiculos.filter(function (v) { return OS.revisaoProxima(v, ordens); }).length;
  }

  /* =========================================================
     Tabela
     ========================================================= */
  var body = document.getElementById("veiBody");
  var empty = document.getElementById("veiEmpty");
  var search = document.getElementById("search");

  function render(highlight) {
    var q = norm(search.value);
    var linhas = veiculos.map(function (v) {
      return { v: v, dono: donoDe(v), ultima: OS.ordensDoVeiculo(v, ordens)[0] || null };
    }).filter(function (x) {
      return !q || [x.v.placa, x.v.veiculo, x.v.motor, x.dono && x.dono.nome].some(function (t) { return norm(t).indexOf(q) !== -1; });
    }).sort(function (a, b) {
      // Última OS mais recente (número da OS) primeiro
      var da = a.ultima ? a.ultima.os : "", db = b.ultima ? b.ultima.os : "";
      return String(db).localeCompare(String(da)) || String(a.v.placa).localeCompare(String(b.v.placa));
    });

    body.innerHTML = linhas.map(function (x) {
      var v = x.v, ult = x.ultima;
      var anoMotor = [v.ano, v.motor].filter(Boolean).join(" · ");
      return '<tr class="is-clickable' + (v.id === highlight ? " is-new" : "") + '" data-vei="' + esc(v.id) + '" tabindex="0" aria-label="Abrir ' + esc(v.placa) + " " + esc(v.veiculo) + '">' +
        '<td data-col="placa" class="mono vei-placa">' + esc(v.placa) + "</td>" +
        '<td data-col="modelo"><span class="vei-modelo">' + esc(v.veiculo || "—") + "</span>" +
          (OS.revisaoProxima(v, ordens) ? '<span class="vei-badge">Revisão próxima</span>' : "") + "</td>" +
        '<td data-col="anomotor" class="muted">' + (anoMotor ? esc(anoMotor) : "—") + "</td>" +
        '<td data-col="dono">' + (x.dono ? esc(x.dono.nome) : '<span class="muted">Sem proprietário</span>') + "</td>" +
        '<td data-col="km" class="num mono">' + (esc(kmTexto(OS.kmAtual(v, ordens))) || '<span class="muted">—</span>') + "</td>" +
        '<td data-col="ultima" class="num">' + (ult
          ? '<a class="mono cli-ultima" href="painel.html?abrir=' + encodeURIComponent(ult.os) + '" title="Abrir ' + esc(ult.os) + '">' + esc(ult.os) + "</a>"
          : '<span class="muted">—</span>') + "</td>" +
        '<td data-col="abrir"><span class="row-open" aria-hidden="true" title="Abrir veículo"><span class="row-open__txt">Abrir</span>' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span></td>' +
        "</tr>";
    }).join("");

    empty.hidden = linhas.length > 0;
    renderKpis();
  }

  search.addEventListener("input", function () { render(); });
  body.addEventListener("click", function (e) {
    if (e.target.closest("a")) return; // link da última OS
    var tr = e.target.closest("tr[data-vei]");
    if (tr) openVei(findVei(tr.dataset.vei));
  });
  body.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr[data-vei]")) {
      e.preventDefault();
      openVei(findVei(e.target.dataset.vei));
    }
  });

  /* =========================================================
     Popup do veículo
     ========================================================= */
  var modal = document.getElementById("veiModal");
  var form = document.getElementById("veiForm");
  var f = form.elements;
  var codeEl = document.getElementById("veiModalCode");
  var titleEl = document.getElementById("veiModalTitle");
  var metaEl = document.getElementById("veiModalMeta");
  var alertEl = document.getElementById("veiAlert");
  var alertText = document.getElementById("veiAlertText");
  var donoInfo = document.getElementById("vDonoInfo");
  var kmHint = document.getElementById("vKmHint");
  var revisaoBox = document.getElementById("veiRevisao");
  var revisaoText = document.getElementById("veiRevisaoText");
  var histGroup = document.getElementById("veiHistGroup");
  var histList = document.getElementById("veiHist");
  var tools = document.getElementById("veiTools");
  var btnNovaOs = document.getElementById("veiNovaOs");
  var feedback = document.getElementById("veiFeedback");
  var submitText = document.getElementById("veiSubmitText");

  var editing = null; // veículo aberto (null = novo)

  var ICON_LOCK = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var ICON_OS = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M12 10v6M9 13h6"/></svg>';
  var TIPO_ITEM = { peca: "Peça", servico: "Mão de obra" };

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }

  function openNew(dono) {
    editing = null;
    resetForm();
    clientes = OS.loadCli();
    fecharLista();
    codeEl.textContent = OS.nextVeiCode(veiculos);
    titleEl.textContent = "Cadastrar veículo";
    metaEl.hidden = true;
    donoSel = dono || null;
    f.dono.value = dono ? dono.nome : "";
    kmHint.hidden = true;
    histGroup.hidden = true;
    tools.hidden = true;
    submitText.textContent = "Cadastrar veículo";
    atualizarDono();
    atualizarRevisao();
    modal.showModal();
    f.placa.focus();
  }

  function openVei(v) {
    if (!v) return;
    editing = v;
    resetForm();
    clientes = OS.loadCli();
    ordens = OS.load();
    orcamentos = OS.loadOrc();
    fecharLista();
    var hist = OS.ordensDoVeiculo(v, ordens);
    codeEl.textContent = v.id;
    titleEl.textContent = (v.veiculo || "Veículo") + " · " + v.placa;
    metaEl.textContent = (hist.length === 1 ? "1 passagem pela oficina" : hist.length + " passagens pela oficina") +
      (hist.length ? " · última em " + App.fmtDate(hist[0].criadaEm) : "");
    metaEl.hidden = false;

    var dono = donoDe(v);
    f.placa.value = v.placa || "";
    f.veiculo.value = v.veiculo || "";
    f.ano.value = v.ano || "";
    f.motor.value = v.motor || "";
    var km = OS.kmAtual(v, ordens);
    f.km.value = km ? OS.fmtKm(km) : "";
    kmHint.hidden = !hist.length;
    kmHint.textContent = "Atualizado automaticamente pela quilometragem informada nas OS.";
    donoSel = dono || null;
    f.dono.value = dono ? dono.nome : "";
    f.revData.value = (v.revisao && v.revisao.data) || "";
    f.revKm.value = (v.revisao && v.revisao.km) || "";
    f.obs.value = v.obs || "";

    renderHistorico(hist);
    tools.hidden = false;
    submitText.textContent = "Salvar alterações";
    atualizarDono();
    atualizarRevisao();
    modal.showModal();
  }

  document.getElementById("newVeiBtn").addEventListener("click", function () { openNew(null); });
  modal.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", function () { modal.close(); }); });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });

  /* ---------- Proprietário ---------- */
  var donoSel = null; // cliente escolhido na lista
  function donoDigitado() {
    var nome = f.dono.value.trim();
    if (!nome) return null;
    if (donoSel && donoSel.nome === nome) return donoSel;
    return OS.clienteDe({ cliente: nome }, clientes); // nome digitado por inteiro também vale
  }

  function atualizarDono() {
    var c = donoDigitado();
    if (c) {
      donoInfo.innerHTML = esc(c.whatsapp || "Sem WhatsApp") + (c.cidade ? " · " + esc(c.cidade) : "") +
        ' · <a href="clientes.html?abrir=' + encodeURIComponent(c.id) + '">Ver cadastro do cliente ›</a>';
    } else if (f.dono.value.trim()) {
      donoInfo.innerHTML = 'Cliente não encontrado. <a href="clientes.html">Cadastre o cliente</a> antes de vincular o veículo.';
    } else {
      donoInfo.textContent = "Comece a digitar e escolha um cliente da lista.";
    }
    // Dono inadimplente: aviso e "Nova OS" bloqueada
    var bloqueado = !!(c && c.inadimplente);
    alertEl.hidden = !bloqueado;
    if (bloqueado) {
      alertText.innerHTML = "<span><strong>Proprietário inadimplente (" + esc(c.nome) + ").</strong> " +
        "Não é possível abrir nova ordem de serviço para este veículo, somente orçamento.</span>";
    }
    btnNovaOs.classList.toggle("is-locked", bloqueado);
    btnNovaOs.setAttribute("aria-disabled", String(bloqueado));
    btnNovaOs.title = bloqueado ? "Bloqueado: proprietário inadimplente" : "";
    btnNovaOs.querySelector(".icon").outerHTML = bloqueado ? ICON_LOCK : ICON_OS;
    return c;
  }
  /* ---------- Busca de cliente (lista com rolagem, filtra enquanto digita) ---------- */
  var combo = document.getElementById("donoCombo");
  var lista = document.getElementById("donoLista");
  var opcoes = [];   // clientes mostrados
  var ativo = -1;    // opção destacada pelo teclado
  var ACENTOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
  function simples(t) { return String(t || "").normalize("NFD").replace(ACENTOS, "").toLowerCase(); }

  // Destaca o trecho buscado no nome (sem perder os acentos do nome original)
  function destacar(nome, q) {
    if (!q) return esc(nome);
    var chars = Array.from(nome), base = chars.map(function (ch) { return simples(ch); });
    var i = base.join("").indexOf(q);
    if (i < 0) return esc(nome);
    var pos = 0, ini = -1, fim = -1;
    base.forEach(function (b, k) {
      if (ini < 0 && pos >= i) ini = k;
      pos += b.length;
      if (fim < 0 && pos >= i + q.length) fim = k + 1;
    });
    return esc(chars.slice(0, ini).join("")) + "<mark>" + esc(chars.slice(ini, fim).join("")) + "</mark>" + esc(chars.slice(fim).join(""));
  }
  function iniciais(nome) {
    return String(nome || "?").split(" ").filter(Boolean).slice(0, 2).map(function (p) { return p.charAt(0); }).join("").toUpperCase();
  }

  function filtrar(texto) {
    var q = simples(texto).trim(), dig = OS.soDigitos(texto);
    return clientes.filter(function (c) {
      if (!q) return true;
      if (simples(c.nome).indexOf(q) !== -1) return true;
      return dig.length >= 3 && [c.whatsapp, c.doc].some(function (v) { return OS.soDigitos(v).indexOf(dig) !== -1; });
    }).sort(function (a, b) {
      // quem começa com o texto buscado vem primeiro
      var pa = q && simples(a.nome).indexOf(q) === 0 ? 0 : 1, pb = q && simples(b.nome).indexOf(q) === 0 ? 0 : 1;
      return pa - pb || a.nome.localeCompare(b.nome);
    });
  }

  function abrirLista(mostrarTodos) {
    var texto = mostrarTodos ? "" : f.dono.value;
    var q = simples(texto).trim();
    opcoes = filtrar(texto);
    ativo = opcoes.length ? 0 : -1;
    if (donoSel) { var idx = opcoes.indexOf(donoSel); if (idx >= 0) ativo = idx; }
    lista.innerHTML = opcoes.length ? opcoes.map(function (c, i) {
      var sub = [c.whatsapp, c.cidade].filter(Boolean).join(" · ");
      return '<li class="combo__opt' + (i === ativo ? " is-active" : "") + '" id="donoOpt' + i + '" role="option" data-i="' + i + '"' +
        ' aria-selected="' + (donoSel === c) + '">' +
        '<span class="combo__avatar" aria-hidden="true">' + esc(iniciais(c.nome)) + "</span>" +
        '<span class="combo__text"><span class="combo__name">' + destacar(c.nome, q) + "</span>" +
          (sub ? '<span class="combo__sub">' + esc(sub) + "</span>" : "") + "</span>" +
        (c.inadimplente ? '<span class="cli-badge combo__badge">Inadimplente</span>' : "") +
        (donoSel === c ? '<svg class="icon combo__check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>' : "") +
        "</li>";
    }).join("") : '<li class="combo__empty">Nenhum cliente encontrado' + (texto.trim() ? " para “" + esc(texto.trim()) + "”" : "") + '.' +
      ' <a href="clientes.html">Cadastrar cliente</a></li>';
    lista.hidden = false;
    combo.classList.add("is-open");
    f.dono.setAttribute("aria-expanded", "true");
    marcarAtivo();
  }
  function fecharLista() {
    lista.hidden = true;
    combo.classList.remove("is-open");
    f.dono.setAttribute("aria-expanded", "false");
    f.dono.removeAttribute("aria-activedescendant");
  }
  function marcarAtivo() {
    lista.querySelectorAll(".combo__opt").forEach(function (li, i) { li.classList.toggle("is-active", i === ativo); });
    if (ativo >= 0) {
      var li = document.getElementById("donoOpt" + ativo);
      f.dono.setAttribute("aria-activedescendant", li.id);
      li.scrollIntoView({ block: "nearest" });
    }
  }
  function escolher(c) {
    donoSel = c;
    f.dono.value = c.nome;
    f.dono.classList.remove("is-invalid");
    fecharLista();
    atualizarDono();
    atualizarRevisao();
  }

  f.dono.addEventListener("focus", function () { abrirLista(!!donoSel && f.dono.value === donoSel.nome); });
  f.dono.addEventListener("click", function () { if (lista.hidden) abrirLista(!!donoSel && f.dono.value === donoSel.nome); });
  f.dono.addEventListener("input", function () {
    f.dono.classList.remove("is-invalid");
    abrirLista(false);
    atualizarDono();
    atualizarRevisao();
  });
  f.dono.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (lista.hidden) { abrirLista(false); return; }
      if (!opcoes.length) return;
      ativo = (ativo + (e.key === "ArrowDown" ? 1 : -1) + opcoes.length) % opcoes.length;
      marcarAtivo();
    } else if (e.key === "Enter" && !lista.hidden) {
      e.preventDefault(); // não envia o formulário
      if (ativo >= 0) escolher(opcoes[ativo]);
    } else if (e.key === "Escape" && !lista.hidden) {
      e.preventDefault(); e.stopPropagation(); // fecha só a lista, não o popup
      fecharLista();
    } else if (e.key === "Tab") {
      fecharLista();
    }
  });
  // mousedown: escolhe antes de o campo perder o foco
  lista.addEventListener("mousedown", function (e) {
    var li = e.target.closest(".combo__opt");
    if (!li) return;
    e.preventDefault();
    escolher(opcoes[Number(li.dataset.i)]);
  });
  lista.addEventListener("mousemove", function (e) {
    var li = e.target.closest(".combo__opt");
    if (li && Number(li.dataset.i) !== ativo) { ativo = Number(li.dataset.i); lista.querySelectorAll(".combo__opt").forEach(function (x, i) { x.classList.toggle("is-active", i === ativo); }); }
  });
  document.getElementById("donoToggle").addEventListener("mousedown", function (e) {
    e.preventDefault();
    if (lista.hidden) { f.dono.focus(); abrirLista(true); } else fecharLista();
  });
  document.addEventListener("mousedown", function (e) { if (!combo.contains(e.target)) fecharLista(); });
  modal.addEventListener("close", fecharLista);

  /* ---------- Próxima revisão e lembrete ---------- */
  function revisaoAtual() {
    return { data: f.revData.value, km: f.revKm.value, lembreteEm: editing && editing.revisao ? editing.revisao.lembreteEm : null };
  }
  function atualizarRevisao() {
    var r = revisaoAtual();
    var tem = !!(r.data || r.km);
    revisaoBox.hidden = !tem || !editing;
    if (revisaoBox.hidden) return;
    var simulado = Object.assign({}, editing, { revisao: r, km: f.km.value });
    var proxima = OS.revisaoProxima(simulado, ordens);
    revisaoBox.classList.toggle("is-proxima", proxima);
    revisaoText.innerHTML = (proxima ? "<strong>Revisão próxima.</strong> " : "") +
      (r.lembreteEm ? "Último lembrete enviado em " + esc(App.fmtDateTime(r.lembreteEm)) + "." : "Nenhum lembrete enviado ainda.");
  }
  f.revData.addEventListener("change", atualizarRevisao);

  function msgLembrete(v, dono) {
    var r = v.revisao || {};
    var km = OS.kmAtual(v, ordens);
    var l = [
      "👋 Olá, *" + primeiroNome(dono.nome) + "*! Tudo bem? 😊",
      "Aqui é da *" + OFICINA + "* 🚗", "",
      "🔔 Está chegando a hora da *revisão* do seu veículo!", "",
      "━━━━━━━━━━━━━━━━",
      "🚗 *Veículo:* " + v.veiculo + (v.ano ? " " + v.ano : ""),
      "🔢 *Placa:* " + v.placa
    ];
    if (r.data) l.push("📅 *Revisão prevista:* " + App.fmtDate(r.data));
    if (r.km) l.push("📏 *Ao atingir:* " + r.km + " km" + (km ? " (último registro: " + OS.fmtKm(km) + " km)" : ""));
    l.push("━━━━━━━━━━━━━━━━", "",
      "🛠️ Revisão em dia evita imprevistos na estrada e economiza no conserto!",
      "📲 Responda esta mensagem para agendarmos o melhor dia e horário. 🗓️", "",
      "*Equipe Ivan Eletromecânica* 🔧⚡");
    return l.join("\n");
  }

  document.getElementById("veiLembrete").addEventListener("click", function () {
    var r = salvar();
    if (!r) return;
    var v = r.veiculo, dono = donoDe(v);
    if (!dono || OS.soDigitos(dono.whatsapp).length < 10) {
      toast("O proprietário não tem WhatsApp cadastrado. Atualize o cadastro do cliente.", 6000);
      return;
    }
    window.IvanWhats.open(foneWhats(dono.whatsapp), msgLembrete(v, dono));
    v.revisao.lembreteEm = App.nowLocalISO();
    saveVeiculos();
    atualizarRevisao();
    render(v.id);
    toast("Lembrete de revisão aberto no WhatsApp de " + dono.nome + ".");
  });

  /* ---------- Histórico de manutenção ---------- */
  function itensDaOs(o) {
    var orc = OS.orcDaOs(o, orcamentos);
    var doOrc = orc && orc.situacao === "aprovado" ? orc.itens || [] : [];
    return doOrc.map(function (it) { return { it: it, extra: false }; })
      .concat((o.adicionais || []).map(function (it) { return { it: it, extra: true }; }));
  }

  function renderHistorico(lista) {
    histGroup.hidden = false;
    if (!lista.length) {
      histList.innerHTML = '<li class="vei-hist__empty">Nenhuma manutenção registrada para este veículo ainda.</li>';
      return;
    }
    histList.innerHTML = lista.map(function (o) {
      var itens = itensDaOs(o);
      return '<li class="vei-hist__item">' +
        '<div class="vei-hist__head">' +
          '<span class="mono vei-hist__date">' + esc(App.fmtDate(o.criadaEm)) + "</span>" +
          '<a class="mono vei-hist__os" href="painel.html?abrir=' + encodeURIComponent(o.os) + '">' + esc(o.os) + "</a>" +
          '<span class="status status--' + esc(o.status) + '">' + esc(OS.STATUS[o.status] || o.status) + "</span>" +
          (o.km ? '<span class="mono vei-hist__km">' + esc(o.km) + " km</span>" : "") +
          '<span class="mono vei-hist__valor">' + (o.valor ? esc(brl.format(o.valor)) : "A orçar") + "</span>" +
        "</div>" +
        '<p class="vei-hist__serv"><strong>' + esc(o.servico || "Serviço") + "</strong>" +
          (o.laudo ? " · " + esc(o.laudo) : o.relato ? " · Relato: " + esc(o.relato) : "") + "</p>" +
        (itens.length ? '<ul class="vei-hist__itens">' + itens.map(function (x) {
          return "<li><span>" + esc(TIPO_ITEM[x.it.tipo] || x.it.tipo) + "</span>" + esc(x.it.descricao) +
            (Number(x.it.qtd) > 1 ? " (" + esc(x.it.qtd) + "x)" : "") +
            (x.extra ? ' <em class="vei-hist__tag">Adicionado no conserto</em>' : "") + "</li>";
        }).join("") + "</ul>" : "") +
        '<p class="vei-hist__meta">Cliente: ' + esc(o.cliente) + " · Técnico: " + esc(o.tecnico || "—") + "</p>" +
        "</li>";
    }).join("");
  }

  /* ---------- Máscaras ---------- */
  f.placa.addEventListener("input", function () {
    var v = this.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
    this.value = v.length > 3 ? v.slice(0, 3) + "-" + v.slice(3) : v;
  });
  f.ano.addEventListener("input", function () { this.value = this.value.replace(/[^0-9]/g, "").slice(0, 4); });
  [f.km, f.revKm].forEach(function (el) {
    el.addEventListener("input", function () {
      var d = this.value.replace(/[^0-9]/g, "").slice(0, 7);
      this.value = d ? Number(d).toLocaleString("pt-BR") : "";
      if (this === f.revKm || this === f.km) atualizarRevisao();
    });
  });
  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) e.target.classList.remove("is-invalid");
  });

  /* ---------- Salvar ---------- */
  function validate() {
    var invalid = [];
    if (OS.normPlaca(f.placa.value).length !== 7) invalid.push(f.placa);
    if (!f.veiculo.value.trim()) invalid.push(f.veiculo);
    var dono = donoDigitado();
    if (!dono) invalid.push(f.dono);
    [f.placa, f.veiculo, f.dono].forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });

    var outro = OS.veiculoPorPlaca(f.placa.value, veiculos.filter(function (v) { return v !== editing; }));
    if (invalid.length || outro) {
      feedback.textContent = invalid.length
        ? "Confira os campos destacados: placa (7 caracteres), marca e modelo e o proprietário (cliente cadastrado)."
        : "A placa " + outro.placa + " já está cadastrada (" + outro.veiculo + ").";
      (invalid[0] || f.placa).focus();
      return false;
    }
    feedback.textContent = "";
    return true;
  }

  function salvar() {
    if (!validate()) return null;
    var agora = App.nowLocalISO();
    var dono = donoDigitado();
    var dados = {
      placa: f.placa.value, veiculo: f.veiculo.value.trim(), ano: f.ano.value, motor: f.motor.value.trim(), km: f.km.value,
      clienteId: dono.id, revisao: revisaoAtual(), obs: f.obs.value.trim()
    };
    var criado = !editing, v;
    if (criado) {
      v = dados;
      v.id = codeEl.textContent;
      v.criadoEm = agora;
      veiculos.unshift(v);
    } else {
      v = editing;
      var trocouDono = v.clienteId !== dados.clienteId;
      Object.keys(dados).forEach(function (k) { v[k] = dados[k]; });
      v.atualizadoEm = agora;
      if (trocouDono) v.donoDesde = agora;
    }
    saveVeiculos();
    editing = v;
    return { veiculo: v, criado: criado };
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var r = salvar();
    if (!r) return;
    search.value = "";
    render(r.veiculo.id);
    modal.close();
    toast(r.criado ? r.veiculo.placa + " cadastrado para " + donoDe(r.veiculo).nome + "." : r.veiculo.placa + " atualizado.");
  });

  /* ---------- Atalhos: nova OS / novo orçamento para o veículo ---------- */
  btnNovaOs.addEventListener("click", function () {
    if (btnNovaOs.classList.contains("is-locked")) {
      toast("Proprietário inadimplente: não é possível abrir nova OS. Crie um orçamento ou regularize o cadastro do cliente.", 6000);
      return;
    }
    var r = salvar();
    if (r) location.href = "painel.html?veiculo=" + encodeURIComponent(r.veiculo.id);
  });
  document.getElementById("veiNovoOrc").addEventListener("click", function () {
    var r = salvar();
    if (r) location.href = "orcamentos.html?veiculo=" + encodeURIComponent(r.veiculo.id);
  });

  /* ---------- Início ---------- */
  render();

  // veiculos.html?abrir=VEI-0418  |  ?placa=ABC1D23  |  ?novo=CLI-0342 (cadastrar veículo para o cliente)
  var abrir = App.param("abrir"), placa = App.param("placa"), novoPara = App.param("novo");
  if (abrir || placa || novoPara) history.replaceState(null, "", "veiculos.html");
  if (abrir) openVei(findVei(abrir));
  else if (placa) openVei(OS.veiculoPorPlaca(placa, veiculos));
  else if (novoPara) openNew(OS.find(clientes, "id", novoPara));
})();
