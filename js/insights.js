/* Plinc — Diagnóstico: lê o histórico da família e transforma em nota de saúde financeira, insights, perfil e fechamento do mês.
 * Tudo é calculado aqui no aparelho, com regras e estatística simples (médias dos meses anteriores, ritmo do mês,
 * comparação com a renda). Nenhum dado sai do app. Não é recomendação de investimento. */
"use strict";

// ---------- Números do mês ----------
const IA_HIST = 3;                         // quantos meses anteriores formam o "normal"
const RE_RESERVA = /reserva|emergencia/;
const RE_ASSINATURA = /assinatura|streaming|netflix|spotify|disney|prime|youtube|hbo|max\b|deezer|globoplay|apple/;
const pctDe = (x) => `${Math.round(x * 100)}%`;
const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Quanto do mês já passou: 1 para meses passados, 0 para futuros. */
function fracaoDoMes(comp) {
  const atual = compDe(new Date());
  if (comp < atual) return 1;
  if (comp > atual) return 0;
  const d = new Date();
  return d.getDate() / new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** Meses anteriores ao comp que têm gastos lançados (até 6 meses para trás), do mais recente ao mais antigo. */
function mesesComHistorico(comp, n = IA_HIST) {
  const r = [];
  for (let i = 1; i <= 6 && r.length < n; i++) { const m = somaMes(comp, -i); if (gastosDoMes(m).length) r.push(m); }
  return r;
}

const porCategoria = (gastos) => { const o = {}; gastos.forEach((g) => (o[g.categoria] = (o[g.categoria] || 0) + Number(g.valor))); return o; };
const aportesDoMes = (comp) => soma(estado.aportes.filter((a) => (a.data || "").slice(0, 7) === comp.slice(0, 7)), (a) => a.valor);

/** Fotografia do mês: renda, fixas, gastos (e a projeção até o fim do mês), o "normal" dos meses anteriores. */
function numerosDoMes(comp) {
  const fr = fracaoDoMes(comp);
  const hist = mesesComHistorico(comp);
  const renda = soma(estado.rendas.filter((r) => r.ativa), (r) => r.valor);
  const fixas = soma(contasDoMes(comp), (c) => c.valorMes);
  const gastosLista = estado.migracao2 ? gastosDoMes(comp) : [];
  const gastos = soma(gastosLista, (g) => g.valor);
  const mediaGastos = hist.length ? soma(hist, (m) => soma(gastosDoMes(m), (g) => g.valor)) / hist.length : null;
  // projeção: o que já foi gasto + o resto do mês no ritmo normal (sem histórico, o ritmo deste mês)
  const projGastos = fr >= 1 ? gastos : mediaGastos !== null ? Math.max(gastos, gastos + mediaGastos * (1 - fr)) : fr >= 0.25 ? gastos / fr : gastos;
  const catMes = porCategoria(gastosLista);
  const catHist = {};
  hist.forEach((m) => Object.entries(porCategoria(gastosDoMes(m))).forEach(([c, v]) => ((catHist[c] ||= []).push(v))));
  const aportes = aportesDoMes(comp);
  const histAportes = [1, 2, 3].map((i) => aportesDoMes(somaMes(comp, -i)));
  const mediaAportes = soma(histAportes, (x) => x) / 3;
  return { comp, fr, hist, renda, fixas, gastosLista, gastos, mediaGastos, projGastos, catMes, catHist, aportes, mediaAportes,
    sobraPrevista: renda ? renda - fixas - projGastos : null };
}

/** Custo de um mês normal da família (contas fixas + gastos), usado para medir a reserva. */
const custoMensal = (n) => n.fixas + (n.mediaGastos ?? n.projGastos);

function reservaInfo(n) {
  const meta = estado.metas.find((m) => m.ativa !== false && RE_RESERVA.test(semAcento(m.nome)));
  const custo = custoMensal(n);
  return { meta, guardado: meta ? guardadoEm(meta) : 0, custo, meses: meta && custo ? guardadoEm(meta) / custo : 0 };
}

// ---------- Nota de saúde financeira (0 a 100) ----------
/** Cinco pilares com peso. Sem renda cadastrada não dá para calcular (devolve null). */
function saudeFinanceira(comp = estado.mes) {
  const n = numerosDoMes(comp);
  if (!n.renda) return null;
  const sobraPct = n.sobraPrevista / n.renda;
  const fixasPct = n.fixas / n.renda;
  const res = reservaInfo(n);
  const poupPct = Math.max(n.aportes, n.mediaAportes) / n.renda;
  const orc = estado.orcamentos.filter((o) => o.ativa && Number(o.limite) > 0);
  // dentro do limite: não passou e, no mês atual, o ritmo não leva a passar mais de 10%
  const dentro = orc.filter((o) => { const v = n.catMes[o.categoria] || 0, lim = Number(o.limite); return v <= lim && (n.fr >= 1 || v / Math.max(n.fr, 0.5) <= lim * 1.1); });
  const pilares = [
    { id: "sobra", nome: "Sobra no fim do mês", peso: 25, nota: sobraPct >= 0.2 ? 100 : sobraPct >= 0 ? 40 + (sobraPct / 0.2) * 60 : limitar(40 + sobraPct * 200, 0, 40),
      txt: n.sobraPrevista >= 0 ? `Devem sobrar ${fmt(n.sobraPrevista)} (${pctDe(sobraPct)} da renda)` : `Devem faltar ${fmt(-n.sobraPrevista)}` },
    { id: "fixas", nome: "Peso das contas fixas", peso: 20, nota: limitar((0.7 - fixasPct) / 0.3) * 100,
      txt: `${pctDe(fixasPct)} da renda vai para contas fixas` },
    { id: "reserva", nome: "Reserva de emergência", peso: 20, nota: limitar(res.meses / 6) * 100,
      txt: res.meta ? `Cobre ${res.meses < 1 ? "menos de 1 mês" : `${res.meses.toFixed(1).replace(".", ",")} meses`} de custos` : "Ainda não tem uma meta de reserva" },
    { id: "poupanca", nome: "Quanto guardam por mês", peso: 20, nota: limitar(poupPct / 0.2) * 100,
      txt: `${pctDe(poupPct)} da renda vai para as metas` },
    { id: "controle", nome: "Orçamentos em dia", peso: 15, nota: orc.length ? (dentro.length / orc.length) * 100 : 50,
      txt: orc.length ? `${dentro.length} de ${orc.length} categorias dentro do limite` : "Sem limites de gasto cadastrados" }
  ];
  // dívidas com juros (migração 10): entram como pilar só para quem tem dívida em aberto
  const ativas = estado.migracao10 && typeof dividasAtivas === "function" ? dividasAtivas() : [];
  if (ativas.length) {
    const jm = soma(ativas, (d) => (Number(d.saldo) * Number(d.juros_mes || 0)) / 100);
    pilares.push({ id: "dividas", nome: "Juros de dívidas", peso: 20, nota: limitar(1 - jm / (n.renda * 0.05)) * 100,
      txt: jm ? `${fmt(jm)} de juros por mês (${pctDe(jm / n.renda)} da renda)` : "Dívidas sem juros" });
  }
  pilares.forEach((p) => (p.nota = Math.round(p.nota)));
  const nota = Math.round(soma(pilares, (p) => p.nota * p.peso) / soma(pilares, (p) => p.peso));
  const faixa = nota >= 80 ? { cls: "good", txt: "Ótima" } : nota >= 60 ? { cls: "ok", txt: "Boa" } : nota >= 40 ? { cls: "warn", txt: "Atenção" } : { cls: "crit", txt: "Precisa de cuidado" };
  return { nota, faixa, pilares, numeros: n };
}

// ---------- Insights ----------
/** Tudo o que o Plinc percebeu no mês, do mais urgente ao mais tranquilo.
 *  nivel: crit (agir já) · warn (atenção) · dica (sugestão) · good (vai bem). foco = dá para agir neste mês. */
function gerarInsights(comp = estado.mes) {
  if (comp > compDe(new Date())) return [];
  const n = numerosDoMes(comp);
  const atual = comp === compDe(new Date());
  const mes = nomeMes(comp, "mes");
  const L = [];
  const add = (i) => L.push({ foco: i.nivel === "crit" || i.nivel === "warn", peso: 0, ...i });

  // 1. Renda e sobra do mês
  if (!n.renda) add({ id: "sem-renda", nivel: "dica", icone: "moeda", titulo: "Cadastre as rendas da família", foco: true,
    texto: "Com a renda, o Plinc calcula quanto deve sobrar no mês e a nota de saúde financeira de vocês.", ir: "mais", rotulo: "Ir para Rendas" });
  else if (n.sobraPrevista < 0) add({ id: "vai-faltar", nivel: "crit", icone: "moeda", peso: -n.sobraPrevista,
    titulo: atual ? `No ritmo atual, faltam ${fmt(-n.sobraPrevista)} em ${mes}` : `${nomeMes(comp, "mes").replace(/^./, (c) => c.toUpperCase())} fechou ${fmt(-n.sobraPrevista)} no vermelho`,
    texto: `Contas fixas (${fmt(n.fixas)}) + gastos${atual ? " previstos" : ""} (${fmt(n.projGastos)}) passam da renda (${fmt(n.renda)}). Os gastos do dia a dia são onde dá para segurar mais rápido.`, ir: "gastos", rotulo: "Ver gastos" });
  else if (n.sobraPrevista / n.renda < 0.1) add({ id: "sobra-pouca", nivel: "warn", icone: "moeda", peso: n.renda,
    titulo: `${atual ? "Devem sobrar" : "Sobraram"} só ${fmt(n.sobraPrevista)} em ${mes}`,
    texto: `É ${pctDe(n.sobraPrevista / n.renda)} da renda. Uma folga de 10% a 20% ajuda a guardar para as metas e a absorver imprevistos.`, ir: "gastos", rotulo: "Ver gastos" });
  else add({ id: "sobra-boa", nivel: "good", icone: "moeda",
    titulo: `${atual ? "Devem sobrar" : "Sobraram"} ${fmt(n.sobraPrevista)} em ${mes}`,
    texto: `${pctDe(n.sobraPrevista / n.renda)} da renda.${atual ? " Uma ideia: separar já uma parte para as metas, antes que vire gasto." : ""}`, ...(atual ? { acao: "novo-aporte", rotulo: "Guardar numa meta" } : {}) });

  // 2. Contas fixas pesadas
  if (n.renda && n.fixas / n.renda > 0.5) add({ id: "fixas-pesadas", nivel: n.fixas / n.renda > 0.6 ? "warn" : "dica", icone: "casa", peso: n.fixas,
    titulo: `As contas fixas levam ${pctDe(n.fixas / n.renda)} da renda`,
    texto: "O que costuma ficar confortável é perto de 50%. Vale olhar as maiores contas e as assinaturas: um corte aqui vale para todos os meses.", ir: "contas", rotulo: "Ver contas fixas" });

  // 3. Categorias fora do normal (comparando com a média dos meses anteriores no mesmo ponto do mês)
  if (n.hist.length >= 2 && n.fr > 0) {
    const acima = [], abaixo = [];
    Object.entries(n.catMes).forEach(([cat, v]) => {
      const h = n.catHist[cat] || [];
      if (h.length < 2) return;
      const media = soma(h, (x) => x) / n.hist.length;
      const esperado = media * n.fr;
      if (esperado <= 0) return;
      if ((v >= esperado * 1.3 && v - esperado >= 50 && n.fr >= 0.25) || (v > media * 1.15 && v - media >= 50)) acima.push({ cat, v, esperado, media, dif: v - esperado });
    });
    if (n.fr >= 1) Object.entries(n.catHist).forEach(([cat, h]) => {
      if (h.length < 2) return;
      const media = soma(h, (x) => x) / n.hist.length, v = n.catMes[cat] || 0;
      if (media >= 100 && v <= media * 0.8) abaixo.push({ cat, v, media, dif: media - v });
    });
    acima.sort((a, b) => b.dif - a.dif).slice(0, 2).forEach((c) => add({ id: "cat-" + c.cat, nivel: "warn", icone: iconeDe(c.cat), peso: c.dif,
      titulo: `${c.cat}: ${pctDe(c.v / (n.fr >= 1 ? c.media : c.esperado) - 1)} acima do normal`,
      texto: n.fr >= 1 ? `Foram ${fmt(c.v)} em ${mes}; a média dos meses anteriores é ${fmt(c.media)}.`
        : `Até hoje foram ${fmt(c.v)}. O normal de vocês até esta altura do mês é ${fmt(c.esperado)} (${fmt(c.media)} no mês inteiro).`,
      ir: "gastos", filtrarCat: c.cat, rotulo: `Ver gastos de ${c.cat}` }));
    abaixo.sort((a, b) => b.dif - a.dif).slice(0, 1).forEach((c) => add({ id: "cat-menos-" + c.cat, nivel: "good", icone: iconeDe(c.cat), peso: c.dif,
      titulo: `${c.cat}: ${fmt(c.dif)} a menos que o normal`, texto: `Foram ${fmt(c.v)} em ${mes}, contra uma média de ${fmt(c.media)}. Bom trabalho!` }));
  }

  // 4. Orçamentos: estourado ou no ritmo de estourar
  estado.orcamentos.filter((o) => o.ativa && Number(o.limite) > 0).forEach((o) => {
    const v = n.catMes[o.categoria] || 0, lim = Number(o.limite);
    if (v > lim) add({ id: "orc-" + o.categoria, nivel: "crit", icone: iconeDe(o.categoria), peso: v - lim,
      titulo: `${o.categoria} passou ${fmt(v - lim)} do limite`, texto: `Limite de ${fmt(lim)} para o mês; já foram ${fmt(v)}.`,
      ir: "gastos", filtrarCat: o.categoria, rotulo: "Ver gastos" });
    else if (atual && n.fr >= 0.25 && n.fr < 0.95 && v / n.fr > lim * 1.1) add({ id: "orc-ritmo-" + o.categoria, nivel: "warn", icone: iconeDe(o.categoria), peso: v / n.fr - lim,
      titulo: `${o.categoria} vai passar do limite neste ritmo`,
      texto: `Já foram ${fmt(v)} de ${fmt(lim)}. Para fechar dentro, dá ${fmt(Math.max(0, lim - v) / Math.max(1, diasRestantesNoMes() || 1))} por dia até o fim do mês.`,
      ir: "gastos", filtrarCat: o.categoria, rotulo: "Ver gastos" });
  });

  // 5. Crédito: peso no mês e crescimento
  if (n.gastos >= 200 && typeof ehCredito === "function") {
    const cred = soma(n.gastosLista.filter(ehCredito), (g) => g.valor);
    const credHist = n.hist.map((m) => soma(gastosDoMes(m).filter(ehCredito), (g) => g.valor));
    const mediaCred = credHist.length ? soma(credHist, (x) => x) / credHist.length : 0;
    if (cred / n.gastos >= 0.65) add({ id: "credito-alto", nivel: "dica", icone: "cartao", peso: cred,
      titulo: `${pctDe(cred / n.gastos)} dos gastos de ${mes} foram no crédito`,
      texto: "O crédito empurra a conta para o mês que vem. Tudo bem usar, desde que a fatura caiba na sobra do próximo mês.", ir: "gastos", rotulo: "Ver cartões" });
    else if (mediaCred >= 200 && cred > mediaCred * (n.fr >= 1 ? 1.3 : n.fr * 1.3) && cred - mediaCred * Math.min(1, n.fr) >= 100 && n.fr >= 0.25)
      add({ id: "credito-subindo", nivel: "warn", icone: "cartao", peso: cred - mediaCred,
        titulo: "O uso do cartão está acima do normal", texto: `${fmt(cred)} no crédito em ${mes}, contra uma média de ${fmt(mediaCred)} por mês. Isso chega na fatura do mês que vem.`, ir: "gastos", rotulo: "Ver cartões" });
  }

  // 6. Contas variáveis que vieram mais caras
  contasDoMes(comp).filter((c) => c.variavel && c.pagamento).forEach((c) => {
    const ant = estado.pagamentos.filter((p) => p.conta_id === c.id && p.competencia < comp).sort((a, b) => b.competencia.localeCompare(a.competencia)).slice(0, 3);
    if (ant.length < 2) return;
    const media = soma(ant, (p) => p.valor_pago) / ant.length, v = Number(c.pagamento.valor_pago);
    if (v > media * 1.2 && v - media >= 20) add({ id: "variavel-" + c.id, nivel: "dica", icone: iconeDe(c.categoria, c.nome), peso: v - media,
      titulo: `${c.nome} veio ${pctDe(v / media - 1)} mais cara`, texto: `${fmt(v)} em ${mes}, contra uma média de ${fmt(media)} nos meses anteriores.`, ir: "contas", rotulo: "Ver contas" });
  });

  // 7. Gasto fora do padrão (bem acima do que costuma ser na categoria)
  const atipicos = n.gastosLista.map((g) => {
    const antes = estado.gastos.filter((x) => x.categoria === g.categoria && x.id !== g.id && x.data < comp).map((x) => Number(x.valor)).sort((a, b) => a - b);
    if (antes.length < 4) return null;
    // gasto que se repete com o mesmo nome e valor parecido (ex.: "Mercado do mês") não é fora do padrão
    const nome = semAcento(g.descricao);
    if (estado.gastos.filter((x) => x.id !== g.id && x.data < comp && semAcento(x.descricao) === nome && Number(x.valor) >= Number(g.valor) * 0.6).length >= 2) return null;
    const mediana = antes[Math.floor(antes.length / 2)];
    return Number(g.valor) >= 150 && Number(g.valor) > mediana * 3 ? { g, mediana } : null;
  }).filter(Boolean).sort((a, b) => b.g.valor - a.g.valor);
  if (atipicos[0]) { const { g, mediana } = atipicos[0]; add({ id: "atipico-" + g.id, nivel: "dica", icone: iconeDe(g.categoria, g.descricao), peso: Number(g.valor), foco: false,
    titulo: `Gasto fora do padrão: ${fmt(g.valor)} em ${g.categoria}`,
    texto: `“${g.descricao}” em ${dataCurta(g.data)}. Normalmente um gasto de ${g.categoria} fica perto de ${fmt(mediana)}. Se foi planejado, tudo certo.`, ir: "gastos", filtrarCat: g.categoria, rotulo: "Ver gasto" }); }

  // 8. Reserva de emergência
  if (atual && (n.renda || n.fixas)) {
    const res = reservaInfo(n);
    if (!res.meta) add({ id: "sem-reserva", nivel: "dica", icone: "escudo", peso: res.custo, foco: true,
      titulo: "Que tal começar uma reserva de emergência?", texto: `É o dinheiro para imprevistos (perder o emprego, conserto, saúde). O comum é ter de 3 a 6 meses de custos guardados: para vocês, entre ${fmt(res.custo * 3)} e ${fmt(res.custo * 6)}.`,
      acao: "nova-meta", rotulo: "Criar a meta" });
    else if (res.meses < 3) add({ id: "reserva-curta", nivel: "dica", icone: "escudo", peso: res.custo,
      titulo: `A reserva cobre ${res.meses < 1 ? "menos de 1 mês" : `${res.meses.toFixed(1).replace(".", ",")} meses`} de custos`,
      texto: `Faltam ${fmt(res.custo * 3 - res.guardado)} para chegar em 3 meses (${fmt(res.custo * 3)}). Ela vem antes das outras metas.`, ir: "metas", rotulo: "Ver metas" });
    else if (res.meses >= 6) add({ id: "reserva-ok", nivel: "good", icone: "escudo", titulo: "Reserva de emergência completa",
      texto: `Cobre ${res.meses.toFixed(1).replace(".", ",")} meses de custos. Daqui para frente, o que sobrar pode ir para as outras metas.` });
  }

  // 8b. Dívidas caras (plano de dívidas, migração 10)
  if (atual && estado.migracao10 && typeof dividasAtivas === "function") {
    const caras = dividasAtivas().filter((d) => Number(d.juros_mes) >= 5);
    if (caras.length) {
      const jm = soma(caras, (d) => (Number(d.saldo) * Number(d.juros_mes)) / 100);
      add({ id: "dividas-caras", nivel: "crit", icone: "cartao", peso: jm * 10, titulo: `Dívidas caras: ${fmt(jm)} de juros por mês`,
        texto: `${caras.map((d) => d.nome).join(", ")}. Quitar dívida com juros altos rende mais do que qualquer aplicação. Vejam a ordem para pagar.`,
        ir: "dividas", rotulo: "Ver o plano" });
    }
  }

  // 9. Metas fora do ritmo (só no mês atual: o ritmo é o de agora)
  if (atual) estado.metas.filter((m) => m.ativa !== false).forEach((m) => {
    const im = infoMeta(m);
    if (im.alerta === "crit") add({ id: "meta-" + m.id, nivel: "warn", icone: iconeMeta(m), peso: im.falta, titulo: `${m.nome}: o prazo passou`,
      texto: `Faltam ${fmt(im.falta)}. Vale escolher um prazo novo para o Plinc recalcular quanto guardar por mês.`, acao: null, abrirMeta: m.id, rotulo: "Abrir meta" });
    else if (im.alerta === "warn") add({ id: "meta-" + m.id, nivel: "warn", icone: iconeMeta(m), peso: im.falta / Math.max(1, mesesAte(m.prazo)),
      titulo: `${m.nome}: fora do ritmo para o prazo`,
      texto: `Vocês têm guardado ${fmt(im.ritmo)} por mês; para chegar em ${nomeMes(m.prazo, "medio").toLowerCase()}, precisam de ${fmt(im.falta / Math.max(1, mesesAte(m.prazo)))} por mês.`, abrirMeta: m.id, rotulo: "Abrir meta" });
  });
  if (n.renda && estado.metas.length) {
    const p = Math.max(n.aportes, n.mediaAportes) / n.renda;
    if (p >= 0.2) add({ id: "poupanca-boa", nivel: "good", icone: "porquinho", titulo: `Vocês guardam ${pctDe(p)} da renda`, texto: "Acima dos 20% que costumam ser recomendados. Continuem assim!" });
    else if (atual && n.fr >= 0.5 && !n.aportes && n.mediaAportes > 0) add({ id: "sem-aporte", nivel: "dica", icone: "porquinho", foco: true,
      titulo: `Ainda não guardaram nada em ${mes}`, texto: `Nos últimos meses vocês guardaram ${fmt(n.mediaAportes)} por mês, em média.`, acao: "novo-aporte", rotulo: "Guardar agora" });
  }

  // 10. Assinaturas
  const ass = contasDoMes(comp).filter((c) => RE_ASSINATURA.test(semAcento(c.categoria + " " + c.nome)));
  if (ass.length >= 3) add({ id: "assinaturas", nivel: "dica", icone: "play", peso: soma(ass, (c) => c.valorMes), foco: false,
    titulo: `${ass.length} assinaturas somam ${fmt(soma(ass, (c) => c.valorMes))} por mês`, texto: `São ${fmt(soma(ass, (c) => c.valorMes) * 12)} por ano. Vale conferir se vocês usam todas.`, ir: "contas", rotulo: "Ver contas" });

  // 10b. Próximos meses no vermelho (faturas e parcelas já compradas + o ritmo normal)
  if (atual && n.renda) {
    const neg = previsaoMeses(3).filter((p) => p.sobra < 0);
    if (neg.length) add({ id: "previsao-negativa", nivel: "warn", icone: "calendario", peso: -neg[0].sobra,
      titulo: `Em ${nomeMes(neg[0].comp, "mes")} deve faltar ${fmt(-neg[0].sobra)}`,
      texto: "Somando contas fixas, faturas e parcelas que já foram compradas e os gastos no ritmo de sempre. Segurar o crédito agora alivia esse mês.",
      ir: "diagnostico", rotulo: "Ver os próximos meses" });
  }

  // 11. Lançamentos parados (sem dados recentes, a análise fica cega)
  if (atual && estado.migracao2 && estado.gastos.length) {
    const ultima = estado.gastos.reduce((m, g) => (g.data > m ? g.data : m), "");
    const dias = ultima ? diasEntre(ultima, hojeISO()) : 99;
    if (dias >= 7) add({ id: "parado", nivel: "dica", icone: "lista", foco: true, peso: dias,
      titulo: `Faz ${dias} dias que nenhum gasto é lançado`, texto: "Importe o extrato do banco para o Plinc continuar acompanhando o mês com precisão.", acao: "importar", rotulo: "Importar extrato" });
  }

  const ordem = { crit: 0, warn: 1, dica: 2, good: 3 };
  return L.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || b.peso - a.peso);
}

