/* Plinc — a moedinha, mascote do app.
 * SVG com luz e sombra de boneco 3D: fica nítida em qualquer tamanho e funciona offline.
 * Humores: "feliz" (acenando), "comemorando", "pensando", "atenta".
 * Cores: "azul" (a de sempre: finanças no azul), "amarelo" (atenção), "vermelho" (precisa de cuidado).
 *   A cor só muda onde ela lê a nota (Diagnóstico e cartão do Início); no resto ela é sempre azul.
 * Movimento (classes no <svg>, animações em css/style.css, seção "a moedinha em movimento"):
 *   "vivo" respira e pisca · "pisca" só pisca · "acena" · "pula" (comemora) · "pensa" · "atenta"
 *   "gira" (carregando) · "cai" (cai no cofre e faz plinc) · "anda" (só no site, passeando). Combine com espaço: "vivo acena".
 *   Regra: no app o movimento é reação a um momento: roda uma vez e volta a só respirar.
 *   mascote("feliz", 96)                                → texto SVG
 *   mascote("pensando", 64, "", "amarelo", "vivo pensa") → amarela, pensando, com movimento
 *   <span data-mascote="feliz" data-tam="96" data-anim="vivo acena"></span> → preenchido sozinho ao abrir a página
 */
let _mascoteN = 0;

// luz → meio → sombra de cada cor (o rosto é sempre preto)
const CORES_MASCOTE = {
  azul:     { c: ["#8cc2ff", "#3a88e8", "#1f62c4", "#174c9e"], f: ["#5fa3f5", "#2a78d6", "#2264bd"], r: ["#b9dcff", "#5a9ef0", "#1a55a8"], m: ["#5aa0f3", "#1c5cb8"], linha: "#174c9e", festa: ["#2a78d6", "#7db8ff"] },
  amarelo:  { c: ["#ffe7a3", "#f7c23e", "#e0a116", "#b9800a"], f: ["#ffd666", "#f2b526", "#dc9c12"], r: ["#fff1c4", "#f5c84a", "#b07a08"], m: ["#f9cc52", "#c98d0c"], linha: "#a86f05", festa: ["#f2b526", "#ffe08a"] },
  vermelho: { c: ["#ffbcb2", "#f2705f", "#d84a3c", "#b23a2e"], f: ["#f78e80", "#ec5f4f", "#d44c3e"], r: ["#ffd3cc", "#f27b6c", "#a8362b"], m: ["#f4796a", "#c0433a"], linha: "#a8362b", festa: ["#ec5f4f", "#ffb0a6"] },
};

