/* Dados das ordens de serviço — compartilhado entre o painel (painel.js) e a consulta do site (main.js).
   Protótipo sem backend: as OS ficam salvas no navegador (localStorage).
   TODO: trocar por chamadas à API do sistema quando existir. */
window.IvanOS = (function () {
  "use strict";

  var STORAGE_KEY = "ivan_os";

  var STATUS = {
    recebido: "Recebido",
    diagnostico: "Diagnóstico",
    conserto: "Em conserto",
    peca: "Aguardando peça",
    pronto: "Pronto",
    entregue: "Entregue"
  };

  function hist(status, isoDate) { return { status: status, em: isoDate }; }

  var EXEMPLOS = [
    { os: "OS-2026-0412", cliente: "Marcos Ferreira", whatsapp: "(45) 99912-3456", veiculo: "VW Gol 1.6", ano: "2019", placa: "ABC-1D23", km: "84.310",
      servico: "Carga e partida", relato: "Bateria descarregando durante a noite e luz da bateria acesa no painel.",
      laudo: "Alternador sem carga (12,1 V com motor ligado). Substituição do alternador e revisão do chicote em andamento.",
      tecnico: "Ivan Oliveira", previsao: "2026-12-07T17:30", status: "conserto", valor: 890,
      criadaEm: "2026-12-05T08:10:00", historico: [hist("recebido", "2026-12-05T08:10:00"), hist("diagnostico", "2026-12-05T09:20:00"), hist("conserto", "2026-12-06T08:05:00")] },
    { os: "OS-2026-0411", cliente: "Juliana Becker", whatsapp: "(45) 99876-1122", veiculo: "Chevrolet Onix", ano: "2020", placa: "RDO-4E89", km: "52.900",
      servico: "Injeção eletrônica", relato: "Motor falhando em marcha lenta e consumo alto.", laudo: "",
      tecnico: "Ivan Oliveira", previsao: "2026-12-08T12:00", status: "diagnostico", valor: 420,
      criadaEm: "2026-12-05T14:30:00", historico: [hist("recebido", "2026-12-05T14:30:00"), hist("diagnostico", "2026-12-06T10:00:00")] },
    { os: "OS-2026-0410", cliente: "Roberto Schneider", whatsapp: "(45) 99934-7788", veiculo: "Fiat Strada", ano: "2018", placa: "BXY-9A12", km: "121.450",
      servico: "Freios e suspensão", relato: "Barulho ao frear e carro puxando para a direita.",
      laudo: "Substituídas pastilhas e discos dianteiros, fluido de freio e bandeja direita. Alinhamento conferido.",
      tecnico: "Ivan Oliveira", previsao: "2026-12-06T16:00", status: "pronto", valor: 1340,
      criadaEm: "2026-12-04T08:00:00", historico: [hist("recebido", "2026-12-04T08:00:00"), hist("diagnostico", "2026-12-04T09:15:00"), hist("conserto", "2026-12-04T13:40:00"), hist("pronto", "2026-12-06T15:20:00")] },
    { os: "OS-2026-0409", cliente: "Transportadora Oeste", whatsapp: "(45) 3254-1020", veiculo: "VW Saveiro", ano: "2017", placa: "MCR-7C31", km: "198.200",
      servico: "Carga e partida", relato: "Motor de partida não aciona em alguns momentos.",
      laudo: "Motor de partida com escovas gastas. Aguardando chegada do kit de reparo.",
      tecnico: "Ivan Oliveira", previsao: "2026-12-07T11:00", status: "peca", valor: 680,
      criadaEm: "2026-12-03T10:00:00", historico: [hist("recebido", "2026-12-03T10:00:00"), hist("diagnostico", "2026-12-03T11:30:00"), hist("peca", "2026-12-04T09:00:00")] }
  ];

  function load() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved) && saved.length) return saved;
    } catch (e) { /* ignora dados corrompidos */ }
    return JSON.parse(JSON.stringify(EXEMPLOS));
  }
  function save(list) { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }

  return { STATUS: STATUS, hist: hist, load: load, save: save };
})();
