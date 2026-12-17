/* ==========================================================================
   CCleaner — логика презентации
   • масштабирование холста 1920×1080 под экран
   • навигация: → ← ↑ ↓ PageUp/PageDown, Пробел (Shift+Пробел назад), Home/End
   • полноэкранный режим (кнопка или F), свайпы на сенсорных экранах
   • фоновые частицы (приостанавливаются, когда вкладка скрыта)
   • клавиши не перелистывают слайды, пока редактируется поле докладчика
   ========================================================================== */
(function () {
  "use strict";

  const deck = document.getElementById("deck");
  const slides = Array.from(deck.querySelectorAll(".slide"));
  const total = slides.length;
  const progress = document.getElementById("progress");
  const counter = document.getElementById("counter");
  const hud = document.getElementById("hud");
  const hint = document.getElementById("hint");
  const btnPrev = document.getElementById("prev");
  const btnNext = document.getElementById("next");
  const btnFs = document.getElementById("fs");

  let current = 0;
  let hudTimer = null;

  /* ---------- Масштаб ---------- */
  function fitScale() {
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    deck.style.setProperty("--s", s.toFixed(4));
  }

  /* ---------- Навигация ---------- */
  function clamp(n) { return Math.max(0, Math.min(total - 1, n)); }

  function go(index, { updateHash = true } = {}) {
    const next = clamp(index);
    slides.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === next);
      slide.classList.toggle("is-past", i < next);
      slide.setAttribute("aria-hidden", i === next ? "false" : "true");
    });
    current = next;
    updateUI();
    if (updateHash) history.replaceState(null, "", "#" + (current + 1));
  }

  function updateUI() {
    progress.style.width = ((current + 1) / total * 100) + "%";
    counter.textContent = String(current + 1).padStart(2, "0") + " / " + String(total).padStart(2, "0");
    btnPrev.style.opacity = current === 0 ? ".4" : "1";
    btnNext.style.opacity = current === total - 1 ? ".4" : "1";
  }

  const next = () => go(current + 1);
  const prev = () => go(current - 1);

  /* ---------- Панель управления ---------- */
  function showHud() {
    hud.classList.add("is-visible");
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => hud.classList.remove("is-visible"), 2400);
  }
  window.addEventListener("mousemove", showHud, { passive: true });
  window.addEventListener("touchstart", showHud, { passive: true });

  /* ---------- Клавиатура ---------- */
  window.addEventListener("keydown", (e) => {
    // Не перелистывать, пока пользователь печатает (поле докладчика)
    if (e.target && e.target.isContentEditable) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
      case "PageDown":
        e.preventDefault(); next(); break;
      case "ArrowLeft":
      case "ArrowUp":
      case "PageUp":
        e.preventDefault(); prev(); break;
      case " ":
        e.preventDefault();
        e.shiftKey ? prev() : next();
        break;
      case "Home": e.preventDefault(); go(0); break;
      case "End":  e.preventDefault(); go(total - 1); break;
      case "f":
      case "F":
        toggleFullscreen(); break;
      default: break;
    }
  });

  btnPrev.addEventListener("click", prev);
  btnNext.addEventListener("click", next);
  btnFs.addEventListener("click", toggleFullscreen);

  /* ---------- Полноэкранный режим ---------- */
  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) req.call(el).catch(() => {});
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document).catch(() => {});
    }
  }
  document.addEventListener("fullscreenchange", () => {
    btnFs.textContent = document.fullscreenElement ? "Выйти из полного экрана (F)" : "Во весь экран (F)";
  });

  /* ---------- Свайпы ---------- */
  let touchX = null, touchY = null;
  window.addEventListener("touchstart", (e) => {
    touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
  }, { passive: true });
  window.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) (dx < 0 ? next() : prev());
    touchX = touchY = null;
  }, { passive: true });

  /* ---------- Адрес #N ---------- */
  function fromHash() {
    const n = parseInt(window.location.hash.slice(1), 10);
    return Number.isFinite(n) ? n - 1 : 0;
  }
  window.addEventListener("hashchange", () => go(fromHash(), { updateHash: false }));

  /* ---------- Фон: частицы и связи ---------- */
  const canvas = document.getElementById("bg");
  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, dpr = 1;
  const particles = [];
  const COUNT = window.innerWidth < 900 ? 24 : 48;

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initParticles() {
    particles.length = 0;
    for (let i = 0; i < COUNT; i++) {
      particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.16,
        vy: (Math.random() - 0.5) * 0.16,
        r: Math.random() * 1.5 + 0.5,
        lime: Math.random() < 0.22,
      });
    }
  }

  function drawFrame() {
    ctx.clearRect(0, 0, W, H);
    const maxDist = 160;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy;
      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.lime ? "rgba(182, 255, 59, 0.5)" : "rgba(34, 229, 255, 0.5)";
      ctx.fill();

      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dx = p.x - q.x, dy = p.y - q.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < maxDist) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = "rgba(34, 229, 255, " + (0.16 * (1 - d / maxDist)).toFixed(3) + ")";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
  }

  let rafId = null;
  function loop() { drawFrame(); rafId = requestAnimationFrame(loop); }
  function startBg() { if (!rafId && !reduceMotion) loop(); }
  function stopBg()  { if (rafId) { cancelAnimationFrame(rafId); rafId = null; } }

  document.addEventListener("visibilitychange", () => {
    document.hidden ? stopBg() : startBg();
  });

  window.addEventListener("resize", () => {
    fitScale();
    resizeCanvas();
    initParticles();
  });

  /* ---------- Старт ---------- */
  fitScale();
  resizeCanvas();
  initParticles();
  go(fromHash(), { updateHash: false });
  startBg();
  if (reduceMotion) drawFrame();

  setTimeout(() => hint.classList.add("is-visible"), 600);
  setTimeout(() => hint.classList.remove("is-visible"), 5200);
  showHud();
})();
