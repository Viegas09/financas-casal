/* Plinc — animações da página de venda (GSAP + ScrollTrigger, hospedados em vendor/).
 * Sem GSAP, ou para quem pede menos movimento no sistema, a página aparece normal e parada.
 */
(function () {
  "use strict";
  var raiz = document.documentElement;
  var mostrarTudo = function () { raiz.classList.remove("anima"); };
  if (!raiz.classList.contains("anima")) return;
  if (!window.gsap || !window.ScrollTrigger) return mostrarTudo();
  var seguranca = setTimeout(mostrarTudo, 4000);   // se algo travar, nada fica escondido

  try {
    gsap.registerPlugin(ScrollTrigger);
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

    // ---------- Abertura: a haste sobe e a moeda cai e encaixa, formando o p ----------
    var tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.fromTo(".fenda", { scaleY: 0, autoAlpha: 0, transformOrigin: "50% 100%" }, { scaleY: 1, autoAlpha: 1, duration: 0.7 }, 0)
      .fromTo(".moeda-gigante", { y: -620, autoAlpha: 1 }, { y: 0, autoAlpha: 1, duration: 1.15, ease: "bounce.out" }, 0.15)
      .fromTo("#logo-topo .moeda", { y: -46 }, { y: 0, duration: 0.9, ease: "bounce.out" }, 0.2)
      .fromTo("#logo-topo .haste", { scaleY: 0, transformOrigin: "50% 100%" }, { scaleY: 1, duration: 0.45 }, 0)
      .fromTo(".hero h1 .linha > span", { yPercent: 110, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 1, ease: "power4.out", stagger: 0.12 }, 0.1)
      .fromTo(".hero [data-entra]", { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.08 }, 0.45)
      .fromTo("[data-celular-hero]", { y: 90, rotation: 5, autoAlpha: 0 }, { y: 0, rotation: 0, autoAlpha: 1, duration: 1.1 }, 0.55)
      .fromTo(".notificacao", { y: 24, scale: 0.9, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.7, ease: "back.out(1.8)" }, 1.5)
      .add(function () { clearTimeout(seguranca); });

    // ---------- Notificação troca de mensagem (o que um lança, o outro vê) ----------
    var msgs = [
      "Léo pagou a conta de luz. Faltam 2 contas este mês.",
      "Ana lançou Mercado: R$ 86,40. Ainda dá R$ 31 por dia.",
      "Amanhã vence a internet: R$ 120,00.",
      "Meta Viagem: mais R$ 300 guardados."
    ];
    var i = 0, texto = $("#notif-texto"), notif = $(".notificacao");
    var trocar = function () {
      i = (i + 1) % msgs.length;
      gsap.timeline()
        .to(notif, { y: -10, autoAlpha: 0, duration: 0.3, ease: "power2.in" })
        .add(function () { texto.textContent = msgs[i]; })
        .fromTo(notif, { y: 16, scale: 0.94 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.55, ease: "back.out(1.8)" });
      gsap.delayedCall(3.6, trocar);
    };
    gsap.delayedCall(4.2, trocar);

    // ---------- A moedinha espia por trás do celular, dá oi e se esconde ----------
    // Escondida = deslocada para trás do celular (que fica na frente dela). Às vezes espia mais do alto.
    var masc = $(".mascote-hero"), svgM = masc && masc.querySelector("svg");
    if (masc) {
      var acenar = function () {
        if (!svgM) return;
        svgM.classList.remove("m-acena"); void svgM.getBoundingClientRect(); svgM.classList.add("m-acena");
      };
      // escondida = empurrada para a direita, atrás do celular (que fica na frente dela)
      gsap.set(masc, { xPercent: 80, y: 0, rotation: 0, transformOrigin: "85% 100%", autoAlpha: 1 });
      gsap.timeline({ repeat: -1, repeatDelay: 2.2, delay: 1.4 })
        // 1) espia pela lateral esquerda, sobre a haste branca, inclinada, e acena
        .to(masc, { xPercent: 0, rotation: -10, duration: 0.75, ease: "back.out(1.8)" })
        .call(acenar)
        .to(masc, { y: -6, duration: 0.45, yoyo: true, repeat: 3, ease: "sine.inOut" })
        .to(masc, { xPercent: 80, rotation: 0, y: 0, duration: 0.5, ease: "power2.in" }, "+=0.2")
        // 2) de vez em quando, a carinha aparece por cima do celular
        .set(masc, { xPercent: 112, y: 0 }, "+=1.8")
        .to(masc, { y: function () { return -(masc.offsetTop + masc.offsetHeight * 0.55); }, duration: 0.55, ease: "back.out(1.6)" })
        .to(masc, { rotation: 8, duration: 0.3, yoyo: true, repeat: 3, ease: "sine.inOut" }, "+=0.2")
        .to(masc, { y: 0, duration: 0.45, ease: "power2.in" }, "+=0.3")
        .set(masc, { xPercent: 80 });
    }

    // ---------- A moedinha passeia pela tela toda ----------
    // Anda pelo rodapé da tela, espia pelas bordas, cai do alto e para no canto para dar oi.
    // Sai de cena enquanto outra moedinha estiver à vista (topo, Diagnóstico, final), para não ficar repetida.
    var tpl = $("#tpl-amiga");
    if (tpl) {
      document.body.appendChild(tpl.content.cloneNode(true));
      var amiga = $(".amiga"), corpoA = $(".amiga-corpo"), svgA = corpoA.querySelector("svg"), fala = $(".amiga-fala");
      var FRASES = ["Oi! 👋", "Toda moeda conta!", "Já pagou a luz?", "Bora ficar no azul!", "Plinc!", "Guardou hoje?", "Vem ver o app!"];
      var vistas = new Set();
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) vistas.add(e.target); else vistas.delete(e.target); });
      }, { threshold: 0.15 });
      $$(".hero, #diagnostico, .final").forEach(function (el) { io.observe(el); });
      var W = function () { return amiga.offsetWidth; }, H = function () { return amiga.offsetHeight; };
      var chao = function () { return window.innerHeight - H() - 6; };
      var rnd = function (a, b) { return a + Math.random() * (b - a); };
      var anda = function (sim) { svgA.classList.toggle("m-anda", sim); };
      var olha = function (paraEsquerda) { amiga.classList.toggle("vira", !paraEsquerda); }; // o desenho olha para a esquerda quando virado
      var diz = function (txt, ms) {
        fala.textContent = txt; fala.classList.add("mostra");
        clearTimeout(diz.t); diz.t = setTimeout(function () { fala.classList.remove("mostra"); }, ms || 1800);
      };
      var acena = function () { svgA.classList.remove("m-acena"); void svgA.getBoundingClientRect(); svgA.classList.add("m-acena"); };
      // anda de "de" até "ate" (px) na velocidade "vel" (px por segundo)
      var andarAte = function (tl, de, ate, vel) {
        tl.call(function () { olha(ate < de); anda(true); })
          .to(amiga, { x: ate, duration: Math.abs(ate - de) / (vel || 130), ease: "none" })
          .call(function () { anda(false); });
      };
      // ----- as voltas -----
      var VOLTAS = [
        function atravessa() { // atravessa a tela andando pelo rodapé
          var daEsq = Math.random() < 0.5, tl = gsap.timeline(), de = daEsq ? -W() : window.innerWidth, ate = daEsq ? window.innerWidth : -W();
          tl.set(amiga, { autoAlpha: 1, rotation: 0, y: chao(), x: de });
          andarAte(tl, de, ate, 140);
          return tl;
        },
        function espiaBorda() { // espia pela borda da tela, inclinada, e acena
          var esq = Math.random() < 0.5, y = rnd(0.25, 0.6) * window.innerHeight, tl = gsap.timeline();
          tl.set(amiga, { autoAlpha: 1, y: y, x: esq ? -W() : window.innerWidth, rotation: 0, transformOrigin: esq ? "100% 100%" : "0% 100%" })
            .call(function () { olha(!esq); amiga.classList.add(esq ? "na-esq" : "na-dir"); })
            .to(amiga, { x: esq ? -W() * 0.4 : window.innerWidth - W() * 0.6, rotation: esq ? 14 : -14, duration: 0.6, ease: "back.out(1.8)" })
            .call(function () { acena(); diz(FRASES[0]); })
            .to(amiga, { x: esq ? -W() : window.innerWidth, rotation: 0, duration: 0.45, ease: "power2.in" }, "+=2.2");
          return tl;
        },
        function caiDoAlto() { // cai do alto, quica, faz plinc e sai andando
          var x0 = rnd(0.2, 0.75) * window.innerWidth, tl = gsap.timeline();
          tl.set(amiga, { autoAlpha: 1, x: x0, y: -H() - 20, rotation: 0 })
            .to(amiga, { y: chao(), duration: 0.9, ease: "bounce.out" })
            .call(function () { diz("Plinc!"); }, null, 0.45)
            .to({}, { duration: 1.2 });
          andarAte(tl, x0, x0 > window.innerWidth / 2 ? window.innerWidth : -W(), 160);
          return tl;
        },
        function paraNoCanto() { // entra pelo canto, para, acena, fala e vai embora
          var tl = gsap.timeline(), parada = window.innerWidth - W() - 28;
          tl.set(amiga, { autoAlpha: 1, rotation: 0, y: chao(), x: window.innerWidth });
          andarAte(tl, window.innerWidth, parada, 120);
          tl.call(function () { olha(true); acena(); diz(FRASES[1 + Math.floor(Math.random() * (FRASES.length - 1))], 2400); })
            .to({}, { duration: 2.8 });
          andarAte(tl, parada, window.innerWidth, 140);
          return tl;
        }
      ];
      var ultima = -1;
      var proxima = function () {
        if (vistas.size || document.hidden) { gsap.delayedCall(1.5, proxima); return; }
        var i; do { i = Math.floor(Math.random() * VOLTAS.length); } while (i === ultima && VOLTAS.length > 1);
        ultima = i;
        VOLTAS[i]().eventCallback("onComplete", function () {
          gsap.set(amiga, { autoAlpha: 0 }); anda(false); amiga.classList.remove("na-esq", "na-dir");
          gsap.delayedCall(rnd(3, 7), proxima);
        });
      };
      // tocar nela: pulinho e uma frase
      corpoA.addEventListener("pointerdown", function () {
        svgA.classList.remove("m-toque"); void svgA.getBoundingClientRect(); svgA.classList.add("m-toque");
        diz(FRASES[Math.floor(Math.random() * FRASES.length)]);
      });
      gsap.delayedCall(2.5, proxima);
    }

    // ---------- Faixa azul rolando sem parar ----------
    gsap.to(".faixa .trilho", { xPercent: -50, duration: 32, ease: "none", repeat: -1 });

    // ---------- Celular do topo sobe um pouco ao rolar ----------
    gsap.to(".vitrine", { y: -60, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });

    // ---------- Blocos entram ao aparecer na tela ----------
    var entram = $$("[data-entra]").filter(function (el) { return !el.closest(".hero"); });
    gsap.set(entram, { y: 40, autoAlpha: 0 });
    ScrollTrigger.batch(entram, {
      start: "top 90%",
      once: true,
      onEnter: function (lote) { gsap.to(lote, { y: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out", stagger: 0.09, overwrite: true }); }
    });

    // ---------- Celulares das seções flutuam ao rolar ----------
    $$("[data-paralaxe]").forEach(function (el) {
      gsap.fromTo(el, { y: 70, rotation: -2 }, { y: -70, rotation: 2, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
    });

    // ---------- R$ 19,90 conta de 0 até o preço ----------
    var valor = $("#valor-grande");
    if (valor) {
      var n = { v: 0 };
      ScrollTrigger.create({
        trigger: ".numerao", start: "top 75%", once: true,
        onEnter: function () {
          gsap.to(n, { v: 19.9, duration: 1.4, ease: "power2.out", onUpdate: function () { valor.textContent = n.v.toFixed(2).replace(".", ","); } });
        }
      });
    }

    // ---------- Plano de preço: leve zoom ao entrar ----------
    ScrollTrigger.create({
      trigger: ".plano", start: "top 85%", once: true,
      onEnter: function () { gsap.fromTo(".plano .valor", { scale: 0.85 }, { scale: 1, duration: 0.9, ease: "back.out(2)", delay: 0.2 }); }
    });

    // imagens carregando mudam a altura da página: recalcula os pontos de disparo
    window.addEventListener("load", function () { ScrollTrigger.refresh(); });
  } catch (e) {
    console.warn("animações desligadas", e);
    mostrarTudo();
  }
})();
