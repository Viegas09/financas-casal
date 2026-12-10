/* Plinc — a moedinha, mascote do app.
 * SVG com luz e sombra de boneco 3D: fica nítida em qualquer tamanho e funciona offline.
 * Humores: "feliz" (acenando), "comemorando", "pensando", "atenta".
 * Cores: "azul" (a de sempre: finanças no azul), "amarelo" (atenção), "vermelho" (precisa de cuidado).
 *   A cor só muda onde ela lê a nota (Diagnóstico e cartão do Início); no resto ela é sempre azul.
 *   mascote("feliz", 96)                      → texto SVG
 *   mascote("pensando", 64, "", "amarelo")    → a moedinha amarela
 *   <span data-mascote="feliz" data-tam="96"></span> → preenchido sozinho ao abrir a página
 */
let _mascoteN = 0;

// luz → meio → sombra de cada cor (o rosto é sempre preto)
const CORES_MASCOTE = {
  azul:     { c: ["#8cc2ff", "#3a88e8", "#1f62c4", "#174c9e"], f: ["#5fa3f5", "#2a78d6", "#2264bd"], r: ["#b9dcff", "#5a9ef0", "#1a55a8"], m: ["#5aa0f3", "#1c5cb8"], linha: "#174c9e", festa: ["#2a78d6", "#7db8ff"] },
  amarelo:  { c: ["#ffe7a3", "#f7c23e", "#e0a116", "#b9800a"], f: ["#ffd666", "#f2b526", "#dc9c12"], r: ["#fff1c4", "#f5c84a", "#b07a08"], m: ["#f9cc52", "#c98d0c"], linha: "#a86f05", festa: ["#f2b526", "#ffe08a"] },
  vermelho: { c: ["#ffbcb2", "#f2705f", "#d84a3c", "#b23a2e"], f: ["#f78e80", "#ec5f4f", "#d44c3e"], r: ["#ffd3cc", "#f27b6c", "#a8362b"], m: ["#f4796a", "#c0433a"], linha: "#a8362b", festa: ["#ec5f4f", "#ffb0a6"] },
};

