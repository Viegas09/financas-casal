/* Plinc — Cenas animadas do tutorial: a moedinha faz, dentro da ilustração, o gesto de cada tela.
 * Cada cena é um "palco" de 270 × 150 px com um pedacinho da tela de mentira (só ilustração)
 * e a moedinha pulando até o lugar certo e tocando nele (o braço levantado "aperta" e sai uma ondinha).
 * A cena só anda enquanto o passo está na tela (classe .ativa, ligada em js/tutorial.js) e
 * recomeça do zero ao voltar para ele. Com "reduzir movimento" ligado, fica parada (css/style.css).
 * Os tempos dos elementos da tela de mentira estão no css (seção "tutorial: cenas"); os da moedinha,
 * da ondinha do toque e do braço são gerados aqui a partir da linha do tempo de cada cena.
 */
"use strict";

// Moedinha de 50 px (caixa 50 × 55): a ponta da mão levantada fica em (43, 13) dentro da caixa.
const CENA_MOEDA = 50, CENA_MAO = [43, 13];
// onde a moedinha fica para tocar em (x, y): a mão chega pela borda de baixo à esquerda, para o corpo não tampar o que ela toca
const naMao = (x, y) => [x - CENA_MAO[0] - 10, y - CENA_MAO[1] + 4];
const CASA = [2, 92];                                          // canto de baixo à esquerda

/* Linha do tempo: [%, x, y, "pulo"?] — entre pontos diferentes ela vai num salto em arco;
 * "pulo" num ponto igual ao anterior = pulinho de alegria no lugar. toques = [%, x, y] (o ponto tocado). */
const CENAS_TUTORIAL = {
  casa: { dur: 7, pontos: [[0, ...CASA], [30, ...CASA], [40, ...naMao(242, 34)], [70, ...naMao(242, 34)], [80, ...CASA], [88, ...CASA, "pulo"], [100, ...CASA]],
    toques: [[44, 242, 34], [64, 242, 34]] },
  lista: { dur: 7.5, pontos: [[0, ...CASA], [8, ...CASA], [14, ...naMao(77, 27)], [24, ...naMao(77, 27)], [30, ...naMao(77, 71)], [40, ...naMao(77, 71)], [46, ...naMao(77, 115)], [54, ...naMao(77, 115)], [62, ...CASA], [70, ...CASA, "pulo"], [78, ...CASA, "pulo"], [100, ...CASA]],
    toques: [[18, 77, 27], [34, 77, 71], [50, 77, 115]] },
  carrinho: { dur: 7.5, pontos: [[0, ...CASA], [6, ...CASA], [14, ...naMao(243, 105)], [20, ...naMao(243, 105)], [34, ...naMao(243, 105)], [42, ...naMao(226, 85)], [52, ...naMao(226, 85)], [60, ...CASA], [76, ...CASA, "pulo"], [100, ...CASA]],
    toques: [[17, 243, 105], [46, 226, 85]] },
  cartao: { dur: 7, pontos: [[0, ...CASA], [10, ...CASA], [18, ...naMao(224, 35)], [28, ...naMao(224, 35)], [36, ...CASA], [62, ...CASA, "pulo"], [100, ...CASA]],
    toques: [[22, 224, 35]] },
  alvo: { dur: 7, pontos: [[0, ...CASA], [10, ...CASA], [18, ...naMao(227, 110)], [26, ...naMao(227, 110)], [34, ...CASA], [62, ...CASA, "pulo"], [70, ...CASA, "pulo"], [100, ...CASA]],
    toques: [[22, 227, 110]] },
  etiqueta: { dur: 7, pontos: [[0, ...CASA], [10, ...CASA], [18, ...naMao(238, 86)], [26, ...naMao(238, 86)], [34, ...CASA], [56, ...CASA, "pulo"], [100, ...CASA]],
    toques: [[22, 238, 86]] },
};

