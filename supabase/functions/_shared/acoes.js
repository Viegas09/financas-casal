// Plinc — o que cada função faz, com as "dependências" recebidas de fora
// (banco, Mercado Pago, usuário) para poder testar sem internet.
import { avisoAutentico, mudancaPorPreapproval, mudancaPorPagamento, ehUUID, ehEmail, corpoPreferencia, pagamentoValido, mudancaPorPagamentoAvulso, mudancaPorEstorno, recompensaIndicacao, DIA } from "./regras.js";

const resposta = (status, dados) => ({ status, dados });

/**
 * Aviso do Mercado Pago (webhook).
 * deps: { segredo, mp(caminho) → json, lerAssinatura(familiaId) → linha|null, gravarAssinatura(familiaId, campos),
 *         indicada(familiaId) → boolean, registrarPagamento(reg) → true se é novo, apagarPagamento(id),
 *         lerPagamento(id) → reg|null, marcarEstorno(id), indicacaoPendente(familiaId) → { id, familia_origem }|null,
 *         marcarRecompensa(indicacaoId) }
 * Nunca confia no conteúdo do aviso: busca o estado de verdade na API do Mercado Pago.
 */
export async function processarAviso({ tipo, dataId, xSignature, xRequestId }, deps) {
  if (!(await avisoAutentico({ xSignature, xRequestId, dataId, segredo: deps.segredo }))) return resposta(401, "assinatura inválida");
  if (!dataId || !/^[\w-]+$/.test(String(dataId))) return resposta(200, "ignorado");

  if (tipo === "payment") return avisoDePagamento(String(dataId), deps);

  // assinaturas recorrentes antigas (antes de dez/2026): continuam funcionando até acabarem
  let familiaId = null, calcular = null;
  if (tipo === "subscription_preapproval") {
    const pre = await deps.mp(`/preapproval/${dataId}`);
    familiaId = pre?.external_reference;
    calcular = (atual) => mudancaPorPreapproval(pre, atual);
  } else if (tipo === "subscription_authorized_payment") {
    const ap = await deps.mp(`/authorized_payments/${dataId}`);
    familiaId = ap?.external_reference;
    if (!ehUUID(familiaId) && ap?.preapproval_id) familiaId = (await deps.mp(`/preapproval/${ap.preapproval_id}`))?.external_reference;
    calcular = (atual) => mudancaPorPagamento(ap, atual);
  } else {
    return resposta(200, "ignorado");
  }
  if (!ehUUID(familiaId)) return resposta(200, "sem família");
  const atual = await deps.lerAssinatura(familiaId);
  const campos = calcular(atual);
  if (campos) await deps.gravarAssinatura(familiaId, campos);
  return resposta(200, campos ? "atualizado" : "sem mudança");
}

/** Pagamento avulso (Checkout Pro): aprovado soma 3 meses; devolvido tira o que tinha dado. */
async function avisoDePagamento(id, deps) {
  const pg = await deps.mp(`/v1/payments/${id}`);
  const familiaId = pg?.external_reference;
  if (!ehUUID(familiaId)) return resposta(200, "sem família");
  if (pg.operation_type === "recurring_payment" || pg.preapproval_id || pg.metadata?.preapproval_id) return resposta(200, "ignorado");   // cobrança de assinatura antiga: vem pelo outro aviso

  if (pg.status === "approved") {
    if (!pagamentoValido(pg, familiaId)) return resposta(200, "valor ou moeda diferente");
    const atual = await deps.lerAssinatura(familiaId);
    const indicada = !atual?.pago && !!deps.indicada && !!(await deps.indicada(familiaId).catch(() => false));
    const m = mudancaPorPagamentoAvulso(pg, atual, { indicada });
    if (!m) return resposta(200, "sem mudança");
    // primeiro registra o pagamento (a chave é o id dele): se o aviso chegar 2 vezes, só o primeiro soma
    const novo = await deps.registrarPagamento({ mp_payment_id: id, familia_id: familiaId, valor: Number(pg.transaction_amount), inicio: m.periodo.inicio, fim: m.periodo.fim });
    if (!novo) return resposta(200, "repetido");
    try { await deps.gravarAssinatura(familiaId, m.campos); }
    catch (e) { await deps.apagarPagamento(id).catch(() => {}); throw e; }   // o Mercado Pago tenta de novo
    if (m.bonus && deps.indicacaoPendente) await recompensar(familiaId, deps).catch((e) => console.error("indicação:", e));
    return resposta(200, "atualizado");
  }

  if (pg.status === "refunded" || pg.status === "charged_back") {
    const reg = await deps.lerPagamento(id);
    const atual = reg && await deps.lerAssinatura(familiaId);
    const campos = mudancaPorEstorno(reg, atual);
    if (!campos) return resposta(200, "sem mudança");
    await deps.gravarAssinatura(familiaId, campos);
    await deps.marcarEstorno(id);
    return resposta(200, "estornado");
  }
  return resposta(200, "aguardando");   // pending / in_process / rejected: não muda nada
}