/** Até 3 coisas para focar no mês: o que dá para agir, do mais urgente ao menos. */
const focosDoMes = (lista) => lista.filter((i) => i.foco).slice(0, 3);

// ---------- Perfil: como a família usa o dinheiro (últimos 3 meses) ----------
function perfilFamilia(comp = estado.mes) {
  const meses = [comp, somaMes(comp, -1), somaMes(comp, -2)];
  const gs = estado.gastos.filter((g) => meses.includes(g.data.slice(0, 8) + "01"));
  if (gs.length < 10) return [];
  const total = soma(gs, (g) => g.valor), tr = [];
  const cat = Object.entries(porCategoria(gs)).sort((a, b) => b[1] - a[1]);
  tr.push({ icone: iconeDe(cat[0][0]), titulo: `Onde mais vai dinheiro: ${cat[0][0]}`, texto: `${pctDe(cat[0][1] / total)} dos gastos do dia a dia${cat[1] ? `, depois ${cat[1][0]} (${pctDe(cat[1][1] / total)})` : ""}.` });
  if (typeof ehCredito === "function") {
    const c = soma(gs.filter(ehCredito), (g) => g.valor) / total;
    tr.push({ icone: "cartao", titulo: c >= 0.5 ? "Pagam mais no crédito" : "Pagam mais no Pix e no débito", texto: `${pctDe(c >= 0.5 ? c : 1 - c)} do valor dos gastos.` });
  }
  const fds = soma(gs.filter((g) => [0, 6].includes(new Date(g.data + "T12:00").getDay())), (g) => g.valor) / total;
  if (fds >= 0.4) tr.push({ icone: "ingresso", titulo: "Os fins de semana pesam", texto: `${pctDe(fds)} dos gastos acontecem no sábado e no domingo.` });
  const inicio = soma(gs.filter((g) => Number(g.data.slice(8, 10)) <= 10), (g) => g.valor) / total;
  if (inicio >= 0.5) tr.push({ icone: "calendario", titulo: "Gastam mais no começo do mês", texto: `${pctDe(inicio)} dos gastos ficam nos 10 primeiros dias. Deixar um valor separado para o fim do mês ajuda.` });
  const nMeses = new Set(gs.map((g) => g.data.slice(0, 7))).size;
  tr.push({ icone: "lista", titulo: `Uns ${Math.round(gs.length / nMeses)} gastos por mês`, texto: `De ${fmt(total / gs.length)} cada, em média.` });
  return tr;
}

