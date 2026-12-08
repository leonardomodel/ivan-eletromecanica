/* Dados das ordens de serviço e dos orçamentos.
   Compartilhado entre o painel (painel.js), a tela de orçamentos (orcamentos.js) e a consulta do site (main.js).
   Protótipo sem backend: os dados ficam salvos no navegador (localStorage).
   TODO: trocar por chamadas à API do sistema quando existir. */
window.IvanOS = (function () {
  "use strict";

  var OS_KEY = "ivan_os";
  var ORC_KEY = "ivan_orc";
  var CLI_KEY = "ivan_cli";

  /* ---------- Etapas da OS ----------
     Fluxo: Recebido → Diagnóstico → Aguardando aprovação (orçamento) → Em conserto → Pronto → Entregue.
     "Aguardando peça" é uma pausa durante o conserto. */
  var STATUS = {
    recebido: "Recebido",
    diagnostico: "Diagnóstico",
    aprovacao: "Aguardando aprovação",
    conserto: "Em conserto",
    peca: "Aguardando peça",
    pronto: "Pronto",
    entregue: "Entregue"
  };
  // Etapas que só podem ser alcançadas com orçamento aprovado
  var EXIGE_ORCAMENTO = ["conserto", "peca", "pronto"];
  var ANTES_DA_APROVACAO = ["recebido", "diagnostico", "aprovacao"];

  /* ---------- Situação do orçamento ---------- */
  var ORC_STATUS = { aguardando: "Aguardando", aprovado: "Aprovado", recusado: "Recusado" };

  function hist(status, isoDate) { return { status: status, em: isoDate }; }

  var EXEMPLOS = [
    { os: "OS-2026-0412", cliente: "Marcos Ferreira", whatsapp: "(45) 99912-3456", veiculo: "VW Gol 1.6", ano: "2019", placa: "ABC-1D23", km: "84.310",
      servico: "Carga e partida", relato: "Bateria descarregando durante a noite e luz da bateria acesa no painel.",
      laudo: "Alternador sem carga (12,1 V com motor ligado). Substituição do alternador e revisão do chicote em andamento.",
      tecnico: "Ivan Oliveira", previsao: "2026-12-07T17:30", status: "conserto", valor: 890,
      criadaEm: "2026-12-05T08:10:00", historico: [hist("recebido", "2026-12-05T08:10:00"), hist("diagnostico", "2026-12-05T09:20:00"), hist("conserto", "2026-12-06T08:05:00")] },
    { os: "OS-2026-0411", cliente: "Juliana Becker", whatsapp: "(45) 99876-1122", veiculo: "Chevrolet Onix", ano: "2020", placa: "RDO-4E89", km: "52.900",
      servico: "Injeção eletrônica", relato: "Motor falhando em marcha lenta e consumo alto.", laudo: "",
      tecnico: "Ivan Oliveira", previsao: "2026-12-08T12:00", status: "diagnostico", valor: 0,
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
      criadaEm: "2026-12-03T10:00:00", historico: [hist("recebido", "2026-12-03T10:00:00"), hist("diagnostico", "2026-12-03T11:30:00"), hist("peca", "2026-12-04T09:00:00")] },
    { os: "OS-2026-0408", cliente: "Ana Paula Lima", whatsapp: "(45) 99821-4433", veiculo: "Hyundai HB20", ano: "2019", placa: "ABC-8F40", km: "96.700",
      servico: "Motor e transmissão", relato: "Barulho na correia e temperatura subindo no trânsito.",
      laudo: "Correia dentada no fim da vida útil e bomba d'água com folga. Orçamento ORC-0197 aprovado.",
      tecnico: "Ivan Oliveira", previsao: "2026-12-09T17:00", status: "conserto", valor: 1180, orcamento: "ORC-0197",
      criadaEm: "2026-12-02T09:00:00", historico: [hist("recebido", "2026-12-02T09:00:00"), hist("diagnostico", "2026-12-02T10:30:00"), hist("aprovacao", "2026-12-02T15:00:00"), hist("conserto", "2026-12-05T08:30:00")] }
  ];

  function item(tipo, descricao, qtd, valor) { return { tipo: tipo, descricao: descricao, qtd: qtd, valor: valor }; }

  var ORC_EXEMPLOS = [
    { codigo: "ORC-0198", cliente: "Paulo Henrique", whatsapp: "(45) 99955-2101", veiculo: "Ford Ka", ano: "2016", placa: "MCR-2B19",
      servico: "Carga e partida", validade: "2026-12-13", situacao: "aguardando", os: null, criadoEm: "2026-12-06T10:20:00",
      obs: "Cliente relata dificuldade na partida pela manhã.",
      itens: [item("peca", "Bateria 60Ah", 1, 420), item("servico", "Teste de alternador", 1, 120)] },
    { codigo: "ORC-0197", cliente: "Ana Paula Lima", whatsapp: "(45) 99821-4433", veiculo: "Hyundai HB20", ano: "2019", placa: "ABC-8F40",
      servico: "Motor e transmissão", validade: "2026-12-12", situacao: "aprovado", os: "OS-2026-0408", criadoEm: "2026-12-02T14:40:00", aprovadoEm: "2026-12-04T18:10:00",
      obs: "",
      itens: [item("peca", "Kit correia dentada", 1, 520), item("peca", "Bomba d'água", 1, 340), item("servico", "Instalação", 1, 320)] },
    { codigo: "ORC-0196", cliente: "Eduardo Klein", whatsapp: "(45) 99877-6540", veiculo: "Toyota Hilux", ano: "2021", placa: "KLM-5D11",
      servico: "Injeção eletrônica", validade: "2026-12-11", situacao: "aguardando", os: null, criadoEm: "2026-12-04T16:00:00",
      obs: "Pedido feito pelo site.",
      itens: [item("servico", "Limpeza de bicos", 1, 450), item("servico", "Scanner injeção", 1, 240)] }
  ];

  /* ---------- Clientes ----------
     tipo: "particular" ou "empresa" (frotista / empresa).
     inadimplente: true bloqueia a abertura de novas OS (orçamentos continuam liberados). */
  function veic(veiculo, placa, ano) { return { veiculo: veiculo, placa: placa, ano: ano }; }

  var CLI_EXEMPLOS = [
    { id: "CLI-0342", nome: "Marcos Ferreira", doc: "084.312.459-10", whatsapp: "(45) 99912-3344", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "", criadoEm: "2025-03-12T10:00:00",
      veiculos: [veic("VW Gol 1.6", "ABC-1D23", "2019"), veic("Fiat Uno Way", "MCR-4F18", "2014")] },
    { id: "CLI-0341", nome: "Juliana Becker", doc: "091.884.129-55", whatsapp: "(45) 99877-1120", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "Prefere contato pelo WhatsApp.", criadoEm: "2026-12-05T14:30:00",
      veiculos: [veic("Chevrolet Onix", "RDO-4E89", "2020")] },
    { id: "CLI-0340", nome: "Transportadora Oeste Ltda", doc: "18.432.110/0001-22", whatsapp: "(45) 99940-8800", email: "frota@transoeste.com.br", cidade: "Nova Santa Rosa",
      tipo: "empresa", inadimplente: false, inadimplenciaObs: "", obs: "Contrato mensal de manutenção da frota.", criadoEm: "2024-08-20T09:00:00",
      veiculos: [veic("VW Saveiro", "MCR-7C31", "2017"), veic("VW Delivery 9.170", "MCR-1A22", "2019"), veic("VW Delivery 11.180", "MCR-3B45", "2020"),
        veic("Fiat Strada", "MCR-5C67", "2021"), veic("Fiat Fiorino", "MCR-8D90", "2018"), veic("Mercedes-Benz Accelo 815", "MCR-2E13", "2016")] },
    { id: "CLI-0339", nome: "Roberto Schneider", doc: "102.553.879-04", whatsapp: "(45) 99934-7788", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: true, inadimplenciaObs: "OS-2026-0371 com R$ 980,00 em aberto desde 10/11/2026.", obs: "", criadoEm: "2025-06-02T16:00:00",
      veiculos: [veic("Fiat Strada", "BXY-9A12", "2018")] }
  ];

  /* ---------- Leitura e gravação ----------
     Exemplos que ainda não existem no navegador são acrescentados, para a demonstração ficar completa. */
  function loadKey(key, exemplos, idField) {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch (e) { /* ignora dados corrompidos */ }
    if (!Array.isArray(saved)) saved = [];
    var existentes = {};
    saved.forEach(function (x) { existentes[x[idField]] = true; });
    exemplos.forEach(function (x) { if (!existentes[x[idField]]) saved.push(JSON.parse(JSON.stringify(x))); });
    return saved.sort(function (a, b) { return String(b[idField]).localeCompare(String(a[idField])); });
  }

  function load() { return loadKey(OS_KEY, EXEMPLOS, "os"); }
  function save(list) { localStorage.setItem(OS_KEY, JSON.stringify(list)); }
  function loadOrc() { return loadKey(ORC_KEY, ORC_EXEMPLOS, "codigo"); }
  function saveOrc(list) { localStorage.setItem(ORC_KEY, JSON.stringify(list)); }
  function loadCli() { return loadKey(CLI_KEY, CLI_EXEMPLOS, "id"); }
  function saveCli(list) { localStorage.setItem(CLI_KEY, JSON.stringify(list)); }

  function find(list, field, value) { return list.filter(function (x) { return x[field] === value; })[0]; }

  /* ---------- Códigos ---------- */
  function nextOsCode(list) {
    var year = new Date().getFullYear();
    var max = list.reduce(function (m, o) {
      var parts = String(o.os).split("-");
      return parts[1] === String(year) ? Math.max(m, parseInt(parts[2], 10) || 0) : m;
    }, 0);
    if (!max) max = list.reduce(function (m, o) { return Math.max(m, parseInt(String(o.os).split("-")[2], 10) || 0); }, 0);
    return "OS-" + year + "-" + String(max + 1).padStart(4, "0");
  }
  function nextCliCode(list) {
    var max = list.reduce(function (m, c) { return Math.max(m, parseInt(String(c.id).split("-")[1], 10) || 0); }, 0);
    return "CLI-" + String(max + 1).padStart(4, "0");
  }
  function nextOrcCode(list) {
    var max = list.reduce(function (m, o) { return Math.max(m, parseInt(String(o.codigo).split("-")[1], 10) || 0); }, 0);
    return "ORC-" + String(max + 1).padStart(4, "0");
  }

  /* ---------- Orçamento ---------- */
  function somaItens(list) {
    return (list || []).reduce(function (t, i) { return t + (Number(i.qtd) || 0) * (Number(i.valor) || 0); }, 0);
  }
  function totalOrc(orc) { return somaItens(orc.itens); }

  /* Peças e serviços adicionados à OS durante o conserto (além do orçamento aprovado) */
  function totalAdicionais(os) { return somaItens(os && os.adicionais); }
  // "Aguardando" com validade vencida
  function orcVencido(orc) {
    if (orc.situacao !== "aguardando" || !orc.validade) return false;
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    return new Date(orc.validade + "T23:59:59") < hoje;
  }

  /* Eventos do orçamento para o histórico da OS: criado, aprovado, recusado, reaberto.
     Orçamentos antigos (sem histórico gravado) têm os eventos montados a partir das datas. */
  function eventosOrc(orc) {
    if (!orc) return [];
    var hist = orc.historico && orc.historico.length ? orc.historico : [{ situacao: "aguardando", em: orc.criadoEm }]
      .concat(orc.aprovadoEm ? [{ situacao: "aprovado", em: orc.aprovadoEm }] : [])
      .concat(orc.recusadoEm ? [{ situacao: "recusado", em: orc.recusadoEm }] : []);
    return hist.filter(function (h) { return h.em; }).map(function (h, i) {
      var rotulo = h.situacao === "aprovado" ? "Orçamento aprovado"
        : h.situacao === "recusado" ? "Orçamento recusado"
        : i === 0 ? "Orçamento criado" : "Orçamento reaberto";
      return { tipo: "orc", codigo: orc.codigo, situacao: h.situacao, rotulo: rotulo, em: h.em };
    });
  }

  /* ---------- Vínculo cliente × OS / orçamento ----------
     A OS guarda o nome e o WhatsApp do cliente; o vínculo é feito por um dos dois. */
  function soDigitos(v) { return String(v || "").replace(/[^0-9]/g, ""); }
  var ACENTOS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
  function normNome(v) { return String(v || "").normalize("NFD").replace(ACENTOS, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function normPlaca(v) { return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }

  function mesmoCliente(c, nome, fone) {
    var n = normNome(nome), f = soDigitos(fone);
    return (!!n && normNome(c.nome) === n) || (f.length >= 10 && soDigitos(c.whatsapp) === f);
  }
  // Cliente cadastrado de uma OS/orçamento ({ cliente, whatsapp })
  function clienteDe(d, lista) {
    if (!d) return null;
    return (lista || loadCli()).filter(function (c) { return mesmoCliente(c, d.cliente, d.whatsapp); })[0] || null;
  }
  // OS do cliente (pelo nome, WhatsApp ou placa de um veículo cadastrado), da mais recente para a mais antiga
  function ordensDoCliente(c, ordens) {
    var placas = (c.veiculos || []).map(function (v) { return normPlaca(v.placa); });
    return (ordens || load()).filter(function (o) {
      return mesmoCliente(c, o.cliente, o.whatsapp) || (!!o.placa && placas.indexOf(normPlaca(o.placa)) !== -1);
    })
      .sort(function (a, b) { return String(b.criadaEm || "").localeCompare(String(a.criadaEm || "")); });
  }
  // Veículos do cliente: cadastrados + os que aparecem nas OS
  function veiculosDoCliente(c, ordens) {
    var lista = (c.veiculos || []).slice(), placas = {};
    lista.forEach(function (v) { placas[normPlaca(v.placa)] = true; });
    ordensDoCliente(c, ordens).forEach(function (o) {
      if (o.placa && !placas[normPlaca(o.placa)]) { placas[normPlaca(o.placa)] = true; lista.push(veic(o.veiculo, o.placa, o.ano || "")); }
    });
    return lista;
  }
  /* Ao abrir uma OS ou criar um orçamento, o cliente novo entra no cadastro (e o veículo, se ainda não estiver) */
  function registrarCliente(d, em) {
    if (!d || !d.cliente) return null;
    var lista = loadCli();
    var c = clienteDe(d, lista);
    if (!c) {
      c = { id: nextCliCode(lista), nome: d.cliente, doc: "", whatsapp: d.whatsapp || "", email: "", cidade: "",
        tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "", criadoEm: em, veiculos: [] };
      lista.push(c);
    }
    c.veiculos = c.veiculos || [];
    if (d.placa && !c.veiculos.some(function (v) { return normPlaca(v.placa) === normPlaca(d.placa); })) {
      c.veiculos.push(veic(d.veiculo || "", d.placa, d.ano || ""));
    }
    saveCli(lista);
    return c;
  }

  /* Regra: a OS só passa para conserto (e etapas seguintes) com o orçamento aprovado.
     Retorna null se pode, ou a mensagem explicando o que falta. */
  function bloqueioEtapa(os, novaEtapa, orc) {
    if (EXIGE_ORCAMENTO.indexOf(novaEtapa) === -1) return null;
    if (ANTES_DA_APROVACAO.indexOf(os.status) === -1) return null; // já passou da aprovação
    if (!orc) return "Para iniciar o conserto, crie o orçamento e aguarde a aprovação do cliente.";
    if (orc.situacao !== "aprovado") return "O orçamento " + orc.codigo + " ainda não foi aprovado. Libere o orçamento para iniciar o conserto.";
    return null;
  }

  return {
    STATUS: STATUS, ORC_STATUS: ORC_STATUS, hist: hist,
    load: load, save: save, loadOrc: loadOrc, saveOrc: saveOrc, loadCli: loadCli, saveCli: saveCli, find: find,
    nextOsCode: nextOsCode, nextOrcCode: nextOrcCode, nextCliCode: nextCliCode,
    soDigitos: soDigitos, normPlaca: normPlaca, clienteDe: clienteDe, ordensDoCliente: ordensDoCliente,
    veiculosDoCliente: veiculosDoCliente, registrarCliente: registrarCliente,
    somaItens: somaItens, totalOrc: totalOrc, totalAdicionais: totalAdicionais, orcVencido: orcVencido, bloqueioEtapa: bloqueioEtapa, eventosOrc: eventosOrc
  };
})();
