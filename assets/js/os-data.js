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

  // pecaId: peça do estoque (somente para tipo "peca")
  function item(tipo, descricao, qtd, valor, pecaId) {
    var it = { tipo: tipo, descricao: descricao, qtd: qtd, valor: valor };
    if (pecaId) it.pecaId = pecaId;
    return it;
  }

  var ORC_EXEMPLOS = [
    { codigo: "ORC-0198", cliente: "Paulo Henrique", whatsapp: "(45) 99955-2101", veiculo: "Ford Ka", ano: "2016", placa: "MCR-2B19",
      servico: "Carga e partida", validade: "2026-12-13", situacao: "aguardando", os: null, criadoEm: "2026-12-06T10:20:00",
      obs: "Cliente relata dificuldade na partida pela manhã.",
      itens: [item("peca", "Bateria 60Ah", 1, 420, "PEC-0009"), item("servico", "Teste de alternador", 1, 120)] },
    { codigo: "ORC-0197", cliente: "Ana Paula Lima", whatsapp: "(45) 99821-4433", veiculo: "Hyundai HB20", ano: "2019", placa: "ABC-8F40",
      servico: "Motor e transmissão", validade: "2026-12-12", situacao: "aprovado", os: "OS-2026-0408", criadoEm: "2026-12-02T14:40:00", aprovadoEm: "2026-12-04T18:10:00",
      obs: "",
      itens: [item("peca", "Kit correia dentada", 1, 520, "PEC-0008"), item("peca", "Bomba d'água", 1, 340, "PEC-0007"), item("servico", "Instalação", 1, 320)] },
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
  function loadOrc() {
    var lista = loadKey(ORC_KEY, ORC_EXEMPLOS, "codigo");
    // Orçamentos de exemplo gravados antes do estoque: liga as peças ao cadastro de peças
    lista.forEach(function (o) {
      var mapa = VINCULO_EXEMPLOS[o.codigo];
      if (!mapa) return;
      (o.itens || []).forEach(function (it) {
        if (it.tipo === "peca" && !it.pecaId && mapa[it.descricao]) it.pecaId = mapa[it.descricao];
      });
    });
    return lista;
  }
  var VINCULO_EXEMPLOS = {
    "ORC-0198": { "Bateria 60Ah": "PEC-0009" },
    "ORC-0197": { "Kit correia dentada": "PEC-0008", "Bomba d'água": "PEC-0007" }
  };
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

  /* =========================================================
     Estoque de peças
     A quantidade em estoque é a soma das movimentações (entradas − saídas): o saldo nunca fica
     diferente do histórico. Peças usadas numa OS saem do estoque ao salvar a OS e voltam se forem retiradas.
     ========================================================= */
  var PECA_KEY = "ivan_pecas";
  var MOV_KEY = "ivan_mov";

  var CATEGORIAS = ["Carga e partida", "Injeção eletrônica", "Freios", "Motor e transmissão", "Suspensão",
    "Arrefecimento", "Elétrica e iluminação", "Filtros e lubrificantes", "Outros"];
  var SITUACAO_ESTOQUE = { zero: "Sem estoque", critico: "Crítico", baixo: "Estoque baixo", normal: "Normal" };
  var MOTIVOS = {
    entrada: { compra: "Compra / nota fiscal", devolucao: "Devolução de cliente", ajuste: "Ajuste de inventário", retorno: "Retorno de OS" },
    saida: { venda: "Venda no balcão", perda: "Perda ou avaria", uso: "Uso interno da oficina", ajuste: "Ajuste de inventário", os: "Usada em OS" }
  };
  // Etapas em que as peças do orçamento aprovado já estão no veículo (saem do estoque)
  var CONSOME_ORC = ["conserto", "pronto", "entregue"];

  function peca(id, codigo, descricao, categoria, min, preco, local) {
    return { id: id, codigo: codigo, descricao: descricao, categoria: categoria, min: min, preco: preco, local: local || "", criadoEm: "2026-09-01T08:00:00" };
  }
  var PECA_EXEMPLOS = [
    peca("PEC-0012", "PC-ALT-09", "Regulador de voltagem Bosch 14V", "Carga e partida", 4, 185, "Prateleira A2"),
    peca("PEC-0011", "PC-INJ-14", "Jogo de velas NGK Iridium (4 un)", "Injeção eletrônica", 5, 210, "Prateleira B1"),
    peca("PEC-0010", "PC-FR-24", "Jogo de pastilha de freio dianteira", "Freios", 4, 160, "Prateleira C3"),
    peca("PEC-0009", "PC-BAT-60", "Bateria Moura 60Ah 12V", "Carga e partida", 3, 490, "Depósito"),
    peca("PEC-0008", "PC-COR-11", "Kit correia dentada Hyundai HB20 1.0", "Motor e transmissão", 2, 520, "Prateleira D1"),
    peca("PEC-0007", "PC-BOM-07", "Bomba d'água Hyundai HB20 1.0", "Arrefecimento", 2, 340, "Prateleira D2"),
    peca("PEC-0006", "PC-MP-03", "Kit reparo motor de partida (escovas)", "Carga e partida", 2, 145, "Prateleira A3"),
    peca("PEC-0005", "PC-OL-51", "Óleo 5W30 sintético (1 litro)", "Filtros e lubrificantes", 20, 52, "Prateleira E1"),
    peca("PEC-0004", "PC-FO-12", "Filtro de óleo Tecfil PSL 55", "Filtros e lubrificantes", 6, 38, "Prateleira E2")
  ];

  function mov(id, pecaId, tipo, qtd, custo, motivo, em, os, obs) {
    return { id: id, pecaId: pecaId, tipo: tipo, qtd: qtd, custo: custo || 0, motivo: motivo, em: em, os: os || null, obs: obs || "" };
  }
  var NF = "NF 4821 · Distribuidora Oeste Peças";
  var MOV_EXEMPLOS = [
    mov("MOV-0001", "PEC-0006", "entrada", 2, 96, "compra", "2026-09-15T09:00:00", null, "NF 4390 · Auto Peças Rondon"),
    mov("MOV-0002", "PEC-0009", "entrada", 4, 345, "compra", "2026-10-02T10:30:00", null, "NF 4512 · Moura Baterias"),
    mov("MOV-0003", "PEC-0012", "entrada", 6, 112, "compra", "2026-10-14T08:40:00", null, NF),
    mov("MOV-0004", "PEC-0011", "entrada", 10, 128, "compra", "2026-10-20T14:10:00", null, NF),
    mov("MOV-0005", "PEC-0009", "saida", 2, 0, "venda", "2026-10-29T16:20:00"),
    mov("MOV-0006", "PEC-0005", "entrada", 48, 31, "compra", "2026-11-01T09:15:00", null, "NF 4702 · Lubrificantes Paraná"),
    mov("MOV-0007", "PEC-0004", "entrada", 20, 19, "compra", "2026-11-01T09:15:00", null, "NF 4702 · Lubrificantes Paraná"),
    mov("MOV-0008", "PEC-0010", "entrada", 12, 88, "compra", "2026-11-03T11:00:00", null, NF),
    mov("MOV-0009", "PEC-0012", "saida", 2, 0, "venda", "2026-11-08T15:45:00"),
    mov("MOV-0010", "PEC-0008", "entrada", 3, 330, "compra", "2026-11-12T10:00:00", null, "NF 4755 · Hyundai Peças Cascavel"),
    mov("MOV-0011", "PEC-0007", "entrada", 2, 215, "compra", "2026-11-12T10:00:00", null, "NF 4755 · Hyundai Peças Cascavel"),
    mov("MOV-0012", "PEC-0009", "saida", 1, 0, "venda", "2026-11-18T08:30:00"),
    mov("MOV-0013", "PEC-0010", "saida", 1, 0, "venda", "2026-11-21T17:10:00"),
    mov("MOV-0014", "PEC-0006", "saida", 2, 0, "venda", "2026-11-25T11:20:00"),
    mov("MOV-0015", "PEC-0012", "saida", 2, 0, "venda", "2026-11-27T09:50:00"),
    mov("MOV-0016", "PEC-0005", "saida", 12, 0, "venda", "2026-11-29T10:00:00"),
    mov("MOV-0017", "PEC-0004", "saida", 6, 0, "venda", "2026-11-29T10:00:00"),
    mov("MOV-0018", "PEC-0011", "saida", 1, 0, "venda", "2026-11-30T16:00:00"),
    mov("MOV-0019", "PEC-0008", "saida", 1, 0, "os", "2026-12-05T08:30:00", "OS-2026-0408"),
    mov("MOV-0020", "PEC-0007", "saida", 1, 0, "os", "2026-12-05T08:30:00", "OS-2026-0408")
  ];

  function loadPecas() { return loadKey(PECA_KEY, PECA_EXEMPLOS, "id"); }
  function savePecas(list) { localStorage.setItem(PECA_KEY, JSON.stringify(list)); }
  function loadMov() { return loadKey(MOV_KEY, MOV_EXEMPLOS, "id"); }
  function saveMov(list) { localStorage.setItem(MOV_KEY, JSON.stringify(list)); }
  function nextPecaId(list) {
    var max = list.reduce(function (m, p) { return Math.max(m, parseInt(String(p.id).split("-")[1], 10) || 0); }, 0);
    return "PEC-" + String(max + 1).padStart(4, "0");
  }
  function nextMovId(list) {
    var max = list.reduce(function (m, x) { return Math.max(m, parseInt(String(x.id).split("-")[1], 10) || 0); }, 0);
    return "MOV-" + String(max + 1).padStart(4, "0");
  }
  function normCodigo(v) { return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function pecaPorCodigo(codigo, pecas) {
    var c = normCodigo(codigo);
    return c ? (pecas || loadPecas()).filter(function (p) { return normCodigo(p.codigo) === c; })[0] || null : null;
  }

  // Movimentações de uma peça, da mais antiga para a mais recente
  function movsDaPeca(pecaId, movs) {
    return (movs || loadMov()).filter(function (m) { return m.pecaId === pecaId; }).sort(function (a, b) {
      return String(a.em).localeCompare(String(b.em)) || String(a.id).localeCompare(String(b.id));
    });
  }
  function saldo(pecaId, movs) {
    return (movs || loadMov()).reduce(function (t, m) {
      return m.pecaId !== pecaId ? t : t + (m.tipo === "entrada" ? 1 : -1) * (Number(m.qtd) || 0);
    }, 0);
  }
  // Custo médio ponderado: cada entrada com custo recalcula a média
  function custoMedio(pecaId, movs) {
    var qtd = 0, custo = 0;
    movsDaPeca(pecaId, movs).forEach(function (m) {
      var q = Number(m.qtd) || 0;
      if (m.tipo === "entrada") {
        var c = Number(m.custo) > 0 ? Number(m.custo) : custo;
        custo = qtd + q > 0 ? (Math.max(qtd, 0) * custo + q * c) / (Math.max(qtd, 0) + q) : c;
        qtd += q;
      } else {
        qtd -= q;
      }
    });
    return Math.round(custo * 100) / 100;
  }
  // Situação da peça: sem estoque, crítico (menos da metade do mínimo), baixo (abaixo do mínimo) ou normal
  function situacaoEstoque(qtd, min) {
    min = Number(min) || 0;
    if (qtd <= 0) return "zero";
    if (qtd < min / 2) return "critico";
    if (qtd < min) return "baixo";
    return "normal";
  }

  // Registra uma movimentação (entrada ou saída). Retorna a movimentação gravada.
  function registrarMov(dados) {
    var movs = loadMov();
    var m = mov(nextMovId(movs), dados.pecaId, dados.tipo, Number(dados.qtd) || 0, Number(dados.custo) || 0,
      dados.motivo, dados.em, dados.os, dados.obs);
    movs.unshift(m);
    saveMov(movs);
    return m;
  }

  /* ---------- Peças nas OS ---------- */
  function somarPecas(destino, itens) {
    (itens || []).forEach(function (it) {
      if (it.tipo === "peca" && it.pecaId) destino[it.pecaId] = (destino[it.pecaId] || 0) + (Number(it.qtd) || 0);
    });
    return destino;
  }
  // Quanto de cada peça já saiu do estoque para a OS (saídas − retornos)
  function consumoOs(osCode, movs) {
    var r = {};
    if (!osCode) return r;
    (movs || loadMov()).forEach(function (m) {
      if (m.os !== osCode) return;
      r[m.pecaId] = (r[m.pecaId] || 0) + (m.tipo === "saida" ? 1 : -1) * (Number(m.qtd) || 0);
    });
    return r;
  }
  /* Quanto de cada peça a OS deve ter usado:
     peças adicionadas na OS + peças do orçamento aprovado a partir do conserto.
     Em "Aguardando peça" as peças do orçamento que já saíram continuam fora (nada sai nem volta). */
  function consumoDesejado(os, orc, movs) {
    var d = somarPecas({}, os.adicionais);
    var aprovado = orc && orc.situacao === "aprovado" ? orc : null;
    if (!aprovado) return d;
    var doOrc = somarPecas({}, aprovado.itens);
    if (CONSOME_ORC.indexOf(os.status) !== -1) {
      Object.keys(doOrc).forEach(function (id) { d[id] = (d[id] || 0) + doOrc[id]; });
    } else if (os.status === "peca") {
      var atual = consumoOs(os.os, movs);
      Object.keys(doOrc).forEach(function (id) {
        var jaSaiu = Math.max(0, (atual[id] || 0) - (d[id] || 0));
        d[id] = (d[id] || 0) + Math.min(doOrc[id], jaSaiu);
      });
    }
    return d;
  }
  // Diferença entre o que a OS deve usar e o que já saiu: positivo = vai sair, negativo = volta ao estoque
  function diferencaEstoque(os, orc, movs) {
    movs = movs || loadMov();
    var desejado = consumoDesejado(os, orc, movs), atual = consumoOs(os.os, movs);
    var ids = Object.keys(desejado).concat(Object.keys(atual).filter(function (id) { return !(id in desejado); }));
    return ids.map(function (id) { return { pecaId: id, delta: (desejado[id] || 0) - (atual[id] || 0), total: desejado[id] || 0 }; })
      .filter(function (x) { return x.delta !== 0; });
  }
  /* Peças sem estoque suficiente para salvar a OS como está. Lista vazia = pode salvar. */
  function faltaEstoque(os, orc) {
    var movs = loadMov(), pecas = loadPecas();
    return diferencaEstoque(os, orc, movs).filter(function (x) { return x.delta > 0; }).map(function (x) {
      var p = find(pecas, "id", x.pecaId);
      var tem = saldo(x.pecaId, movs);
      return tem >= x.delta || !p ? null : { peca: p, precisa: x.delta, disponivel: Math.max(0, tem) };
    }).filter(Boolean);
  }
  function textoFalta(falta) {
    return falta.map(function (x) {
      return x.peca.descricao + " (" + x.peca.codigo + "): precisa de " + x.precisa + ", há " + x.disponivel + " em estoque";
    }).join("; ");
  }
  /* Aplica no estoque as peças da OS (saídas e retornos). Chamar depois de salvar a OS. */
  function baixarEstoque(os, orc, em) {
    var movs = loadMov();
    var difs = diferencaEstoque(os, orc, movs);
    var r = { saidas: 0, retornos: 0 };
    difs.forEach(function (x) {
      var saida = x.delta > 0;
      movs.unshift(mov(nextMovId(movs), x.pecaId, saida ? "saida" : "entrada", Math.abs(x.delta),
        saida ? 0 : custoMedio(x.pecaId, movs), saida ? "os" : "retorno", em, os.os));
      if (saida) r.saidas += x.delta; else r.retornos -= x.delta;
    });
    if (difs.length) saveMov(movs);
    return r;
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
    somaItens: somaItens, totalOrc: totalOrc, totalAdicionais: totalAdicionais, orcVencido: orcVencido, bloqueioEtapa: bloqueioEtapa, eventosOrc: eventosOrc,
    // Estoque
    CATEGORIAS: CATEGORIAS, SITUACAO_ESTOQUE: SITUACAO_ESTOQUE, MOTIVOS: MOTIVOS, CONSOME_ORC: CONSOME_ORC,
    PECA_EXEMPLOS: PECA_EXEMPLOS, MOV_EXEMPLOS: MOV_EXEMPLOS,
    loadPecas: loadPecas, savePecas: savePecas, loadMov: loadMov, saveMov: saveMov, nextPecaId: nextPecaId,
    normCodigo: normCodigo, pecaPorCodigo: pecaPorCodigo, movsDaPeca: movsDaPeca, saldo: saldo, custoMedio: custoMedio,
    situacaoEstoque: situacaoEstoque, registrarMov: registrarMov, consumoOs: consumoOs, consumoDesejado: consumoDesejado,
    faltaEstoque: faltaEstoque, textoFalta: textoFalta, baixarEstoque: baixarEstoque
  };
})();
