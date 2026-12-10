/* DeepPower Technology - shared behavior: footer year, flow field, page transitions. */
(function () {
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  var yr = document.getElementById("yr");
  if (yr) yr.textContent = new Date().getFullYear();

  /* Page transitions: fade the current page out, then navigate.
     The next page animates itself in with CSS (.rise). */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
    if (a.pathname === location.pathname) {
      if (!a.hash) e.preventDefault();
      return;
    }
    if (reduce) return;
    e.preventDefault();
    root.classList.add("leaving");
    setTimeout(function () { location.href = a.href; }, 300);
  });
  /* Back/forward cache restores the faded-out page; undo it. */
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) root.classList.remove("leaving");
  });

  /* Demo viewer ([data-demo]): one frame, one tab per demo. */
  Array.prototype.forEach.call(document.querySelectorAll("[data-demo]"), function (el) {
    var tabs = el.querySelectorAll(".demo-tabs button"), panes = el.querySelectorAll(".pane");
    Array.prototype.forEach.call(tabs, function (t, k) {
      t.addEventListener("click", function () {
        for (var n = 0; n < tabs.length; n++) {
          tabs[n].classList.toggle("on", n === k);
          panes[n].classList.toggle("on", n === k);
        }
      });
    });
  });

  /* Flow field: thin streamlines through a slowly shifting vector field.
     Its clock is carried across pages so the motion continues between them. */
  var c = document.querySelector("canvas.field");
  if (!c || !c.getContext) return;
  var ctx = c.getContext("2d");
  var w = 0, h = 0, seeds = [], t = 0, visible = true, raf = 0;
  try { t = parseFloat(sessionStorage.getItem("dp-t")) || 0; } catch (err) {}
  window.addEventListener("pagehide", function () {
    try { sessionStorage.setItem("dp-t", String(t)); } catch (err) {}
  });

  function rng(seed) {
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = c.clientWidth; h = c.clientHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var r = rng(11), n = Math.round(Math.min(180, Math.max(60, (w * h) / 5200)));
    seeds = [];
    for (var i = 0; i < n; i++) {
      seeds.push({ x: r() * w * 1.1 - w * 0.25, y: r() * h * 1.2 - h * 0.1, a: 0.05 + r() * 0.2 });
    }
    draw();
  }

  function angle(x, y) {
    var k = 0.0024;
    return 0.55 * (Math.sin(x * k + t * 0.7) * 1.1 +
                   Math.cos(y * k * 1.6 - t * 0.45) * 0.9 +
                   Math.sin((x + y) * k * 0.55 + t * 0.3) * 0.6) - 0.12;
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    var steps = 110, len = Math.max(5, w / 220);
    for (var i = 0; i < seeds.length; i++) {
      var s = seeds[i], x = s.x, y = s.y;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (var j = 0; j < steps; j++) {
        var a = angle(x, y);
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(233,234,236," + s.a.toFixed(3) + ")";
      ctx.stroke();
    }
  }

  function loop() {
    t += 0.0035;
    draw();
    raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
  }

  function start() { if (!reduce && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop); }

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", start);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; start(); }).observe(c);
  }
  resize();
  start();
})();

/* Percolation lattice: bond percolation on a 9x9 grid. As p rises past the
   critical point, the two spanning diagonals lock into the centre, as in the mark.
   data-mode="intro": p rises once on load (click to re-run).
   data-mode="scroll": p follows the reader through the enclosing [data-scroll] section.
   The cursor raises p locally. */
