// Testes das funções de assinatura (Mercado Pago simulado, sem internet)
import crypto from "node:crypto";
import { avisoAutentico, manifesto, mudancaPorPreapproval, mudancaPorPagamento, corpoPreapproval, PRECO, PRECO_ANUAL } from "../supabase/functions/_shared/regras.js";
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

// ---------- corpo da assinatura no Mercado Pago ----------
{
  const c = corpoPreapproval({ familiaId: FAM, email: "a@b.com", appUrl: "https://viegas09.github.io/financas-casal/" });
  ok(c.auto_recurring.transaction_amount === PRECO && PRECO === 19.9 && c.auto_recurring.currency_id === "BRL" && c.auto_recurring.frequency_type === "months" && c.status === "pending",
    "assinatura: R$ 19,90 por mês, em reais, concluída no checkout do Mercado Pago");
  ok(c.external_reference === FAM && c.back_url === "https://viegas09.github.io/financas-casal/?assinatura=retorno", "assinatura ligada à família e volta para o app depois do pagamento");
}

// ---------- plano anual e mês grátis por indicação ----------
{
  const a = corpoPreapproval({ familiaId: FAM, email: "a@b.com", appUrl: "https://x.com/", plano: "anual" });
  ok(a.auto_recurring.frequency === 12 && a.auto_recurring.transaction_amount === PRECO_ANUAL && PRECO_ANUAL === 199 && !a.auto_recurring.free_trial, "anual: R$ 199 a cada 12 meses");
  const g = corpoPreapproval({ familiaId: FAM, email: "a@b.com", appUrl: "https://x.com/", mesGratis: true });
  ok(g.auto_recurring.frequency === 1 && g.auto_recurring.free_trial?.frequency === 1 && g.auto_recurring.free_trial?.frequency_type === "months", "indicação: 1º mês grátis no Mercado Pago");
  const agora = new Date("2026-11-27T12:00:00Z");
  const t = mudancaPorPreapproval({ id: "p", status: "authorized", auto_recurring: { free_trial: { frequency: 1 } } }, { status: "pendente" }, agora);
  ok(t.valido_ate.startsWith("2026-12-28"), "indicação: com o mês grátis, libera o mês inteiro antes da 1ª cobrança");
  const pa = mudancaPorPagamento({ preapproval_id: "p", debit_date: "2026-11-27T12:00:00Z", payment: { status: "approved" } }, { status: "ativa", plano: "anual", mp_preapproval_id: "p" });
  ok(pa.valido_ate.startsWith("2027-11-28"), "anual: pagamento aprovado libera 12 meses");
}

// ---------- aviso (webhook) de ponta a ponta ----------
function banco(inicial) {
  const tab = { [FAM]: { ...inicial } }; const gravados = [];
  return { tab, gravados, lerAssinatura: async (f) => tab[f] || null, gravarAssinatura: async (f, c) => { gravados.push(c); Object.assign(tab[f], c); } };
}
{
  const b = banco({ status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: "pre-1" });
  let chamadas = 0;
  const mp = async (cam) => { chamadas++; if (cam === "/preapproval/pre-1") return { id: "pre-1", status: "authorized", external_reference: FAM }; if (cam === "/authorized_payments/77") return { id: 77, preapproval_id: "pre-1", debit_date: "2026-11-13T13:00:00Z", payment: { status: "approved" } }; throw new Error("inesperado " + cam); };
  const falso = await processarAviso({ tipo: "subscription_preapproval", dataId: "pre-1", xSignature: "ts=1,v1=deadbeef", xRequestId: "x" }, { segredo: SEGREDO, mp, ...b });
  ok(falso.status === 401 && chamadas === 0 && b.gravados.length === 0, "aviso falso: recusado sem consultar nada e sem mexer no banco");
  const r1 = await processarAviso({ tipo: "subscription_preapproval", dataId: "pre-1", xSignature: assinar("pre-1", "x", "5"), xRequestId: "x" }, { segredo: SEGREDO, mp, ...b });
  ok(r1.status === 200 && b.tab[FAM].status === "ativa", "assinou no checkout: aviso libera a família");
  const r2 = await processarAviso({ tipo: "subscription_authorized_payment", dataId: "77", xSignature: assinar("77", "y", "6"), xRequestId: "y" }, { segredo: SEGREDO, mp, ...b });
  ok(r2.status === 200 && b.tab[FAM].pago === true && b.tab[FAM].valido_ate.startsWith("2026-12-14"), "cobrança aprovada (família achada pela assinatura): pago até 14/12");
  const r3 = await processarAviso({ tipo: "payment", dataId: "1", xSignature: assinar("1", "z", "7"), xRequestId: "z" }, { segredo: SEGREDO, mp, ...b });
  ok(r3.status === 200 && r3.dados === "ignorado", "outros tipos de aviso são ignorados");
}

