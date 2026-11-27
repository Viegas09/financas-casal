/* Plinc — Juntos: gasto pessoal e mesada, conversa nos gastos, pedidos "posso comprar?" e a reunião do casal no dia 1.
 * Precisa da migração 10 no banco (no modo demonstração tudo funciona só no navegador). */
"use strict";

const meuNome = () => String(estado.usuario?.nome || PESSOAS[0] || "").replace(" (demo)", "");
const outrosNomes = () => PESSOAS.filter((p) => p !== meuNome());
const temCasal = () => PESSOAS.length >= 2;
const juntosAtivo = () => !!estado.migracao10;
const REACOES = ["👍", "❤️", "😬", "🤔", "🙏"];
const quando = (iso) => {
  if (!iso) return "";
  const d = new Date(iso), hoje = new Date(), ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === hoje.toDateString()) return "hoje " + hora;
  if (d.toDateString() === ontem.toDateString()) return "ontem " + hora;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};

// ================================================================
// GASTO PESSOAL (no formulário do gasto) + CONVERSA NO GASTO
// ================================================================
/** Chamado ao abrir o formulário do gasto: liga o "gasto pessoal" e mostra a conversa. */
function prepararExtrasGasto(g) {
  const lbl = $("#lbl-pessoal"), f = $("#form-gasto");
  // gasto pessoal: só quem lançou pode marcar/desmarcar (gasto novo = meu)
  const meu = !g || DEMO || !g.created_by || g.created_by === estado.usuario?.id;
  lbl.hidden = !juntosAtivo() || !temCasal() || !meu;
  f.elements.pessoal.checked = !!g?.pessoal;
  renderConversaGasto(g);
}

