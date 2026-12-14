// Testes das funções de assinatura (Mercado Pago simulado, sem internet)
import crypto from "node:crypto";
import { avisoAutentico, manifesto, mudancaPorPreapproval, mudancaPorPagamento, PRECO, MESES, corpoPreferencia, mudancaPorPagamentoAvulso, mudancaPorEstorno, recompensaIndicacao } from "../supabase/functions/_shared/regras.js";
import { processarAviso, pedidoDoApp } from "../supabase/functions/_shared/acoes.js";
import { vencimentosAmanha, mensagem, hojeBrasil, amanhaDe, totalFatura, dinheiro, avisoReuniao } from "../supabase/functions/_shared/avisos.js";

let falhas = 0;
const ok = (c, m) => { if (!c) falhas++; console.log((c ? "✅ " : "❌ ") + m); };
const FAM = "11111111-2222-3333-4444-555555555555";
const SEGREDO = "segredo-de-teste";
const assinar = (dataId, reqId, ts) => "ts=" + ts + ",v1=" + crypto.createHmac("sha256", SEGREDO).update(manifesto({ dataId, xRequestId: reqId, ts })).digest("hex");

// ---------- aviso autêntico ----------
{
  const h = assinar("abc123", "req-1", "1731500000");
  ok(await avisoAutentico({ xSignature: h, xRequestId: "req-1", dataId: "abc123", segredo: SEGREDO }), "aviso com assinatura certa é aceito");
  ok(!(await avisoAutentico({ xSignature: h, xRequestId: "req-1", dataId: "abc123", segredo: "outro" })), "assinatura com segredo errado é recusada");
  ok(!(await avisoAutentico({ xSignature: h, xRequestId: "req-1", dataId: "zzz", segredo: SEGREDO })), "aviso adulterado (outro id) é recusado");
  ok(!(await avisoAutentico({ xSignature: null, xRequestId: "req-1", dataId: "abc123", segredo: SEGREDO })), "aviso sem assinatura é recusado");
  ok(!(await avisoAutentico({ xSignature: h, xRequestId: "req-1", dataId: "abc123", segredo: "" })), "sem segredo configurado, nada é aceito");
  ok(await avisoAutentico({ xSignature: assinar("abc123", "r", "1"), xRequestId: "r", dataId: "ABC123", segredo: SEGREDO }), "id com letras maiúsculas é comparado em minúsculas (regra do Mercado Pago)");
}

// ---------- mudanças ----------
const agora = new Date("2026-11-13T12:00:00Z");
{
  const pend = { status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: "pre-1" };
  const a = mudancaPorPreapproval({ id: "pre-1", status: "authorized" }, pend, agora);
  ok(a?.status === "ativa" && new Date(a.valido_ate) - agora === 2 * 864e5, "assinatura autorizada: libera na hora (2 dias até a 1ª cobrança confirmar)");
  ok(mudancaPorPreapproval({ id: "pre-1", status: "authorized" }, { status: "cortesia" }, agora) === null, "família cortesia não é mexida");
  ok(mudancaPorPreapproval({ id: "pre-velha", status: "cancelled" }, { status: "ativa", mp_preapproval_id: "pre-1" }, agora) === null, "cancelamento de uma assinatura antiga não cancela a atual");
  ok(mudancaPorPreapproval({ id: "pre-1", status: "cancelled" }, { status: "ativa", mp_preapproval_id: "pre-1", valido_ate: "2026-12-14T00:00:00Z" }, agora)?.status === "cancelada", "cancelou no Mercado Pago: fica cancelada (mantém o prazo pago)");
  ok(mudancaPorPreapproval({ id: "pre-1", status: "pending" }, pend, agora) === null, "assinatura ainda pendente não muda nada");

  const ativa = { status: "ativa", valido_ate: "2026-11-15T12:00:00Z", pago: false, mp_preapproval_id: "pre-1" };
  const ap = { id: 9, preapproval_id: "pre-1", debit_date: "2026-11-13T12:00:00Z", payment: { status: "approved" } };
  const p1 = mudancaPorPagamento(ap, ativa);
  ok(p1?.pago === true && p1.valido_ate === "2026-12-14T12:00:00.000Z", "cobrança aprovada: válido por 1 mês + 1 dia de folga " + p1?.valido_ate);
  const p2 = mudancaPorPagamento(ap, { ...ativa, ...p1 });
  ok(p2.valido_ate === p1.valido_ate, "o mesmo aviso chegando 2 vezes não dá mês a mais");
  ok(mudancaPorPagamento({ ...ap, payment: { status: "rejected" } }, ativa)?.status === "atrasada", "cobrança recusada: fica atrasada (a tolerância de 7 dias começa no fim do prazo)");
  ok(mudancaPorPagamento(ap, { status: "cortesia" }) === null, "cobrança não mexe em família cortesia");
  ok(mudancaPorPagamento(ap, { ...ativa, status: "cancelada" })?.status === "cancelada", "cobrança aprovada depois de cancelar não reativa (só estende o prazo)");
}

