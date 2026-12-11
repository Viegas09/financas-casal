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

    // ---------- A moedinha acompanha a rolagem da página ----------
    // Fica na lateral direita e desce/sobe junto com a página (a altura dela mostra onde você está),
    // mexendo as perninhas enquanto rola e comentando cada seção. No topo ela some (ali já tem a moedinha
    // espiando atrás do celular). No Diagnóstico ela vai andando até o cartão azul e fica lá, ao lado da
    // amarela e da vermelha; no final ela vai até o lugar dela e comemora. Rolou para fora, ela volta para a lateral.
    var tpl = $("#tpl-amiga");
    if (tpl) {
      document.body.appendChild(tpl.content.cloneNode(true));
      raiz.classList.add("amiga-ativa");
      var amiga = $(".amiga"), corpoA = $(".amiga-corpo"), fala = $(".amiga-fala");
      var cara = { feliz: $(".a-feliz", amiga), festa: $(".a-festa", amiga) };
      var svgDe = function (k) { return cara[k].querySelector("svg"); };
      amiga.classList.add("na-dir"); // o balão de fala abre para dentro da tela
      var W = function () { return amiga.offsetWidth; }, H = function () { return amiga.offsetHeight; };
      var celular = function () { return window.innerWidth <= 600; };
      var yTrilho = function () {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
        var topo = 88, base = window.innerHeight - H() - 14;
        return topo + (base - topo) * p;
      };
      var mostrarCara = function (k) { cara.feliz.hidden = k !== "feliz"; cara.festa.hidden = k !== "festa"; };
      var acena = function () { var s = svgDe("feliz"); s.classList.remove("m-acena"); void s.getBoundingClientRect(); s.classList.add("m-acena"); };
      var diz = function (txt, ms) {
        fala.textContent = txt; fala.classList.add("mostra");
        clearTimeout(diz.t); diz.t = setTimeout(function () { fala.classList.remove("mostra"); }, ms || 2200);
      };

      // os lugares dela na página
      var LUGARES = [
        { id: "diag", secao: $("#diagnostico"), alvo: $("#diagnostico .diag-cartao.azul .boneco"),
          chegou: function () { mostrarCara("feliz"); acena(); diz("No azul é comigo!"); } },
        { id: "final", secao: $(".final"), alvo: $(".mascote-final"),
          chegou: function () { mostrarCara("festa"); svgDe("festa").classList.add("m-pula"); diz("Bora pro azul! 🎉", 2600); } }
      ].filter(function (l) { return l.secao && l.alvo; });
      var noTopo = false, lugarAtivo = null, chegou = false;
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.target.classList.contains("hero")) { noTopo = e.isIntersecting; return; }
          var l = LUGARES.find(function (x) { return x.secao === e.target; });
          if (!l) return;
          if (e.isIntersecting) lugarAtivo = l;
          else if (lugarAtivo === l) lugarAtivo = null;
        });
      }, { threshold: 0.35 });
      io.observe($(".hero"));
      LUGARES.forEach(function (l) { io.observe(l.secao); });

      // a cada quadro: vai suave até onde deve estar; no lugar dela, gruda nele enquanto a página rola
      var pos = { x: window.innerWidth + 12, y: yTrilho(), s: 1 }, ultimoY = window.scrollY, inclina = 0;
      gsap.set(amiga, { x: pos.x, y: pos.y, autoAlpha: 1 });
      // rota pela borda: para chegar no cartão azul (à esquerda) sem passar por cima da amarela e da vermelha,
      // ela sai pela direita da tela e entra pela esquerda; para voltar à lateral, faz o caminho inverso.
      var rota = null, ultimoLugar = null, lugarDaRota = null;
      var deixarLugar = function () {
        if (ultimoLugar && ultimoLugar.id === "diag") rota = { sai: "esq" };
        chegou = false;
        svgDe("festa").classList.remove("m-pula");
        mostrarCara("feliz");
      };
      // Movimento: na vertical ela acompanha a página (desce/sobe junto); na horizontal ela CAMINHA,
      // em velocidade constante, só depois de chegar na altura certa. No lugar dela, gruda nele.
      var VEL = 260; // px por segundo, caminhando
      gsap.ticker.add(function (tempo, dtMs) {
        var dt = Math.min(dtMs, 50) / 1000;
        var alvo, grudar = false;
        // começou a ir para o cartão azul vindo da direita: sai pela direita e entra pela esquerda
        if (lugarAtivo && !chegou && lugarAtivo !== lugarDaRota) {
          lugarDaRota = lugarAtivo;
          var rr = lugarAtivo.alvo.getBoundingClientRect();
          rota = (lugarAtivo.id === "diag" && pos.x > rr.left + 10) ? { sai: "dir" } : null;
        }
        if (!lugarAtivo) lugarDaRota = null;
        if (lugarAtivo) {
          var r = lugarAtivo.alvo.getBoundingClientRect();
          alvo = { x: r.left, y: r.top, s: r.width / W() };
          grudar = chegou;
        } else {
          if (chegou) deixarLugar();
          alvo = { x: noTopo ? window.innerWidth + 12 : (celular() ? window.innerWidth - W() * 0.8 : window.innerWidth - W() - 18), y: yTrilho(), s: 1 };
        }
        // na rota pela borda, o alvo horizontal é primeiro a borda da tela; ao chegar nela, aparece do outro lado
        var largura = W() * pos.s;
        if (rota && !grudar) {
          var bordaX = rota.sai === "dir" ? window.innerWidth + 20 : -largura - 20;
          if (Math.abs(bordaX - pos.x) < 1) { pos.x = rota.sai === "dir" ? -largura - 20 : window.innerWidth + 20; rota = null; }
          else alvo = { x: bordaX, y: alvo.y, s: alvo.s };
        }
        var dx = alvo.x - pos.x, dy = alvo.y - pos.y, andando = false;
        if (grudar) { pos.x = alvo.x; pos.y = alvo.y; pos.s = alvo.s; }
        else {
          // vertical: acompanha a página
          pos.y += dy * Math.min(1, dt * 9);
          // horizontal: caminha quando já está quase na altura (ou sai/entra pela borda direita direto)
          var fora = function (x) { return x > window.innerWidth || x < -largura; };
          var saindoOuEntrando = fora(alvo.x) || fora(pos.x);
          if (Math.abs(dx) > 0.5 && (Math.abs(dy) < 40 || saindoOuEntrando)) {
            var passo = Math.min(Math.abs(dx), VEL * dt * (saindoOuEntrando ? 1.6 : 1));
            pos.x += Math.sign(dx) * passo;
            andando = !fora(pos.x);
          }
          // cresce/encolhe aos poucos até o tamanho do lugar
          pos.s += (alvo.s - pos.s) * Math.min(1, dt * 4);
          if (lugarAtivo && Math.abs(alvo.x - pos.x) < 1 && Math.abs(alvo.y - pos.y) < 1.5 && Math.abs(alvo.s - pos.s) < 0.02) {
            chegou = true; ultimoLugar = lugarAtivo; pos.x = alvo.x; pos.y = alvo.y; pos.s = alvo.s; lugarAtivo.chegou();
          }
        }
        var rolou = window.scrollY - ultimoY; ultimoY = window.scrollY;
        var rolando = Math.abs(rolou) > 0.5 && !grudar;
        svgDe("feliz").classList.toggle("m-anda", andando || rolando);
        // inclina para o lado em que caminha; rolando, para o lado da página
        var alvoInc = grudar ? 0 : andando ? Math.sign(dx) * 7 : Math.max(-7, Math.min(7, rolou * 0.25));
        inclina += (alvoInc - inclina) * 0.2;
        gsap.set(amiga, { x: pos.x, y: pos.y, scale: pos.s });
        // o balão de fala abre sempre para o lado de dentro da tela
        var naEsquerda = pos.x + W() * pos.s / 2 < window.innerWidth / 2;
        if (amiga.classList.contains("na-esq") !== naEsquerda) { amiga.classList.toggle("na-esq", naEsquerda); amiga.classList.toggle("na-dir", !naEsquerda); }
        gsap.set(corpoA, { rotation: inclina, transformOrigin: "50% 100%" });
      });

      // parada numa seção, ela comenta (uma vez por seção)
      var FALAS = [
        ["#recursos", "Tudo num lugar só!"],
        ['section[aria-labelledby="t-dois"]', "Cada um no seu celular 💙"],
        [".numerao", "Menos de R$ 7 por mês!"],
        ['section[aria-labelledby="t-metas"]', "Sobrou? Vira meta!"],
        ["#como", "Leva 5 minutinhos!"],
        ["#preco", "Um preço, a família toda."],
        ["#duvidas", "Ficou alguma dúvida?"]
      ];
      var ditas = new Set();
      var ioSecoes = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting || ditas.has(e.target)) return;
          var f = FALAS.find(function (x) { return e.target.matches(x[0]); });
          if (!f) return;
          setTimeout(function () {
            if (noTopo || lugarAtivo || ditas.has(e.target)) return;
            ditas.add(e.target); acena(); diz(f[1]);
          }, 700);
        });
      }, { rootMargin: "-45% 0px -45% 0px" }); // a seção passando pelo meio da tela
      FALAS.forEach(function (f) { var el = $(f[0]); if (el) ioSecoes.observe(el); });

      // tocar nela: pulinho e uma frase
      var SOLTAS = ["Oi! 👋", "Toda moeda conta!", "Já pagou a luz?", "Bora ficar no azul!", "Plinc!"];
      corpoA.addEventListener("pointerdown", function () {
        var sv = cara.festa.hidden ? svgDe("feliz") : svgDe("festa");
        sv.classList.remove("m-toque"); void sv.getBoundingClientRect(); sv.classList.add("m-toque");
        diz(SOLTAS[Math.floor(Math.random() * SOLTAS.length)], 1600);
      });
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
