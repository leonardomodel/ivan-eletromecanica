(function () {
  "use strict";

  var OS = window.IvanOS;
  var App = window.IvanApp;
  var brl = App.brl, esc = App.esc, toast = App.toast;

  var clientes = OS.loadCli();
  var ordens = OS.load();
  function saveClientes() { OS.saveCli(clientes); }
  function findCli(id) { return OS.find(clientes, "id", id); }

  function norm(s) { return String(s || "").normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, ""); }

  /* =========================================================
     Indicadores
     Protótipo: base dos clientes atendidos antes do sistema + cadastros salvos aqui.
     TODO: trocar pelos totais da API.
     ========================================================= */
  var BASE = { total: 338, novosMes: 18, empresas: 13 };

  function renderKpis() {
    var agora = new Date();
    var doMes = function (iso) {
      var d = iso ? new Date(iso) : null;
      return d && d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
    };
    document.getElementById("kpiTotal").textContent = BASE.total + clientes.length;
    document.getElementById("kpiNovos").textContent = BASE.novosMes + clientes.filter(function (c) { return doMes(c.criadoEm); }).length;
    document.getElementById("kpiEmpresas").textContent = BASE.empresas + clientes.filter(function (c) { return c.tipo === "empresa"; }).length;
  }

  /* =========================================================
     Tabela
     ========================================================= */
  var body = document.getElementById("cliBody");
  var empty = document.getElementById("cliEmpty");
  var search = document.getElementById("search");

  // Dados derivados das OS (última OS e veículos)
  function resumo(c) {
    var os = OS.ordensDoCliente(c, ordens);
    return { ultima: os[0] || null, veiculos: OS.veiculosDoCliente(c, ordens) };
  }

  function render(highlight) {
    var q = norm(search.value);
    var qDig = OS.soDigitos(search.value);
    var linhas = clientes.map(function (c) { return { c: c, r: resumo(c) }; })
      .filter(function (x) {
        if (!q) return true;
        var c = x.c;
        if ([c.nome, c.cidade, c.email].some(function (v) { return norm(v).indexOf(q) !== -1; })) return true;
        if (x.r.veiculos.some(function (v) { return norm(v.placa).indexOf(q) !== -1; })) return true;
        return qDig.length >= 3 && [c.doc, c.whatsapp].some(function (v) { return OS.soDigitos(v).indexOf(qDig) !== -1; });
      })
      // Quem teve OS mais recente primeiro
      .sort(function (a, b) {
        var da = a.r.ultima ? a.r.ultima.criadaEm : "", db = b.r.ultima ? b.r.ultima.criadaEm : "";
        return String(db).localeCompare(String(da)) || a.c.nome.localeCompare(b.c.nome);
      });

    body.innerHTML = linhas.map(function (x) {
      var c = x.c, ult = x.r.ultima;
      return '<tr class="is-clickable' + (c.id === highlight ? " is-new" : "") + (c.inadimplente ? " is-blocked" : "") + '" data-cli="' + esc(c.id) + '" tabindex="0" aria-label="Abrir cadastro de ' + esc(c.nome) + '">' +
        '<td data-col="nome"><span class="cli-nome">' + esc(c.nome) + "</span>" +
          (c.inadimplente ? '<span class="cli-badge" title="Novas OS bloqueadas">Inadimplente</span>' : "") + "</td>" +
        '<td data-col="doc" class="mono muted">' + (c.doc ? esc(c.doc) : "—") + "</td>" +
        '<td data-col="whats" class="mono cli-whats">' + esc(c.whatsapp || "—") + "</td>" +
        '<td data-col="cidade">' + (c.cidade ? esc(c.cidade) : '<span class="muted">—</span>') + "</td>" +
        '<td data-col="veiculos" class="num">' + x.r.veiculos.length + "</td>" +
        '<td data-col="ultima" class="num">' + (ult
          ? '<a class="mono cli-ultima" href="painel.html?abrir=' + encodeURIComponent(ult.os) + '" title="Abrir ' + esc(ult.os) + '">' + esc(ult.os) + "</a>"
          : '<span class="muted">—</span>') + "</td>" +
        '<td data-col="abrir"><span class="row-open" aria-hidden="true" title="Abrir cadastro"><span class="row-open__txt">Abrir</span>' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span></td>' +
        "</tr>";
    }).join("");

    empty.hidden = linhas.length > 0;
    renderKpis();
  }

  search.addEventListener("input", function () { render(); });

  body.addEventListener("click", function (e) {
    if (e.target.closest("a")) return; // link da última OS
    var tr = e.target.closest("tr[data-cli]");
    if (tr) openCli(findCli(tr.dataset.cli));
  });
  body.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr[data-cli]")) {
      e.preventDefault();
      openCli(findCli(e.target.dataset.cli));
    }
  });

  /* =========================================================
     Popup do cliente
     ========================================================= */
  var modal = document.getElementById("cliModal");
  var form = document.getElementById("cliForm");
  var f = form.elements;
  var codeEl = document.getElementById("cliModalCode");
  var titleEl = document.getElementById("cliModalTitle");
  var metaEl = document.getElementById("cliModalMeta");
  var alertEl = document.getElementById("cliAlert");
  var alertText = document.getElementById("cliAlertText");
  var pendencia = document.getElementById("cliPendencia");
  var veiculosEl = document.getElementById("cliVeiculos");
  var osGroup = document.getElementById("cliOsGroup");
  var osList = document.getElementById("cliOsList");
  var tools = document.getElementById("cliTools");
  var btnNovaOs = document.getElementById("cliNovaOs");
  var feedback = document.getElementById("cliFeedback");
  var submitText = document.getElementById("cliSubmitText");

  var editing = null;   // cliente aberto (null = novo)
  var veiculos = [];

  var ICON_TRASH = '<svg class="icon" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  var ICON_NEXT = '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
  var ICON_LOCK = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var ICON_OS = '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M12 10v6M9 13h6"/></svg>';

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }

  function openNew() {
    editing = null;
    resetForm();
    codeEl.textContent = OS.nextCliCode(clientes);
    titleEl.textContent = "Novo cliente";
    metaEl.hidden = true;
    f.cidade.value = "Marechal Cândido Rondon";
    veiculos = [{ veiculo: "", placa: "", ano: "" }];
    renderVeiculos();
    osGroup.hidden = true;
    tools.hidden = true;
    submitText.textContent = "Cadastrar cliente";
    renderInadimplencia();
    modal.showModal();
    f.nome.focus();
  }

  function openCli(c) {
    if (!c) return;
    editing = c;
    resetForm();
    ordens = OS.load();
    codeEl.textContent = c.id;
    titleEl.textContent = c.nome;
    var os = OS.ordensDoCliente(c, ordens);
    metaEl.textContent = "Cliente desde " + (App.fmtDate(c.criadoEm) || "—") +
      " · " + (os.length === 1 ? "1 ordem de serviço" : os.length + " ordens de serviço");
    metaEl.hidden = false;

    f.nome.value = c.nome || "";
    f.doc.value = c.doc || "";
    f.whatsapp.value = c.whatsapp || "";
    f.email.value = c.email || "";
    f.cidade.value = c.cidade || "";
    f.tipo.value = c.tipo || "particular";
    f.inadimplente.checked = !!c.inadimplente;
    f.inadimplenciaObs.value = c.inadimplenciaObs || "";
    f.obs.value = c.obs || "";

    // Veículos cadastrados + os que aparecem nas OS do cliente
    veiculos = JSON.parse(JSON.stringify(OS.veiculosDoCliente(c, ordens)));
    renderVeiculos();
    renderOs(os);

    tools.hidden = false;
    submitText.textContent = "Salvar alterações";
    renderInadimplencia();
    modal.showModal();
  }

  document.getElementById("newCliBtn").addEventListener("click", openNew);
  modal.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", function () { modal.close(); }); });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });

  /* ---------- Inadimplência ---------- */
  function renderInadimplencia() {
    var bloqueado = f.inadimplente.checked;
    pendencia.hidden = !bloqueado;
    alertEl.hidden = !bloqueado;
    if (bloqueado) {
      var salvo = editing && editing.inadimplente;
      alertText.innerHTML = "<span><strong>" + (salvo ? "Cliente inadimplente." : "Cliente será marcado como inadimplente ao salvar.") + "</strong> " +
        "Não é possível abrir novas ordens de serviço para este cliente, somente orçamentos." + "</span>";
    }
    // Atalho "Nova OS" bloqueado enquanto houver pendência
    btnNovaOs.classList.toggle("is-locked", bloqueado);
    btnNovaOs.setAttribute("aria-disabled", String(bloqueado));
    btnNovaOs.title = bloqueado ? "Bloqueado: cliente inadimplente" : "";
    btnNovaOs.querySelector(".icon").outerHTML = bloqueado ? ICON_LOCK : ICON_OS;
  }
  f.inadimplente.addEventListener("change", function () {
    renderInadimplencia();
    if (f.inadimplente.checked) f.inadimplenciaObs.focus();
  });

  /* ---------- Veículos ---------- */
  function renderVeiculos() {
    if (!veiculos.length) {
      veiculosEl.innerHTML = '<p class="orc-items__empty">Nenhum veículo cadastrado.</p>';
      return;
    }
    veiculosEl.innerHTML = '<div class="cli-veiculo cli-veiculo--head" aria-hidden="true"><span>Marca e modelo</span><span>Placa</span><span>Ano</span><span></span></div>' +
      veiculos.map(function (v, i) {
        return '<div class="cli-veiculo" data-i="' + i + '">' +
          '<input type="text" class="input" data-f="veiculo" value="' + esc(v.veiculo) + '" placeholder="Ex.: VW Gol 1.6" aria-label="Marca e modelo do veículo ' + (i + 1) + '" />' +
          '<input type="text" class="input mono" data-f="placa" value="' + esc(v.placa) + '" placeholder="ABC-1D23" maxlength="8" autocapitalize="characters" aria-label="Placa do veículo ' + (i + 1) + '" />' +
          '<input type="text" class="input" data-f="ano" value="' + esc(v.ano) + '" placeholder="2019" inputmode="numeric" maxlength="4" aria-label="Ano do veículo ' + (i + 1) + '" />' +
          '<button type="button" class="orc-item__remove" data-remove aria-label="Remover veículo ' + (i + 1) + '" title="Remover veículo">' + ICON_TRASH + "</button>" +
          "</div>";
      }).join("");
  }

  veiculosEl.addEventListener("input", function (e) {
    var row = e.target.closest(".cli-veiculo[data-i]");
    if (!row) return;
    var v = veiculos[row.dataset.i], campo = e.target.dataset.f;
    if (campo === "placa") {
      var p = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
      e.target.value = p.length > 3 ? p.slice(0, 3) + "-" + p.slice(3) : p;
    } else if (campo === "ano") {
      e.target.value = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
    }
    v[campo] = e.target.value;
    e.target.classList.remove("is-invalid");
  });
  veiculosEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-remove]");
    if (!b) return;
    veiculos.splice(Number(b.closest(".cli-veiculo").dataset.i), 1);
    renderVeiculos();
  });
  document.getElementById("addVeiculo").addEventListener("click", function () {
    veiculos.push({ veiculo: "", placa: "", ano: "" });
    renderVeiculos();
    veiculosEl.querySelector(".cli-veiculo:last-child [data-f=veiculo]").focus();
  });

  /* ---------- Ordens de serviço do cliente ---------- */
  function renderOs(lista) {
    osGroup.hidden = false;
    if (!lista.length) {
      osList.innerHTML = '<li class="cli-os__empty">Nenhuma ordem de serviço para este cliente ainda.</li>';
      return;
    }
    osList.innerHTML = lista.map(function (o) {
      return '<li><a class="cli-os__item" href="painel.html?abrir=' + encodeURIComponent(o.os) + '">' +
        '<span class="mono cli-os__code">' + esc(o.os) + "</span>" +
        '<span class="cli-os__veic">' + esc(o.veiculo) + ' <span class="mono">' + esc(o.placa) + "</span></span>" +
        '<span class="cli-os__data mono">' + esc(App.fmtDate(o.criadaEm)) + "</span>" +
        '<span class="cli-os__status"><span class="status status--' + esc(o.status) + '">' + esc(OS.STATUS[o.status] || o.status) + "</span></span>" +
        '<span class="mono cli-os__valor">' + (o.valor ? esc(brl.format(o.valor)) : "A orçar") + "</span>" +
        '<span class="row-open">Abrir' + ICON_NEXT + "</span>" +
        "</a></li>";
    }).join("");
  }

  /* ---------- Máscaras ---------- */
  f.whatsapp.addEventListener("input", function () {
    var d = this.value.replace(/[^0-9]/g, "").slice(0, 11), out = d;
    if (d.length > 2) out = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 6) out = "(" + d.slice(0, 2) + ") " + d.slice(2, d.length - 4) + "-" + d.slice(d.length - 4);
    this.value = out;
  });
  // CPF (11 dígitos) ou CNPJ (14 dígitos)
  function fmtDoc(v) {
    var d = String(v || "").replace(/[^0-9]/g, "").slice(0, 14);
    if (d.length <= 11) {
      return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
    }
    return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4").replace(/\/(\d{4})(\d{1,2})$/, "/$1-$2");
  }
  f.doc.addEventListener("input", function () { this.value = fmtDoc(this.value); });

  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) e.target.classList.remove("is-invalid");
  });

  /* ---------- Salvar ---------- */
  function veiculosLimpos() {
    return veiculos.filter(function (v) { return String(v.veiculo).trim() || String(v.placa).trim(); })
      .map(function (v) { return { veiculo: String(v.veiculo).trim(), placa: v.placa, ano: v.ano || "" }; });
  }

  function validate() {
    var invalid = [];
    if (!f.nome.value.trim()) invalid.push(f.nome);
    if (OS.soDigitos(f.whatsapp.value).length < 10) invalid.push(f.whatsapp);
    var doc = OS.soDigitos(f.doc.value);
    if (doc && doc.length !== 11 && doc.length !== 14) invalid.push(f.doc);
    if (f.email.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) invalid.push(f.email);
    [f.nome, f.whatsapp, f.doc, f.email].forEach(function (el) { el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1); });

    var placasInvalidas = [];
    veiculosEl.querySelectorAll(".cli-veiculo[data-i]").forEach(function (row) {
      var v = veiculos[row.dataset.i];
      if (!String(v.veiculo).trim() && !String(v.placa).trim()) return; // linha vazia é ignorada
      var p = row.querySelector("[data-f=placa]");
      var ok = OS.normPlaca(v.placa).length === 7;
      p.classList.toggle("is-invalid", !ok);
      if (!ok) placasInvalidas.push(p);
    });

    // Não deixa cadastrar o mesmo cliente duas vezes (mesmo nome ou WhatsApp)
    var duplicado = OS.clienteDe({ cliente: f.nome.value, whatsapp: f.whatsapp.value }, clientes.filter(function (c) { return c !== editing; }));

    if (invalid.length || placasInvalidas.length || duplicado) {
      feedback.textContent = invalid.length ? "Confira os campos destacados: nome, WhatsApp, CPF (11 dígitos) ou CNPJ (14 dígitos) e e-mail."
        : placasInvalidas.length ? "Confira a placa dos veículos (7 caracteres) ou remova a linha."
        : "Já existe um cliente com esse nome ou WhatsApp: " + duplicado.nome + " (" + duplicado.id + ").";
      (invalid[0] || placasInvalidas[0] || f.nome).focus();
      return false;
    }
    feedback.textContent = "";
    return true;
  }

  function salvar() {
    if (!validate()) return null;
    var agora = App.nowLocalISO();
    var dados = {
      nome: f.nome.value.trim(), doc: f.doc.value, whatsapp: f.whatsapp.value.trim(), email: f.email.value.trim(),
      cidade: f.cidade.value.trim(), tipo: f.tipo.value, obs: f.obs.value.trim(),
      inadimplente: f.inadimplente.checked, inadimplenciaObs: f.inadimplente.checked ? f.inadimplenciaObs.value.trim() : "",
      veiculos: veiculosLimpos()
    };
    var criado = !editing, c;
    var mudouSituacao = !criado && !!editing.inadimplente !== dados.inadimplente;
    if (criado) {
      c = dados;
      c.id = codeEl.textContent;
      c.criadoEm = agora;
      clientes.push(c);
    } else {
      c = editing;
      Object.keys(dados).forEach(function (k) { c[k] = dados[k]; });
      c.atualizadoEm = agora;
    }
    if (mudouSituacao || (criado && c.inadimplente)) c.inadimplenteDesde = c.inadimplente ? agora : null;
    saveClientes();
    return { cliente: c, criado: criado, mudouSituacao: mudouSituacao };
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var r = salvar();
    if (!r) return;
    search.value = "";
    render(r.cliente.id);
    modal.close();
    var c = r.cliente;
    toast(r.criado ? c.nome + " cadastrado." :
      r.mudouSituacao ? (c.inadimplente ? c.nome + " marcado como inadimplente. Novas OS ficam bloqueadas; orçamentos continuam liberados."
        : "Pendência de " + c.nome + " retirada. A abertura de OS está liberada.")
      : "Cadastro de " + c.nome + " atualizado.", r.mudouSituacao ? 6000 : 3000);
  });

  /* ---------- Atalhos: nova OS / novo orçamento para o cliente ---------- */
  btnNovaOs.addEventListener("click", function () {
    if (f.inadimplente.checked) {
      toast("Cliente inadimplente: não é possível abrir nova OS. Crie um orçamento ou retire a marcação de inadimplência.", 6000);
      return;
    }
    var r = salvar();
    if (r) location.href = "painel.html?cliente=" + encodeURIComponent(r.cliente.id);
  });
  document.getElementById("cliNovoOrc").addEventListener("click", function () {
    var r = salvar();
    if (r) location.href = "orcamentos.html?cliente=" + encodeURIComponent(r.cliente.id);
  });

  /* ---------- Início ---------- */
  render();

  // clientes.html?abrir=CLI-0342
  var abrir = App.param("abrir");
  if (abrir) {
    history.replaceState(null, "", "clientes.html");
    openCli(findCli(abrir));
  }
})();
