/* Busca de peças do estoque (lista branca com rolagem que filtra enquanto digita).
   Usada nos itens da OS, nos itens do orçamento e na entrada/saída de estoque.
   IvanPecaPicker.attach({ input, wrap, selecionado, disponivel, permitirSemEstoque, onPick }) */
window.IvanPecaPicker = (function () {
  "use strict";

  var OS = window.IvanOS;
  var App = window.IvanApp;
  var esc = App.esc, brl = App.brl;
  var ACENTOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
  function simples(t) { return String(t || "").normalize("NFD").replace(ACENTOS, "").toLowerCase(); }

  var ICON_CHECK = '<svg class="icon combo__check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
  var aberto = null; // lista aberta no momento (só uma por vez)
  var seq = 0;

  document.addEventListener("mousedown", function (e) {
    if (aberto && !aberto.wrap.contains(e.target)) aberto.fechar();
  });
  // Popup fechado: fecha a lista também ("close" não sobe, por isso a captura)
  document.addEventListener("close", function () { if (aberto) aberto.fechar(); }, true);

  // Destaca o trecho buscado sem perder os acentos do texto original
  function destacar(texto, q) {
    if (!q) return esc(texto);
    var chars = Array.from(texto), base = chars.map(function (ch) { return simples(ch); });
    var i = base.join("").indexOf(q);
    if (i < 0) return esc(texto);
    var pos = 0, ini = -1, fim = -1;
    base.forEach(function (b, k) {
      if (ini < 0 && pos >= i) ini = k;
      pos += b.length;
      if (fim < 0 && pos >= i + q.length) fim = k + 1;
    });
    return esc(chars.slice(0, ini).join("")) + "<mark>" + esc(chars.slice(ini, fim).join("")) + "</mark>" + esc(chars.slice(fim).join(""));
  }

  // Todas as palavras digitadas precisam aparecer no código, na descrição ou na categoria
  function filtrar(pecas, texto) {
    var q = simples(texto).trim();
    var termos = q.split(/\s+/).filter(Boolean);
    return pecas.filter(function (p) {
      var alvo = simples(p.codigo + " " + p.descricao + " " + p.categoria);
      return termos.every(function (t) { return alvo.indexOf(t) !== -1; });
    }).sort(function (a, b) {
      var pa = q && (simples(a.descricao).indexOf(q) === 0 || simples(a.codigo).indexOf(q) === 0) ? 0 : 1;
      var pb = q && (simples(b.descricao).indexOf(q) === 0 || simples(b.codigo).indexOf(q) === 0) ? 0 : 1;
      return pa - pb || a.descricao.localeCompare(b.descricao);
    });
  }

  function unidades(n) { return n + " un"; }

  function attach(opt) {
    var input = opt.input, wrap = opt.wrap;
    var id = "pecaLista" + (++seq);
    var lista = document.createElement("ul");
    lista.className = "combo__list peca-list";
    lista.id = id;
    lista.setAttribute("role", "listbox");
    lista.setAttribute("aria-label", "Peças do estoque");
    lista.hidden = true;
    wrap.appendChild(lista);
    wrap.classList.add("combo");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", id);
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("autocomplete", "off");

    var opcoes = [], ativo = -1;
    var api = { wrap: wrap, fechar: fechar, abrir: abrir };

    function selId() { return opt.selecionado ? opt.selecionado() : null; }
    function bloqueada(x) { return !opt.permitirSemEstoque && x.disp <= 0 && x.p.id !== selId(); }

    function abrir(mostrarTodos) {
      if (aberto && aberto !== api) aberto.fechar();
      var movs = OS.loadMov();
      var pecas = OS.loadPecas();
      var sel = selId();
      var selPeca = sel ? OS.find(pecas, "id", sel) : null;
      // Com a peça já escolhida e o texto igual à descrição, mostra a lista inteira
      var texto = mostrarTodos || (selPeca && input.value === selPeca.descricao) ? "" : input.value;
      var q = simples(texto).trim();
      opcoes = filtrar(pecas, texto).map(function (p) {
        var s = OS.saldo(p.id, movs);
        return { p: p, saldo: s, disp: opt.disponivel ? opt.disponivel(p, s) : s, sit: OS.situacaoEstoque(s, p.min) };
      });
      ativo = -1;
      opcoes.some(function (x, i) { if (x.p.id === sel) { ativo = i; return true; } return false; });
      if (ativo < 0) opcoes.some(function (x, i) { if (!bloqueada(x)) { ativo = i; return true; } return false; });

      lista.innerHTML = opcoes.length ? opcoes.map(function (x, i) {
        var p = x.p, off = bloqueada(x);
        var sub = off ? "Sem estoque · registre a entrada no Controle de Peças"
          : esc(p.categoria) + " · " + esc(brl.format(Number(p.preco) || 0));
        return '<li class="combo__opt peca-opt' + (off ? " is-disabled" : "") + '" id="' + id + "o" + i + '" role="option" data-i="' + i + '"' +
          ' aria-selected="' + (p.id === sel) + '"' + (off ? ' aria-disabled="true"' : "") + ">" +
          '<span class="mono peca-opt__code">' + destacar(p.codigo, q) + "</span>" +
          '<span class="combo__text"><span class="combo__name">' + destacar(p.descricao, q) + "</span>" +
            '<span class="combo__sub">' + sub + "</span></span>" +
          '<span class="mono est-qtd est-qtd--' + x.sit + '" title="Em estoque">' + esc(unidades(Math.max(0, x.saldo))) + "</span>" +
          (p.id === sel ? ICON_CHECK : "") +
          "</li>";
      }).join("") : '<li class="combo__empty">Nenhuma peça encontrada' + (texto.trim() ? " para “" + esc(texto.trim()) + "”" : "") + "." +
        ' <a href="estoque.html?nova=' + encodeURIComponent(texto.trim()) + '" target="_blank" rel="noopener">Cadastrar peça</a></li>';
      lista.hidden = false;
      wrap.classList.add("is-open");
      input.setAttribute("aria-expanded", "true");
      aberto = api;
      marcarAtivo();
    }
    function fechar() {
      lista.hidden = true;
      wrap.classList.remove("is-open");
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      if (aberto === api) aberto = null;
    }
    function marcarAtivo() {
      lista.querySelectorAll(".combo__opt").forEach(function (li, i) { li.classList.toggle("is-active", i === ativo); });
      if (ativo >= 0) {
        var li = document.getElementById(id + "o" + ativo);
        input.setAttribute("aria-activedescendant", li.id);
        li.scrollIntoView({ block: "nearest" });
      }
    }
    function escolher(i) {
      var x = opcoes[i];
      if (!x || bloqueada(x)) return;
      fechar();
      opt.onPick(x.p, x.saldo);
    }
    function mover(dir) {
      if (!opcoes.length) return;
      for (var n = 0, i = ativo; n < opcoes.length; n++) {
        i = (i + dir + opcoes.length) % opcoes.length;
        if (!bloqueada(opcoes[i])) { ativo = i; break; }
      }
      marcarAtivo();
    }

    input.addEventListener("focus", function () { abrir(false); });
    input.addEventListener("click", function () { if (lista.hidden) abrir(false); });
    input.addEventListener("input", function () { abrir(false); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (lista.hidden) { abrir(false); return; }
        mover(e.key === "ArrowDown" ? 1 : -1);
      } else if (e.key === "Enter" && !lista.hidden) {
        e.preventDefault(); // não envia o formulário
        if (ativo >= 0) escolher(ativo);
      } else if (e.key === "Escape" && !lista.hidden) {
        e.preventDefault(); e.stopPropagation(); // fecha só a lista, não o popup
        fechar();
      } else if (e.key === "Tab") {
        fechar();
      }
    });
    // mousedown: escolhe antes de o campo perder o foco
    lista.addEventListener("mousedown", function (e) {
      if (e.target.closest("a")) return;
      e.preventDefault();
      var li = e.target.closest(".combo__opt");
      if (li) escolher(Number(li.dataset.i));
    });
    lista.addEventListener("mousemove", function (e) {
      var li = e.target.closest(".combo__opt:not(.is-disabled)");
      if (li && Number(li.dataset.i) !== ativo) {
        ativo = Number(li.dataset.i);
        lista.querySelectorAll(".combo__opt").forEach(function (x, i) { x.classList.toggle("is-active", i === ativo); });
      }
    });
    return api;
  }

  return { attach: attach };
})();
