{
  const G = window.gsap; // GSAP from the CDN (page still works if it fails to load)
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animate = !!G && !reduce;
  const canHover = window.matchMedia("(hover: hover)").matches;
  const $ = (id) => document.getElementById(id);

  // shared state: GSAP tweens these numbers, the canvas reads them every frame
  const S = {
    amp: animate ? 0 : 1, // overall wave height (grows in on load)
    talk: 0,              // 1 while the demo is "speaking"
    fx: 0.75, fy: 0.5,    // where the waves swell (follows the mouse)
    tx: 0.75, ty: 0.5,
    rip: 1, rx: 0, ry: 0, // click ripple: progress 0 -> 1 and its centre
  };

  // ========== MOBILE MENU ==========
  const menuToggle = $("menuToggle");
  const navLinks = $("navLinks");
  menuToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", open);
    menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });

  // ========== SOUND-WAVE BACKGROUND (canvas) ==========
  const cv = $("waves");
  const ctx = cv.getContext("2d");
  let W = 0, H = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!animate) drawWaves(0);
  }

  function drawWaves(t) {
    ctx.clearRect(0, 0, W, H);
    const lines = W < 600 ? 22 : 34;
    const step = W < 600 ? 6 : 8;

    // a rough "voice": syllable-like pulses while talking
    const voice = S.talk * (0.45 + 0.55 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1)));

    // click ripple: a ring that grows out from the click point and fades
    const rippling = S.rip < 1;
    const R = S.rip * Math.hypot(W, H);
    const ripPower = (1 - S.rip) * 34;

    ctx.lineWidth = 1.4;
    for (let i = 0; i < lines; i++) {
      const p = i / (lines - 1);
      const y0 = H * (0.08 + p * 0.9);
      const envY = Math.exp(-((p - S.fy) ** 2) / 0.08);

      ctx.strokeStyle = `rgba(255, 217, 194, ${0.14 + 0.42 * envY})`;
      ctx.beginPath();
      for (let x = 0; x <= W + step; x += step) {
        const nx = x / W;
        const envX = Math.exp(-((nx - S.fx) ** 2) / 0.09);
        const swell = envX * envY * (24 + 110 * voice) + 7;
        const d =
          Math.sin(nx * 13 + t * 1.4 + i * 0.32) * 0.6 +
          Math.sin(nx * 29 - t * 2.2 + i * 0.57) * 0.3 +
          Math.sin(nx * 5 + t * 0.5 + i * 0.15) * 0.4;
        let y = y0 + d * swell * S.amp;

        if (rippling) {
          const dist = Math.hypot(x - S.rx, y0 - S.ry);
          const ring = Math.exp(-((dist - R) ** 2) / 4000);
          y += Math.sin((dist - R) * 0.07) * ring * ripPower;
        }
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  window.addEventListener("pointermove", (e) => {
    S.tx = e.clientX / W;
    S.ty = e.clientY / H;
  });

  // click on empty space sends a ripple through the waves
  window.addEventListener("pointerdown", (e) => {
    if (!animate || e.target.closest("a, button, input, label, .card, .chip")) return;
    S.rx = e.clientX;
    S.ry = e.clientY;
    G.fromTo(S, { rip: 0 }, { rip: 1, duration: 2.4, ease: "power1.out", overwrite: true });
  });

  const canvasResize = new ResizeObserver(resize);
  canvasResize.observe(cv);
  resize();

  if (animate) {
    G.ticker.add((time) => {
      S.fx += (S.tx - S.fx) * 0.04; // ease toward the pointer
      S.fy += (S.ty - S.fy) * 0.04;
      drawWaves(time);
    });
  }

  // ========== HEADLINE: split into letters + ripple on hover ==========
  const headline = $("headline");
  headline.querySelectorAll(".w").forEach((w) => {
    w.innerHTML = [...w.textContent].map((ch) => `<span class="c">${ch}</span>`).join("");
  });
  const chars = [...headline.querySelectorAll(".c")];

  if (animate && canHover) {
    const movers = chars.map((c) => ({
      el: c,
      y: G.quickTo(c, "y", { duration: 0.5, ease: "power3" }),
      r: G.quickTo(c, "rotation", { duration: 0.5, ease: "power3" }),
    }));
    headline.addEventListener("pointermove", (e) => {
      movers.forEach((m) => {
        const b = m.el.getBoundingClientRect();
        const dx = e.clientX - (b.left + b.width / 2);
        const dy = e.clientY - (b.top + b.height / 2);
        const force = Math.max(0, 1 - Math.hypot(dx, dy) / 160);
        m.y(-force * 22);
        m.r(force * (dx > 0 ? -8 : 8));
      });
    });
    headline.addEventListener("pointerleave", () => {
      G.to(chars, { y: 0, rotation: 0, duration: 1, ease: "elastic.out(1, 0.3)", stagger: 0.01, overwrite: true });
    });
  }

  // ========== TEXT SCRAMBLE (for the status line) ==========
  const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789";
  function scramble(el, text, duration = 0.7) {
    if (!animate) { el.textContent = text; return; }
    const o = { p: 0 };
    G.to(o, {
      p: 1, duration, ease: "none", overwrite: true,
      onUpdate: () => {
        const shown = Math.floor(o.p * text.length);
        el.textContent = text
          .split("")
          .map((ch, i) => (i < shown || ch === " " ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
          .join("");
      },
      onComplete: () => (el.textContent = text),
    });
  }

  // ========== DEMO CARD: transcript -> summary ==========
  const SAMPLE =
    "Okay, so for the launch on Thursday, Priya's handling the email, " +
    "I'll finish the pricing page by Wednesday, and let's push the webinar " +
    "to next week because the slides aren't ready.";

  const transcript = $("transcript");
  const summary = $("summary");
  const status = $("status");
  const timer = $("timer");
  const recDot = $("recDot");
  const recBtn = $("recBtn");
  const recLabel = $("recLabel");
  const eqBars = $("eq").querySelectorAll("i");
  const chips = document.querySelectorAll(".chip");
  let pulse = null, eqTween = null, autoNext = null, bobs = [];

  const setTimer = (s) => {
    s = Math.floor(s);
    timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  function fillTranscript() {
    transcript.innerHTML = SAMPLE.split(" ")
      .map((w) => `<span class="tw">${w} </span>`)
      .join("");
    return transcript.querySelectorAll(".tw");
  }

  // final state, used when motion is off
  function showFinal() {
    transcript.style.display = "none";
    summary.style.display = "block";
    status.textContent = "Done. 1 decision, 2 to-dos";
    setTimer(14);
    chips.forEach((c) => (c.style.visibility = "visible"));
  }

  function hideChips() {
    bobs.forEach((b) => b.kill());
    bobs = [];
    return G.to(chips, { autoAlpha: 0, scale: 0.7, y: 10, duration: 0.3, stagger: 0.05, ease: "power2.in" });
  }

  function showChips() {
    G.fromTo(chips,
      { autoAlpha: 0, scale: 0.5, y: 24 },
      {
        autoAlpha: 1, scale: 1, y: 0, duration: 0.7, stagger: 0.18, ease: "back.out(2.2)",
        onComplete: () => {
          // gentle idle float, each chip at its own pace
          bobs = [...chips].map((c, i) =>
            G.to(c, { y: -8, duration: 1.8 + i * 0.4, repeat: -1, yoyo: true, ease: "sine.inOut" })
          );
        },
      });
  }

  function playDemo() {
    if (!animate) { showFinal(); return; }
    if (autoNext) autoNext.kill();

    recBtn.disabled = true;
    recLabel.textContent = "Recording";
    summary.querySelectorAll("input").forEach((c) => (c.checked = false));

    const words = fillTranscript();
    const clock = { s: 0 };
    const tl = G.timeline();

    // clear the last run: chips away, summary folds up, transcript returns
    tl.add(hideChips());
    if (summary.style.display === "block") {
      tl.to(summary, { height: 0, autoAlpha: 0, duration: 0.4, ease: "power2.in" }, "<")
        .set(summary, { display: "none", clearProps: "height" });
    }
    tl.set(transcript, { display: "block", autoAlpha: 1, height: "auto" })
      .set(words, { autoAlpha: 0, y: 8, filter: "blur(4px)" })
      .add(() => {
        scramble(status, "Listening", 0.5);
        G.set(recDot, { background: "#ff5a36" });
        pulse = G.to(recDot, { scale: 1.6, opacity: 0.35, duration: 0.6, repeat: -1, yoyo: true });
        // audio level bars jump around while "speaking"
        eqTween = G.to(eqBars, {
          scaleY: () => G.utils.random(0.25, 1),
          duration: 0.14, ease: "none", repeat: -1, repeatRefresh: true,
          stagger: { each: 0.04, repeat: -1, repeatRefresh: true },
        });
      })
      // speaking: waves swell, words come into focus, clock runs
      .to(S, { talk: 1, duration: 0.5 }, "<")
      .to(words, { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 0.4, stagger: 0.11, ease: "power2.out" }, "<0.2")
      .to(clock, { s: 14, duration: words.length * 0.11, ease: "none", onUpdate: () => setTimer(clock.s) }, "<")
      // done speaking: AI writes it up
      .add(() => {
        pulse.kill();
        eqTween.kill();
        G.to(eqBars, { scaleY: 0.2, duration: 0.3 });
        G.to(recDot, { scale: 1, opacity: 1, background: "#1238e6", duration: 0.3 });
        scramble(status, "Writing it up", 0.8);
      })
      .to(S, { talk: 0, duration: 0.8 }, "<")
      // a highlight sweeps across the transcript as it is "read"
      .to(words, { color: "#1238e6", duration: 0.2, stagger: 0.025 }, "<")
      .to(words, { autoAlpha: 0.2, duration: 0.3, stagger: 0.012 }, "<0.3")
      .to(transcript, { height: 0, autoAlpha: 0, duration: 0.5, ease: "power3.inOut" }, "+=0.2")
      .set(transcript, { display: "none" })
      .set(summary, { display: "block" })
      .fromTo(summary, { height: 0, autoAlpha: 0 }, { height: "auto", autoAlpha: 1, duration: 0.6, ease: "power3.out" })
      .from(summary.children, { y: 14, autoAlpha: 0, duration: 0.45, stagger: 0.08, ease: "power2.out" }, "<0.1")
      .add(() => {
        scramble(status, "Done. 1 decision, 2 to-dos", 0.7);
        recLabel.textContent = "Record again";
        recBtn.disabled = false;
        G.set(summary, { height: "auto" });
        // a small pop on the card when the write-up lands
        G.fromTo("#card", { scale: 1 }, { scale: 1.02, duration: 0.18, yoyo: true, repeat: 1, ease: "power2.out" });
        showChips();
        autoNext = G.delayedCall(9, playDemo); // keep the demo looping
      });
  }

  recBtn.addEventListener("click", playDemo);

  // ========== CARD TILT (follows the mouse) ==========
  const stage = $("stage");
  const card = $("card");
  if (animate && canHover) {
    G.set(card, { transformPerspective: 900 });
    const rx = G.quickTo(card, "rotationX", { duration: 0.6, ease: "power3" });
    const ry = G.quickTo(card, "rotationY", { duration: 0.6, ease: "power3" });
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 10);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 8);
    });
    stage.addEventListener("pointerleave", () => { rx(0); ry(0); });
  }

  // ========== MAGNETIC MAIN BUTTON ==========
  const mainBtn = $("mainBtn");
  if (animate && canHover) {
    const xTo = G.quickTo(mainBtn, "x", { duration: 0.4, ease: "power3" });
    const yTo = G.quickTo(mainBtn, "y", { duration: 0.4, ease: "power3" });
    mainBtn.addEventListener("mousemove", (e) => {
      const r = mainBtn.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * 0.3);
      yTo((e.clientY - r.top - r.height / 2) * 0.4);
    });
    mainBtn.addEventListener("mouseleave", () => {
      G.to(mainBtn, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.35)" });
    });
  }

  // ========== PAGE-LOAD SEQUENCE ==========
  fillTranscript();
  if (!animate) {
    showFinal();
  } else {
    G.set(chips, { autoAlpha: 0 });
    G.timeline({ defaults: { ease: "power4.out" } })
      .to(S, { amp: 1, duration: 2.4, ease: "power2.out" }, 0)
      .from(".nav > *", { y: -20, autoAlpha: 0, duration: 0.7, stagger: 0.08 }, 0.1)
      // letters rise out of their line masks, one after another
      .from(chars, { yPercent: 120, rotation: 12, duration: 1, stagger: 0.025 }, 0.2)
      .from(["#sub", "#ctas", "#works"], { y: 24, autoAlpha: 0, duration: 0.8, stagger: 0.1 }, 0.8)
      .from(card, { y: 80, rotation: 4, scale: 0.92, autoAlpha: 0, duration: 1.2, ease: "expo.out" }, 0.9)
      .add(() => {
        // first ripple from behind the card, as if the app "heard" something
        const r = card.getBoundingClientRect();
        S.rx = r.left + r.width / 2;
        S.ry = r.top + r.height / 2;
        G.fromTo(S, { rip: 0 }, { rip: 1, duration: 2.6, ease: "power1.out" });
      }, 1.3)
      .add(playDemo, 1.7);
  }
}
