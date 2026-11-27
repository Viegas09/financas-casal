/* Plinc — Plano para sair das dívidas: cadastro com juros, ordem de pagamento (avalanche ou bola de neve)
 * e quando a família fica livre. Simulação feita aqui no aparelho, mês a mês. Precisa da migração 10. */
"use strict";

const ESTRATEGIAS = {
  avalanche: { nome: "Juros mais altos primeiro", curto: "Avalanche", explica: "Paga menos juros no total." },
  bola: { nome: "Menor dívida primeiro", curto: "Bola de neve", explica: "Quita uma dívida mais rápido, o que anima a seguir." }
};
const dividasAtivas = () => estado.dividas.filter((d) => d.ativa !== false && Number(d.saldo) > 0);

/**
 * Simula mês a mês: os juros entram, cada dívida recebe a parcela mínima e o que sobra do valor do mês
 * vai para a dívida da vez (pela estratégia). Quando uma acaba, o que ia para ela passa para a próxima.
 * Devolve { meses, juros, quitacao: {id: mês}, ordem: [ids], semFim } (semFim = os juros crescem mais rápido que o pagamento).
 */
function planoDividas(dividas, porMes, estrategia = "avalanche") {
  const ds = dividas.map((d) => ({ id: d.id, saldo: Number(d.saldo), j: Number(d.juros_mes || 0) / 100, min: Number(d.parcela || 0) }));
  const ordenar = (a, b) => (estrategia === "bola" ? a.saldo - b.saldo || b.j - a.j : b.j - a.j || a.saldo - b.saldo);
  const ordem = ds.slice().sort(ordenar).map((d) => d.id);
  const quitacao = {};
  let juros = 0, mes = 0;
  while (ds.some((d) => d.saldo > 0.005) && mes < 600) {
    mes++;
    ds.forEach((d) => { if (d.saldo > 0.005) { const jm = d.saldo * d.j; d.saldo += jm; juros += jm; } });
    let caixa = porMes;
    ds.forEach((d) => { if (d.saldo > 0.005) { const p = Math.min(d.saldo, d.min, caixa); d.saldo -= p; caixa -= p; } });
    for (const d of ds.filter((x) => x.saldo > 0.005).sort(ordenar)) { if (caixa <= 0) break; const p = Math.min(d.saldo, caixa); d.saldo -= p; caixa -= p; }
    ds.forEach((d) => { if (d.saldo <= 0.005 && !quitacao[d.id]) quitacao[d.id] = mes; });
  }
  return { meses: mes, juros, quitacao, ordem, semFim: mes >= 600 };
}

const porMesDividas = () => {
  const salvo = lerPref("dividas-por-mes", null);
  if (salvo) return Number(salvo);
  return Math.ceil(soma(dividasAtivas(), (d) => d.parcela)) || 0;
};
const estrategiaDividas = () => lerPref("dividas-estrategia", "avalanche");
const mesDaqui = (n) => nomeMes(somaMes(compDe(new Date()), n), "medio").toLowerCase();
const duracao = (n) => (n < 12 ? `${n} ${n === 1 ? "mês" : "meses"}` : `${Math.floor(n / 12)} ano${n >= 24 ? "s" : ""}${n % 12 ? ` e ${n % 12} ${n % 12 === 1 ? "mês" : "meses"}` : ""}`);