/** Gera as @keyframes da moedinha (posição), do braço (aperta) e da ondinha (toque) de cada cena. */
function cssDasCenas() {
  const pct = (n) => +n.toFixed(2) + "%";
  const pos = (x, y) => `transform:translate(${x}px,${y}px)`;
  let css = "";
  for (const [nome, c] of Object.entries(CENAS_TUTORIAL)) {
    // posição, com um ponto no meio de cada salto (arco para cima)
    const k = [];
    c.pontos.forEach((p, i) => {
      const ant = c.pontos[i - 1];
      if (ant && (ant[1] !== p[1] || ant[2] !== p[2] || p[3] === "pulo")) {
        const meio = (ant[0] + p[0]) / 2, alto = p[3] === "pulo" ? 22 : 26;
        k.push(`${pct(meio)}{${pos((ant[1] + p[1]) / 2, Math.min(ant[2], p[2]) - alto)};animation-timing-function:cubic-bezier(.5,0,.8,.6)}`);
      }
      k.push(`${pct(p[0])}{${pos(p[1], p[2])};animation-timing-function:cubic-bezier(.2,.4,.5,1)}`);
    });
    css += `@keyframes cn-${nome}-moeda{${k.join("")}}`;
    // braço: aperta (gira para a frente) em cada toque
    const b = ["0%,100%{transform:none}"];
    c.toques.forEach(([t]) => b.push(`${pct(t - 2.5)}{transform:none}${pct(t)}{transform:rotate(30deg)}${pct(t + 3)}{transform:none}`));
    css += `@keyframes cn-${nome}-braco{${b.join("")}}`;
    // ondinha: aparece onde a mão tocou e se espalha
    const o = [`0%,100%{opacity:0;transform:translate(${c.toques[0][1] - 14}px,${c.toques[0][2] - 14}px) scale(.3)}`];
    c.toques.forEach(([t, x, y]) => {
      const tr = (s) => `transform:translate(${x - 14}px,${y - 14}px) scale(${s})`;
      o.push(`${pct(t - 0.6)}{opacity:0;${tr(.3)}}${pct(t)}{opacity:.95;${tr(.45)}}${pct(t + 6)}{opacity:0;${tr(1.7)}}`);
    });
    css += `@keyframes cn-${nome}-toque{${o.join("")}}`;
    const sel = `.cena.ativa.cena-${nome}`, dur = `${c.dur}s`;
    css += `${sel} .cn-moeda{animation:cn-${nome}-moeda ${dur} infinite}`
         + `${sel} .cn-moeda .mg-bd{animation:cn-${nome}-braco ${dur} infinite}`
         + `${sel} .cn-toque{animation:cn-${nome}-toque ${dur} linear infinite}`
         + `${sel} *{--cn-dur:${dur}}`;
  }
  return css;
}

let _cssCenasOk = false;
function garantirCssDasCenas() {
  if (_cssCenasOk) return;
  const st = document.createElement("style");
  st.id = "css-cenas-tutorial";
  st.textContent = cssDasCenas();
  document.head.appendChild(st);
  _cssCenasOk = true;
}