// ---------- Fechamento do mês anterior ----------
function fechamentoMes(comp = somaMes(estado.mes, -1)) {
  const n = numerosDoMes(comp);
  if (!n.gastosLista.length && !contasDoMes(comp).some((c) => c.pagamento)) return null;
  const antes = numerosDoMes(somaMes(comp, -1));
  const var_ = antes.gastos ? n.gastos / antes.gastos - 1 : null;
  const s = saudeFinanceira(comp), sAntes = saudeFinanceira(somaMes(comp, -1));
  return { comp, gastos: n.gastos, varGastos: var_, fixas: n.fixas, sobra: n.sobraPrevista, aportes: n.aportes,
    nota: s?.nota ?? null, varNota: s && sAntes ? s.nota - sAntes.nota : null };
}

// ---------- Previsão dos próximos meses (dinheiro saindo da conta) ----------
/** Para cada um dos próximos n meses: renda, contas fixas, faturas já comprometidas, gastos novos esperados e a sobra.
 *  simulacao = { valor, parcelas }: uma compra no crédito feita hoje (para responder "posso parcelar isto?"). */
function previsaoMeses(n = 3, simulacao = null) {
  const atual = compDe(new Date());
  const base = numerosDoMes(atual);
  const media = base.mediaGastos ?? base.projGastos;
  const meses = base.hist.length ? base.hist : [atual];
  const gHist = meses.flatMap((m) => gastosDoMes(m)), totH = soma(gHist, (g) => g.valor);
  const credito = typeof ehCredito === "function" ? ehCredito : () => false;
  const partCred = totH ? soma(gHist.filter(credito), (g) => g.valor) / totH : 0;
  const estimar = (c, m) => (c.aDefinir ? previsaoVariavel(c, m) : c.valorMes);
  const r = [];
  for (let i = 1; i <= n; i++) {
    const m = somaMes(atual, i);
    const fixas = soma(contasDoMes(m).filter((c) => !c.cartao_id), (c) => estimar(c, m));
    let faturas = soma(faturasDoMes(m), (f) => soma(f.itens, (it) => {
      if (it.tipo !== "conta" || !it.aDefinir) return it.valor;
      const c = estado.contas.find((x) => x.id === it.id); return c ? previsaoVariavel(c, m) : 0;
    }));
    // crédito sem cartão cadastrado: paga no mês seguinte ao da compra
    if (i === 1) faturas += soma(gastosDoMes(atual).filter((g) => credito(g) && !g.cartao_id), (g) => g.valor);
    // gastos que ainda vão acontecer: Pix/débito do próprio mês + crédito do mês anterior (que vira fatura neste)
    const credAnterior = i === 1 ? Math.max(0, base.projGastos - base.gastos) * partCred : media * partCred;
    const novos = media * (1 - partCred) + credAnterior;
    const sim = simulacao && simulacao.valor > 0 && i <= simulacao.parcelas ? simulacao.valor / simulacao.parcelas : 0;
    const saidas = fixas + faturas + novos + sim;
    r.push({ comp: m, renda: base.renda, fixas, faturas, novos, sim, saidas, sobra: base.renda ? base.renda - saidas : null });
  }
  return r;
}

