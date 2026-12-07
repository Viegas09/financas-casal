// Plinc — regras da assinatura (Mercado Pago).
// Sem dependências: roda nas funções do Supabase (Deno) e nos testes (Node).

export const PRECO = 19.9;          // pagamento avulso (Pix ou cartão) que vale MESES meses; não renova sozinho
export const MESES = 3;
export const MESES_BONUS_INDICACAO = 1;   // família indicada: o 1º pagamento vale 1 mês a mais; quem indicou também ganha 1 mês
export const PRECO_ANUAL = 199;    // só para assinaturas antigas (recorrentes) que ainda existirem
export const TITULO = "Plinc Família";
const ehAnual = (x) => x === "anual";
export const DIA = 864e5;

export const ehUUID = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s ?? ""));
export const ehEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s ?? "")) && String(s).length <= 200;
const maior = (a, b) => (a && new Date(a) > new Date(b) ? new Date(a) : new Date(b));

// ---------- Aviso veio mesmo do Mercado Pago? (header x-signature, HMAC-SHA256) ----------
async function hmacHex(segredo, texto) {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", chave, enc.encode(texto));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const igual = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export function lerHeaderAssinatura(x) {
  const r = {};
  for (const parte of String(x ?? "").split(",")) { const [k, v] = parte.split("=").map((s) => s && s.trim()); if (k && v) r[k] = v; }
  return { ts: r.ts, v1: r.v1 };
}

/** Monta o "manifesto" do Mercado Pago: id:<data.id>;request-id:<x-request-id>;ts:<ts>; (partes ausentes ficam de fora). */
export function manifesto({ dataId, xRequestId, ts }) {
  const p = [];
  if (dataId) p.push(`id:${String(dataId).toLowerCase()}`);
  if (xRequestId) p.push(`request-id:${xRequestId}`);
  p.push(`ts:${ts}`);
  return p.join(";") + ";";
}

export async function avisoAutentico({ xSignature, xRequestId, dataId, segredo }) {
  if (!segredo) return false;
  const { ts, v1 } = lerHeaderAssinatura(xSignature);
  if (!ts || !v1) return false;
  return igual(await hmacHex(segredo, manifesto({ dataId, xRequestId, ts })), v1.toLowerCase());
}
export { hmacHex as _hmacHex };

// ---------- O que muda na assinatura da família ----------
// atual = linha de public.assinaturas; devolve só os campos que mudam (ou null = nada a fazer)

/** Aviso de assinatura (preapproval): authorized / paused / cancelled / pending. */
export function mudancaPorPreapproval(pre, atual, agora = new Date()) {
  if (!pre || !atual || atual.status === "cortesia") return null;
  const mesma = !atual.mp_preapproval_id || atual.mp_preapproval_id === pre.id;
  if (pre.status === "authorized") {
    // libera já: a 1ª cobrança acontece em até ~1 hora; o pagamento aprovado estende o prazo.
    // Com mês grátis (indicação), a 1ª cobrança só vem depois de 1 mês: libera o mês inteiro.
    const minimo = new Date(agora.getTime() + (pre.auto_recurring?.free_trial ? 31 : 2) * DIA);
    return { status: "ativa", mp_preapproval_id: pre.id, valido_ate: maior(atual.valido_ate, minimo).toISOString() };
  }
  if (!mesma) return null;   // avisos de uma assinatura antiga não mexem na atual
  if (pre.status === "cancelled") return atual.status === "cancelada" ? null : { status: "cancelada" };
  if (pre.status === "paused") return atual.status === "pausada" ? null : { status: "pausada" };
  return null;
}

/** Aviso de cobrança (authorized_payment): pagamento aprovado estende 1 mês (plano anual: 12 meses) + 1 dia de folga. */
export function mudancaPorPagamento(ap, atual) {
  if (!ap || !atual || atual.status === "cortesia") return null;
  const st = ap.payment?.status;
  if (st === "approved") {
    const base = new Date(ap.debit_date || ap.date_created || Date.now());
    const ate = new Date(base); ate.setUTCMonth(ate.getUTCMonth() + (ehAnual(atual.plano) ? 12 : 1)); ate.setUTCDate(ate.getUTCDate() + 1);
    return {
      status: atual.status === "cancelada" ? "cancelada" : "ativa",
      pago: true,
      valido_ate: maior(atual.valido_ate, ate).toISOString(),
      ...(atual.mp_preapproval_id ? {} : { mp_preapproval_id: ap.preapproval_id ?? null })
    };
  }
  if ((st === "rejected" || ap.status === "recycling") && atual.status === "ativa") return { status: "atrasada" };
  return null;
}

