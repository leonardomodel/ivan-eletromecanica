(function () {
  "use strict";

  var App = window.IvanApp;
  var Acesso = window.IvanAcesso;
  var esc = App.esc, toast = App.toast;
  var eu = Acesso.usuario;

  var usuarios = Acesso.load();
  function salvarLista() { Acesso.save(usuarios); }
  function findUsu(id) { return usuarios.filter(function (u) { return u.id === id; })[0]; }
  function adminsAtivos(exceto) {
    return usuarios.filter(function (u) { return u.perfil === "admin" && u.ativo && u.id !== exceto; }).length;
  }

  /* =========================================================
     Indicadores e lista
     ========================================================= */
  var body = document.getElementById("usuBody");
  var empty = document.getElementById("usuEmpty");

  function renderKpis() {
    var ativos = usuarios.filter(function (u) { return u.ativo; });
    var bloqueados = usuarios.length - ativos.length;
    document.getElementById("kpiAtivos").textContent = ativos.length;
    document.getElementById("kpiBloqueados").textContent = bloqueados
      ? bloqueados + (bloqueados > 1 ? " acessos bloqueados" : " acesso bloqueado") : "Nenhum acesso bloqueado";
    document.getElementById("kpiMecanicos").textContent = ativos.filter(function (u) { return u.perfil === "mecanico"; }).length;
    document.getElementById("kpiAdmins").textContent = ativos.filter(function (u) { return u.perfil === "admin"; }).length;
  }

  function render(highlight) {
    var lista = usuarios.slice().sort(function (a, b) {
      return (b.ativo ? 1 : 0) - (a.ativo ? 1 : 0) || a.nome.localeCompare(b.nome, "pt-BR");
    });
    body.innerHTML = lista.map(function (u) {
      var perfil = Acesso.PERFIS[u.perfil] || Acesso.PERFIS.mecanico;
      return '<tr class="is-clickable' + (u.ativo ? "" : " is-bloqueado") + (u.id === highlight ? " is-new" : "") + '" data-usu="' + esc(u.id) + '" tabindex="0" aria-label="Abrir ' + esc(u.nome) + '">' +
        '<td data-col="nome"><span class="usu-nome">' + esc(u.nome) + (eu && u.id === eu.id ? '<span class="usu-voce">você</span>' : "") + "</span>" +
          (u.cargo ? '<span class="usu-cargo">' + esc(u.cargo) + "</span>" : "") + "</td>" +
        '<td data-col="usuario" class="mono">' + esc(u.usuario) + "</td>" +
        '<td data-col="perfil"><span class="usu-perfil usu-perfil--' + esc(u.perfil) + '">' + esc(perfil.rotulo) + "</span></td>" +
        '<td data-col="ultimo" class="muted">' + (u.ultimoAcesso ? esc(App.fmtDateTime(u.ultimoAcesso)) : "Ainda não entrou") + "</td>" +
        '<td data-col="acesso"><span class="usu-sit usu-sit--' + (u.ativo ? "ativo" : "bloqueado") + '">' + (u.ativo ? "Liberado" : "Bloqueado") + "</span></td>" +
        '<td data-col="abrir"><span class="row-open" aria-hidden="true">Abrir' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></span></td>' +
        "</tr>";
    }).join("");
    empty.hidden = lista.length > 0;
    renderKpis();
  }

  body.addEventListener("click", function (e) {
    var tr = e.target.closest("tr[data-usu]");
    if (tr) openUsu(findUsu(tr.dataset.usu));
  });
  body.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr[data-usu]")) {
      e.preventDefault();
      openUsu(findUsu(e.target.dataset.usu));
    }
  });

  /* =========================================================
     Popup do usuário
     ========================================================= */
  var modal = document.getElementById("usuModal");
  var form = document.getElementById("usuForm");
  var f = form.elements;
  var feedback = document.getElementById("usuFeedback");
  var editing = null;
  var usuarioDigitado = false; // o campo Usuário foi alterado à mão (não sugere mais a partir do nome)

  function resetForm() {
    form.reset();
    feedback.textContent = "";
    form.querySelectorAll(".is-invalid").forEach(function (el) { el.classList.remove("is-invalid"); });
  }

  function openNew() {
    editing = null;
    usuarioDigitado = false;
    resetForm();
    document.getElementById("usuModalCode").textContent = Acesso.nextId(usuarios);
    document.getElementById("usuModalTitle").textContent = "Cadastrar usuário";
    document.getElementById("usuModalMeta").hidden = true;
    document.getElementById("uSenhaLabel").textContent = "Senha";
    document.getElementById("uSenhaHint").hidden = true;
    document.getElementById("uAtivoWrap").hidden = true;
    document.getElementById("usuSubmitText").textContent = "Cadastrar usuário";
    modal.showModal();
    f.nome.focus();
  }

  function openUsu(u) {
    if (!u) return;
    editing = u;
    usuarioDigitado = true;
    resetForm();
    document.getElementById("usuModalCode").textContent = u.id;
    document.getElementById("usuModalTitle").textContent = u.nome;
    var meta = document.getElementById("usuModalMeta");
    meta.textContent = "Cadastrado em " + (App.fmtDateTime(u.criadoEm) || "—") +
      " · " + (u.ultimoAcesso ? "Último acesso em " + App.fmtDateTime(u.ultimoAcesso) : "Ainda não entrou no sistema");
    meta.hidden = false;
    f.nome.value = u.nome || "";
    f.cargo.value = u.cargo || "";
    f.whatsapp.value = u.whatsapp || "";
    f.perfil.value = u.perfil;
    f.usuario.value = u.usuario || "";
    f.email.value = u.email || "";
    f.ativo.checked = !!u.ativo;
    document.getElementById("uSenhaLabel").textContent = "Nova senha";
    document.getElementById("uSenhaHint").hidden = false;
    document.getElementById("uAtivoWrap").hidden = false;
    document.getElementById("usuSubmitText").textContent = "Salvar alterações";
    modal.showModal();
  }

  document.getElementById("newUsuBtn").addEventListener("click", openNew);
  modal.querySelectorAll("[data-close]").forEach(function (b) { b.addEventListener("click", function () { modal.close(); }); });
  modal.addEventListener("click", function (e) { if (e.target === modal) modal.close(); });

  /* ---------- Usuário sugerido a partir do nome: "Carlos Souza" -> carlos ---------- */
  function semAcento(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function limparLogin(s) { return semAcento(s).toLowerCase().replace(/\s+/g, ".").replace(/[^a-z0-9._-]/g, ""); }
  function emUso(login, exceto) {
    var alvo = Acesso.normLogin(login);
    return usuarios.some(function (u) {
      return u.id !== exceto && (Acesso.normLogin(u.usuario) === alvo || (u.email && Acesso.normLogin(u.email) === alvo));
    });
  }
  function sugerirLogin(nome) {
    var partes = limparLogin(nome).split(".").filter(Boolean);
    if (!partes.length) return "";
    var base = partes[0], tentativa = base;
    if (emUso(tentativa) && partes.length > 1) tentativa = base + "." + partes[partes.length - 1];
    for (var n = 2; emUso(tentativa); n++) tentativa = base + n;
    return tentativa;
  }
  f.nome.addEventListener("input", function () {
    if (!editing && !usuarioDigitado) f.usuario.value = sugerirLogin(f.nome.value);
  });
  f.usuario.addEventListener("input", function () {
    usuarioDigitado = true;
    var pos = this.selectionStart, antes = this.value;
    this.value = limparLogin(this.value);
    if (antes !== this.value) this.setSelectionRange(pos, pos);
  });

  /* ---------- Máscara ---------- */
  f.whatsapp.addEventListener("input", function () {
    var d = this.value.replace(/\D/g, "").slice(0, 11), out = d;
    if (d.length > 2) out = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 6) out = "(" + d.slice(0, 2) + ") " + d.slice(2, d.length - 4) + "-" + d.slice(d.length - 4);
    this.value = out;
  });
  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid")) e.target.classList.remove("is-invalid");
    feedback.textContent = "";
  });

  /* ---------- Validação ---------- */
  function erro(el, msg) {
    el.classList.add("is-invalid");
    feedback.textContent = msg;
    el.focus();
    return false;
  }

  function validate() {
    var id = editing ? editing.id : null;
    var nome = f.nome.value.trim(), login = f.usuario.value.trim(), email = f.email.value.trim();
    var senha = f.senha.value, senha2 = f.senha2.value;

    if (nome.length < 3) return erro(f.nome, "Informe o nome completo da pessoa.");
    if (f.whatsapp.value && f.whatsapp.value.replace(/\D/g, "").length < 10) return erro(f.whatsapp, "Confira o WhatsApp: informe o DDD e o número.");
    if (!/^[a-z0-9._-]{3,30}$/.test(login)) return erro(f.usuario, "O usuário precisa ter de 3 a 30 letras ou números, sem espaços nem acentos.");
    if (emUso(login, id)) return erro(f.usuario, "O usuário “" + login + "” já está em uso. Escolha outro.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro(f.email, "Confira o e-mail digitado.");
    if (email && emUso(email, id)) return erro(f.email, "Este e-mail já está em uso por outro usuário.");
    if (!editing || senha || senha2) {
      if (senha.length < 6) return erro(f.senha, editing ? "A nova senha precisa ter pelo menos 6 caracteres." : "Crie uma senha com pelo menos 6 caracteres.");
      if (senha !== senha2) return erro(f.senha2, "As duas senhas não são iguais. Digite de novo.");
    }

    if (editing) {
      var ehEu = eu && editing.id === eu.id;
      var perdeAdmin = editing.perfil === "admin" && editing.ativo && (f.perfil.value !== "admin" || !f.ativo.checked);
      if (ehEu && f.perfil.value !== "admin") return erro(f.perfil[0], "Você não pode tirar o seu próprio acesso de administrador.");
      if (ehEu && !f.ativo.checked) return erro(f.ativo, "Você não pode bloquear o seu próprio acesso.");
      if (perdeAdmin && !adminsAtivos(editing.id)) {
        feedback.textContent = "O sistema precisa de pelo menos um administrador com acesso liberado.";
        return false;
      }
    }
    return true;
  }

  /* ---------- Salvar ---------- */
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) return;

    var dados = {
      nome: f.nome.value.trim(),
      cargo: f.cargo.value.trim(),
      whatsapp: f.whatsapp.value.trim(),
      perfil: f.perfil.value,
      usuario: f.usuario.value.trim(),
      email: f.email.value.trim()
    };
    var agora = App.nowLocalISO();
    var u, criado = !editing, bloqueou = false, liberou = false;

    if (criado) {
      u = dados;
      u.id = Acesso.nextId(usuarios);
      u.ativo = true;
      u.criadoEm = agora;
      usuarios.push(u);
    } else {
      u = editing;
      bloqueou = u.ativo && !f.ativo.checked;
      liberou = !u.ativo && f.ativo.checked;
      Object.keys(dados).forEach(function (k) { u[k] = dados[k]; });
      u.ativo = f.ativo.checked;
      u.atualizadoEm = agora;
    }
    if (f.senha.value) u.senha = Acesso.hashSenha(u.id, f.senha.value);
    salvarLista();

    if (eu && u.id === eu.id) {
      var info = document.querySelector(".sidebar__user-info");
      info.querySelector("strong").textContent = u.nome;
      info.querySelector("span").textContent = u.cargo || Acesso.PERFIS[u.perfil].rotulo;
    }

    render(u.id);
    modal.close();
    toast(criado ? u.nome + " cadastrado como " + Acesso.PERFIS[u.perfil].rotulo.toLowerCase() + ". Para entrar, use o usuário “" + u.usuario + "” e a senha criada."
      : bloqueou ? "Acesso de " + u.nome + " bloqueado."
      : liberou ? "Acesso de " + u.nome + " liberado."
      : u.nome + " atualizado" + (f.senha.value ? " com a nova senha." : "."), 6000);
  });

  /* ---------- Início ---------- */
  render();
})();
