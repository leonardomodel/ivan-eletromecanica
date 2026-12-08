/* Links de WhatsApp com mensagem pronta — usado pelo site, login e painel.

   Por que não usar wa.me: o redirecionamento do wa.me corrompe emojis no WhatsApp do computador
   (aparecem como "�"). Os endereços abaixo entregam a mensagem intacta:
   - celular: api.whatsapp.com/send (abre o app)
   - computador: web.whatsapp.com/send (abre o WhatsApp Web) */
window.IvanWhats = (function () {
  "use strict";

  var OFICINA = "5545998465881";
  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  // fone: só dígitos, com DDI (55...). Sem fone = número da oficina.
  function link(fone, texto) {
    var base = isMobile ? "https://api.whatsapp.com/send" : "https://web.whatsapp.com/send";
    var url = base + "?phone=" + String(fone || OFICINA).replace(/\D/g, "");
    return texto ? url + "&text=" + encodeURIComponent(texto) : url;
  }

  function open(fone, texto, win) {
    var url = link(fone, texto);
    if (win) { win.opener = null; win.location.href = url; return win; }
    return window.open(url, "_blank", "noopener");
  }

  // Links fixos no HTML: <a data-whats="mensagem"> recebem o endereço certo, com a mensagem
  function upgrade(root) {
    (root || document).querySelectorAll("a[data-whats]").forEach(function (a) {
      a.href = link(a.getAttribute("data-whats-fone"), a.getAttribute("data-whats"));
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { upgrade(); });
  else upgrade();

  return { OFICINA: OFICINA, link: link, open: open, upgrade: upgrade };
})();