function mascote(humor = "feliz", tamanho = 96, rotulo = "", cor = "azul", anim = "vivo") {
  const p = "msc" + (++_mascoteN);
  const K = CORES_MASCOTE[cor] || CORES_MASCOTE.azul;
  const PRETO = "#0b0b0b";
  // braços: cada um num grupo próprio, para girar pelo ombro (classes mg-be/mg-bd ou mg-bce/mg-bcd)
  const traco = (d, cls) => `<g class="${cls}"><path d="${d}" stroke="url(#${p}m)" stroke-width="18" fill="none" stroke-linecap="round"/></g>`;
  const bracos = {
    feliz: traco("M40 120 Q27 138 31 154", "mg-be") + traco("M160 98 Q177 76 170 52", "mg-bd"),
    comemorando: traco("M42 92 Q26 66 34 40", "mg-bce") + traco("M158 92 Q174 66 166 40", "mg-bcd"),
    pensando: traco("M40 120 Q27 138 31 154", "mg-be"),
    atenta: traco("M38 112 Q22 120 14 130", "mg-be") + traco("M162 112 Q178 120 186 130", "mg-bd"),
  }[humor] || "";
  const olhos = {
    feliz: `<ellipse cx="84" cy="96" rx="7" ry="10" fill="${PRETO}"/><ellipse cx="116" cy="96" rx="7" ry="10" fill="${PRETO}"/>
            <circle cx="86.5" cy="92" r="2.6" fill="#fff"/><circle cx="118.5" cy="92" r="2.6" fill="#fff"/>`,
    comemorando: `<path d="M76 98 Q84 88 92 98 M108 98 Q116 88 124 98" stroke="${PRETO}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    pensando: `<ellipse cx="82" cy="92" rx="6.5" ry="9.5" fill="${PRETO}"/><ellipse cx="114" cy="92" rx="6.5" ry="9.5" fill="${PRETO}"/>
            <circle cx="83" cy="87.5" r="2.4" fill="#fff"/><circle cx="115" cy="87.5" r="2.4" fill="#fff"/>`,
    atenta: `<path d="M73 82 Q81 76 90 76 M127 82 Q119 76 110 76" stroke="${PRETO}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
            <circle cx="84" cy="97" r="9" fill="${PRETO}"/><circle cx="116" cy="97" r="9" fill="${PRETO}"/>
            <circle cx="87" cy="94" r="3" fill="#fff"/><circle cx="119" cy="94" r="3" fill="#fff"/>`,
  }[humor] || "";
  const boca = {
    feliz: `<path d="M90 116 Q100 125 110 116" stroke="${PRETO}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`,
    comemorando: `<path d="M86 112 Q100 134 114 112 Z" fill="${PRETO}"/>`,
    pensando: `<path d="M93 120 L108 118" stroke="${PRETO}" stroke-width="4.5" stroke-linecap="round"/>`,
    atenta: `<ellipse cx="100" cy="121" rx="5.5" ry="6.5" fill="${PRETO}"/>`,
  }[humor] || "";
  const confete = humor === "comemorando" ? `<g class="mg-confete" aria-hidden="true"><rect x="20" y="22" width="10" height="5" rx="1.5" fill="${K.festa[0]}" transform="rotate(30 25 24)"/>
      <rect x="170" y="18" width="10" height="5" rx="1.5" fill="${K.festa[1]}" transform="rotate(-25 175 20)"/>
      <rect x="146" y="4" width="8" height="5" rx="1.5" fill="${K.festa[0]}" transform="rotate(15 150 6)"/>
      <rect x="48" y="6" width="8" height="5" rx="1.5" fill="${K.festa[1]}" transform="rotate(-40 52 8)"/>
      <circle cx="100" cy="8" r="3" fill="${K.festa[0]}"/></g>` : "";
  const bolhas = humor === "pensando"
    ? `<circle class="mg-bolha b1" cx="149" cy="50" r="3.5" fill="${K.festa[1]}"/><circle class="mg-bolha b2" cx="158" cy="38" r="5" fill="${K.festa[1]}"/><circle class="mg-bolha b3" cx="170" cy="24" r="7" fill="${K.festa[1]}"/>` : "";
  const bracoNaFrente = humor === "pensando"
    ? `<path d="M160 118 Q152 144 120 138" stroke="url(#${p}m)" stroke-width="18" fill="none" stroke-linecap="round"/>` : "";
  const classesAnim = String(anim || "").split(/\s+/).filter(Boolean).map((a) => " m-" + a).join("");
  const plinc = classesAnim.includes("m-cai") ? `<text class="mg-plinc" x="100" y="-6" text-anchor="middle" font-family="Space Grotesk, Inter, sans-serif" font-weight="700" font-size="26" fill="#3987e5" aria-hidden="true">plinc!</text>` : "";
  const rot = String(rotulo).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const acessivel = rotulo ? `role="img" aria-label="${rot}"` : `aria-hidden="true"`;
  return `<svg class="mascote-svg mascote-${humor} mascote-${cor}${classesAnim}" width="${tamanho}" height="${Math.round(tamanho * 1.1)}" viewBox="0 0 200 220" ${acessivel} focusable="false">
  <defs>
    <radialGradient id="${p}c" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="${K.c[0]}"/><stop offset=".45" stop-color="${K.c[1]}"/><stop offset=".85" stop-color="${K.c[2]}"/><stop offset="1" stop-color="${K.c[3]}"/></radialGradient>
    <radialGradient id="${p}f" cx="42%" cy="34%" r="70%"><stop offset="0" stop-color="${K.f[0]}"/><stop offset=".6" stop-color="${K.f[1]}"/><stop offset="1" stop-color="${K.f[2]}"/></radialGradient>
    <linearGradient id="${p}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${K.r[0]}"/><stop offset=".45" stop-color="${K.r[1]}"/><stop offset="1" stop-color="${K.r[2]}"/></linearGradient>
    <linearGradient id="${p}m" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="210"><stop offset="0" stop-color="${K.m[0]}"/><stop offset="1" stop-color="${K.m[1]}"/></linearGradient>
    <radialGradient id="${p}s"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  ${plinc}${confete}
  <g class="mg-sombra"><ellipse cx="100" cy="208" rx="58" ry="10" fill="url(#${p}s)"/></g>
  <g class="mg-corpo">${bolhas}${bracos}
  <g class="mg-pe-e"><path d="M88 166 L86 192" stroke="url(#${p}m)" stroke-width="20" stroke-linecap="round"/><ellipse cx="84" cy="198" rx="15" ry="8.5" fill="url(#${p}m)"/></g>
  <g class="mg-pe-d"><path d="M112 166 L114 192" stroke="url(#${p}m)" stroke-width="20" stroke-linecap="round"/><ellipse cx="116" cy="198" rx="15" ry="8.5" fill="url(#${p}m)"/></g>
  <circle cx="100" cy="100" r="74" fill="url(#${p}c)"/>
  <circle cx="100" cy="100" r="66" fill="url(#${p}f)"/>
  <circle cx="100" cy="100" r="66" fill="none" stroke="url(#${p}r)" stroke-width="7"/>
  <circle cx="100" cy="100" r="61.5" fill="none" stroke="${K.linha}" stroke-opacity=".45" stroke-width="1.5"/>
  <ellipse cx="70" cy="56" rx="24" ry="11" fill="#fff" opacity=".32" transform="rotate(-32 70 56)"/>
  <circle cx="54" cy="78" r="3.5" fill="#fff" opacity=".45"/>
  <g class="mg-rosto"><g class="mg-olhos">${olhos}</g>${boca}</g>${bracoNaFrente}
  </g>
</svg>`;
}