// ================================================================
// TELAS
// ================================================================
function itemInsight(i) {
  const botao = i.rotulo ? `<button type="button" class="btn-link ins-acao"${i.ir ? ` data-ir="${i.ir}"` : ""}${i.filtrarCat ? ` data-filtrar-cat="${esc(i.filtrarCat)}"` : ""}${i.acao ? ` data-acao="${i.acao}"` : ""}${i.abrirMeta ? ` data-abrir-meta="${i.abrirMeta}"` : ""}>${esc(i.rotulo)} ›</button>` : "";
  return `<li class="ins ins-${i.nivel}"><span class="ins-ic" aria-hidden="true">${svg(i.icone)}</span>
    <div class="ins-txt"><b>${esc(i.titulo)}</b><span>${esc(i.texto)}</span>${botao}</div></li>`;
}

function anelNota(s, tamanho = 64) {
  const R = 26, C = 2 * Math.PI * R;
  return `<div class="nota-anel ${s.faixa.cls}" style="width:${tamanho}px;height:${tamanho}px" role="img" aria-label="Nota ${s.nota} de 100">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R}" class="trilho-r"/><circle cx="32" cy="32" r="${R}" class="arco-n" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - s.nota / 100)}"/></svg>
    <span>${s.nota}</span></div>`;
}