function renderConversaGasto(g) {
  const el = $("#conversa-gasto");
  if (!juntosAtivo() || !g || g.oculto) { el.hidden = true; el.innerHTML = ""; return; }
  const cs = estado.comentarios.filter((c) => c.gasto_id === g.id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const textos = cs.filter((c) => c.texto), reacoes = cs.filter((c) => c.reacao && !c.texto);
  const minha = reacoes.find((r) => r.autor === meuNome());
  el.hidden = false;
  el.innerHTML = `
    <h3>Conversa sobre este gasto</h3>
    <div class="reacoes" role="group" aria-label="Reagir">${REACOES.map((r) => {
      const n = reacoes.filter((x) => x.reacao === r).length;
      return `<button type="button" class="reacao ${minha?.reacao === r ? "ativo" : ""}" data-reagir="${r}" aria-label="Reagir com ${r}">${r}${n ? `<small>${n}</small>` : ""}</button>`;
    }).join("")}</div>
    ${reacoes.length ? `<p class="muted pequeno">${reacoes.map((r) => `${esc(r.autor)} ${r.reacao}`).join(" · ")}</p>` : ""}
    <ul class="comentarios">${textos.map((c) => `<li class="${c.autor === meuNome() ? "meu" : ""}"><b>${esc(c.autor)}</b><span>${esc(c.texto)}</span><small>${esc(quando(c.created_at))}</small></li>`).join("")}</ul>
    <div class="comentar">
      <input id="input-comentario" maxlength="500" placeholder="Escreva algo sobre este gasto" autocomplete="off" />
      <button type="button" class="btn btn-primary" id="btn-comentar">Enviar</button>
    </div>`;
}

async function comentarGasto() {
  const g = editandoGasto, inp = $("#input-comentario"), texto = inp.value.trim();
  if (!g || !texto) return;
  try {
    estado.comentarios.push(await db.inserir("comentarios", { gasto_id: g.id, autor: meuNome(), texto }));
    inp.value = "";
    renderConversaGasto(g); render();
  } catch (e) { erro(e); }
}

async function reagirGasto(reacao) {
  const g = editandoGasto; if (!g) return;
  const minha = estado.comentarios.find((c) => c.gasto_id === g.id && c.reacao && !c.texto && c.autor === meuNome());
  try {
    if (minha) { await db.remover("comentarios", minha.id); estado.comentarios = estado.comentarios.filter((c) => c.id !== minha.id); }
    if (!minha || minha.reacao !== reacao) estado.comentarios.push(await db.inserir("comentarios", { gasto_id: g.id, autor: meuNome(), reacao }));
    renderConversaGasto(g); render();
  } catch (e) { erro(e); }
}

/** Selo no extrato: cadeado (pessoal) e número de mensagens. */
function seloJuntos(g) {
  const n = juntosAtivo() ? estado.comentarios.filter((c) => c.gasto_id === g.id && c.texto).length : 0;
  return (g.pessoal ? " · 🔒 pessoal" : "") + (n ? ` · 💬 ${n}` : "");
}

// ================================================================
// MESADA
// ================================================================
const mesadaDe = (p) => estado.mesadas.find((m) => m.pessoa === p) || null;
/** Quanto a pessoa gastou no mês em gastos pessoais (os do outro chegam só com valor). */
const usadoMesada = (p, comp = estado.mes) => soma(gastosDoMes(comp).filter((g) => g.pessoal && g.responsavel === p), (g) => g.valor);

function abrirMesada(pessoaNome) {
  const f = $("#form-mesada"), m = mesadaDe(pessoaNome);
  f.reset();
  f.elements.pessoa.value = pessoaNome;
  f.elements.valor.value = m ? paraCampo(m.valor) : "";
  $("#titulo-mesada").textContent = "Mesada de " + pessoaNome;
  $("#modal-mesada").showModal();
}

async function salvarMesada(ev) {
  ev.preventDefault();
  const f = ev.target.elements, pessoaNome = f.pessoa.value, valor = parseValor(f.valor.value);
  if (Number.isNaN(valor)) return toast("Informe o valor");
  const atual = mesadaDe(pessoaNome);
  try {
    if (!valor && atual) { await db.remover("mesadas", atual.id); estado.mesadas = estado.mesadas.filter((m) => m.id !== atual.id); }
    else if (atual) Object.assign(atual, await db.atualizar("mesadas", atual.id, { valor }));
    else if (valor) estado.mesadas.push(await db.inserir("mesadas", { pessoa: pessoaNome, valor }));
    $("#modal-mesada").close(); render();
    toast(valor ? `Mesada de ${pessoaNome}: ${fmt(valor)} por mês` : `Mesada de ${pessoaNome} removida`);
  } catch (e) { erro(e); }
}

// ================================================================
// PEDIDOS "POSSO COMPRAR?"
// ================================================================
function abrirPedido() {
  if (!juntosAtivo()) return toast("Rode a migração 10 no Supabase primeiro");
  $("#form-pedido").reset();
  $("#impacto-pedido").textContent = "";
  $("#modal-pedido").showModal();
  setTimeout(() => $("#form-pedido").elements.valor.focus(), 250);
}

/** Mostra, enquanto digita, quanto sobraria no mês com a compra. */
function impactoPedido() {
  const v = parseValor($("#form-pedido").elements.valor.value);
  const n = typeof numerosDoMes === "function" ? numerosDoMes(compDe(new Date())) : null;
  $("#impacto-pedido").textContent = v && n?.renda ? `Com essa compra, devem sobrar ${fmt(n.sobraPrevista - v)} neste mês (hoje a previsão é ${fmt(n.sobraPrevista)}).` : "";
}

async function salvarPedido(ev) {
  ev.preventDefault();
  const f = ev.target.elements, valor = parseValor(f.valor.value);
  if (!valor) return toast("Informe o valor");
  try {
    estado.pedidos.push(await db.inserir("pedidos", { descricao: f.descricao.value.trim(), valor, motivo: f.motivo.value.trim() || null, autor: meuNome(), status: "aberto" }));
    $("#modal-pedido").close(); render();
    toast(temCasal() ? `Pedido enviado para ${outrosNomes().join(" e ")}` : "Pedido salvo");
  } catch (e) { erro(e); }
}

async function responderPedido(id, status) {
  const p = estado.pedidos.find((x) => x.id === id); if (!p) return;
  const resposta = status === "recusado" ? (prompt("Quer explicar? (opcional)") || "").trim().slice(0, 300) || null : null;
  try {
    Object.assign(p, await db.atualizar("pedidos", id, { status, resposta, respondido_por: meuNome(), respondido_em: new Date().toISOString() }));
    render(); toast(status === "aprovado" ? "Pedido aprovado ✓" : "Pedido recusado");
  } catch (e) { erro(e); }
}

async function marcarComprado(id) {
  const p = estado.pedidos.find((x) => x.id === id); if (!p) return;
  try {
    Object.assign(p, await db.atualizar("pedidos", id, { status: "comprado" }));
    render();
    abrirGasto(null, { descricao: p.descricao, valor: p.valor });
  } catch (e) { erro(e); }
}

async function apagarPedido(id) {
  if (!confirm("Apagar este pedido?")) return;
  try { await db.remover("pedidos", id); estado.pedidos = estado.pedidos.filter((x) => x.id !== id); render(); } catch (e) { erro(e); }
}

const pedidosParaMim = () => estado.pedidos.filter((p) => p.status === "aberto" && p.autor !== meuNome());

function itemPedido(p) {
  const meu = p.autor === meuNome();
  const st = { aberto: meu ? "Esperando resposta" : "Esperando você", aprovado: `Aprovado por ${p.respondido_por || ""}`, recusado: `Recusado por ${p.respondido_por || ""}`, comprado: "Comprado" }[p.status];
  const acoes = p.status === "aberto" && !meu
    ? `<button type="button" class="btn btn-primary" data-pedido-aprovar="${p.id}">Aprovar</button><button type="button" class="btn btn-ghost" data-pedido-recusar="${p.id}">Agora não</button>`
    : p.status === "aprovado" && meu ? `<button type="button" class="btn btn-primary" data-pedido-comprei="${p.id}">Comprei: lançar gasto</button>`
    : meu && p.status !== "comprado" ? `<button type="button" class="btn-link perigo" data-pedido-apagar="${p.id}">Apagar</button>` : "";
  return `<li class="pedido st-${p.status}">
    <div class="pedido-topo"><b>${esc(p.descricao)}</b><b>${fmt(p.valor)}</b></div>
    <small>${esc(p.autor)} · ${esc(quando(p.created_at))} · <span class="pedido-st">${esc(st)}</span></small>
    ${p.motivo ? `<p>“${esc(p.motivo)}”</p>` : ""}${p.resposta ? `<p class="muted">${esc(p.respondido_por)}: “${esc(p.resposta)}”</p>` : ""}
    ${acoes ? `<div class="pedido-acoes">${acoes}</div>` : ""}</li>`;
}

// ================================================================
// REUNIÃO DO CASAL (fechamento do mês anterior + focos do mês)
// ================================================================
const compReuniao = () => somaMes(compDe(new Date()), -1);
const fechamentoDe = (comp) => estado.fechamentos.find((f) => String(f.competencia).slice(0, 10) === comp) || null;
/** Falta eu confirmar a reunião do mês que acabou? (só se o mês teve algum dado) */
function reuniaoPendente() {
  if (!juntosAtivo()) return false;
  const comp = compReuniao(), f = fechamentoDe(comp);
  if (f && (f.confirmados || []).includes(meuNome())) return false;
  return gastosDoMes(comp).length > 0 || contasDoMes(comp).some((c) => c.pagamento);
}

const reuniao = { passo: 0, focos: new Set(), combinado: "" };
const PASSOS_REUNIAO = ["Começo", "Como foi", "A nota", "Destaques", "Focos", "Combinado"];

function abrirReuniao() {
  if (!juntosAtivo()) return toast("Rode a migração 10 no Supabase primeiro");
  const f = fechamentoDe(compReuniao());
  reuniao.passo = 0;
  reuniao.focos = new Set((f?.focos || []).map((x) => x.id));
  reuniao.combinado = f?.combinado || "";
  if (!reuniao.focos.size) focosDoMes(gerarInsights(compDe(new Date()))).forEach((x) => reuniao.focos.add(x.id));
  desenharReuniao();
  $("#modal-reuniao").showModal();
}

function desenharReuniao() {
  const comp = compReuniao(), atual = compDe(new Date());
  const mesPassado = nomeMes(comp, "mes"), mesAtual = nomeMes(atual, "mes");
  const f = fechamentoDe(comp), outrosConfirmaram = (f?.confirmados || []).filter((n) => n !== meuNome());
  const p = reuniao.passo;
  $("#reuniao-passos").innerHTML = PASSOS_REUNIAO.map((_, i) => `<span class="${i <= p ? "feito" : ""}"></span>`).join("");
  let html = "";
  if (p === 0) {
    html = `<h2>Reunião de ${esc(mesPassado)}</h2>
      <p class="explica">Dez minutos, os ${temCasal() ? "dois" : ""} juntos: ver como foi ${esc(mesPassado)}, comemorar o que deu certo e combinar até 3 focos para ${esc(mesAtual)}.</p>
      ${outrosConfirmaram.length ? `<div class="aviso-inline"><strong>${esc(outrosConfirmaram.join(" e "))} já fez a reunião</strong><span>Os focos e o combinado que ${outrosConfirmaram.length > 1 ? "eles escolheram" : "foram escolhidos"} já estão marcados. Confira e confirme.</span></div>` : ""}
      <ol class="reuniao-lista"><li>Como foi o mês</li><li>A nota de saúde financeira</li><li>O que foi bem e o que pesou</li><li>Os focos de ${esc(mesAtual)}</li><li>O combinado do casal</li></ol>`;
  } else if (p === 1) {
    const fe = fechamentoMes(comp);
    html = `<h2>Como foi ${esc(mesPassado)}</h2>${fe ? `<div class="fech-grade">
      <div><small>Gastos do dia a dia</small><b>${fmt(fe.gastos)}</b>${fe.varGastos !== null ? `<em class="${fe.varGastos > 0.05 ? "warn" : fe.varGastos < -0.05 ? "good" : ""}">${fe.varGastos > 0 ? "+" : fe.varGastos < 0 ? "−" : ""}${Math.round(Math.abs(fe.varGastos) * 100)}% que no mês anterior</em>` : ""}</div>
      <div><small>Contas fixas</small><b>${fmt(fe.fixas)}</b></div>
      ${fe.sobra !== null ? `<div><small>${fe.sobra >= 0 ? "Sobrou" : "Faltou"}</small><b>${fmt(Math.abs(fe.sobra))}</b></div>` : ""}
      <div><small>Guardaram</small><b>${fmt(fe.aportes)}</b></div></div>` : `<p class="muted">Ainda há poucos dados de ${esc(mesPassado)}.</p>`}
      <p class="muted pequeno">Pergunta para conversar: alguma coisa surpreendeu vocês?</p>`;
  } else if (p === 2) {
    const s = saudeFinanceira(comp);
    html = `<h2>A nota de ${esc(mesPassado)}</h2>${s ? `<div class="diag-topo">${anelNota(s, 64)}<div><small>Saúde financeira</small><b class="${s.faixa.cls}">${s.faixa.txt}</b></div></div>
      <ul class="pilares">${s.pilares.map((x) => `<li><div class="orc-linha"><span>${esc(x.nome)}</span><span>${x.nota}</span></div><div class="meter-orc ${x.nota >= 70 ? "bom" : x.nota >= 40 ? "warn" : "crit"}"><span style="width:${Math.max(3, x.nota)}%"></span></div><small class="muted">${esc(x.txt)}</small></li>`).join("")}</ul>`
      : `<p class="muted">Cadastre as rendas para o Plinc calcular a nota.</p>`}`;
  } else if (p === 3) {
    const ins = gerarInsights(comp), bons = ins.filter((i) => i.nivel === "good").slice(0, 3), pesou = ins.filter((i) => i.nivel === "crit" || i.nivel === "warn").slice(0, 3);
    html = `<h2>O que foi bem e o que pesou</h2>
      ${bons.length ? `<h3 class="good">Para comemorar</h3><ul class="lista-ins">${bons.map((i) => itemInsight({ ...i, rotulo: null })).join("")}</ul>` : ""}
      ${pesou.length ? `<h3 class="warn">Para melhorar</h3><ul class="lista-ins">${pesou.map((i) => itemInsight({ ...i, rotulo: null })).join("")}</ul>` : ""}
      ${!bons.length && !pesou.length ? `<p class="muted">Nada fora do normal em ${esc(mesPassado)}.</p>` : ""}`;
  } else if (p === 4) {
    const op = gerarInsights(atual).filter((i) => i.foco || i.nivel === "dica").slice(0, 6);
    html = `<h2>Focos de ${esc(mesAtual)}</h2><p class="explica">Escolham até 3. Eles aparecem no Início ao longo do mês.</p>
      ${op.length ? `<ul class="focos-escolha">${op.map((i) => `<li><label class="check"><input type="checkbox" data-foco="${esc(i.id)}" ${reuniao.focos.has(i.id) ? "checked" : ""}><span><b>${esc(i.titulo)}</b><small>${esc(i.texto)}</small></span></label></li>`).join("")}</ul>`
      : `<p class="muted">O Plinc não viu nada urgente para ${esc(mesAtual)}. Usem o combinado no próximo passo.</p>`}`;
  } else {
    html = `<h2>O combinado do casal</h2><p class="explica">Uma frase que vocês dois topam seguir em ${esc(mesAtual)}.</p>
      <label>Combinado<textarea name="combinado" maxlength="500" rows="3" placeholder="Ex.: delivery só no fim de semana; guardar R$ 500 até o dia 10">${esc(reuniao.combinado)}</textarea></label>
      <p class="muted pequeno">${outrosConfirmaram.length ? `${esc(outrosConfirmaram.join(" e "))} já confirmou.` : temCasal() ? `Depois, ${esc(outrosNomes().join(" e "))} confirma pelo celular.` : ""}</p>`;
  }
  $("#reuniao-corpo").innerHTML = html;
  $("#btn-reuniao-voltar").hidden = p === 0;
  $("#btn-reuniao-seguir").textContent = p === 0 ? "Começar" : p === PASSOS_REUNIAO.length - 1 ? `Confirmar como ${meuNome()}` : "Seguir";
}

function guardarRespostasReuniao() {
  $$("#reuniao-corpo [data-foco]").forEach((c) => (c.checked ? reuniao.focos.add(c.dataset.foco) : reuniao.focos.delete(c.dataset.foco)));
  const t = $("#reuniao-corpo textarea[name=combinado]"); if (t) reuniao.combinado = t.value.trim();
}

async function seguirReuniao(ev) {
  ev.preventDefault();
  guardarRespostasReuniao();
  if (reuniao.passo === 4 && reuniao.focos.size > 3) return toast("Escolham no máximo 3 focos");
  if (reuniao.passo < PASSOS_REUNIAO.length - 1) { reuniao.passo++; return desenharReuniao(); }
  const comp = compReuniao(), atual = compDe(new Date()), f = fechamentoDe(comp);
  const insAtual = gerarInsights(atual);
  const focos = [...reuniao.focos].map((id) => insAtual.find((i) => i.id === id) || (f?.focos || []).find((x) => x.id === id)).filter(Boolean).map((i) => ({ id: i.id, titulo: i.titulo }));
  const s = saudeFinanceira(comp);
  const dados = { focos, combinado: reuniao.combinado || null, confirmados: [...new Set([...(f?.confirmados || []), meuNome()])], nota: s ? s.nota : null };
  try {
    if (f) Object.assign(f, await db.atualizar("fechamentos", f.id, { ...dados, atualizado_em: new Date().toISOString() }));
    else estado.fechamentos.push(await db.inserir("fechamentos", { competencia: comp, ...dados }));
    $("#modal-reuniao").close(); render();
    toast("Reunião confirmada ✓ Bom mês para vocês!");
  } catch (e) {
    // os dois confirmaram ao mesmo tempo: busca de novo e tenta mais uma vez
    if (!f && /duplicate|unique|23505/i.test(String(e?.message || e?.code || ""))) { await carregar({ silencioso: true }); return seguirReuniao(ev); }
    erro(e);
  }
}

// ================================================================
// TELAS
// ================================================================
/** Cartão no Início: reunião do mês (dias 1 a 10) e pedidos esperando resposta. */
function renderCardJuntos() {
  const el = $("#card-juntos"); if (!el) return;
  if (!juntosAtivo() || estado.mes !== compDe(new Date())) { el.hidden = true; return; }
  const itens = [];
  const dia = new Date().getDate();
  if (dia <= 10 && reuniaoPendente()) {
    const f = fechamentoDe(compReuniao()), outros = (f?.confirmados || []).filter((n) => n !== meuNome());
    itens.push(`<button type="button" class="juntos-item" data-acao="reuniao"><span class="bola-cat">${svg("calendario")}</span>
      <span><b>Reunião de ${esc(nomeMes(compReuniao(), "mes"))}</b><small>${outros.length ? `${esc(outros.join(" e "))} já fez: falta você confirmar` : "10 minutos para fechar o mês juntos"}</small></span><span class="seta">›</span></button>`);
  }
  pedidosParaMim().slice(0, 2).forEach((p) => itens.push(`<button type="button" class="juntos-item" data-ir="casal"><span class="bola-cat">${svg("sacola")}</span>
    <span><b>${esc(p.autor)} pediu: ${esc(p.descricao)}</b><small>${fmt(p.valor)} · toque para responder</small></span><span class="seta">›</span></button>`));
  const f = fechamentoDe(compReuniao());
  if (!itens.length && f?.focos?.length && dia <= 31) {
    itens.push(`<div class="juntos-focos"><small>Focos combinados para ${esc(nomeMes(compDe(new Date()), "mes"))}</small>${f.focos.map((x) => `<span>• ${esc(x.titulo)}</span>`).join("")}${f.combinado ? `<span class="muted">“${esc(f.combinado)}”</span>` : ""}</div>`);
  }
  el.hidden = !itens.length;
  el.innerHTML = itens.join("");
}

function renderJuntos() {
  const el = $("#juntos"); if (!el) return;
  if (!juntosAtivo()) {
    el.innerHTML = `<div class="card aviso"><strong>Falta um passo no banco de dados</strong><p class="muted pequeno" style="margin-bottom:0">Rode <code>supabase/migracao-10-casal.sql</code> no SQL Editor do Supabase e recarregue o app.</p></div>`;
    return;
  }
  const comp = compReuniao(), f = fechamentoDe(comp), pend = reuniaoPendente();
  const hist = estado.fechamentos.slice().sort((a, b) => String(b.competencia).localeCompare(String(a.competencia))).slice(0, 6);
  const pedidos = estado.pedidos.slice().sort((a, b) => (a.status === "aberto" ? 0 : 1) - (b.status === "aberto" ? 0 : 1) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 10);
  const conversas = estado.comentarios.filter((c) => c.texto && c.autor !== meuNome()).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
  el.innerHTML = `
    <article class="card">
      <div class="card-topo"><h2>Reunião de ${esc(nomeMes(comp, "mes"))}</h2></div>
      ${pend ? `<p class="muted">${f ? `${esc((f.confirmados || []).join(" e "))} já fez. Falta você confirmar os focos e o combinado.` : "Dez minutos para ver como foi o mês e combinar os focos do próximo."}</p>
        <button type="button" class="btn btn-primary btn-bloco" data-acao="reuniao">${f ? "Ver e confirmar" : "Começar a reunião"}</button>`
      : f ? `<p class="muted">Feita ✓ ${esc((f.confirmados || []).join(" e "))} ${(f.confirmados || []).length > 1 ? "confirmaram" : "confirmou"}.</p>${f.focos?.length ? `<ul class="focos-lista">${f.focos.map((x) => `<li>${esc(x.titulo)}</li>`).join("")}</ul>` : ""}${f.combinado ? `<p>“${esc(f.combinado)}”</p>` : ""}
        <button type="button" class="btn-link" data-acao="reuniao">Rever a reunião ›</button>`
      : `<p class="muted">O mês passado não teve lançamentos. A próxima reunião é no dia 1.</p>`}
      ${hist.length > (f ? 1 : 0) ? `<div class="hist-reunioes"><small>Meses anteriores</small>${hist.filter((h) => h !== f).map((h) => `<div class="orc-linha"><span>${esc(nomeMes(String(h.competencia).slice(0, 10), "medio"))}${h.combinado ? ` · “${esc(h.combinado)}”` : ""}</span><b>${h.nota ?? "–"}</b></div>`).join("")}</div>` : ""}
    </article>

    ${temCasal() ? `<article class="card">
      <div class="card-topo"><h2>Posso comprar?</h2><button type="button" class="btn-link" data-acao="novo-pedido">Novo pedido</button></div>
      ${pedidos.length ? `<ul class="pedidos">${pedidos.map(itemPedido).join("")}</ul>` : `<p class="muted">Antes de uma compra maior, peça a opinião de ${esc(outrosNomes().join(" e "))}. Ninguém é pego de surpresa na fatura.</p>`}
    </article>` : ""}

    <article class="card">
      <div class="card-topo"><h2>Mesada de cada um</h2></div>
      <p class="muted pequeno">Um valor livre por mês. Entram os gastos marcados como pessoais.</p>
      <ul class="mesadas">${PESSOAS.map((p) => {
        const m = mesadaDe(p), u = usadoMesada(p), st = m ? statusOrc(u, Number(m.valor)) : null;
        return `<li><button type="button" class="orc-item" data-mesada="${esc(p)}">
          <span class="ac-av">${esc(p.charAt(0).toUpperCase())}</span>
          <div class="orc-meio">
            <div class="orc-linha"><span class="nome">${esc(p)}</span><span class="valor">${m ? `${fmt(u)} de ${fmt(m.valor)}` : "Sem mesada"}</span></div>
            ${m ? `<div class="meter-orc ${st.cls}"><span style="width:${st.pct}%"></span></div><div class="orc-linha orc-st"><span class="${st.cls}">${st.txt}</span></div>` : `<div class="orc-linha orc-st"><span class="neutro">${u ? `${fmt(u)} em gastos pessoais` : "Toque para definir"}</span></div>`}
          </div></button></li>`;
      }).join("")}</ul>
    </article>

    ${conversas.length ? `<article class="card"><h2>Conversas recentes</h2><ul class="comentarios lista-conversas">${conversas.map((c) => {
      const g = estado.gastos.find((x) => x.id === c.gasto_id);
      return `<li><button type="button" class="btn-link" data-editar-gasto="${c.gasto_id}">${esc(c.autor)} sobre <b>${esc(g?.descricao || "um gasto")}</b></button><span>${esc(c.texto)}</span><small>${esc(quando(c.created_at))}</small></li>`;
    }).join("")}</ul></article>` : ""}`;
}

function ligarJuntos() {
  $("#form-mesada").addEventListener("submit", travar(salvarMesada));
  $("#form-pedido").addEventListener("submit", travar(salvarPedido));
  $("#form-pedido").elements.valor.addEventListener("input", impactoPedido);
  $("#form-reuniao").addEventListener("submit", travar(seguirReuniao));
  $("#btn-reuniao-voltar").addEventListener("click", () => { guardarRespostasReuniao(); reuniao.passo = Math.max(0, reuniao.passo - 1); desenharReuniao(); });
  $("#conversa-gasto").addEventListener("click", (ev) => {
    const r = ev.target.closest("[data-reagir]"); if (r) return travar(() => reagirGasto(r.dataset.reagir))(ev);
    if (ev.target.closest("#btn-comentar")) travar(comentarGasto)(ev);
  });
  $("#conversa-gasto").addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.id === "input-comentario") { ev.preventDefault(); travar(comentarGasto)(ev); } });
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-mesada],[data-pedido-aprovar],[data-pedido-recusar],[data-pedido-comprei],[data-pedido-apagar],[data-acao=reuniao],[data-acao=novo-pedido]");
    if (!t) return;
    if (t.dataset.mesada) abrirMesada(t.dataset.mesada);
    else if (t.dataset.pedidoAprovar) travar(() => responderPedido(t.dataset.pedidoAprovar, "aprovado"))(ev);
    else if (t.dataset.pedidoRecusar) travar(() => responderPedido(t.dataset.pedidoRecusar, "recusado"))(ev);
    else if (t.dataset.pedidoComprei) travar(() => marcarComprado(t.dataset.pedidoComprei))(ev);
    else if (t.dataset.pedidoApagar) travar(() => apagarPedido(t.dataset.pedidoApagar))(ev);
    else if (t.dataset.acao === "reuniao") abrirReuniao();
    else if (t.dataset.acao === "novo-pedido") abrirPedido();
  });
}
document.addEventListener("DOMContentLoaded", ligarJuntos);
if (document.readyState !== "loading") ligarJuntos();
