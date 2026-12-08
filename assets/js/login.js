(function () {
  "use strict";

  /* ---------- Mostrar / ocultar senha ---------- */
  var pass = document.getElementById("lPass");
  var toggle = document.getElementById("togglePass");

  toggle.addEventListener("click", function () {
    var show = pass.type === "password";
    pass.type = show ? "text" : "password";
    toggle.setAttribute("aria-pressed", String(show));
    toggle.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
    pass.focus();
  });

  /* ---------- Envio ---------- */
  var form = document.getElementById("loginForm");
  var user = document.getElementById("lUser");
  var feedback = document.getElementById("loginFeedback");

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var invalid = [user, pass].filter(function (el) { return !el.value.trim(); });

    [user, pass].forEach(function (el) {
      el.classList.toggle("is-invalid", invalid.indexOf(el) !== -1);
    });

    if (invalid.length) {
      feedback.textContent = "Preencha usuário e senha para continuar.";
      invalid[0].focus();
      return;
    }

    var r = window.IvanAcesso.entrar(user.value, pass.value, form.elements.manter.checked);
    if (r.erro) {
      feedback.textContent = r.erro;
      pass.value = "";
      pass.focus();
      return;
    }
    location.href = "painel.html";
  });

  form.addEventListener("input", function (e) {
    if (e.target.classList.contains("is-invalid") && e.target.value.trim()) {
      e.target.classList.remove("is-invalid");
    }
    feedback.textContent = "";
  });
})();