/** Cartão no Início: a nota e as duas coisas mais importantes do mês. */
function renderCardDiagnostico() {
  const el = $("#card-diagnostico"); if (!el) return;
  const lista = gerarInsights(estado.mes);
  if (!lista.length) { el.hidden = true; return; }
  const s = saudeFinanceira(estado.mes);
  const focos = focosDoMes(lista);
  // sem renda não há nota: o primeiro pedido é cadastrar a renda
  const top = [...lista.filter((i) => i.id === "sem-renda"), ...(focos.length ? focos : lista).filter((i) => i.id !== "sem-renda")].slice(0, 2);
  el.hidden = false;
  // compacto: a nota e o foco principal numa linha; o resto fica na tela Diagnóstico
  const principal = top[0];
  const voltou = estado.mes === compDe(new Date()) && voltouProAzul(s);
  el.innerHTML = `
    <button type="button" class="diag-topo diag-compacto" data-ir="diagnostico">
      ${s ? anelNota(s, 44) : `<span class="bola-cat">${svg("grafico")}</span>`}
      <div><small>${s ? `Saúde financeira ${esc(s.faixa.txt.toLowerCase())}` : "Diagnóstico do Plinc"}</small>
        <b class="diag-foco nivel-${principal.nivel}">${esc(principal.titulo)}</b></div>
      ${s ? `<span class="diag-mascote mini">${voltou ? mascoteVoltaAzul(40) : mascote(humorDaNota(s), 40, "", corDaNota(s), "pisca")}</span>` : ""}
      <span class="seta">›</span>
    </button>`;
}