/** Pedacinho de tela (de mentira) de cada cena. */
const TELAS_DAS_CENAS = {
  casa: `
    <div class="cn-card cn-hero">
      <span class="cn-rot">Total do mês</span>
      <span class="cn-valor"><b class="cn-mostra">R$ 4.680</b><b class="cn-esconde">R$ •••••</b></span>
      <span class="cn-chip cn-sobra"><span class="cn-mostra">Sobram R$ 820</span><span class="cn-esconde">Sobram •••</span></span>
      <span class="cn-olho" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></span>
      <svg class="cn-rosca" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22"/><circle class="cn-arco" cx="28" cy="28" r="22" pathLength="100"/></svg>
      <span class="cn-rosca-txt">72%</span>
    </div>`,
  lista: `
    <div class="cn-lista">
      ${[["Aluguel", "1.800"], ["Luz", "215"], ["Internet", "120"]].map(([n, v], i) => `
      <div class="cn-linha l${i + 1}"><span class="cn-quadrado"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
        <span class="cn-nome">${n}</span><span class="cn-paga">Paga</span><span class="cn-preco">R$ ${v}</span></div>`).join("")}
    </div>`,
  carrinho: `
    <div class="cn-card cn-orc">
      <span class="cn-rot">🛒 Mercado</span>
      <span class="cn-orc-val"><span class="cn-antes">R$ 320 de R$ 600</span><span class="cn-depois">R$ 365,90 de R$ 600</span></span>
      <span class="cn-barra"><i></i></span>
    </div>
    <span class="cn-fab">+</span>
    <div class="cn-folha">
      <span class="cn-rot">Novo gasto</span><span class="cn-salvar">Salvar</span>
      <span class="cn-digita"><b class="d1">R$ 4</b><b class="d2">R$ 45</b><b class="d3">R$ 45,9</b><b class="d4">R$ 45,90</b></span>
      <span class="cn-chip cn-cat">🛒 Mercado</span>
    </div>`,
  cartao: `
    <div class="cn-cartao"><span class="cn-chip-ouro"></span><span class="cn-cartao-nome">Plinc</span><span class="cn-cartao-num">•••• 4417</span></div>
    <span class="cn-compra">Tênis · 3× R$ 30</span>
    ${["Dez", "Jan", "Fev"].map((m, i) => `<span class="cn-mes m${i + 1}"><small>${m}</small><b>R$ 30</b></span><span class="cn-parcela p${i + 1}">${i + 1}/3</span>`).join("")}`,
  alvo: `
    <div class="cn-pote"><span class="cn-pote-nivel"></span><span class="cn-pote-fenda"></span></div>
    <span class="cn-moedinha"></span><span class="cn-plinc">plinc!</span>
    <div class="cn-meta">
      <span class="cn-rot">✈️ Viagem</span>
      <span class="cn-meta-pct"><b class="cn-antes">42%</b><b class="cn-depois">58%</b></span>
      <span class="cn-barra"><i></i></span>
    </div>
    <span class="cn-guardar">Guardar</span>`,
  etiqueta: `
    <div class="cn-lista cn-menu">
      ${["Contas fixas", "Rendas", "Análises e gráficos", "Exportar CSV"].map((n, i) => `<div class="cn-linha l${i + 1}"><span class="cn-nome">${n}</span><span class="cn-seta">›</span></div>`).join("")}
    </div>
    <div class="cn-grafico"><span class="cn-rot">Por categoria</span>
      <div class="cn-barras">${[78, 52, 64, 34, 46, 24].map((h, i) => `<i style="--h:${h}%;--d:${i}"></i>`).join("")}</div>
    </div>`,
};

/** HTML da ilustração animada de um passo (ou "" se o passo não tem cena). */
function cenaTutorial(ic) {
  if (!CENAS_TUTORIAL[ic] || typeof mascote !== "function") return "";
  garantirCssDasCenas();
  return `<div class="tut-ilustra cena cena-${ic}" aria-hidden="true"><div class="cn-palco">
    ${TELAS_DAS_CENAS[ic]}
    <span class="cn-toque"></span>
    <span class="cn-moeda">${mascote("feliz", CENA_MOEDA, "", "azul", "pisca")}</span>
  </div></div>`;
}

/** Liga a cena do passo i (e desliga as outras); ao voltar para um passo, ela recomeça do zero. */
function ativarCena(i) {
  document.querySelectorAll("#tut-trilho .cena").forEach((c) => {
    const deste = c.closest(".tut-slide")?.dataset.i === String(i);
    if (deste && !c.classList.contains("ativa")) { void c.offsetWidth; c.classList.add("ativa"); }
    if (!deste) c.classList.remove("ativa");
  });
}
