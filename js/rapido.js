/* Plinc — Lançamento rápido: atalho "Novo gasto" no ícone do app (Android) e categoria sugerida pela descrição. */
"use strict";

// ---------- Atalho do ícone (manifest "shortcuts") e link ?acao=novo-gasto ----------
let acaoDaUrlFeita = false;
function abrirAcaoDaUrl() {
  if (acaoDaUrlFeita) return;
  acaoDaUrlFeita = true;
  const qs = new URLSearchParams(location.search), acao = qs.get("acao");
  if (!acao) return;
  qs.delete("acao");
  history.replaceState(null, "", location.pathname + (qs.toString() ? "?" + qs : "") + location.hash);
  if (acao === "novo-gasto") setTimeout(() => abrirGasto(), 300);
  else if (acao === "diagnostico") irPara("diagnostico");
  else if (acao === "reuniao") { irPara("casal"); if (typeof reuniaoPendente === "function" && reuniaoPendente()) setTimeout(abrirReuniao, 300); }
}

// ---------- Categoria sugerida enquanto digita a descrição ----------
// Só no gasto novo e enquanto a pessoa não tocou numa categoria: aprende com os gastos já lançados.
let categoriaEscolhidaAMao = false;
function ligarLancamentoRapido() {
  const f = $("#form-gasto"); if (!f) return;
  $("#chips-cat").addEventListener("click", (ev) => { if (ev.target.closest("[data-cat]")) categoriaEscolhidaAMao = true; });
  f.elements.descricao.addEventListener("input", () => {
    if (editandoGasto || categoriaEscolhidaAMao || typeof sugerirCategoria !== "function") return;
    const desc = f.elements.descricao.value.trim();
    if (desc.length < 3) return;
    const cats = categoriasGasto(), cat = sugerirCategoria(desc, cats);
    if (!cat || cat === "Outros" || f.elements.categoria.value === cat) return;
    f.elements.categoria.value = cat;
    chipsCategorias(cat);
    $("#chips-cat").classList.remove("erro");
  });
  $("#modal-gasto").addEventListener("close", () => (categoriaEscolhidaAMao = false));
}
document.addEventListener("DOMContentLoaded", ligarLancamentoRapido);
if (document.readyState !== "loading") ligarLancamentoRapido();

// ---------- Link de indicação (?indicacao=CÓDIGO): guarda até a pessoa criar a conta ----------
(() => {
  const cod = new URLSearchParams(location.search).get("indicacao");
  if (cod && /^[0-9a-z]{4,12}$/i.test(cod)) gravarPref("indicacao", cod.toUpperCase());
})();
function codigoIndicacaoGuardado() { return lerPref("indicacao", null); }
