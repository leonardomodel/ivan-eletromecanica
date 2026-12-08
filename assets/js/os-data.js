/* Dados das ordens de serviço e dos orçamentos.
   Compartilhado entre o painel (painel.js), a tela de orçamentos (orcamentos.js) e a consulta do site (main.js).
   Protótipo sem backend: os dados ficam salvos no navegador (localStorage).
   TODO: trocar por chamadas à API do sistema quando existir. */
window.IvanOS = (function () {
  "use strict";

  var OS_KEY = "ivan_os";
  var ORC_KEY = "ivan_orc";
  var CLI_KEY = "ivan_cli";
  var VEI_KEY = "ivan_vei";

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
    { os: "OS-2026-0412", cliente: "Marcos Ferreira", whatsapp: "(45) 99912-3456", veiculo: "VW Gol MSI", ano: "2019", placa: "ABC-1D23", km: "84.200",
      servico: "Carga e partida", relato: "Bateria descarregando durante a noite e luz da bateria acesa no painel.",
      laudo: "Alternador sem carga (12,1 V com motor ligado). Substituição do alternador e revisão do chicote em andamento.",
      tecnico: "Ivan Oliveira", previsao: "2026-12-07T17:30", status: "conserto", valor: 890,
      criadaEm: "2026-12-05T08:10:00", historico: [hist("recebido", "2026-12-05T08:10:00"), hist("diagnostico", "2026-12-05T09:20:00"), hist("conserto", "2026-12-06T08:05:00")] },
    { os: "OS-2026-0411", cliente: "Juliana Becker", whatsapp: "(45) 99876-1122", veiculo: "Chevrolet Onix LT", ano: "2021", placa: "RDO-4E89", km: "51.900",
      servico: "Injeção eletrônica", relato: "Motor falhando em marcha lenta e consumo alto.", laudo: "",
      tecnico: "Ivan Oliveira", previsao: "2026-12-08T12:00", status: "diagnostico", valor: 0,
      criadaEm: "2026-12-05T14:30:00", historico: [hist("recebido", "2026-12-05T14:30:00"), hist("diagnostico", "2026-12-06T10:00:00")] },
    { os: "OS-2026-0410", cliente: "Roberto Schneider", whatsapp: "(45) 99934-7788", veiculo: "Fiat Strada Freedom", ano: "2022", placa: "BXY-9A12", km: "63.450",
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
     inadimplente: true bloqueia a abertura de novas OS (orçamentos continuam liberados).
     Os veículos ficam no cadastro de veículos (clienteId = dono). */
  var CLI_EXEMPLOS = [
    { id: "CLI-0342", nome: "Marcos Ferreira", doc: "084.312.459-10", whatsapp: "(45) 99912-3344", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "", criadoEm: "2025-03-12T10:00:00" },
    { id: "CLI-0341", nome: "Juliana Becker", doc: "091.884.129-55", whatsapp: "(45) 99877-1120", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "Prefere contato pelo WhatsApp.", criadoEm: "2026-12-05T14:30:00" },
    { id: "CLI-0340", nome: "Transportadora Oeste Ltda", doc: "18.432.110/0001-22", whatsapp: "(45) 99940-8800", email: "frota@transoeste.com.br", cidade: "Nova Santa Rosa",
      tipo: "empresa", inadimplente: false, inadimplenciaObs: "", obs: "Contrato mensal de manutenção da frota.", criadoEm: "2024-08-20T09:00:00" },
    { id: "CLI-0339", nome: "Roberto Schneider", doc: "102.553.879-04", whatsapp: "(45) 99934-7788", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: true, inadimplenciaObs: "OS-2026-0371 com R$ 980,00 em aberto desde 10/11/2026.", obs: "", criadoEm: "2025-06-02T16:00:00" },
    { id: "CLI-0338", nome: "Ana Paula Lima", doc: "073.118.229-41", whatsapp: "(45) 99821-4433", email: "", cidade: "Marechal Cândido Rondon",
      tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "", criadoEm: "2025-11-02T11:00:00" }
  ];

  /* ---------- Veículos ----------
     km: quilometragem atual (atualizada pelas OS). revisao: próxima revisão (data e/ou km), usada nos lembretes. */
  function vei(id, placa, veiculo, ano, motor, km, clienteId, revisao) {
    return { id: id, placa: placa, veiculo: veiculo, ano: ano, motor: motor, km: km, clienteId: clienteId,
      revisao: revisao || { data: "", km: "" }, obs: "", criadoEm: "2025-01-10T08:00:00" };
  }
  var VEI_EXEMPLOS = [
    vei("VEI-0418", "ABC-1D23", "VW Gol MSI", "2019", "1.6 Flex", "84.200", "CLI-0342", { data: "2026-12-20", km: "90.000" }),
    vei("VEI-0417", "RDO-4E89", "Chevrolet Onix LT", "2021", "1.0 Turbo", "51.900", "CLI-0341", { data: "2027-05-10", km: "60.000" }),
    vei("VEI-0416", "BXY-9A12", "Fiat Strada Freedom", "2022", "1.3 Firefly", "63.450", "CLI-0339", { data: "2027-02-01", km: "70.000" }),
    vei("VEI-0415", "MCR-4F18", "Fiat Uno Way", "2014", "1.0 Fire Flex", "132.800", "CLI-0342", { data: "2026-12-28", km: "" }),
    vei("VEI-0414", "MCR-7C31", "VW Saveiro", "2017", "1.6 MSI", "198.200", "CLI-0340", { data: "2026-12-15", km: "200.000" }),
    vei("VEI-0413", "MCR-1A22", "VW Delivery 9.170", "2019", "3.8 Diesel", "245.300", "CLI-0340"),
    vei("VEI-0412", "MCR-3B45", "VW Delivery 11.180", "2020", "3.8 Diesel", "187.900", "CLI-0340"),
    vei("VEI-0411", "MCR-5C67", "Fiat Strada", "2021", "1.4 Fire", "98.400", "CLI-0340"),
    vei("VEI-0410", "MCR-8D90", "Fiat Fiorino", "2018", "1.4 Evo", "156.700", "CLI-0340"),
    vei("VEI-0409", "MCR-2E13", "Mercedes-Benz Accelo 815", "2016", "4.8 Diesel", "312.600", "CLI-0340"),
    vei("VEI-0408", "ABC-8F40", "Hyundai HB20", "2019", "1.0 Flex", "96.700", "CLI-0338")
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
  function saveVei(list) { localStorage.setItem(VEI_KEY, JSON.stringify(list)); }
  function loadVei() {
    var lista = loadKey(VEI_KEY, VEI_EXEMPLOS, "id");
    // Migração: versões anteriores guardavam os veículos dentro do cadastro do cliente
    var clientes = loadCli(), mudou = false;
    clientes.forEach(function (c) {
      if (!Array.isArray(c.veiculos)) return;
      c.veiculos.forEach(function (v) {
        if (!v.placa || lista.some(function (x) { return normPlaca(x.placa) === normPlaca(v.placa); })) return;
        lista.unshift({ id: nextVeiCode(lista), placa: v.placa, veiculo: v.veiculo || "", ano: v.ano || "", motor: "", km: "",
          clienteId: c.id, revisao: { data: "", km: "" }, obs: "", criadoEm: c.criadoEm || "" });
      });
      delete c.veiculos;
      mudou = true;
    });
    if (mudou) { saveCli(clientes); saveVei(lista); }
    return lista;
  }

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
  function nextVeiCode(list) {
    var max = list.reduce(function (m, v) { return Math.max(m, parseInt(String(v.id).split("-")[1], 10) || 0); }, 0);
    return "VEI-" + String(max + 1).padStart(4, "0");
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
  // Veículos do cliente (cadastro de veículos)
  function veiculosDoCliente(c, veiculos) {
    if (!c) return [];
    return (veiculos || loadVei()).filter(function (v) { return v.clienteId === c.id; });
  }
  // OS do cliente (pelo nome, WhatsApp ou placa de um veículo dele), da mais recente para a mais antiga
  function ordensDoCliente(c, ordens, veiculos) {
    var placas = veiculosDoCliente(c, veiculos).map(function (v) { return normPlaca(v.placa); });
    return (ordens || load()).filter(function (o) {
      return mesmoCliente(c, o.cliente, o.whatsapp) || (!!o.placa && placas.indexOf(normPlaca(o.placa)) !== -1);
    }).sort(maisRecente);
  }
  function maisRecente(a, b) { return String(b.criadaEm || "").localeCompare(String(a.criadaEm || "")); }

  /* ---------- Veículo × OS ---------- */
  function veiculoPorPlaca(placa, veiculos) {
    var p = normPlaca(placa);
    if (p.length !== 7) return null;
    return (veiculos || loadVei()).filter(function (v) { return normPlaca(v.placa) === p; })[0] || null;
  }
  // Histórico de manutenção: todas as OS da placa, da mais recente para a mais antiga
  function ordensDoVeiculo(v, ordens) {
    var p = normPlaca(v.placa);
    return (ordens || load()).filter(function (o) { return normPlaca(o.placa) === p; }).sort(maisRecente);
  }
  function kmNum(km) { return parseInt(soDigitos(km), 10) || 0; }
  function fmtKm(n) { return n ? Number(n).toLocaleString("pt-BR") : ""; }
  // Km atual: o maior entre o cadastro e as OS do veículo
  function kmAtual(v, ordens) {
    return ordensDoVeiculo(v, ordens).reduce(function (m, o) { return Math.max(m, kmNum(o.km)); }, kmNum(v.km));
  }
  // Orçamento ligado à OS
  function orcDaOs(o, orcs) {
    orcs = orcs || loadOrc();
    return (o.orcamento && find(orcs, "codigo", o.orcamento)) || find(orcs, "os", o.os) || null;
  }
  /* Revisão próxima: data nos próximos 30 dias (ou vencida) ou faltando até 1.000 km */
  function revisaoProxima(v, ordens) {
    var r = v.revisao || {};
    if (r.data) {
      var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      var dias = (new Date(r.data + "T00:00:00") - hoje) / 86400000;
      if (dias <= 30) return true;
    }
    return !!r.km && kmNum(r.km) - kmAtual(v, ordens) <= 1000;
  }

  /* O veículo da OS/orçamento entra no cadastro (ou é atualizado: dono, ano, km) */
  function registrarVeiculo(d, clienteId, em) {
    if (!d || normPlaca(d.placa).length !== 7) return null;
    var lista = loadVei();
    var v = veiculoPorPlaca(d.placa, lista);
    if (!v) {
      v = { id: nextVeiCode(lista), placa: d.placa, veiculo: d.veiculo || "", ano: d.ano || "", motor: "", km: d.km || "",
        clienteId: clienteId || null, revisao: { data: "", km: "" }, obs: "", criadoEm: em || "" };
      lista.unshift(v);
    } else {
      if (!v.clienteId && clienteId) v.clienteId = clienteId;
      if (!v.ano && d.ano) v.ano = d.ano;
      if (!v.veiculo && d.veiculo) v.veiculo = d.veiculo;
      if (kmNum(d.km) > kmNum(v.km)) v.km = fmtKm(kmNum(d.km));
    }
    saveVei(lista);
    return v;
  }

  /* Ao salvar uma OS ou criar um orçamento: cliente novo entra no cadastro, e o veículo também */
  function registrarCliente(d, em) {
    if (!d || !d.cliente) return null;
    var lista = loadCli();
    var c = clienteDe(d, lista);
    // Veículo já cadastrado: o dono dele é o cliente (ex.: OS aberta com outro nome/telefone da mesma empresa)
    if (!c) {
      var v = veiculoPorPlaca(d.placa);
      if (v && v.clienteId) c = find(lista, "id", v.clienteId) || null;
    }
    if (!c) {
      c = { id: nextCliCode(lista), nome: d.cliente, doc: "", whatsapp: d.whatsapp || "", email: "", cidade: "",
        tipo: "particular", inadimplente: false, inadimplenciaObs: "", obs: "", criadoEm: em };
      lista.push(c);
      saveCli(lista);
    }
    registrarVeiculo(d, c.id, em);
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
    load: load, save: save, loadOrc: loadOrc, saveOrc: saveOrc, loadCli: loadCli, saveCli: saveCli,
    loadVei: loadVei, saveVei: saveVei, find: find,
    nextOsCode: nextOsCode, nextOrcCode: nextOrcCode, nextCliCode: nextCliCode, nextVeiCode: nextVeiCode,
    soDigitos: soDigitos, normPlaca: normPlaca, kmNum: kmNum, fmtKm: fmtKm,
    clienteDe: clienteDe, ordensDoCliente: ordensDoCliente, veiculosDoCliente: veiculosDoCliente,
    veiculoPorPlaca: veiculoPorPlaca, ordensDoVeiculo: ordensDoVeiculo, kmAtual: kmAtual, orcDaOs: orcDaOs,
    revisaoProxima: revisaoProxima, registrarVeiculo: registrarVeiculo, registrarCliente: registrarCliente,
    somaItens: somaItens, totalOrc: totalOrc, totalAdicionais: totalAdicionais, orcVencido: orcVencido, bloqueioEtapa: bloqueioEtapa, eventosOrc: eventosOrc
  };
})();