// ---------- R$ 19,90 a cada 3 meses: corpo do pagamento ----------
{
  const c = corpoPreferencia({ familiaId: FAM, email: "a@b.com", appUrl: "https://app.useplinc.com.br/" });
  ok(PRECO === 19.9 && MESES === 3 && c.items.length === 1 && c.items[0].unit_price === 19.9 && c.items[0].currency_id === "BRL" && c.items[0].quantity === 1,
    "pagamento: R$ 19,90, em reais, um item só");
  ok(c.external_reference === FAM && c.payer.email === "a@b.com" && c.back_urls.success === "https://app.useplinc.com.br/?assinatura=retorno" && c.auto_return === "approved" && c.payment_methods.installments === 1,
    "pagamento: ligado à família, à vista, e volta para o app depois");
  ok(!("auto_recurring" in c) && c.items[0].title.includes("3 meses"), "pagamento: não é assinatura recorrente (não cobra sozinho) e diz que vale 3 meses");
  ok(corpoPreferencia({ familiaId: FAM, email: "a@b.com", appUrl: "https://x.com/", bonus: true }).items[0].title.includes("4 meses"), "indicação: o título mostra que o 1º pagamento vale 4 meses");
}

// ---------- R$ 19,90 a cada 3 meses: prazos ----------
{
  const pg = { id: 501, status: "approved", date_approved: "2026-12-07T15:00:00Z", transaction_amount: 19.9, currency_id: "BRL", external_reference: FAM };
  const pend = { status: "pendente", valido_ate: null, pago: false, plano: "trimestral" };
  const m1 = mudancaPorPagamentoAvulso(pg, pend);
  ok(m1.campos.status === "ativa" && m1.campos.pago && m1.campos.valido_ate.startsWith("2027-03-07"), "1º pagamento em 07/12: vale até 07/03 " + m1.campos.valido_ate);
  const renovaCedo = mudancaPorPagamentoAvulso({ ...pg, date_approved: "2027-02-20T10:00:00Z" }, { status: "ativa", pago: true, valido_ate: "2027-03-07T15:00:00.000Z" });
  ok(renovaCedo.campos.valido_ate.startsWith("2027-06-07") && renovaCedo.periodo.inicio.startsWith("2027-03-07"), "renovou antes de vencer: os 3 meses somam no fim do prazo (não perde dias)");
  const renovaTarde = mudancaPorPagamentoAvulso({ ...pg, date_approved: "2027-03-10T10:00:00Z" }, { status: "ativa", pago: true, valido_ate: "2027-03-07T15:00:00.000Z" });
  ok(renovaTarde.campos.valido_ate.startsWith("2027-06-10"), "renovou na tolerância (depois de vencer): conta 3 meses a partir do pagamento");
  const ind = mudancaPorPagamentoAvulso(pg, pend, { indicada: true });
  ok(ind.bonus && ind.campos.valido_ate.startsWith("2027-04-07"), "família indicada: 1º pagamento vale 4 meses");
  ok(!mudancaPorPagamentoAvulso(pg, { ...pend, pago: true }, { indicada: true }).bonus, "bônus de indicação só no 1º pagamento");
  ok(mudancaPorPagamentoAvulso(pg, { status: "cortesia" }) === null && mudancaPorPagamentoAvulso({ ...pg, status: "pending" }, pend) === null, "cortesia e pagamento pendente (Pix não pago) não mudam nada");
  const est = mudancaPorEstorno({ inicio: "2027-03-07T15:00:00.000Z", fim: "2027-06-07T15:00:00.000Z" }, { status: "ativa", valido_ate: "2027-06-07T15:00:00.000Z" });
  ok(est.valido_ate.startsWith("2027-03-07"), "estorno: tira exatamente os 3 meses daquele pagamento");
  ok(mudancaPorEstorno({ inicio: "a", fim: "b", estornado_em: "x" }, { status: "ativa", valido_ate: "2027-06-07T00:00:00Z" }) === null, "estorno repetido não tira de novo");
  const agora = new Date("2027-01-10T12:00:00Z");
  ok(recompensaIndicacao({ status: "ativa", pago: true, valido_ate: "2027-02-01T00:00:00Z" }, agora).valido_ate.startsWith("2027-03-01"), "quem indicou ganha 1 mês no fim do prazo");
  ok(recompensaIndicacao({ status: "cortesia" }, agora) === null && recompensaIndicacao({ status: "pendente", pago: false }, agora) === null, "quem indicou só ganha se for família pagante");
}

