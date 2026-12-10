/* Plinc — Assinatura (Mercado Pago): R$ 19,90 que valem 3 meses (Pix ou cartão), sem renovação automática.
 * Tela para pagar, situação no Perfil, aviso antes de vencer, modo só consulta e volta do checkout.
 * Assinaturas recorrentes antigas (mensal/anual) continuam aparecendo e podem ser canceladas.
 * Quem libera ou bloqueia é o banco (migração 07); o app só mostra e evita tentar gravar quando não pode.
 * Sem a migração 07 no banco, nada disso aparece e o app funciona como antes.
 */
"use strict";

const PRECO_TXT = "R$ 19,90";
const RENOVAR_DIAS = 30;   // dá para renovar quando faltarem 30 dias (igual ao servidor)
const AVISAR_DIAS = 7;     // aviso no topo nos últimos 7 dias
const DIA_MS = 864e5;
const diasAte = (iso) => (iso ? Math.ceil((new Date(iso) - Date.now()) / DIA_MS) : null);
const ehRecorrente = (a) => !!a?.recorrente;

/** Busca a situação da assinatura no servidor (calculada lá, com o relógio certo). */
async function carregarAssinatura() {
  estado.assinatura = null; estado.migracao7 = false;
  if (DEMO || !sb?.rpc) return;
  const { data, error } = await sb.rpc("minha_assinatura");
  if (error) {
    if (ehErroDeRede(error)) throw error;
    return;   // migração 07 ainda não rodou: tudo como antes
  }
  estado.migracao7 = true;
  estado.assinatura = data || null;
  // indicações (migração 10): se a família chegou por indicação e quantas famílias ela já indicou
  estado.indicacoes = [];
  if (estado.assinatura && "plano" in estado.assinatura) {
    const r = await sb.from("indicacoes").select("familia_origem,familia_nova,created_at");
    if (!r.error) estado.indicacoes = r.data || [];
  }
}
const familiaFoiIndicada = () => (estado.indicacoes || []).some((i) => i.familia_nova === estado.familia?.id);
const indicacoesFeitas = () => (estado.indicacoes || []).filter((i) => i.familia_origem === estado.familia?.id).length;
const linkIndicacao = () => (estado.familia?.codigo ? new URL("?indicacao=" + estado.familia.codigo, location.origin + location.pathname).toString() : null);

const assinaturaLiberada = () => DEMO || !estado.assinatura || !!estado.assinatura.liberada;
/** Família nova que ainda não pagou: mostra a tela de assinar em vez do app. */
const precisaAssinar = () => !DEMO && !!estado.assinatura && !estado.assinatura.liberada && estado.assinatura.status === "pendente";

/** Antes de gravar: sem assinatura em dia, avisa em vez de tentar. */
function exigirAssinatura() {
  if (assinaturaLiberada()) return;
  throw Object.assign(new Error("Sua assinatura não está em dia: dá para consultar tudo, mas para lançar é preciso renovar em Perfil → Assinatura."), { amigavel: true });
}

const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
/** Para onde mandar a pessoa (separado para os testes poderem trocar). */
function abrirCheckout(url) { location.assign(url); }

// ---------- Tela "Ative sua assinatura" ----------
function mostrarTelaAssinar({ voltar = false } = {}) {
  esconderSplash();
  $("#tela-assinar").dataset.voltar = voltar ? "1" : "";
  $("#btn-sair-assinar").textContent = voltar ? "Voltar para o app" : "Sair da conta";
  $("#app").hidden = true;
  $("#tela-login").hidden = true;
  $("#tela-assinar").hidden = false;
  $("#assinar-nome").textContent = (estado.usuario?.nome || "").split(" ")[0];
  const f = $("#form-assinar");
  if (!f.elements.email.value) f.elements.email.value = estado.assinatura?.mp_email || estado.membro?.email || "";
  const bonus = !!estado.assinatura && familiaFoiIndicada() && !estado.assinatura.pago;
  $("#assinar-indicado").hidden = !bonus;
  $("#assinar-periodo").textContent = `por ${bonus ? 4 : 3} meses, para a família toda`;
  const renovando = !!estado.assinatura?.pago;
  $("#tela-assinar h1").firstChild.textContent = renovando ? "Renovar o Plinc, " : "Falta só ativar, ";
  $("#tela-assinar h1 + p").textContent = renovando
    ? `Cada pagamento de ${PRECO_TXT} soma 3 meses${estado.assinatura.valido_ate && diasAte(estado.assinatura.valido_ate) > 0 ? `, contados a partir de ${dataBR(estado.assinatura.valido_ate)}` : ""}.`
    : "Sua conta está criada. Ative para começar a lançar as contas da casa.";
}

async function mensagemDaFuncao(error) {
  try { const j = await error.context.json(); if (j?.erro) return j.erro; } catch {}
  return ehErroDeRede(error) ? "Sem internet: tente de novo quando a conexão voltar." : "Não deu certo agora. Tente de novo em instantes.";
}