async function recompensar(familiaNova, deps) {
  const ind = await deps.indicacaoPendente(familiaNova);
  if (!ind) return;
  const origem = await deps.lerAssinatura(ind.familia_origem);
  const campos = recompensaIndicacao(origem);
  await deps.marcarRecompensa(ind.id);   // marca antes: no pior caso alguém deixa de ganhar 1 mês, mas nunca ganha 2
  if (campos) await deps.gravarAssinatura(ind.familia_origem, campos);
}

export const LIMITE_RENOVAR_DIAS = 30;

/**
 * Pedido do app (pessoa logada): pagar 3 meses (assinar/renovar) ou cancelar assinatura antiga.
 * deps: { usuario() → {id, email}|null, membro(userId) → {familia_id, papel}|null, lerAssinatura, gravarAssinatura,
 *         mp(caminho, {method, body}) → json, appUrl, indicada(familiaId) → boolean (opcional) }
 */
export async function pedidoDoApp({ acao, email }, deps) {
  const u = await deps.usuario();
  if (!u) return resposta(401, { erro: "Entre na sua conta de novo." });
  const m = await deps.membro(u.id);
  if (!m?.familia_id) return resposta(403, { erro: "Sua conta não está ligada a uma família." });
  const atual = await deps.lerAssinatura(m.familia_id);
  if (!atual) return resposta(409, { erro: "Assinaturas ainda não estão ativas no servidor (migração 07)." });

  if (acao === "assinar") {
    if (atual.status === "cortesia") return resposta(409, { erro: "Sua família tem acesso cortesia: não precisa pagar." });
    // renovar antes de vencer pode (soma 3 meses no fim do prazo), mas só quando faltar pouco
    if (atual.valido_ate && new Date(atual.valido_ate) - Date.now() > LIMITE_RENOVAR_DIAS * DIA)
      return resposta(409, { erro: `Seu Plinc já está pago até ${new Date(atual.valido_ate).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Dá para renovar quando faltarem ${LIMITE_RENOVAR_DIAS} dias.` });
    const mail = String(email || u.email || "").trim().toLowerCase();
    if (!ehEmail(mail)) return resposta(400, { erro: "Confira o e-mail do pagamento." });
    // família que chegou por indicação e nunca pagou: o 1º pagamento vale 1 mês a mais
    const bonus = !atual.pago && !!deps.indicada && !!(await deps.indicada(m.familia_id).catch(() => false));
    const pref = await deps.mp("/checkout/preferences", { method: "POST", body: corpoPreferencia({ familiaId: m.familia_id, email: mail, appUrl: deps.appUrl, bonus }) });
    if (!pref?.init_point) return resposta(502, { erro: "O Mercado Pago não respondeu. Tente de novo em instantes." });
    await deps.gravarAssinatura(m.familia_id, { mp_email: mail });
    return resposta(200, { url: pref.init_point, bonus });
  }

  // só para assinaturas recorrentes antigas (o modelo novo não tem cobrança automática para cancelar)
  if (acao === "cancelar") {
    if (m.papel !== "dono") return resposta(403, { erro: "Só quem é dono da família pode cancelar." });
    if (!atual.mp_preapproval_id || !["ativa", "atrasada", "pausada"].includes(atual.status)) return resposta(409, { erro: "Não há assinatura ativa para cancelar." });
    await deps.mp(`/preapproval/${atual.mp_preapproval_id}`, { method: "PUT", body: { status: "cancelled" } });
    await deps.gravarAssinatura(m.familia_id, { status: "cancelada" });
    return resposta(200, { ok: true, valido_ate: atual.valido_ate });
  }

  return resposta(400, { erro: "Ação desconhecida." });
}