// ---------- aviso (webhook) de ponta a ponta ----------
function banco(inicial) {
  const tab = { [FAM]: { ...inicial } }; const gravados = [];
  return { tab, gravados, lerAssinatura: async (f) => tab[f] || null, gravarAssinatura: async (f, c) => { gravados.push(c); Object.assign(tab[f], c); } };
}
{
  const b = banco({ status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: "pre-1" });
  let chamadas = 0;
  // Datas relativas a hoje (com data fixa o teste quebrava sozinho quando o calendário passava dela).
  const debito = new Date(Date.now() - 1 * 864e5);
  const esperado = new Date(debito); esperado.setUTCMonth(esperado.getUTCMonth() + 1); esperado.setUTCDate(esperado.getUTCDate() + 1);
  const mp = async (cam) => { chamadas++; if (cam === "/preapproval/pre-1") return { id: "pre-1", status: "authorized", external_reference: FAM }; if (cam === "/authorized_payments/77") return { id: 77, preapproval_id: "pre-1", debit_date: debito.toISOString(), payment: { status: "approved" } }; throw new Error("inesperado " + cam); };
  const falso = await processarAviso({ tipo: "subscription_preapproval", dataId: "pre-1", xSignature: "ts=1,v1=deadbeef", xRequestId: "x" }, { segredo: SEGREDO, mp, ...b });
  ok(falso.status === 401 && chamadas === 0 && b.gravados.length === 0, "aviso falso: recusado sem consultar nada e sem mexer no banco");
  const r1 = await processarAviso({ tipo: "subscription_preapproval", dataId: "pre-1", xSignature: assinar("pre-1", "x", "5"), xRequestId: "x" }, { segredo: SEGREDO, mp, ...b });
  ok(r1.status === 200 && b.tab[FAM].status === "ativa", "assinou no checkout: aviso libera a família");
  const r2 = await processarAviso({ tipo: "subscription_authorized_payment", dataId: "77", xSignature: assinar("77", "y", "6"), xRequestId: "y" }, { segredo: SEGREDO, mp, ...b });
  ok(r2.status === 200 && b.tab[FAM].pago === true && b.tab[FAM].valido_ate.slice(0, 10) === esperado.toISOString().slice(0, 10), "cobrança aprovada (família achada pela assinatura): pago por 1 mês + 1 dia a partir da cobrança");
  const r3 = await processarAviso({ tipo: "merchant_order", dataId: "1", xSignature: assinar("1", "z", "7"), xRequestId: "z" }, { segredo: SEGREDO, mp, ...b });
  ok(r3.status === 200 && r3.dados === "ignorado", "outros tipos de aviso são ignorados");
}