function renderDividas() {
  const el = $("#dividas"); if (!el) return;
  if (!estado.migracao10) {
    el.innerHTML = `<div class="card aviso"><strong>Falta um passo no banco de dados</strong><p class="muted pequeno" style="margin-bottom:0">Rode <code>supabase/migracao-10-casal.sql</code> no SQL Editor do Supabase e recarregue o app.</p></div>`;
    return;
  }
  const ativas = dividasAtivas();
  if (!ativas.length) {
    el.innerHTML = `<article class="card card-lista"><ul class="lista-cadastro">${vazio("festa", estado.dividas.length ? "Nenhuma dívida em aberto 🎉" : "Nenhuma dívida cadastrada",
      estado.dividas.length ? "Todas as dívidas foram quitadas." : "Rotativo do cartão, empréstimo, cheque especial, financiamento… Cadastre para ver a ordem certa de pagar.", ["nova-divida", "Cadastrar dívida"])}</ul></article>`;
    return;
  }
  const est = estrategiaDividas(), porMes = porMesDividas();
  const minimo = soma(ativas, (d) => d.parcela), total = soma(ativas, (d) => d.saldo);
  const jurosMes = soma(ativas, (d) => Number(d.saldo) * Number(d.juros_mes || 0) / 100);
  const plano = planoDividas(ativas, porMes, est);
  const soMinimo = minimo > 0 ? planoDividas(ativas, minimo, est) : null;
  const outro = planoDividas(ativas, porMes, est === "avalanche" ? "bola" : "avalanche");
  const insuf = porMes < minimo;
  const n = typeof numerosDoMes === "function" ? numerosDoMes(compDe(new Date())) : null;
  el.innerHTML = `
    <article class="card diag-nota">
      <div class="fech-grade">
        <div><small>Total das dívidas</small><b>${fmt(total)}</b></div>
        <div><small>Juros por mês hoje</small><b class="${jurosMes > 0 ? "crit" : ""}">${fmt(jurosMes)}</b></div>
      </div>
      <form class="simular" id="form-plano-dividas">
        <label>Quanto vocês conseguem pôr nas dívidas por mês
          <span class="campo-rs"><span data-moeda>${esc(SIMBOLO)}</span><input name="porMes" inputmode="decimal" value="${paraCampo(porMes)}" autocomplete="off"></span>
        </label>
        ${n?.renda ? `<p class="muted pequeno">Previsão de sobra deste mês: ${fmt(n.sobraPrevista)}. Parcelas mínimas somadas: ${fmt(minimo)}.</p>` : minimo ? `<p class="muted pequeno">Parcelas mínimas somadas: ${fmt(minimo)}.</p>` : ""}
        <div class="segmento" role="group" aria-label="Estratégia">${Object.entries(ESTRATEGIAS).map(([k, e]) => `<button type="button" data-estrategia="${k}" class="${k === est ? "ativo" : ""}">${e.curto}</button>`).join("")}</div>
        <p class="muted pequeno">${esc(ESTRATEGIAS[est].nome)}: ${esc(ESTRATEGIAS[est].explica)}</p>
        <div class="modal-acoes"><span class="espaco"></span><button type="submit" class="btn btn-primary">Recalcular</button></div>
      </form>
    </article>
    <article class="card">
      ${insuf ? `<div class="aviso-inline"><strong>Esse valor não cobre as parcelas mínimas (${fmt(minimo)})</strong><span>Atrasar a mínima gera multa e mais juros. Se não fecha, vale procurar o banco para renegociar.</span></div>`
      : plano.semFim ? `<div class="aviso-inline"><strong>Nesse ritmo, os juros crescem mais rápido do que vocês pagam</strong><span>Aumentem o valor por mês ou renegociem as dívidas com juros mais altos.</span></div>`
      : `<div class="diag-topo"><span class="bola-cat">${svg("festa")}</span><div><small>Livres das dívidas em</small><b class="good">${esc(mesDaqui(plano.meses))}</b><span class="muted pequeno">${duracao(plano.meses)} · ${fmt(plano.juros)} de juros no caminho</span></div></div>
        ${soMinimo && !soMinimo.semFim && soMinimo.meses > plano.meses ? `<p class="pequeno good">Pagando só as mínimas, levaria ${duracao(soMinimo.meses)} e ${fmt(soMinimo.juros)} de juros: vocês economizam ${fmt(soMinimo.juros - plano.juros)}.</p>`
          : soMinimo?.semFim ? `<p class="pequeno good">Pagando só as mínimas, a dívida nunca acabaria.</p>` : ""}
        ${!outro.semFim && Math.abs(outro.juros - plano.juros) >= 1 ? `<p class="muted pequeno">Com ${esc(ESTRATEGIAS[est === "avalanche" ? "bola" : "avalanche"].curto.toLowerCase())}: ${duracao(outro.meses)} e ${fmt(outro.juros)} de juros.</p>` : ""}`}
      <h3>Ordem para pagar</h3>
      <ol class="ordem-dividas">${plano.ordem.map((id, i) => {
        const d = ativas.find((x) => x.id === id), q = plano.quitacao[id];
        return `<li><button type="button" class="item" data-divida="${id}">
          <span class="ordem-n">${i + 1}</span>
          <div><div class="nome">${esc(d.nome)}</div><div class="meta">${fmt(d.saldo)} · ${String(Number(d.juros_mes || 0)).replace(".", ",")}% ao mês${Number(d.parcela) ? ` · mínima ${fmt(d.parcela)}` : ""}</div></div>
          <span class="dir"><small class="muted">${i === 0 && !insuf ? "foco agora" : ""}</small><b>${q && !insuf ? esc(mesDaqui(q)) : "–"}</b></span><span class="seta">›</span>
        </button></li>`;
      }).join("")}</ol>
      <p class="dica">Toque numa dívida para registrar um pagamento ou corrigir o saldo. Dívida com juros acima de 8% ao mês (rotativo, cheque especial) costuma valer a pena trocar por um empréstimo mais barato.</p>
    </article>`;
}