// ---------- pedidos do app ----------
{
  const b = banco({ status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: null });
  const pedidos = [];
  const mp = async (cam, op = {}) => { pedidos.push({ cam, ...op }); if (op.method === "POST") return { id: "pre-9", init_point: "https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=pre-9" }; return {}; };
  const deps = (u, papel = "dono") => ({ usuario: async () => u, membro: async () => ({ familia_id: FAM, papel }), mp, appUrl: "https://viegas09.github.io/financas-casal/", ...b });
  ok((await pedidoDoApp({ acao: "assinar" }, deps(null))).status === 401, "sem login: recusado");
  ok((await pedidoDoApp({ acao: "assinar", email: "nao-é-email" }, deps({ id: "u1", email: "x" }))).status === 400, "e-mail inválido: pede para conferir");
  const r = await pedidoDoApp({ acao: "assinar", email: "Bia@X.com " }, deps({ id: "u1", email: "bia@x.com" }));
  const post = pedidos.find((p) => p.method === "POST");
  ok(r.status === 200 && r.dados.url.includes("preapproval_id=pre-9") && post.body.payer_email === "bia@x.com" && post.body.external_reference === FAM, "assinar: cria a assinatura no Mercado Pago e devolve o link do checkout");
  ok(b.tab[FAM].mp_preapproval_id === "pre-9" && b.tab[FAM].status === "pendente", "assinar: guarda a assinatura, mas só libera quando o Mercado Pago avisar");
  Object.assign(b.tab[FAM], { status: "ativa", valido_ate: "2026-12-14T12:00:00Z" });
  ok((await pedidoDoApp({ acao: "cancelar" }, deps({ id: "u2" }, "membro"))).status === 403, "cancelar: só o dono da família");
  const c = await pedidoDoApp({ acao: "cancelar" }, deps({ id: "u1" }));
  ok(c.status === 200 && pedidos.some((p) => p.method === "PUT" && p.cam === "/preapproval/pre-9" && p.body.status === "cancelled") && b.tab[FAM].status === "cancelada", "cancelar: cancela no Mercado Pago e mantém o acesso até o fim do período");
  const bA = banco({ status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: null, plano: "mensal" });
  pedidos.length = 0;
  const rA = await pedidoDoApp({ acao: "assinar", email: "a@b.com", plano: "anual" }, { ...deps({ id: "u1", email: "a@b.com" }), ...bA, indicada: async () => true });
  const postA = pedidos.find((p) => p.method === "POST");
  ok(rA.status === 200 && bA.tab[FAM].plano === "anual" && postA.body.auto_recurring.frequency === 12 && postA.body.auto_recurring.free_trial && rA.dados.mesGratis, "assinar anual (família indicada): guarda o plano e pede o mês grátis");
  const bVelho = banco({ status: "pendente", valido_ate: null, pago: false, mp_preapproval_id: null });
  ok((await pedidoDoApp({ acao: "assinar", email: "a@b.com", plano: "anual" }, { ...deps({ id: "u1", email: "a@b.com" }), ...bVelho })).status === 409, "anual sem a migração 10: avisa em vez de quebrar");
  const bPago = banco({ status: "cancelada", valido_ate: null, pago: true, mp_preapproval_id: null, plano: "mensal" });
  pedidos.length = 0;
  await pedidoDoApp({ acao: "assinar", email: "a@b.com" }, { ...deps({ id: "u1", email: "a@b.com" }), ...bPago, indicada: async () => true });
  ok(!pedidos.find((p) => p.method === "POST").body.auto_recurring.free_trial, "mês grátis só na primeira assinatura (quem já pagou não ganha de novo)");
  const bc = banco({ status: "cortesia" });
  ok((await pedidoDoApp({ acao: "assinar" }, { ...deps({ id: "u1", email: "a@b.com" }), ...bc })).status === 409, "família cortesia não precisa assinar");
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
