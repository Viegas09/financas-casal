/* Plinc — Usabilidade: novo gasto em dois toques, botão + flutuante, faixa "você está vendo outro mês",
 * "Primeiros passos" no Início, dicas na primeira visita de cada tela e ícones da aba Mais. */
"use strict";

// ================================================================
// NOVO GASTO EM DOIS TOQUES
// ================================================================
// Na tela: valor, descrição e categoria (sugerida). O resto (data, quem pagou, pagamento, parcelas, pessoal)
// fica em "Mais detalhes", já preenchido: hoje, quem está lançando e a última forma de pagamento usada.
const EXPLICA_GASTO_VEZES = 3;   // o aviso "gasto × conta" aparece só nas primeiras vezes

function abrirDetalhesGasto(abrir) {
  $("#gasto-detalhes").hidden = !abrir;
  $("#resumo-gasto").setAttribute("aria-expanded", String(abrir));
  $("#resumo-gasto").classList.toggle("aberto", abrir);
}

const rotuloForma = (op) => op.textContent.replace(/^💳\s*/, "").trim();

function desenharChipsGasto() {
  const chips = (sel, alvo) => {
    const s = $(sel);
    $(alvo).innerHTML = [...s.options].filter((o) => o.value !== "").map((o) =>
      `<button type="button" role="radio" class="chip-op ${o.value === s.value ? "ativo" : ""}" aria-checked="${o.value === s.value}" data-valor="${esc(o.value)}">${o.value.startsWith("cartao:") ? svg("cartao") : ""}${esc(rotuloForma(o))}</button>`).join("");
  };
  chips("#sel-responsavel-gasto", "#chips-resp");
  chips("#sel-forma-gasto", "#chips-forma");
}

function quandoData(iso) {
  if (!iso) return "Sem data";
  if (iso === hojeISO()) return "Hoje";
  const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  if (iso === compDeISO(ontem)) return "Ontem";
  return new Date(iso + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
const compDeISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function atualizarResumoGasto() {
  const f = $("#form-gasto").elements;
  const forma = $("#sel-forma-gasto").selectedOptions[0];
  const partes = [quandoData(f.data.value), f.responsavel.value || "—", forma && forma.value ? rotuloForma(forma) : "Forma de pagamento?"];
  if (forma?.value.startsWith("cartao:") && Number(f.parcelas.value) > 1) partes.push(f.parcelas.value + "x");
  if (f.pessoal.checked && !$("#lbl-pessoal").hidden) partes.push("🔒 pessoal");
  $("#resumo-gasto-txt").textContent = partes.join(" · ");
}

/** Chamado por abrirGasto() depois de preencher o formulário. */
function prepararFormGastoFacil(editando) {
  const s = $("#sel-forma-gasto");
  if (!editando && !s.value) {
    const ultima = lerPref("ultima-forma", "");
    if (ultima && [...s.options].some((o) => o.value === ultima)) {
      s.value = ultima;
      $("#lbl-parcelas").hidden = !ultima.startsWith("cartao:");
    }
  }
  // aviso "isto é gasto, não conta": só nas primeiras vezes
  const vezes = Number(lerPref("explica-gasto-vezes", 0));
  $("#explica-gasto").hidden = !!editando || vezes >= EXPLICA_GASTO_VEZES;
  if (!editando) gravarPref("explica-gasto-vezes", vezes + 1);
  abrirDetalhesGasto(false);
  desenharChipsGasto();
  atualizarResumoGasto();
}

function ligarFormGastoFacil() {
  const f = $("#form-gasto");
  $("#resumo-gasto").addEventListener("click", () => abrirDetalhesGasto($("#gasto-detalhes").hidden));
  f.addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip-op"); if (!b) return;
    const sel = b.closest("#chips-resp") ? $("#sel-responsavel-gasto") : $("#sel-forma-gasto");
    sel.value = b.dataset.valor;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    desenharChipsGasto(); atualizarResumoGasto();
  });
  ["change", "input"].forEach((t) => f.addEventListener(t, (ev) => { if (["data", "parcelas", "pessoal"].includes(ev.target.name)) atualizarResumoGasto(); }));
  // lembra a forma de pagamento do último gasto novo
  f.addEventListener("submit", () => { if (!editandoGasto && f.elements.forma.value) gravarPref("ultima-forma", f.elements.forma.value); });
}

// ================================================================
// BOTÃO + FLUTUANTE E FAIXA DO MÊS
// ================================================================
const ABAS_COM_FAB = ["inicio", "contas", "gastos", "metas"];
function atualizarFab() {
  const fab = $("#fab-gasto"); if (!fab) return;
  fab.hidden = !ABAS_COM_FAB.includes(abaAtual) || !estado.migracao2 || (typeof precisaAssinar === "function" && precisaAssinar());
}

function atualizarFaixaMes() {
  const el = $("#faixa-mes"); if (!el) return;
  const fora = estado.mes !== compDe(new Date());
  el.hidden = !fora;
  document.body.classList.toggle("com-faixa-mes", fora);
  if (fora) $("#faixa-mes-nome").textContent = nomeMes(estado.mes, "medio").toLowerCase();
}