/** Tela completa: nota com os pilares, focos do mês, tudo o que foi percebido, perfil e fechamento do mês anterior. */
function renderDiagnostico() {
  const el = $("#diagnostico"); if (!el) return;
  const comp = estado.mes, mes = esc(nomeMes(comp, "mes"));
  if (comp > compDe(new Date())) { el.innerHTML = `<article class="card"><p class="muted">O diagnóstico olha o mês atual e os anteriores. Volte para ${esc(nomeMes(compDe(new Date()), "mes"))} com a seta ‹ no topo.</p></article>`; return; }
  const s = saudeFinanceira(comp), lista = gerarInsights(comp), focos = focosDoMes(lista);
  const resto = lista.filter((i) => !focos.includes(i));
  const perfil = perfilFamilia(comp), fech = fechamentoMes(somaMes(comp, -1));
  const sinal = (x, fmtX) => (x > 0 ? "+" : x < 0 ? "−" : "") + fmtX(Math.abs(x));
  const voltou = comp === compDe(new Date()) && voltouProAzul(s);
  el.innerHTML = `
    <article class="card diag-nota">
      ${s ? `<div class="diag-topo">${anelNota(s, 72)}<div><small>Saúde financeira em ${mes}</small><b class="${s.faixa.cls}">${s.faixa.txt}</b><span class="muted pequeno">nota de 0 a 100</span></div><span class="diag-mascote">${voltou ? mascoteVoltaAzul(64) : mascote(humorDaNota(s), 64, `A moedinha ${({ azul: "azul", amarelo: "amarela", vermelho: "vermelha" })[corDaNota(s)]}`, corDaNota(s), animDaNota(s))}</span></div>
      ${voltou ? `<p class="volta-azul-txt">Vocês voltaram para o azul! 🎉</p>` : ""}
      <ul class="pilares">${s.pilares.map((p) => `<li><div class="orc-linha"><span>${esc(p.nome)}</span><span>${p.nota}</span></div>
        <div class="meter-orc ${p.nota >= 70 ? "bom" : p.nota >= 40 ? "warn" : "crit"}"><span style="width:${Math.max(3, p.nota)}%"></span></div><small class="muted">${esc(p.txt)}</small></li>`).join("")}</ul>`
      : `<div class="diag-topo"><span class="diag-mascote">${mascote("pensando", 64, "", "azul", "vivo pensa")}</span><p class="muted">Cadastre as rendas em Mais → Rendas para o Plinc calcular a nota de saúde financeira de vocês.</p></div>`}
    </article>
    ${comp === compDe(new Date()) && s ? `<article class="card" id="card-previsao">${htmlPrevisao()}</article>` : ""}
    ${focos.length ? `<article class="card"><h2>Seus focos em ${mes}</h2><ul class="lista-ins">${focos.map(itemInsight).join("")}</ul></article>` : ""}
    ${resto.length ? `<article class="card"><h2>${focos.length ? "O que mais o Plinc percebeu" : "O que o Plinc percebeu"}</h2><ul class="lista-ins">${resto.map(itemInsight).join("")}</ul></article>` : ""}
    ${perfil.length ? `<article class="card"><h2>Como vocês usam o dinheiro</h2><p class="muted pequeno">Últimos 3 meses de gastos.</p><ul class="lista-ins">${perfil.map((t) => itemInsight({ ...t, nivel: "perfil" })).join("")}</ul></article>` : ""}
    ${fech ? `<article class="card fechamento"><h2>Fechamento de ${esc(nomeMes(fech.comp, "mes"))}</h2><div class="fech-grade">
      <div><small>Gastos do dia a dia</small><b>${fmt(fech.gastos)}</b>${fech.varGastos !== null ? `<em class="${fech.varGastos > 0.05 ? "warn" : fech.varGastos < -0.05 ? "good" : ""}">${sinal(fech.varGastos, pctDe)} que no mês anterior</em>` : ""}</div>
      <div><small>${fech.sobra === null ? "Contas fixas" : fech.sobra >= 0 ? "Sobrou" : "Faltou"}</small><b>${fmt(fech.sobra === null ? fech.fixas : Math.abs(fech.sobra))}</b></div>
      <div><small>Guardaram</small><b>${fmt(fech.aportes)}</b></div>
      ${fech.nota !== null ? `<div><small>Nota</small><b>${fech.nota}</b>${fech.varNota !== null ? `<em class="${fech.varNota > 0 ? "good" : fech.varNota < 0 ? "warn" : ""}">${sinal(fech.varNota, String)} pontos</em>` : ""}</div>` : ""}
    </div></article>` : ""}
    <p class="dica">Análise automática feita aqui no aparelho, com os dados que vocês lançaram. Quanto mais meses de histórico, mais precisa ela fica. Não é recomendação de investimento.</p>`;
}

