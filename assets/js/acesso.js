/* Usuários, perfis de acesso e sessão da gestão interna.
   Carregado no <head> de cada tela: <script src="assets/js/acesso.js" data-tela="painel"></script>
   Sem sessão válida volta para o login; tela não liberada para o perfil volta para as ordens de serviço. */
window.IvanAcesso = (function () {
  "use strict";

  var USU_KEY = "ivan_usuarios";
  var SESSAO_KEY = "ivan_sessao";

  var PERFIS = {
    admin: {
      rotulo: "Administrador",
      resumo: "Acesso completo: ordens de serviço, orçamentos, clientes, veículos, estoque e usuários."
    },
    mecanico: {
      rotulo: "Mecânico",
      resumo: "Consulta as ordens de serviço e os orçamentos. Na OS, muda a etapa do serviço e escreve o diagnóstico técnico."
    }
  };
  var TELAS_MECANICO = ["painel", "orcamentos"];

  // A senha não fica gravada como texto. A conferência definitiva deve ser feita no servidor.
  function hashSenha(id, senha) {
    var str = String(id || "") + ":" + String(senha || "");
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  var EXEMPLOS = [
    { id: "USU-0001", nome: "Ivan Oliveira", usuario: "ivan", email: "", whatsapp: "", cargo: "Responsável técnico",
      perfil: "admin", ativo: true, senha: hashSenha("USU-0001", "ivan123"), criadoEm: "2026-11-02T08:00:00" },
    { id: "USU-0002", nome: "Carlos Souza", usuario: "carlos", email: "", whatsapp: "", cargo: "Mecânico eletricista",
      perfil: "mecanico", ativo: true, senha: hashSenha("USU-0002", "carlos123"), criadoEm: "2026-11-04T08:00:00" }
  ];

  function load() {
    var lista = null;
    try { lista = JSON.parse(localStorage.getItem(USU_KEY)); } catch (e) { lista = null; }
    if (!Array.isArray(lista)) lista = [];
    EXEMPLOS.forEach(function (u) {
      if (!lista.some(function (x) { return x.id === u.id; })) lista.push(JSON.parse(JSON.stringify(u)));
    });
    return lista.sort(function (a, b) { return a.id.localeCompare(b.id); });
  }
  function save(lista) { localStorage.setItem(USU_KEY, JSON.stringify(lista)); }
  function nextId(lista) {
    var n = lista.reduce(function (max, u) { return Math.max(max, parseInt(String(u.id).replace(/\D/g, ""), 10) || 0); }, 0);
    return "USU-" + String(n + 1).padStart(4, "0");
  }
  function normLogin(s) { return String(s || "").trim().toLowerCase(); }

  /* ---------- Sessão ---------- */
  function lerSessao() {
    var raw = sessionStorage.getItem(SESSAO_KEY) || localStorage.getItem(SESSAO_KEY);
    try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function usuarioDaSessao() {
    var s = lerSessao();
    if (!s || !s.id) return null;
    var u = load().filter(function (x) { return x.id === s.id; })[0];
    return u && u.ativo ? u : null;
  }

  function entrar(login, senha, manter) {
    var lista = load();
    var alvo = normLogin(login);
    var u = lista.filter(function (x) { return normLogin(x.usuario) === alvo || (x.email && normLogin(x.email) === alvo); })[0];
    if (!u || u.senha !== hashSenha(u.id, senha)) return { erro: "Usuário ou senha incorretos. Confira e tente de novo." };
    if (!u.ativo) return { erro: "Este acesso está bloqueado. Fale com o responsável pela oficina." };
    u.ultimoAcesso = new Date().toISOString();
    save(lista);
    sessionStorage.removeItem(SESSAO_KEY);
    localStorage.removeItem(SESSAO_KEY);
    (manter ? localStorage : sessionStorage).setItem(SESSAO_KEY, JSON.stringify({ id: u.id, em: u.ultimoAcesso }));
    return { usuario: u };
  }
  function sair() {
    sessionStorage.removeItem(SESSAO_KEY);
    localStorage.removeItem(SESSAO_KEY);
    location.href = "login.html";
  }

  function podeVer(u, tela) {
    return !!u && (u.perfil === "admin" || TELAS_MECANICO.indexOf(tela) !== -1);
  }

  /* ---------- Proteção da tela ---------- */
  var tela = document.currentScript && document.currentScript.getAttribute("data-tela");
  var atual = null;
  if (tela) {
    atual = usuarioDaSessao();
    if (!atual) location.replace("login.html");
    else if (!podeVer(atual, tela)) location.replace("painel.html");
    else document.documentElement.setAttribute("data-perfil", atual.perfil);
  }

  return {
    PERFIS: PERFIS,
    usuario: atual,
    ehAdmin: function () { return !!atual && atual.perfil === "admin"; },
    load: load,
    save: save,
    nextId: nextId,
    hashSenha: hashSenha,
    normLogin: normLogin,
    entrar: entrar,
    sair: sair
  };
})();