// ---------- aviso de pagamento avulso, de ponta a ponta ----------
function bancoPag(inicial, extra = {}) {
  const b = banco(inicial); const pags = {}; const inds = extra.indicacoes || [];
  return {
    ...b, pags, inds,
    registrarPagamento: async (r) => { if (pags[r.mp_payment_id]) return false; pags[r.mp_payment_id] = { ...r }; return true; },
    apagarPagamento: async (id) => { delete pags[id]; },
    lerPagamento: async (id) => pags[id] || null,
    marcarEstorno: async (id) => { pags[id].estornado_em = "agora"; },
    indicada: async (f) => inds.some((i) => i.familia_nova === f),
    indicacaoPendente: async (f) => inds.find((i) => i.familia_nova === f && !i.recompensada_em) || null,
    marcarRecompensa: async (id) => { inds.find((i) => i.id === id).recompensada_em = "agora"; }
  };
}
{
  const ORIGEM = "99999999-2222-3333-4444-555555555555";
  const b = bancoPag({ status: "pendente", valido_ate: null, pago: false, plano: "trimestral" }, { indicacoes: [{ id: "i1", familia_origem: ORIGEM, familia_nova: FAM }] });
  b.tab[ORIGEM] = { status: "ativa", pago: true, valido_ate: "2027-01-20T00:00:00.000Z" };
  const pagamentos = {
    "900": { id: 900, status: "approved", date_approved: "2026-12-07T15:00:00Z", transaction_amount: 19.9, currency_id: "BRL", external_reference: FAM },
    "901": { id: 901, status: "approved", date_approved: "2026-12-07T15:00:00Z", transaction_amount: 1, currency_id: "BRL", external_reference: FAM },
    "902": { id: 902, status: "pending", transaction_amount: 19.9, currency_id: "BRL", external_reference: FAM },
    "903": { id: 903, status: "approved", operation_type: "recurring_payment", transaction_amount: 19.9, currency_id: "BRL", external_reference: FAM }
  };
  const mp = async (cam) => { const id = cam.split("/").pop(); if (cam.startsWith("/v1/payments/") && pagamentos[id]) return pagamentos[id]; throw new Error("inesperado " + cam); };
  const aviso = (id, n) => processarAviso({ tipo: "payment", dataId: id, xSignature: assinar(id, "r" + n, String(n)), xRequestId: "r" + n }, { segredo: SEGREDO, mp, ...b });
  ok((await aviso("902", 1)).dados === "aguardando" && b.tab[FAM].status === "pendente", "Pix gerado mas não pago: nada muda");
  ok((await aviso("901", 2)).dados.includes("valor") && b.tab[FAM].status === "pendente", "pagamento com valor errado não libera");
  ok((await aviso("903", 3)).dados === "ignorado" && b.tab[FAM].status === "pendente", "cobrança de assinatura antiga não conta como pagamento avulso");
  const r = await aviso("900", 4);
  ok(r.dados === "atualizado" && b.tab[FAM].status === "ativa" && b.tab[FAM].pago && b.tab[FAM].valido_ate.startsWith("2027-04-07"), "Pix aprovado (família indicada): libera 4 meses " + b.tab[FAM].valido_ate);
  ok(b.tab[ORIGEM].valido_ate.startsWith("2027-02-20") && b.inds[0].recompensada_em, "quem indicou ganhou 1 mês (20/01 → 20/02)");
  const r2 = await aviso("900", 5);
  ok(r2.dados === "repetido" && b.tab[FAM].valido_ate.startsWith("2027-04-07") && b.tab[ORIGEM].valido_ate.startsWith("2027-02-20"), "o mesmo aviso chegando de novo não soma nada");
  pagamentos["900"] = { ...pagamentos["900"], status: "refunded" };
  const r3 = await aviso("900", 6);
  ok(r3.dados === "estornado" && b.tab[FAM].valido_ate.startsWith("2026-12-07"), "estornou: o prazo volta ao que era antes do pagamento");
  ok((await aviso("900", 7)).dados === "sem mudança", "aviso de estorno repetido não tira de novo");
  // gravar falhou: o registro do pagamento é desfeito para o Mercado Pago poder tentar de novo
  const bf = bancoPag({ status: "pendente", valido_ate: null, pago: false });
  bf.gravarAssinatura = async () => { throw new Error("banco fora"); };
  pagamentos["910"] = { id: 910, status: "approved", date_approved: "2026-12-07T15:00:00Z", transaction_amount: 19.9, currency_id: "BRL", external_reference: FAM };
  let erro = null;
  try { await processarAviso({ tipo: "payment", dataId: "910", xSignature: assinar("910", "q", "8"), xRequestId: "q" }, { segredo: SEGREDO, mp, ...bf }); } catch (e) { erro = e; }
  ok(erro && !bf.pags["910"], "banco fora do ar: o pagamento não fica marcado como contado (o Mercado Pago reenvia)");
}