let simulacaoCompra = null;
function htmlPrevisao() {
  const p = previsaoMeses(3, simulacaoCompra), sim = simulacaoCompra;
  return `<h2>Próximos 3 meses</h2>
    <p class="muted pequeno">Renda menos contas fixas, faturas e parcelas já compradas e os gastos no ritmo de sempre.</p>
    <div class="prev-grade">${p.map((x) => `
      <div class="prev-mes">
        <small>${esc(nomeMes(x.comp, "mes").replace(/^./, (l) => l.toUpperCase()))}</small>
        <b class="${x.sobra < 0 ? "crit" : x.sobra < x.renda * 0.1 ? "warn" : "bom"}">${x.sobra < 0 ? "−" : ""}${fmt(Math.abs(x.sobra))}</b>
        <span class="muted">${x.sobra < 0 ? "faltam" : "sobram"}</span>
        <div class="meter-orc ${x.sobra < 0 ? "crit" : x.sobra < x.renda * 0.1 ? "warn" : ""}" title="Quanto da renda já está comprometido"><span style="width:${Math.min(100, Math.round((x.saidas / Math.max(1, x.renda)) * 100))}%"></span></div>
        <small class="muted">${Math.round((x.saidas / Math.max(1, x.renda)) * 100)}% da renda</small>
        <ul class="prev-det">
          <li><span>Contas fixas</span><span>${fmt(x.fixas)}</span></li>
          <li><span>Faturas e parcelas</span><span>${fmt(x.faturas)}</span></li>
          <li><span>Gastos do dia a dia</span><span>${fmt(x.novos)}</span></li>
          ${x.sim ? `<li class="warn"><span>Compra simulada</span><span>${fmt(x.sim)}</span></li>` : ""}
        </ul>
      </div>`).join("")}</div>
    <form class="simular" id="form-simular">
      <b>Posso parcelar?</b>
      <div class="linha">
        <label>Valor da compra<span class="campo-rs"><span data-moeda>${esc(SIMBOLO)}</span><input name="valor" inputmode="decimal" placeholder="0,00" value="${sim ? paraCampo(sim.valor) : ""}" autocomplete="off"></span></label>
        <label>Parcelas<select name="parcelas">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${sim && sim.parcelas === i + 1 ? " selected" : ""}>${i ? i + 1 + "x" : "À vista"}</option>`).join("")}</select></label>
      </div>
      <div class="modal-acoes"><span class="espaco"></span>${sim ? `<button type="button" class="btn btn-ghost" id="btn-limpar-sim">Limpar</button>` : ""}<button type="submit" class="btn btn-primary">Simular</button></div>
      ${sim ? `<p class="pequeno ${p.some((x) => x.sobra < 0) ? "crit" : "bom"}">${p.some((x) => x.sobra < 0) ? "Com essa compra, algum mês fica no vermelho. Vale esperar ou parcelar em mais vezes." : "Cabe: nenhum dos próximos 3 meses fica no vermelho."}${sim.parcelas > 3 ? " As parcelas depois de 3 meses não aparecem aqui." : ""}</p>` : ""}
    </form>`;
}
document.addEventListener("submit", (ev) => {
  if (ev.target.id !== "form-simular") return;
  ev.preventDefault();
  const v = parseValor(ev.target.elements.valor.value);
  if (!v) return toast("Informe o valor da compra");
  simulacaoCompra = { valor: v, parcelas: Number(ev.target.elements.parcelas.value) || 1 };
  $("#card-previsao").innerHTML = htmlPrevisao();
});
document.addEventListener("click", (ev) => {
  if (ev.target.id !== "btn-limpar-sim") return;
  simulacaoCompra = null; $("#card-previsao").innerHTML = htmlPrevisao();
});