async function iniciarCheckout(ev) {
  ev?.preventDefault?.();
  const msg = $("#assinar-msg");
  const email = ($("#form-assinar").elements.email.value || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Confira o e-mail do pagamento."; return; }
  msg.textContent = "Abrindo o Mercado Pago…";
  const { data, error } = await sb.functions.invoke("assinatura", { body: { acao: "assinar", email } });
  if (error || !data?.url) { msg.textContent = error ? await mensagemDaFuncao(error) : "O Mercado Pago não respondeu. Tente de novo."; return; }
  // guarda o prazo de agora: na volta, só entra quando o prazo mudar (vale para renovação também)
  try { sessionStorage.setItem("plinc-prazo-antes", estado.assinatura?.valido_ate || ""); } catch {}
  abrirCheckout(data.url);
}

// ---------- Volta do checkout: espera o aviso do Mercado Pago ----------
async function esperarConfirmacao() {
  const tela = !$("#tela-assinar").hidden;
  const msg = (t) => { if (tela) $("#assinar-msg").textContent = t; };
  msg("Recebendo a confirmação do Mercado Pago…");
  history.replaceState(null, "", location.pathname);
  let antes = null;
  try { antes = sessionStorage.getItem("plinc-prazo-antes"); sessionStorage.removeItem("plinc-prazo-antes"); } catch {}
  const chegou = () => assinaturaLiberada() && estado.assinatura?.status !== "pendente" && (antes === null || (estado.assinatura?.valido_ate || "") !== antes);
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, i < 10 ? 2000 : 4000));
    try { await carregarAssinatura(); } catch { continue; }
    if (chegou()) {
      $("#tela-assinar").hidden = true;
      toast(`Pagamento confirmado! Plinc liberado até ${dataBR(estado.assinatura.valido_ate)}.`);
      if (tela) await entrarNoApp(); else { atualizarBannerAssinatura(); renderCardAssinatura(); }
      return;
    }
  }
  msg("Ainda não chegou a confirmação. Se você pagou, ela chega em alguns minutos (Pix costuma ser na hora): toque em “Já paguei, atualizar”.");
}

async function atualizarAssinaturaManual() {
  $("#assinar-msg").textContent = "Conferindo…";
  try { await carregarAssinatura(); } catch (e) { $("#assinar-msg").textContent = await mensagemDaFuncao(e); return; }
  if (!precisaAssinar()) {
    $("#tela-assinar").hidden = true; toast(`Plinc liberado até ${dataBR(estado.assinatura?.valido_ate)}.`);
    if ($("#tela-assinar").dataset.voltar) { $("#app").hidden = false; atualizarBannerAssinatura(); renderCardAssinatura(); return; }
    return entrarNoApp();
  }
  $("#assinar-msg").textContent = "Ainda não recebemos a confirmação do pagamento.";
}