// ---------- pedidos do app ----------
{
  const b = banco({ status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: null, plano: "trimestral" });
  const pedidos = [];
  const mp = async (cam, op = {}) => { pedidos.push({ cam, ...op }); if (op.method === "POST") return { id: "pref-9", init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-9" }; return {}; };
  const deps = (u, papel = "dono") => ({ usuario: async () => u, membro: async () => ({ familia_id: FAM, papel }), mp, appUrl: "https://app.useplinc.com.br/", ...b });
  ok((await pedidoDoApp({ acao: "assinar" }, deps(null))).status === 401, "sem login: recusado");
  ok((await pedidoDoApp({ acao: "assinar", email: "nao-é-email" }, deps({ id: "u1", email: "x" }))).status === 400, "e-mail inválido: pede para conferir");
  const r = await pedidoDoApp({ acao: "assinar", email: "Bia@X.com " }, deps({ id: "u1", email: "bia@x.com" }));
  const post = pedidos.find((p) => p.method === "POST");
  ok(r.status === 200 && r.dados.url.includes("pref_id=pref-9") && post.cam === "/checkout/preferences" && post.body.payer.email === "bia@x.com" && post.body.external_reference === FAM,
    "assinar: cria o pagamento de 3 meses no Mercado Pago (Pix ou cartão) e devolve o link");
  ok(b.tab[FAM].status === "pendente" && b.tab[FAM].mp_email === "bia@x.com", "assinar: só libera quando o Mercado Pago avisar que o pagamento foi aprovado");
  Object.assign(b.tab[FAM], { status: "ativa", pago: true, valido_ate: new Date(Date.now() + 80 * 864e5).toISOString() });
  const cedo = await pedidoDoApp({ acao: "assinar", email: "bia@x.com" }, deps({ id: "u1", email: "bia@x.com" }));
  ok(cedo.status === 409 && cedo.dados.erro.includes("já está pago até"), "renovar com mais de 30 dias pela frente: avisa até quando já está pago");
  Object.assign(b.tab[FAM], { valido_ate: new Date(Date.now() + 10 * 864e5).toISOString() });
  ok((await pedidoDoApp({ acao: "assinar", email: "bia@x.com" }, deps({ id: "u1", email: "bia@x.com" }))).status === 200, "renovar faltando 10 dias: pode");
  pedidos.length = 0;
  const bi = banco({ status: "pendente", valido_ate: null, pago: false, plano: "trimestral" });
  const ri = await pedidoDoApp({ acao: "assinar", email: "a@b.com" }, { ...deps({ id: "u1", email: "a@b.com" }), ...bi, indicada: async () => true });
  ok(ri.dados.bonus && pedidos.find((p) => p.method === "POST").body.items[0].title.includes("4 meses"), "família indicada: o pagamento já mostra 4 meses");
  const bc = banco({ status: "cortesia" });
  ok((await pedidoDoApp({ acao: "assinar" }, { ...deps({ id: "u1", email: "a@b.com" }), ...bc })).status === 409, "família cortesia não precisa pagar");
  // assinatura recorrente antiga: ainda dá para cancelar
  const bv = banco({ status: "ativa", valido_ate: "2026-12-14T12:00:00Z", pago: true, mp_preapproval_id: "pre-9", plano: "mensal" });
  ok((await pedidoDoApp({ acao: "cancelar" }, { ...deps({ id: "u2" }, "membro"), ...bv })).status === 403, "cancelar (assinatura antiga): só o dono da família");
  pedidos.length = 0;
  const c = await pedidoDoApp({ acao: "cancelar" }, { ...deps({ id: "u1" }), ...bv });
  ok(c.status === 200 && pedidos.some((p) => p.method === "PUT" && p.cam === "/preapproval/pre-9" && p.body.status === "cancelled") && bv.tab[FAM].status === "cancelada", "cancelar (assinatura antiga): cancela no Mercado Pago e mantém o acesso até o fim do período");
}

// ---------- avisos de vencimento ----------
{
  const r1 = avisoReuniao("2026-12-01"), r2 = avisoReuniao("2026-12-02"), rj = avisoReuniao("2027-01-01");
  ok(r1 && r1.titulo === "Fechamento de novembro pronto" && r1.url === "?acao=reuniao" && r2 === null && rj.titulo.includes("dezembro"), "dia 1: convite para a reunião do casal sobre o mês que acabou");
  ok(hojeBrasil(new Date("2026-11-17T02:30:00Z")) === "2026-11-16", "avisos: 23h30 de Brasília ainda é o dia anterior");
  ok(amanhaDe("2026-11-30") === "2026-12-01" && amanhaDe("2026-12-31") === "2027-01-01", "avisos: amanhã vira o mês e o ano");
  const F1 = "fam-1", F2 = "fam-2";
  const dados = {
    contas: [
      { id: "luz", familia_id: F1, nome: "Luz", valor: 200, dia_vencimento: 18, variavel: true, ativa: true, inicio: "2026-01-01" },
      { id: "net", familia_id: F1, nome: "Internet", valor: 120, dia_vencimento: 18, ativa: true, inicio: "2026-01-01" },
      { id: "agua", familia_id: F1, nome: "Água", valor: 90, dia_vencimento: 18, ativa: true, inicio: "2026-01-01" },
      { id: "alug", familia_id: F1, nome: "Aluguel", valor: 2000, dia_vencimento: 5, ativa: true, inicio: "2026-01-01" },
      { id: "velha", familia_id: F1, nome: "Academia", valor: 99, dia_vencimento: 18, ativa: false, inicio: "2026-01-01" },
      { id: "spot", familia_id: F1, nome: "Spotify", valor: 22, dia_vencimento: 8, ativa: true, inicio: "2026-01-01", cartao_id: "nu" },
      { id: "cond", familia_id: F2, nome: "Condomínio", valor: 600, dia_vencimento: 18, ativa: true, inicio: "2026-01-01" }
    ],
    pagamentos: [{ conta_id: "agua", competencia: "2026-11-01" }],
    valores_mes: [{ conta_id: "luz", competencia: "2026-11-01", valor: 215.4 }],
    cartoes: [{ id: "nu", familia_id: F1, nome: "Nubank", dia_fechamento: 11, dia_vencimento: 18, ativo: true }],
    faturas_pagas: [],
    gastos: [
      { id: "g1", familia_id: F1, cartao_id: "nu", data: "2026-11-03", valor: 100, parcelas: 1 },
      { id: "g2", familia_id: F1, cartao_id: "nu", data: "2026-09-20", valor: 300, parcelas: 3 },
      { id: "g3", familia_id: F1, cartao_id: "nu", data: "2026-11-15", valor: 50, parcelas: 1 }
    ]
  };
  ok(totalFatura(dados.cartoes[0], "2026-11-01", dados) === 222, "avisos: total da fatura = compras do ciclo + parcela + conta fixa no cartão (100 + 100 + 22)");
  const v = vencimentosAmanha(dados, "2026-11-17");
  const f1 = v.get(F1) || [];
  ok(f1.length === 3 && f1.some((i) => i.nome === "Luz" && i.valor === 215.4) && f1.some((i) => i.nome === "Internet") && f1.some((i) => i.nome === "Fatura Nubank" && i.valor === 222),
    "avisos: vence amanhã e não foi pago (luz com o valor do mês, internet, fatura) " + JSON.stringify(f1));
  ok(!f1.some((i) => ["Água", "Aluguel", "Academia", "Spotify"].includes(i.nome)), "avisos: fora o que já foi pago, o que vence outro dia, o encerrado e o que é cobrado no cartão");
  ok((v.get(F2) || []).length === 1 && v.get(F2)[0].nome === "Condomínio", "avisos: cada família recebe só o que é dela");
  const pago = vencimentosAmanha({ ...dados, faturas_pagas: [{ cartao_id: "nu", competencia: "2026-11-01" }] }, "2026-11-17");
  ok(!(pago.get(F1) || []).some((i) => i.nome === "Fatura Nubank"), "avisos: fatura já paga não é avisada");
  const fev = vencimentosAmanha({ contas: [{ id: "x", familia_id: F1, nome: "Escola", valor: 800, dia_vencimento: 31, ativa: true, inicio: "2026-01-01" }] }, "2027-02-27");
  ok((fev.get(F1) || []).length === 1, "avisos: conta do dia 31 avisa no último dia de fevereiro");
  const m1 = mensagem([{ nome: "Luz", valor: 215.4 }]);
  ok(m1.titulo === "Amanhã vence: Luz" && m1.corpo.startsWith("R$ 215,40"), "avisos: texto de uma conta " + JSON.stringify(m1));
  const m3 = mensagem([{ nome: "Luz", valor: null }, { nome: "Internet", valor: 120 }, { nome: "Fatura Nubank", valor: 1222 }]);
  ok(m3.titulo === "Amanhã vencem 3 contas" && m3.corpo === "Luz, Internet e Fatura Nubank · R$ 1.342,00", "avisos: texto de várias contas " + JSON.stringify(m3));
  const sek = mensagem([{ nome: "Hyra", valor: 8500 }], "SEK");
  ok(sek.corpo.startsWith("8 500,00 kr"), "avisos: família na Suécia recebe o valor em coroas " + JSON.stringify(sek));
  ok(mensagem([{ nome: "Rent", valor: 1200.5 }], "EUR").corpo.startsWith("1200,50 €") || mensagem([{ nome: "Rent", valor: 1200.5 }], "EUR").corpo.startsWith("1 200,50 €"), "avisos: euro no formato europeu");
  ok(mensagem([{ nome: "Luz", valor: 10 }], "XYZ").corpo.startsWith("R$ 10,00"), "avisos: moeda desconhecida cai para real");
}

console.log(falhas ? `\n${falhas} FALHA(S) nas funções` : "\nFunções: tudo certo");
process.exit(falhas ? 1 : 0);