// ---------- Cadastro ----------
let editandoDivida = null;
function abrirDivida(id) {
  if (!estado.migracao10) return toast("Rode a migração 10 no Supabase primeiro");
  const f = $("#form-divida"); f.reset();
  editandoDivida = id ? estado.dividas.find((d) => d.id === id) : null;
  const d = editandoDivida || {};
  $("#titulo-divida").textContent = editandoDivida ? d.nome : "Nova dívida";
  f.elements.nome.value = d.nome || "";
  f.elements.saldo.value = paraCampo(d.saldo);
  f.elements.juros_mes.value = d.juros_mes != null && d.id ? String(Number(d.juros_mes)).replace(".", ",") : "";
  f.elements.parcela.value = paraCampo(d.parcela);
  $("#pagar-divida").hidden = !editandoDivida;
  $("#btn-excluir-divida").hidden = !editandoDivida;
  $("#modal-divida").showModal();
}

async function salvarDivida(ev) {
  ev.preventDefault();
  const f = ev.target.elements;
  let saldo = parseValor(f.saldo.value);
  const juros = f.juros_mes.value.trim() ? Number(f.juros_mes.value.replace(",", ".").replace(/[^\d.]/g, "")) : 0;
  const parcela = f.parcela.value.trim() ? parseValor(f.parcela.value) : 0;
  const pago = editandoDivida && f.pago.value.trim() ? parseValor(f.pago.value) : 0;
  if (Number.isNaN(saldo)) return toast("Informe quanto falta pagar");
  if (!Number.isFinite(juros) || juros > 100) return toast("Confira os juros (em % ao mês)");
  if (Number.isNaN(parcela) || Number.isNaN(pago)) return toast("Confira os valores");
  saldo = Math.max(0, Math.round((saldo - pago) * 100) / 100);
  const dados = { nome: f.nome.value.trim(), saldo, juros_mes: juros, parcela, responsavel: meuNome(), ativa: saldo > 0 };
  try {
    if (editandoDivida) Object.assign(editandoDivida, await db.atualizar("dividas", editandoDivida.id, dados));
    else estado.dividas.push(await db.inserir("dividas", dados));
    $("#modal-divida").close(); render();
    toast(saldo === 0 ? `${dados.nome} quitada! 🎉` : pago ? `Pagamento registrado · faltam ${fmt(saldo)}` : "Dívida salva");
  } catch (e) { erro(e); }
}

async function excluirDivida() {
  if (!editandoDivida || !confirm(`Excluir “${editandoDivida.nome}”?`)) return;
  try {
    await db.remover("dividas", editandoDivida.id);
    estado.dividas = estado.dividas.filter((d) => d.id !== editandoDivida.id);
    $("#modal-divida").close(); render();
  } catch (e) { erro(e); }
}

function ligarDividas() {
  $("#form-divida").addEventListener("submit", travar(salvarDivida));
  $("#btn-excluir-divida").addEventListener("click", travar(excluirDivida));
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-divida],[data-estrategia],[data-acao=nova-divida]");
    if (!t) return;
    if (t.dataset.divida) abrirDivida(t.dataset.divida);
    else if (t.dataset.estrategia) { gravarPref("dividas-estrategia", t.dataset.estrategia); renderDividas(); }
    else abrirDivida();
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "form-plano-dividas") return;
    ev.preventDefault();
    const v = parseValor(ev.target.elements.porMes.value);
    if (Number.isNaN(v)) return toast("Informe o valor por mês");
    gravarPref("dividas-por-mes", v); renderDividas();
  });
}
document.addEventListener("DOMContentLoaded", ligarDividas);
if (document.readyState !== "loading") ligarDividas();