// ================================================================
// PRIMEIROS PASSOS (no lugar do tutorial automático)
// ================================================================
function passosIniciais() {
  const membros = (estado.membrosFamilia || []).length;
  return [
    { feito: estado.rendas.length > 0, titulo: "Cadastrar a renda", txt: "Para saber quanto sobra no mês", acao: "nova-renda" },
    { feito: estado.contas.length >= 3, titulo: "Cadastrar as contas fixas", txt: "Aluguel, luz, internet… (pelo menos 3)", acao: "nova-conta" },
    { feito: estado.gastos.length > 0, titulo: "Lançar o primeiro gasto", txt: "Leva 5 segundos no botão +", acao: "novo-gasto" },
    { feito: DEMO || membros > 1 || (estado.convites || []).length > 0, titulo: "Chamar quem divide a conta", txt: "Os dois veem tudo na hora", ir: "perfil" },
    { feito: estado.metas.length > 0, titulo: "Criar uma meta", txt: "Viagem, reserva, casa nova…", acao: "nova-meta" }
  ];
}

function renderPrimeirosPassos() {
  const el = $("#primeiros-passos"); if (!el) return;
  const passos = passosIniciais(), feitos = passos.filter((p) => p.feito).length;
  const oculto = lerPref("passos-ocultos", false);
  if (oculto || feitos === passos.length || estado.mes !== compDe(new Date())) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-topo"><h2>Primeiros passos</h2><button type="button" class="btn-link" data-acao="ocultar-passos">Esconder</button></div>
    <div class="pp-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${passos.length}" aria-valuenow="${feitos}"><span style="width:${(feitos / passos.length) * 100}%"></span></div>
    <small class="muted">${feitos} de ${passos.length} feitos</small>
    <ul class="pp-lista">${passos.map((p) => `<li class="${p.feito ? "feito" : ""}">
      <button type="button" ${p.acao ? `data-acao="${p.acao}"` : `data-ir="${p.ir}"`} ${p.feito ? "disabled" : ""}>
        <span class="pp-check" aria-hidden="true">${p.feito ? "✓" : ""}</span>
        <span class="pp-txt"><b>${esc(p.titulo)}</b><small>${esc(p.txt)}</small></span>${p.feito ? "" : '<span class="seta">›</span>'}
      </button></li>`).join("")}</ul>`;
}

// ================================================================
// DICAS NA PRIMEIRA VISITA DE CADA TELA (no lugar das 8 telas de tutorial)
// ================================================================
const DICAS = {
  contas: "Toque no quadrado quando pagar uma conta. No mês que vem ela volta sozinha como “a pagar”.",
  gastos: "Gasto é o que se paga uma vez (mercado, delivery). Toque numa categoria para ver os gastos dela.",
  metas: "Crie uma meta e toque em “Guardar” sempre que separar dinheiro para ela. O Plinc calcula quanto falta por mês.",
  mais: "Aqui ficam os recursos do Plinc e os cadastros: contas fixas, rendas, limites e cartões.",
  diagnostico: "A nota vai de 0 a 100 e fica mais precisa a cada mês lançado. Os focos são o que dá para melhorar agora.",
  casal: "No dia 1 aparece a reunião do mês. Antes de uma compra grande, use “Posso comprar?”.",
  dividas: "Cadastre cada dívida com os juros do mês. O Plinc mostra a ordem certa para pagar."
};
function mostrarDicaDaTela(aba) {
  const texto = DICAS[aba], sec = $("#aba-" + aba);
  if (!texto || !sec || lerPref("dica-" + aba, false) || sec.querySelector(".dica-tela")) return;
  const d = document.createElement("div");
  d.className = "dica-tela"; d.setAttribute("role", "note");
  d.innerHTML = `<span class="dica-ic" aria-hidden="true">💡</span><span>${esc(texto)}</span><button type="button" data-dica-ok="${aba}" aria-label="Fechar dica">Entendi</button>`;
  const titulo = sec.querySelector(".titulo-aba");
  titulo ? titulo.after(d) : sec.prepend(d);
}

// ================================================================
// LIGAÇÕES
// ================================================================
function renderFacil() { atualizarFab(); atualizarFaixaMes(); renderPrimeirosPassos(); }

function ligarFacil() {
  ligarFormGastoFacil();
  $$("#recursos [data-icone]").forEach((s) => (s.innerHTML = svg(s.dataset.icone)));
  // irPara() de eventos.js: depois de trocar de tela, atualiza o botão + e mostra a dica da tela
  const irOriginal = irPara;
  irPara = function (aba) { irOriginal(aba); atualizarFab(); mostrarDicaDaTela(aba); };
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-acao=mes-hoje],[data-acao=ocultar-passos],[data-dica-ok]");
    if (!t) return;
    if (t.dataset.dicaOk) { gravarPref("dica-" + t.dataset.dicaOk, true); t.closest(".dica-tela").remove(); }
    else if (t.dataset.acao === "mes-hoje") { estado.mes = compDe(new Date()); filtroCatGasto = null; render(); }
    else { gravarPref("passos-ocultos", true); renderPrimeirosPassos(); toast("Os primeiros passos continuam em Mais → Configuração inicial"); }
  });
  // tocar no nome do mês no topo também volta para hoje
  $("#mes-atual").addEventListener("click", () => { if (estado.mes !== compDe(new Date())) { estado.mes = compDe(new Date()); filtroCatGasto = null; render(); } });
}
document.addEventListener("DOMContentLoaded", ligarFacil);
if (document.readyState !== "loading") ligarFacil();
