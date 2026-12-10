/* Plinc — a moedinha, mascote do app.
 * SVG com luz e sombra de boneco 3D: fica nítida em qualquer tamanho e funciona offline.
 * Humores: "feliz" (acenando), "comemorando", "pensando", "atenta".
 *   mascote("feliz", 96)                → texto SVG
 *   <span data-mascote="feliz" data-tam="96"></span> → preenchido sozinho ao abrir a página
 */
let _mascoteN = 0;

function mascote(humor = "feliz", tamanho = 96, rotulo = "") {
  const p = "msc" + (++_mascoteN);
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
    atenta: `<path d="M72 78 L90 83 M128 78 L110 83" stroke="${PRETO}" stroke-width="4.5" stroke-linecap="round"/>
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
    comemorando: `<g aria-hidden="true"><rect x="20" y="22" width="10" height="5" rx="1.5" fill="#2a78d6" transform="rotate(30 25 24)"/>
      <rect x="170" y="18" width="10" height="5" rx="1.5" fill="#7db8ff" transform="rotate(-25 175 20)"/>
      <rect x="146" y="4" width="8" height="5" rx="1.5" fill="#2a78d6" transform="rotate(15 150 6)"/>
      <rect x="48" y="6" width="8" height="5" rx="1.5" fill="#7db8ff" transform="rotate(-40 52 8)"/>
      <circle cx="100" cy="8" r="3" fill="#2a78d6"/></g>`,
    pensando: `<circle cx="158" cy="38" r="5" fill="#7db8ff"/><circle cx="170" cy="24" r="7" fill="#7db8ff"/><circle cx="149" cy="50" r="3.5" fill="#7db8ff"/>`,
  }[humor] || "";
  const bracoNaFrente = humor === "pensando"
    ? `<path d="M160 118 Q152 144 120 138" stroke="url(#${p}m)" stroke-width="18" fill="none" stroke-linecap="round"/>` : "";
  const rot = String(rotulo).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const acessivel = rotulo ? `role="img" aria-label="${rot}"` : `aria-hidden="true"`;
  return `<svg class="mascote-svg mascote-${humor}" width="${tamanho}" height="${Math.round(tamanho * 1.1)}" viewBox="0 0 200 220" ${acessivel} focusable="false">
  <defs>
    <radialGradient id="${p}c" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#8cc2ff"/><stop offset=".45" stop-color="#3a88e8"/><stop offset=".85" stop-color="#1f62c4"/><stop offset="1" stop-color="#174c9e"/></radialGradient>
    <radialGradient id="${p}f" cx="42%" cy="34%" r="70%"><stop offset="0" stop-color="#5fa3f5"/><stop offset=".6" stop-color="#2a78d6"/><stop offset="1" stop-color="#2264bd"/></radialGradient>
    <linearGradient id="${p}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9dcff"/><stop offset=".45" stop-color="#5a9ef0"/><stop offset="1" stop-color="#1a55a8"/></linearGradient>
    <linearGradient id="${p}m" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="210"><stop offset="0" stop-color="#5aa0f3"/><stop offset="1" stop-color="#1c5cb8"/></linearGradient>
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
  <circle cx="100" cy="100" r="61.5" fill="none" stroke="#174c9e" stroke-opacity=".45" stroke-width="1.5"/>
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

preencherMascotes();