(function () {
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var N = 9, MID = 4, PC = 0.5927, PMAX = 0.64, FG = "233,234,236";
  function onDiag(r, k) { return r === k || r + k === N - 1; }

  function lattice(c) {
    var ctx = c.getContext("2d"), box = c.parentNode;
    var lp = box.querySelector(".lp"), ls = box.querySelector(".ls");
    var scroll = c.getAttribute("data-mode") === "scroll", sec = scroll ? c.closest("[data-scroll]") : null;
    var steps = sec ? sec.querySelectorAll("[data-p]") : [];
    var edges = [], t0 = 0, size = 0, mouse = { x: -1e4, y: -1e4 }, pShown = 0.25;

    function build() {
      edges = [];
      var nb = [[0, 1], [1, 0], [1, 1], [1, -1]];
      for (var r = 0; r < N; r++) for (var k = 0; k < N; k++) for (var i = 0; i < 4; i++) {
        var r2 = r + nb[i][0], k2 = k + nb[i][1];
        if (r2 >= N || k2 < 0 || k2 >= N) continue;
        var crit = (r === k && r2 === k2) || (r + k === N - 1 && r2 + k2 === N - 1);
        edges.push({ a: r, b: k, c: r2, d: k2, th: crit ? 0.42 + Math.random() * 0.16 : Math.random(), crit: crit });
      }
      t0 = performance.now();
    }
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = c.clientWidth;
      c.width = c.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function target(now) {
      if (!scroll) {
        var prog = reduce ? 1 : Math.min(1, (now - t0) / 4200);
        return PMAX * (1 - Math.pow(1 - prog, 3));
      }
      /* scroll: the step nearest the viewport centre sets p */
      var mid = window.innerHeight * 0.5, best = null, bd = 1e9;
      for (var i = 0; i < steps.length; i++) {
        var b = steps[i].getBoundingClientRect(), d = Math.abs((b.top + b.bottom) / 2 - mid);
        if (d < bd) { bd = d; best = steps[i]; }
      }
      for (var j = 0; j < steps.length; j++) steps[j].classList.toggle("on", steps[j] === best);
      return best ? parseFloat(best.getAttribute("data-p")) : 0.25;
    }
    function frame(now) {
      var p = target(now);
      if (scroll) { pShown += (p - pShown) * (reduce ? 1 : 0.06); p = pShown; }
      var q = Math.min(1, Math.max(0, (p - (PC - 0.07)) / (PMAX - PC + 0.07))), L = q * q * (3 - 2 * q);
      var pad = size * 0.08, st = (size - 2 * pad) / (N - 1), u = size / 500;
      ctx.clearRect(0, 0, size, size);
      for (var i = 0; i < edges.length; i++) {
        var e = edges[i], x1 = pad + e.b * st, y1 = pad + e.a * st, x2 = pad + e.d * st, y2 = pad + e.c * st;
        var dm = Math.hypot((x1 + x2) / 2 - mouse.x, (y1 + y2) / 2 - mouse.y), boost = dm < 90 * u ? (1 - dm / (90 * u)) * 0.25 : 0;
        if (p + boost < e.th) continue;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        if (e.crit) { ctx.strokeStyle = "rgba(" + FG + "," + (0.22 + 0.78 * L).toFixed(3) + ")"; ctx.lineWidth = 1 + 0.6 * u * L; }
        else { ctx.strokeStyle = "rgba(" + FG + "," + (0.22 - 0.14 * L).toFixed(3) + ")"; ctx.lineWidth = 1; }
        ctx.stroke();
      }
      for (var r = 0; r < N; r++) for (var k = 0; k < N; k++) {
        var x = pad + k * st, y = pad + r * st, s;
        if (r === MID && k === MID) { s = (12 + Math.min(1, p / PC) * 8 + 6 * L) * u; ctx.fillStyle = "rgb(" + FG + ")"; }
        else if (onDiag(r, k)) { s = (4.5 + 1.5 * L) * u; ctx.fillStyle = "rgba(" + FG + "," + (0.42 + 0.58 * L).toFixed(3) + ")"; }
        else { s = 4.5 * u; ctx.fillStyle = "rgba(" + FG + ",0.42)"; }
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
      if (lp) lp.textContent = "p = " + p.toFixed(3);
      if (ls) ls.textContent = L >= 0.99 ? "spanning, core locked" : L > 0 ? "critical" : "subcritical";
      requestAnimationFrame(frame);
    }
    c.addEventListener("mousemove", function (ev) { var b = c.getBoundingClientRect(); mouse.x = ev.clientX - b.left; mouse.y = ev.clientY - b.top; });
    c.addEventListener("mouseleave", function () { mouse.x = mouse.y = -1e4; });
    if (!scroll) c.addEventListener("click", build);
    window.addEventListener("resize", resize);
    resize(); build(); requestAnimationFrame(frame);
  }
  Array.prototype.forEach.call(document.querySelectorAll("canvas.lattice"), function (c) { if (c.getContext) lattice(c); });
})();
