/* Geração de PDF A4 (ordem de serviço e orçamento).
   Recebe o HTML do documento (.os-doc, estilos em painel.css), gera o PDF com html2pdf.js
   e oferece baixar ou enviar ao cliente. Se a geração falhar (ex.: arquivo aberto direto do disco),
   abre a impressão do navegador com o mesmo layout ("Salvar como PDF"). */
window.IvanPDF = (function () {
  "use strict";

  var LOGO = "assets/img/logo-ivan-horizontal.png";
  var toast = function (msg, ms) { window.IvanApp.toast(msg, ms); };

  function host() {
    var h = document.querySelector(".os-doc-host");
    if (!h) {
      h = document.createElement("div");
      h.className = "os-doc-host";
      h.setAttribute("aria-hidden", "true");
      document.body.appendChild(h);
    }
    return h;
  }

  // Carrega a biblioteca de PDF só quando necessário
  var libPromise;
  function loadLib() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/html2pdf.js@0.14.0/dist/html2pdf.bundle.min.js";
      s.integrity = "sha384-EaWTV/aVUkLz3tfwg3+5ycX7Q/d9ET9ruOKUgUuFIRUCfzHO1eo2J62a844iWPmY";
      s.crossOrigin = "anonymous";
      s.onload = function () { resolve(window.html2pdf); };
      s.onerror = function () { libPromise = null; reject(new Error("Falha ao carregar o gerador de PDF")); };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  function waitImages(root) {
    return Promise.all(Array.prototype.map.call(root.querySelectorAll("img"), function (img) {
      return img.complete ? null : new Promise(function (r) { img.onload = img.onerror = r; });
    }));
  }

  function generate(html, filename) {
    var h = host();
    h.innerHTML = html;
    var el = h.firstElementChild;
    // O reset do site usa img{display:block}; o html2canvas mede a linha de base do texto com uma
    // <img> inserida direto no body e, com isso, desenhava todo o texto deslocado para baixo.
    document.documentElement.classList.add("is-rendering-pdf");
    function cleanup() {
      h.innerHTML = "";
      document.documentElement.classList.remove("is-rendering-pdf");
    }
    return Promise.all([loadLib(), waitImages(el), document.fonts ? document.fonts.ready : null])
      .then(function (r) {
        return r[0]().set({
          margin: 0,
          filename: filename,
          image: { type: "jpeg", quality: 0.96 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#FFFFFF", scrollX: 0, scrollY: 0, windowWidth: 1200 },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          pagebreak: { mode: ["css", "legacy"] }
        }).from(el).outputPdf("blob");
      })
      .then(function (blob) { cleanup(); return blob; }, function (err) { cleanup(); throw err; });
  }

  // Alternativa: janela de impressão do navegador ("Salvar como PDF")
  function printDoc(html) {
    var h = host();
    h.innerHTML = html;
    document.body.classList.add("is-printing-doc");
    var done = function () {
      document.body.classList.remove("is-printing-doc");
      h.innerHTML = "";
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    waitImages(h).then(function () { window.print(); });
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function busy(btn, on) {
    btn.disabled = on;
    btn.classList.toggle("is-busy", on);
  }

  /* Baixar o PDF. label: ex. "PDF da OS-2026-0412" */
  function download(btn, html, filename, label) {
    busy(btn, true);
    generate(html, filename).then(function (blob) {
      downloadBlob(blob, filename);
      toast(label + " baixado.");
    }).catch(function () {
      toast("Não foi possível gerar o arquivo aqui. Abrindo a impressão: escolha \"Salvar como PDF\".", 6000);
      printDoc(html);
    }).then(function () { busy(btn, false); });
  }

  /* Enviar o PDF ao cliente: no celular usa o compartilhamento do aparelho (anexa o arquivo);
     no computador baixa o PDF e abre a conversa do WhatsApp com a mensagem pronta. */
  function send(btn, html, filename, fone, texto, title) {
    var probe = typeof File === "function" ? new File([""], "teste.pdf", { type: "application/pdf" }) : null;
    var canShareFiles = !!(probe && navigator.canShare && navigator.canShare({ files: [probe] }));

    // Abre a janela já no clique (evita bloqueio de pop-up); o endereço é definido depois de gerar o PDF
    var win = canShareFiles ? null : window.open("about:blank", "_blank");
    busy(btn, true);

    generate(html, filename).then(function (blob) {
      var file = new File([blob], filename, { type: "application/pdf" });
      if (canShareFiles) {
        return navigator.share({ files: [file], title: title, text: texto }).catch(function (err) {
          if (err && err.name === "AbortError") return; // usuário cancelou
          downloadBlob(blob, filename);
          window.IvanWhats.open(fone, texto);
          toast("PDF baixado. Anexe o arquivo na conversa do WhatsApp.", 6000);
        });
      }
      downloadBlob(blob, filename);
      if (win) window.IvanWhats.open(fone, texto, win);
      toast("PDF baixado. Anexe o arquivo na conversa do WhatsApp que abriu.", 6000);
    }).catch(function () {
      if (win) win.close();
      toast("Não foi possível gerar o arquivo aqui. Abrindo a impressão: escolha \"Salvar como PDF\" e envie pelo WhatsApp.", 7000);
      printDoc(html);
    }).then(function () { busy(btn, false); });
  }

  return { LOGO: LOGO, download: download, send: send };
})();