// ---------- Aviso no topo (assinatura vencida: só consulta) ----------
function atualizarBannerAssinatura() {
  const b = $("#banner-assinatura");
  if (!b) return;
  const a = estado.assinatura;
  const vencida = !DEMO && !!a && !a.liberada && a.status !== "pendente";
  // pagamento avulso: avisa nos últimos 7 dias (e durante a tolerância), já que nada é cobrado sozinho
  const dias = a?.valido_ate ? diasAte(a.valido_ate) : null;
  const vence = !DEMO && !!a && a.liberada && a.status === "ativa" && !ehRecorrente(a) && dias !== null && dias <= AVISAR_DIAS;
  b.hidden = !(vencida || vence);
  b.classList.toggle("vence", !vencida && vence);
  const btn = `<button type="button" class="btn-link" data-acao="renovar-assinatura">Renovar</button>`;
  if (vencida) b.innerHTML = `Assinatura vencida: seus dados estão guardados, mas só dá para consultar. ${btn}`;
  else if (vence) b.innerHTML = dias > 0
    ? `Seu Plinc vale até ${dataBR(a.valido_ate)} (${dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`}). ${btn}`
    : `Seu Plinc venceu em ${dataBR(a.valido_ate)}. Tudo liberado até ${dataBR(a.tolerancia_ate)}. ${btn}`;
}

// ---------- Cartão "Sua assinatura" (Mais) ----------
function textoSituacao(a) {
  if (!a) return { t: "", d: "" };
  const ate = dataBR(a.valido_ate), tol = dataBR(a.tolerancia_ate);
  switch (a.status) {
    case "cortesia": return { t: "Cortesia", d: "Acesso completo, sem cobrança." };
    case "pendente": return { t: "Aguardando pagamento", d: "Assine para começar a lançar." };
    case "ativa":
      if (!a.liberada) return { t: "Vencida", d: "Renove para voltar a lançar." };
      if (ehRecorrente(a)) return { t: a.plano === "anual" ? "Ativa · plano anual" : "Ativa", d: `${a.plano === "anual" ? "R$ 199/ano" : PRECO_TXT + "/mês"} · próxima cobrança por volta de ${ate}.` };
      if (diasAte(a.valido_ate) <= 0) return { t: "Venceu", d: `Venceu em ${ate}. Tudo liberado até ${tol}: renove para não ficar só na consulta.` };
      return { t: `Ativa até ${ate}`, d: `${PRECO_TXT} a cada 3 meses, sem cobrança automática. Avisamos antes de vencer.` };
    case "atrasada": case "pausada": return a.liberada ? { t: "Pagamento não confirmado", d: `O Mercado Pago está tentando cobrar de novo. Tudo liberado até ${tol}.` } : { t: "Vencida", d: "Renove para voltar a lançar." };
    case "cancelada": return a.liberada ? { t: "Cancelada", d: `Você usa normalmente até ${ate}.` } : { t: "Cancelada", d: "Assine de novo para voltar a lançar." };
    default: return { t: a.status, d: "" };
  }
}

function renderCardAssinatura() {
  const el = $("#card-assinatura");
  if (!el) return;
  if (DEMO || !estado.migracao7 || !estado.assinatura) { el.hidden = true; return; }
  const a = estado.assinatura, s = textoSituacao(a);
  const souDono = estado.membro?.papel === "dono";
  const podeCancelar = souDono && ehRecorrente(a) && a.liberada;
  const dias = diasAte(a.valido_ate);
  const podeAssinar = a.status !== "cortesia" && !ehRecorrente(a) && (a.status === "pendente" || !a.liberada || dias === null || dias <= RENOVAR_DIAS);
  el.hidden = false;
  el.innerHTML = `
    <div class="cf-topo">
      <span class="bola-cat">${svg("moeda")}</span>
      <div><small>Sua assinatura</small><h2>${esc(s.t)}</h2></div>
    </div>
    <p class="muted">${esc(s.d)}</p>
    ${podeAssinar ? `<button type="button" class="btn btn-primary btn-bloco" data-acao="renovar-assinatura">${a.status === "pendente" ? "Assinar" : "Renovar"} · ${PRECO_TXT} por 3 meses</button>` : ""}
    ${!podeAssinar && a.status === "ativa" && !ehRecorrente(a) && dias > RENOVAR_DIAS ? `<p class="muted pequeno">A renovação abre quando faltarem ${RENOVAR_DIAS} dias.</p>` : ""}
    ${podeCancelar ? `<button type="button" class="btn-link perigo" data-acao="cancelar-assinatura">Cancelar assinatura</button>` : ""}
    ${linkIndicacao() && "plano" in a ? `<div class="indicar">
      <b>Indique um casal</b>
      <span class="muted pequeno">Quem entrar pelo seu link ganha 1 mês a mais no primeiro pagamento, e vocês ganham 1 mês quando eles pagarem.${indicacoesFeitas() ? ` Vocês já indicaram ${indicacoesFeitas()} ${indicacoesFeitas() > 1 ? "famílias" : "família"} 💙` : ""}</span>
      <button type="button" class="btn btn-ghost btn-bloco" data-acao="indicar">Compartilhar meu link</button>
    </div>` : ""}`;
}

async function compartilharIndicacao() {
  const url = linkIndicacao(); if (!url) return;
  const texto = "Eu e minha família organizamos o dinheiro no Plinc. Entrando por este link, o primeiro pagamento de vocês vale 4 meses em vez de 3:";
  try {
    if (navigator.share) await navigator.share({ title: "Plinc", text: texto, url });
    else { await navigator.clipboard.writeText(texto + " " + url); toast("Link copiado ✓"); }
  } catch (e) { if (e?.name !== "AbortError") { try { await navigator.clipboard.writeText(url); toast("Link copiado ✓"); } catch { toast(url); } } }
}

async function cancelarAssinatura() {
  const a = estado.assinatura;
  if (!confirm(`Cancelar a assinatura? Vocês continuam usando até ${dataBR(a?.valido_ate)} e nada é apagado.`)) return;
  const { data, error } = await sb.functions.invoke("assinatura", { body: { acao: "cancelar" } });
  if (error || !data?.ok) return toast(error ? await mensagemDaFuncao(error) : "Não foi possível cancelar agora.");
  await carregarAssinatura();
  renderCardAssinatura(); atualizarBannerAssinatura();
  toast("Assinatura cancelada. Vocês usam até " + dataBR(estado.assinatura?.valido_ate) + ".");
}

function renovarAssinatura() { mostrarTelaAssinar({ voltar: true }); }

function ligarAssinatura() {
  $("#form-assinar").addEventListener("submit", travar(iniciarCheckout));
  $("#btn-ja-paguei").addEventListener("click", travar(atualizarAssinaturaManual));
  $("#btn-sair-assinar").addEventListener("click", () => {
    $("#tela-assinar").hidden = true;
    if ($("#tela-assinar").dataset.voltar) { $("#app").hidden = false; return; }
    cacheLocal.limpar(); desligarAoVivo(); sb.auth.signOut(); mostrarLogin();
  });
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-acao=renovar-assinatura],[data-acao=cancelar-assinatura],[data-acao=indicar]");
    if (!t) return;
    if (t.dataset.acao === "indicar") compartilharIndicacao();
    else if (t.dataset.acao === "renovar-assinatura") renovarAssinatura();
    else travar(cancelarAssinatura)(ev);
  });
}