/** Preenche os <span data-mascote="humor" data-tam="96" data-rotulo="..." data-anim="..."> da página (ou de um trecho dela). */
function preencherMascotes(raiz = document) {
  raiz.querySelectorAll("[data-mascote]:not([data-mascote-ok])").forEach((el) => {
    el.innerHTML = mascote(el.dataset.mascote, Number(el.dataset.tam) || 96, el.dataset.rotulo || "", "azul", el.dataset.anim ?? "vivo");
    el.setAttribute("data-mascote-ok", "");
  });
}

/** Humor da moedinha para a nota do Diagnóstico. */
const humorDaNota = (s) => !s ? "pensando" : ({ good: "comemorando", ok: "feliz", warn: "pensando", crit: "atenta" }[s.faixa && s.faixa.cls] || "feliz");

/** Cor da moedinha pela nota: azul (Ótima/Boa), amarelo (Atenção), vermelho (Precisa de cuidado). */
const corDaNota = (s) => !s ? "azul" : ({ warn: "amarelo", crit: "vermelho" }[s.faixa && s.faixa.cls] || "azul");

/** Movimento do humor da nota, uma vez ao entrar no Diagnóstico. */
const animDaNota = (s) => "vivo " + ({ comemorando: "pula", pensando: "pensa", atenta: "atenta" }[humorDaNota(s)] || "");

/** A família saiu do amarelo/vermelho e voltou para o azul desde a última vez que o app abriu? (comemora uma vez) */
let _voltouAzul, _faixaAntes;
function voltouProAzul(s) {
  if (!s || typeof lerPref !== "function") return false;
  const azul = s.faixa.cls === "good" || s.faixa.cls === "ok";
  if (_voltouAzul === undefined) {
    _faixaAntes = lerPref("diag-faixa", null);
    _voltouAzul = _faixaAntes === "warn" || _faixaAntes === "crit";
  }
  gravarPref("diag-faixa", s.faixa.cls);
  return _voltouAzul && azul;
}

/** A moedinha saindo da cor de antes (amarela ou vermelha) e chegando no azul comemorando. */
function mascoteVoltaAzul(tamanho) {
  const antes = _faixaAntes === "crit" ? ["atenta", "vermelho"] : ["pensando", "amarelo"];
  return `<span class="m-troca" style="width:${tamanho}px;height:${Math.round(tamanho * 1.1)}px">${mascote(antes[0], tamanho, "", antes[1], "")}${mascote("comemorando", tamanho, "A moedinha comemorando: vocês voltaram para o azul", "azul", "vivo pula")}</span>`;
}

/* ---------- Momentos: a moedinha aparece rapidinho para reagir a algo que aconteceu ----------
 * momento("cai", "Guardado! Viagem em 42%")  → cai no cofre e faz plinc
 * momento("pula", "Meta alcançada!")          → comemora com confete
 * const fechar = momento("gira", "Importando o extrato…", { fica: true }); … fechar();  → gira enquanto espera */
let _momentoTimer;
function momento(tipo, texto, opcoes = {}) {
  let el = document.getElementById("momento");
  if (!el) {
    el = document.createElement("div");
    el.id = "momento"; el.className = "momento"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  const humor = tipo === "pula" ? "comemorando" : "feliz";
  el.innerHTML = `<span class="momento-m">${mascote(humor, 64, "", "azul", tipo)}</span><span class="momento-txt"></span>`;
  el.querySelector(".momento-txt").textContent = texto || "";
  el.hidden = false;
  el.classList.remove("sai"); void el.offsetWidth; el.classList.add("entra");
  if (navigator.vibrate && tipo !== "gira") try { navigator.vibrate(tipo === "pula" ? [12, 60, 12] : 12); } catch {}
  clearTimeout(_momentoTimer);
  const fechar = () => {
    clearTimeout(_momentoTimer);
    el.classList.remove("entra"); el.classList.add("sai");
    _momentoTimer = setTimeout(() => { el.hidden = true; el.classList.remove("sai"); }, 260);
  };
  if (!opcoes.fica) _momentoTimer = setTimeout(fechar, opcoes.tempo || (tipo === "pula" ? 2800 : 2400));
  return fechar;
}

/* Tocar na moedinha: ela reage com um pulinho (um segredinho para quem descobre). */
document.addEventListener("pointerdown", (ev) => {
  const svg = ev.target.closest && ev.target.closest(".mascote-svg");
  if (!svg || svg.classList.contains("m-toque")) return;
  svg.classList.add("m-toque");
  setTimeout(() => svg.classList.remove("m-toque"), 650);
}, { passive: true });

preencherMascotes();
