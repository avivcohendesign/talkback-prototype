// Prototype only: the motion layer that makes the demo feel like an app.
// Added to the page by prototype/vite.config.ts; the app's own code is not
// changed. It never calls the app's logic: it watches the page and animates
// what the app draws (screen changes, titles, votes, the composer).
(function () {
  // Frames of the screen tree (?as=...) stay still, for clean captures.
  if (new URLSearchParams(location.search).has("as")) return;
  var root = document.documentElement;
  root.classList.add("tb-motion");
  var REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EASE = "cubic-bezier(0.7, 0, 0.2, 1)";
  var BAR = 52; // the compact title bar, px

  function main() {
    return document.querySelector("#content main");
  }
  function rgb(c) {
    var m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    var p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  // A brand colour (blue, red, green, pink, navy), not cream, white or paper.
  function colored(c) {
    var x = rgb(c);
    if (!x || x.a < 0.95) return false;
    var max = Math.max(x.r, x.g, x.b),
      min = Math.min(x.r, x.g, x.b);
    var sat = max ? (max - min) / max : 0;
    var lum = (0.3 * x.r + 0.59 * x.g + 0.11 * x.b) / 255;
    return sat > 0.3 || lum < 0.45;
  }
  // The coloured banner at the top of the current screen.
  function banner() {
    var m = main();
    if (!m) return null;
    var vw = innerWidth,
      queue = [[m, 0]];
    while (queue.length) {
      var item = queue.shift(),
        el = item[0];
      var r = el.getBoundingClientRect();
      if (
        r.width > vw * 0.8 &&
        r.height > 56 &&
        r.top < 420 &&
        colored(getComputedStyle(el).backgroundColor)
      )
        return el;
      if (item[1] < 4)
        for (var i = 0; i < el.children.length && i < 12; i++)
          queue.push([el.children[i], item[1] + 1]);
    }
    return null;
  }

  // ---- 1. The loading poster folds into the new screen's banner ----------
  var seen = new WeakSet();
  function takeOver() {
    var lifts = document.getAnimations().filter(function (a) {
      return (
        a.animationName &&
        a.animationName.indexOf("posterLift") >= 0 &&
        !seen.has(a)
      );
    });
    if (!lifts.length) return;
    lifts.forEach(function (a) {
      seen.add(a);
    });
    if (REDUCE) return;
    // The poster's own motion plays first. A layer that mounts later (with a
    // lazily loaded screen) joins on the same clock.
    var hold = 1350;
    var age = Math.max.apply(
      null,
      lifts.map(function (a) {
        return Number(a.currentTime) || 0;
      }),
    );
    setTimeout(function () {
      var b = banner();
      var r = b && b.getBoundingClientRect();
      if (!r || r.bottom < 20) return; // no banner on this screen: lift as before
      var color = getComputedStyle(b).backgroundColor;
      var vw = innerWidth;
      lifts.forEach(function (a) {
        var eff = a.effect;
        if (!eff || !eff.target) return;
        var el = eff.target,
          pseudo = eff.pseudoElement || null;
        var cs = getComputedStyle(el, pseudo);
        var vh = parseFloat(cs.blockSize || cs.height) || innerHeight;
        var from = cs.backgroundColor;
        var opaque = rgb(from) && rgb(from).a > 0.5;
        var to =
          "inset(" +
          Math.max(0, r.top) +
          "px " +
          Math.max(0, vw - r.right) +
          "px " +
          Math.max(0, vh - r.bottom) +
          "px " +
          Math.max(0, r.left) +
          "px)";
        var frames = [
          { clipPath: "inset(0px 0px 0px 0px)", opacity: 1, offset: 0 },
          { clipPath: to, opacity: 1, offset: 0.8 },
          { clipPath: to, opacity: 0, offset: 1 },
        ];
        if (opaque) {
          frames[0].backgroundColor = from;
          frames[1].backgroundColor = color;
          frames[2].backgroundColor = color;
        }
        a.pause();
        var opts = { duration: 760, easing: EASE, fill: "forwards" };
        if (pseudo) opts.pseudoElement = pseudo;
        var mine = el.animate(frames, opts);
        // The poster's words and bubbles leave before it folds.
        if (!pseudo)
          Array.prototype.forEach.call(el.children, function (c) {
            c.animate([{ opacity: 1 }, { opacity: 0 }], {
              duration: 260,
              easing: "ease-in",
              fill: "forwards",
            });
          });
        mine.onfinish = function () {
          try {
            a.finish();
          } catch (e) {}
          mine.cancel();
        };
      });
      // The banner's own title arrives as the poster lands on it.
      var h = b.querySelector("h1, h2");
      if (h)
        h.animate(
          [
            { opacity: 0, transform: "translateY(0.6rem)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 420, delay: 520, easing: "ease-out", fill: "backwards" },
        );
    }, Math.max(0, hold - age));
  }

  // ---- 2. The big title shrinks into a compact bar as you scroll ---------
  var bar = document.createElement("div");
  bar.className = "tb-compact";
  bar.setAttribute("aria-hidden", "true");
  bar.appendChild(document.createElement("span"));
  bar.addEventListener("click", function () {
    scrollTo({ top: 0, behavior: REDUCE ? "auto" : "smooth" });
  });
  var current = { main: null, banner: null, title: null };
  function refresh() {
    var m = main();
    if (m === current.main && current.banner && current.banner.isConnected)
      return;
    if (current.title) current.title.style.transform = "";
    current.main = m;
    current.banner = banner();
    current.title = current.banner && current.banner.querySelector("h1");
    if (current.banner) {
      bar.style.background = getComputedStyle(current.banner).backgroundColor;
      bar.firstChild.textContent = (current.title || current.banner).textContent
        .replace(/\s+/g, " ")
        .trim();
    }
  }
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      refresh();
      var b = current.banner;
      if (!b || !b.isConnected) {
        bar.removeAttribute("data-shown");
        return;
      }
      var r = b.getBoundingClientRect();
      var t = current.title;
      if (t && !REDUCE) {
        var travel = Math.max(1, r.height - BAR);
        var p = Math.min(1, Math.max(0, -r.top / travel));
        t.style.transformOrigin = "50% 100%";
        t.style.transform = "scale(" + (1 - 0.32 * p) + ")";
        t.style.opacity = String(1 - 0.85 * p);
      }
      if (r.bottom < BAR + 4 && scrollY > 10) bar.setAttribute("data-shown", "");
      else bar.removeAttribute("data-shown");
    });
  }
  addEventListener("scroll", onScroll, { passive: true });

  // ---- 3. Voting: a bubble pops up and the count rolls -------------------
  var VOTE_COLOR = {
    "תומך/ת": "var(--brand-pink, #ee7bcb)",
    "מתנגד/ת": "var(--brand-coral, #fd5c57)",
    "לא בטוח/ה": "var(--brand-yellow, #fcd37b)",
  };
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("button[aria-pressed]");
    if (!btn || REDUCE || btn.getAttribute("aria-pressed") === "true") return;
    if (!btn.closest('[role="group"]')) return;
    var r = btn.getBoundingClientRect();
    var x = e.clientX || r.left + r.width / 2,
      y = e.clientY || r.top + r.height / 2;
    var label = btn.textContent.trim();
    var color = VOTE_COLOR[label] || VOTE_COLOR["תומך/ת"];
    var pop = document.createElement("div");
    pop.className = "tb-pop";
    pop.textContent = "+1";
    pop.style.left = x + "px";
    pop.style.top = y + "px";
    pop.style.background = color;
    document.body.appendChild(pop);
    pop
      .animate(
        [
          { transform: "translateY(0) scale(0.2)", opacity: 0 },
          { transform: "translateY(-1.6rem) scale(1.15)", opacity: 1, offset: 0.25 },
          { transform: "translateY(-3.4rem) scale(1)", opacity: 1, offset: 0.6 },
          { transform: "translateY(-5.2rem) scale(0.6)", opacity: 0 },
        ],
        { duration: 1000, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
      )
      .finished.then(function () {
        pop.remove();
      });
    for (var i = 0; i < 6; i++) {
      var d = document.createElement("div");
      d.className = "tb-dot";
      d.style.left = x + "px";
      d.style.top = y + "px";
      d.style.background = color;
      document.body.appendChild(d);
      var ang = (Math.PI * 2 * i) / 6 + 0.3,
        dist = 26 + (i % 2) * 10;
      d.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            transform:
              "translate(" +
              Math.cos(ang) * dist +
              "px," +
              Math.sin(ang) * dist +
              "px) scale(0.3)",
            opacity: 0,
          },
        ],
        { duration: 560, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
      ).finished.then(
        function (n) {
          n.remove();
        }.bind(null, d),
      );
    }
    btn.animate(
      [{ transform: "scale(1)" }, { transform: "scale(0.92)" }, { transform: "scale(1)" }],
      { duration: 260, easing: "ease-out" },
    );
  });
  var lastText = new WeakMap();
  function number(s) {
    var m = String(s).replace(/[,\s]/g, "").match(/\d+/);
    return m ? Number(m[0]) : null;
  }
  function roll(span, before) {
    var now = span.textContent;
    if (REDUCE || before == null || before === now) return;
    var up = (number(now) || 0) >= (number(before) || 0);
    var r = span.getBoundingClientRect();
    var ghost = document.createElement("span");
    ghost.className = "tb-ghost";
    ghost.textContent = before;
    var cs = getComputedStyle(span);
    ghost.style.font = cs.font;
    ghost.style.color = cs.color;
    ghost.style.left = r.left + "px";
    ghost.style.top = r.top + "px";
    ghost.style.direction = cs.direction;
    document.body.appendChild(ghost);
    var dy = up ? -1 : 1;
    ghost
      .animate(
        [
          { transform: "translateY(0)", opacity: 1 },
          { transform: "translateY(" + dy * 110 + "%)", opacity: 0 },
        ],
        { duration: 380, easing: "cubic-bezier(0.5, 0, 0.3, 1)" },
      )
      .finished.then(function () {
        ghost.remove();
      });
    span.animate(
      [
        { transform: "translateY(" + -dy * 110 + "%)", opacity: 0 },
        { transform: "translateY(" + -dy * 110 + "%)", opacity: 0, offset: 0.25 },
        { transform: "translateY(0)", opacity: 1 },
      ],
      { duration: 480, easing: "cubic-bezier(0.3, 1.4, 0.5, 1)" },
    );
  }
  function watchCounts() {
    document.querySelectorAll('[class*="_counts_"] span').forEach(function (s) {
      if (!lastText.has(s)) lastText.set(s, s.textContent);
    });
  }

  // ---- 4. Writing a point: the composer opens as a bottom sheet ----------
  var backdrop = null; // the open sheet, if any
  var freed = [];
  // A tap outside the open sheet closes it.
  document.addEventListener(
    "click",
    function (e) {
      if (!backdrop || backdrop.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      closeSheet(backdrop);
    },
    true,
  );
  function composer() {
    return document.querySelector('[class*="_composer_"]');
  }
  function setupComposer() {
    var c = composer();
    if (c && !c.hasAttribute("data-tb-sheet")) {
      c.setAttribute("data-tb-sheet", "closed");
      c.setAttribute("role", "button");
      c.setAttribute("aria-label", "לכתוב נקודה");
      c.tabIndex = 0;
      c.addEventListener("click", function () {
        if (c.getAttribute("data-tb-sheet") === "closed") openSheet(c);
      });
      c.addEventListener("keydown", function (e) {
        if (
          c.getAttribute("data-tb-sheet") === "closed" &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          openSheet(c);
        }
      });
      dragToClose(c);
    }
    if (!c && backdrop) closeSheet(null);
  }
  function openSheet(c) {
    root.style.setProperty("--tb-sheet-gap", c.offsetHeight + "px");
    c.setAttribute("data-tb-sheet", "open");
    c.removeAttribute("role");
    c.removeAttribute("aria-label");
    c.removeAttribute("tabindex");
    // Containers around the composer would hold a fixed sheet inside them.
    freed = [];
    for (var e = c.parentElement; e && e !== document.body; e = e.parentElement)
      if (getComputedStyle(e).containerType !== "normal") {
        freed.push(e);
        e.style.containerType = "normal";
      }
    backdrop = c;
    root.classList.add("tb-sheet-open");
    if (!REDUCE)
      c.animate([{ transform: "translateY(100%)" }, { transform: "none" }], {
        duration: 420,
        easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
      });
    var ta = c.querySelector("textarea");
    if (ta) setTimeout(function () { ta.focus({ preventScroll: true }); }, REDUCE ? 0 : 380);
  }
  function closeSheet(c, fromY) {
    backdrop = null;
    root.classList.remove("tb-sheet-open");
    var release = function () {
      freed.forEach(function (e) {
        e.style.containerType = "";
      });
      freed = [];
    };
    if (!c || !c.isConnected) return release();
    var done = function () {
      release();
      c.style.transform = "";
      c.setAttribute("data-tb-sheet", "closed");
      c.setAttribute("role", "button");
      c.setAttribute("aria-label", "לכתוב נקודה");
      c.tabIndex = 0;
    };
    if (REDUCE) return done();
    c.animate(
      [{ transform: "translateY(" + (fromY || 0) + "px)" }, { transform: "translateY(100%)" }],
      { duration: 300, easing: "cubic-bezier(0.5, 0, 0.7, 0.4)", fill: "forwards" },
    ).finished.then(function (a) {
      done();
      a.cancel();
    });
  }
  function dragToClose(c) {
    var y0 = null,
      dy = 0,
      t0 = 0;
    c.addEventListener(
      "touchstart",
      function (e) {
        if (c.getAttribute("data-tb-sheet") !== "open") return;
        var y = e.touches[0].clientY;
        var nearTop = y - c.getBoundingClientRect().top < 64;
        if (c.scrollTop > 0 && !nearTop) return;
        if (e.target.closest("textarea, button") && !nearTop) return;
        y0 = y;
        dy = 0;
        t0 = performance.now();
      },
      { passive: true },
    );
    c.addEventListener(
      "touchmove",
      function (e) {
        if (y0 == null) return;
        dy = e.touches[0].clientY - y0;
        if (dy > 0) {
          e.preventDefault();
          c.style.transform = "translateY(" + dy + "px)";

        }
      },
      { passive: false },
    );
    c.addEventListener("touchend", function () {
      if (y0 == null) return;
      y0 = null;
      var fast = dy / Math.max(1, performance.now() - t0) > 0.6;
      if (dy > 110 || (fast && dy > 30)) {
        c.style.transform = "";
        closeSheet(c, dy);
      } else if (dy > 0) {
        c.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], {
          duration: 260,
          easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
        });
        c.style.transform = "";
      }
    });
  }
  // A posted point closes the sheet.
  function watchPosted(node) {
    var t = (node.textContent || "").trim();
    if (t === "ההצעה פורסמה." && backdrop) closeSheet(composer());
  }

  // ---- 5. Touch: swipe between days, pull to refresh ---------------------
  var ptr = document.createElement("div");
  ptr.className = "tb-ptr";
  ptr.setAttribute("aria-hidden", "true");
  var BUBBLE = "M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z";
  var COLORS = ["#3766e6", "#ee7bcb", "#fd5c57", "#fcd37b", "#007c40", "#3766e6", "#fcd37b", "#ee7bcb"];
  var svg = '<svg viewBox="0 0 95 56">';
  for (var i = 0; i < 8; i++)
    svg +=
      '<g transform="translate(' + (i % 4) * 25 + " " + Math.floor(i / 4) * 31 + ')"><path fill="' +
      COLORS[i] +
      '" d="' +
      BUBBLE +
      '" style="animation-delay:' +
      (i * 0.07).toFixed(2) +
      's"/></g>';
  ptr.innerHTML = svg + "</svg>";
  var paths = ptr.querySelectorAll("path");

  var touch = null;
  var refreshing = false;
  function days() {
    var m = main();
    var list = m && m.querySelector('[class*="_days_"]');
    return list ? Array.prototype.slice.call(list.children) : [];
  }
  function onStart(e) {
    if (e.touches.length !== 1 || backdrop || refreshing) return;
    if (e.target.closest && e.target.closest('[class*="_poster_"], input, textarea, select, [data-tb-sheet="open"], [role="dialog"]'))
      return;
    touch = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      axis: null,
      top: scrollY <= 0,
      dx: 0,
      dy: 0,
    };
  }
  function onMove(e) {
    if (!touch) return;
    touch.dx = e.touches[0].clientX - touch.x;
    touch.dy = e.touches[0].clientY - touch.y;
    if (!touch.axis) {
      if (Math.abs(touch.dx) < 10 && Math.abs(touch.dy) < 10) return;
      touch.axis = Math.abs(touch.dx) > Math.abs(touch.dy) * 1.3 ? "x" : "y";
      if (touch.axis === "x" && (!days().length || e.target.closest('[class*="_story_"]'))) {
        touch = null;
        return;
      }
      if (touch.axis === "y" && !(touch.top && touch.dy > 0)) {
        touch = null;
        return;
      }
    }
    e.preventDefault();
    if (touch.axis === "y") pull(touch.dy);
    else drag(touch.dx);
  }
  function onEnd() {
    if (!touch) return;
    var t = touch;
    touch = null;
    if (t.axis === "y") release(t.dy);
    else if (t.axis === "x") swipe(t.dx);
  }
  document.addEventListener("touchstart", onStart, { passive: true });
  document.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd, { passive: true });
  document.addEventListener("touchcancel", onEnd, { passive: true });

  function moving() {
    var c = document.getElementById("content");
    var h = c && c.parentElement && c.parentElement.querySelector(":scope > header");
    return [h, c].filter(Boolean);
  }
  function pull(dy) {
    var h = Math.min(120, dy * 0.5);
    ptr.style.blockSize = h + "px";
    moving().forEach(function (c) {
      c.style.transform = "translateY(" + h + "px)";
    });
    var on = Math.round((h / 80) * paths.length);
    paths.forEach(function (p, i) {
      if (i < on) p.setAttribute("data-on", "");
      else p.removeAttribute("data-on");
    });
  }
  function settle(h) {
    var ease = "cubic-bezier(0.2, 0.9, 0.3, 1)";
    moving().forEach(function (c) {
      c.animate([{ transform: c.style.transform || "none" }, { transform: "translateY(" + h + "px)" }], {
        duration: 300,
        easing: ease,
      });
      c.style.transform = h ? "translateY(" + h + "px)" : "";
    });
    ptr.animate([{ blockSize: ptr.style.blockSize || "0px" }, { blockSize: h + "px" }], {
      duration: 300,
      easing: ease,
    });
    ptr.style.blockSize = h + "px";
  }
  function release(dy) {
    if (dy * 0.5 < 80) {
      settle(0);
      paths.forEach(function (p) { p.removeAttribute("data-on"); });
      return;
    }
    refreshing = true;
    settle(80);
    paths.forEach(function (p) { p.setAttribute("data-on", ""); });
    ptr.setAttribute("data-loading", "");
    // Ask the app to fetch again, the way it does when the tab comes back.
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      dispatchEvent(new Event("focus"));
    } catch (e) {}
    setTimeout(function () {
      ptr.removeAttribute("data-loading");
      paths.forEach(function (p) { p.removeAttribute("data-on"); });
      settle(0);
      refreshing = false;
      var m = main();
      if (m && !REDUCE)
        m.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
    }, 1300);
  }

  function drag(dx) {
    var list = days()[0] && days()[0].parentElement;
    if (list) list.style.transform = "translateX(" + dx * 0.35 + "px)";
  }
  function swipe(dx) {
    var all = days();
    var list = all[0] && all[0].parentElement;
    if (!list) return;
    var back = list.style.transform;
    list.style.transform = "";
    if (Math.abs(dx) < 60) {
      if (back)
        list.animate([{ transform: back }, { transform: "none" }], {
          duration: 260,
          easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
        });
      return;
    }
    // Hebrew reads right to left: the next day lies to the left, so a
    // swipe to the right brings it in.
    var dir = dx > 0 ? 1 : -1;
    var offset = BAR + 12;
    var idx = 0;
    all.forEach(function (s, i) {
      if (s.getBoundingClientRect().top - offset <= 4) idx = i;
    });
    var next = Math.max(0, Math.min(all.length - 1, idx + dir));
    if (next === idx) {
      list.animate(
        [{ transform: back || "none" }, { transform: "translateX(" + dir * 14 + "px)" }, { transform: "none" }],
        { duration: 320, easing: "ease-out" },
      );
      return;
    }
    var target = all[next];
    var top = scrollY + target.getBoundingClientRect().top - offset;
    if (!REDUCE) {
      list.animate(
        [
          { transform: back || "none", opacity: 1 },
          { transform: "translateX(" + dir * 40 + "%)", opacity: 0, offset: 0.4 },
          { transform: "translateX(" + -dir * 30 + "%)", opacity: 0, offset: 0.41 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 560, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)" },
      );
      setTimeout(function () {
        scrollTo({ top: Math.max(0, top), behavior: "auto" });
      }, 225);
    } else scrollTo({ top: Math.max(0, top) });
    var label = target.querySelector("time");
    if (label && !REDUCE)
      label.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.12)", offset: 0.5 },
          { transform: "scale(1)" },
        ],
        { duration: 500, delay: 380, easing: "ease-out" },
      );
  }

  // ---- Watching the page --------------------------------------------------
  var queued = false;
  function sweep() {
    queued = false;
    takeOver();
    setupComposer();
    watchCounts();
    onScroll();
  }
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === "characterData") {
        var span = m.target.parentElement;
        if (span && lastText.has(span)) {
          var before = lastText.get(span);
          lastText.set(span, span.textContent);
          roll(span, before);
        }
        if (span && span.getAttribute("role") === "status") watchPosted(span);
      } else {
        var t = m.target;
        if (t.nodeType === 1 && lastText.has(t)) {
          var b = lastText.get(t);
          lastText.set(t, t.textContent);
          roll(t, b);
        }
        if (t.nodeType === 1 && t.getAttribute("role") === "status") watchPosted(t);
      }
    }
    if (!queued) {
      queued = true;
      requestAnimationFrame(sweep);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  function mount() {
    document.body.appendChild(bar);
    document.body.appendChild(ptr);
    sweep();
  }
  if (document.body) mount();
  else addEventListener("DOMContentLoaded", mount);
})();