function mascote(humor = "feliz", tamanho = 96, rotulo = "", cor = "azul") {
  const p = "msc" + (++_mascoteN);
  const K = CORES_MASCOTE[cor] || CORES_MASCOTE.azul;
  const PRETO = "#0b0b0b";
  // braços: traços grossos com ponta redonda (atrás do corpo, menos o braço que vai ao queixo)
  const bracos = {
    feliz: ["M40 120 Q27 138 31 154", "M160 98 Q177 76 170 52"],
    comemorando: ["M42 92 Q26 66 34 40", "M158 92 Q174 66 166 40"],
    pensando: ["M40 120 Q27 138 31 154"],
    atenta: ["M38 112 Q22 120 14 130", "M162 112 Q178 120 186 130"],
  }[humor] || [];
  const olhos = {
    feliz: `<ellipse cx="84" cy="96" rx="7" ry="10" fill="${PRETO}"/><ellipse cx="116" cy="96" rx="7" ry="10" fill="${PRETO}"/>
            <circle cx="86.5" cy="92" r="2.6" fill="#fff"/><circle cx="118.5" cy="92" r="2.6" fill="#fff"/>`,
    comemorando: `<path d="M76 98 Q84 88 92 98 M108 98 Q116 88 124 98" stroke="${PRETO}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    pensando: `<ellipse cx="82" cy="92" rx="6.5" ry="9.5" fill="${PRETO}"/><ellipse cx="114" cy="92" rx="6.5" ry="9.5" fill="${PRETO}"/>
            <circle cx="83" cy="87.5" r="2.4" fill="#fff"/><circle cx="115" cy="87.5" r="2.4" fill="#fff"/>`,
    atenta: `<path d="M73 82 Q81 76 90 76 M127 82 Q119 76 110 76" stroke="${PRETO}" stroke-width="4.5" stroke-linecap="round"/>
            <circle cx="84" cy="97" r="9" fill="${PRETO}"/><circle cx="116" cy="97" r="9" fill="${PRETO}"/>
            <circle cx="87" cy="94" r="3" fill="#fff"/><circle cx="119" cy="94" r="3" fill="#fff"/>`,
  }[humor] || "";
  const boca = {
    feliz: `<path d="M90 116 Q100 125 110 116" stroke="${PRETO}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`,
    comemorando: `<path d="M86 112 Q100 134 114 112 Z" fill="${PRETO}"/>`,
    pensando: `<path d="M93 120 L108 118" stroke="${PRETO}" stroke-width="4.5" stroke-linecap="round"/>`,
    atenta: `<ellipse cx="100" cy="121" rx="5.5" ry="6.5" fill="${PRETO}"/>`,
  }[humor] || "";
  const extras = {
    comemorando: `<g aria-hidden="true"><rect x="20" y="22" width="10" height="5" rx="1.5" fill="${K.festa[0]}" transform="rotate(30 25 24)"/>
      <rect x="170" y="18" width="10" height="5" rx="1.5" fill="${K.festa[1]}" transform="rotate(-25 175 20)"/>
      <rect x="146" y="4" width="8" height="5" rx="1.5" fill="${K.festa[0]}" transform="rotate(15 150 6)"/>
      <rect x="48" y="6" width="8" height="5" rx="1.5" fill="${K.festa[1]}" transform="rotate(-40 52 8)"/>
      <circle cx="100" cy="8" r="3" fill="${K.festa[0]}"/></g>`,
    pensando: `<circle cx="158" cy="38" r="5" fill="${K.festa[1]}"/><circle cx="170" cy="24" r="7" fill="${K.festa[1]}"/><circle cx="149" cy="50" r="3.5" fill="${K.festa[1]}"/>`,
  }[humor] || "";
  const bracoNaFrente = humor === "pensando"
    ? `<path d="M160 118 Q152 144 120 138" stroke="url(#${p}m)" stroke-width="18" fill="none" stroke-linecap="round"/>` : "";
  const rot = String(rotulo).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const acessivel = rotulo ? `role="img" aria-label="${rot}"` : `aria-hidden="true"`;
  return `<svg class="mascote-svg mascote-${humor} mascote-${cor}" width="${tamanho}" height="${Math.round(tamanho * 1.1)}" viewBox="0 0 200 220" ${acessivel} focusable="false">
  <defs>
    <radialGradient id="${p}c" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="${K.c[0]}"/><stop offset=".45" stop-color="${K.c[1]}"/><stop offset=".85" stop-color="${K.c[2]}"/><stop offset="1" stop-color="${K.c[3]}"/></radialGradient>
    <radialGradient id="${p}f" cx="42%" cy="34%" r="70%"><stop offset="0" stop-color="${K.f[0]}"/><stop offset=".6" stop-color="${K.f[1]}"/><stop offset="1" stop-color="${K.f[2]}"/></radialGradient>
    <linearGradient id="${p}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${K.r[0]}"/><stop offset=".45" stop-color="${K.r[1]}"/><stop offset="1" stop-color="${K.r[2]}"/></linearGradient>
    <linearGradient id="${p}m" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="210"><stop offset="0" stop-color="${K.m[0]}"/><stop offset="1" stop-color="${K.m[1]}"/></linearGradient>
    <radialGradient id="${p}s"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  ${extras}
  <ellipse cx="100" cy="208" rx="58" ry="10" fill="url(#${p}s)"/>
  ${bracos.map((d) => `<path d="${d}" stroke="url(#${p}m)" stroke-width="18" fill="none" stroke-linecap="round"/>`).join("")}
  <path d="M88 166 L86 192 M112 166 L114 192" stroke="url(#${p}m)" stroke-width="20" stroke-linecap="round"/>
  <ellipse cx="84" cy="198" rx="15" ry="8.5" fill="url(#${p}m)"/><ellipse cx="116" cy="198" rx="15" ry="8.5" fill="url(#${p}m)"/>
  <circle cx="100" cy="100" r="74" fill="url(#${p}c)"/>
  <circle cx="100" cy="100" r="66" fill="url(#${p}f)"/>
  <circle cx="100" cy="100" r="66" fill="none" stroke="url(#${p}r)" stroke-width="7"/>
  <circle cx="100" cy="100" r="61.5" fill="none" stroke="${K.linha}" stroke-opacity=".45" stroke-width="1.5"/>
  <ellipse cx="70" cy="56" rx="24" ry="11" fill="#fff" opacity=".32" transform="rotate(-32 70 56)"/>
  <circle cx="54" cy="78" r="3.5" fill="#fff" opacity=".45"/>
  ${olhos}${boca}${bracoNaFrente}
</svg>`;
}

/** Preenche os <span data-mascote="humor" data-tam="96" data-rotulo="..."> da página (ou de um trecho dela). */
function preencherMascotes(raiz = document) {
  raiz.querySelectorAll("[data-mascote]:not([data-mascote-ok])").forEach((el) => {
    el.innerHTML = mascote(el.dataset.mascote, Number(el.dataset.tam) || 96, el.dataset.rotulo || "");
    el.setAttribute("data-mascote-ok", "");
  });
}

/** Humor da moedinha para a nota do Diagnóstico. */
const humorDaNota = (s) => !s ? "pensando" : ({ good: "comemorando", ok: "feliz", warn: "pensando", crit: "atenta" }[s.faixa && s.faixa.cls] || "feliz");

/** Cor da moedinha pela nota: azul (Ótima/Boa), amarelo (Atenção), vermelho (Precisa de cuidado). */
const corDaNota = (s) => !s ? "azul" : ({ warn: "amarelo", crit: "vermelho" }[s.faixa && s.faixa.cls] || "azul");

/** A família saiu do amarelo/vermelho e voltou para o azul desde a última vez que o app abriu? (comemora uma vez) */
let _voltouAzul;
function voltouProAzul(s) {
  if (!s || typeof lerPref !== "function") return false;
  const azul = s.faixa.cls === "good" || s.faixa.cls === "ok";
  if (_voltouAzul === undefined) {
    const antes = lerPref("diag-faixa", null);
    _voltouAzul = antes === "warn" || antes === "crit";
  }
  gravarPref("diag-faixa", s.faixa.cls);
  return _voltouAzul && azul;
}

preencherMascotes();