// =====================================================================
// Modelo atual (dez/2026): pagamento avulso de R$ 19,90 que vale 3 meses.
// Sem renovação automática: a família paga de novo (Pix ou cartão) e soma mais 3 meses.
// =====================================================================

/** Soma meses em UTC (31/01 + 1 mês = 03/03, como o JavaScript faz; não importa para prazos de acesso). */
export function somarMeses(data, meses) { const d = new Date(data); d.setUTCMonth(d.getUTCMonth() + meses); return d; }

/** Corpo da "preferência" do Checkout Pro (pagamento único; o Mercado Pago oferece Pix, cartão e boleto). */
export function corpoPreferencia({ familiaId, email, appUrl, bonus = false }) {
  const meses = MESES + (bonus ? MESES_BONUS_INDICACAO : 0);
  const volta = new URL("?assinatura=retorno", appUrl).toString();
  return {
    items: [{
      id: "plinc-familia-3-meses", title: `${TITULO} · ${meses} meses`, description: `Acesso ao Plinc por ${meses} meses para a família toda`,
      category_id: "services", quantity: 1, unit_price: PRECO, currency_id: "BRL"
    }],
    payer: { email },
    external_reference: familiaId,
    metadata: { familia_id: familiaId, meses },
    payment_methods: { installments: 1 },
    back_urls: { success: volta, pending: volta, failure: new URL("?assinatura=falhou", appUrl).toString() },
    auto_return: "approved",
    statement_descriptor: "PLINC"
  };
}

/** Pagamento é mesmo do Plinc para esta família? (nunca confia no aviso: confere o pagamento buscado na API) */
export function pagamentoValido(pg, familiaId) {
  return !!pg && pg.external_reference === familiaId && pg.currency_id === "BRL" && Number(pg.transaction_amount) >= PRECO - 0.001;
}

/**
 * Pagamento aprovado: soma 3 meses (4 no 1º pagamento de família indicada) a partir do que for maior:
 * a data do pagamento ou o fim do prazo atual (renovar antes de vencer não perde dias).
 * Devolve { campos, periodo: { inicio, fim }, bonus } ou null. Quem garante que o mesmo pagamento
 * não conta duas vezes é o registro em assinatura_pagamentos (chave = id do pagamento).
 */
export function mudancaPorPagamentoAvulso(pg, atual, { indicada = false } = {}) {
  if (!pg || !atual || atual.status === "cortesia" || pg.status !== "approved") return null;
  const quando = new Date(pg.date_approved || pg.date_created || Date.now());
  const inicio = maior(atual.valido_ate, quando);
  const bonus = !atual.pago && !!indicada;
  const fim = somarMeses(inicio, MESES + (bonus ? MESES_BONUS_INDICACAO : 0));
  return {
    campos: { status: "ativa", pago: true, valido_ate: fim.toISOString(), ...("plano" in atual ? { plano: "trimestral" } : {}) },
    periodo: { inicio: inicio.toISOString(), fim: fim.toISOString() },
    bonus
  };
}

/** Pagamento devolvido (estorno ou contestação): tira do prazo exatamente o período que ele tinha dado. */
export function mudancaPorEstorno(registro, atual) {
  if (!registro || registro.estornado_em || !atual || atual.status === "cortesia" || !atual.valido_ate) return null;
  const dado = new Date(registro.fim) - new Date(registro.inicio);
  return { valido_ate: new Date(new Date(atual.valido_ate).getTime() - dado).toISOString() };
}

/** Quem indicou ganha 1 mês quando a família indicada faz o 1º pagamento (só quem paga: cortesia não precisa). */
export function recompensaIndicacao(origem, agora = new Date()) {
  if (!origem || origem.status === "cortesia" || !origem.pago) return null;
  const inicio = maior(origem.valido_ate, agora);
  return { valido_ate: somarMeses(inicio, MESES_BONUS_INDICACAO).toISOString(), ...(origem.status === "cancelada" ? {} : { status: "ativa" }) };
}
