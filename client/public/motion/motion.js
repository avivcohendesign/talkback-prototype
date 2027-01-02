// Design: the motion layer that makes Talkback feel like an app (screen
// transitions, the compact title bar, swipe back, pull to refresh, the writing
// sheet, toasts, the splash). Loaded by client/index.html as a plain script,
// apart from the React app: it never calls the app's logic, only watches the
// page and animates what the app draws. To turn it all off, remove its two
// lines from client/index.html. Tried in the design prototype first.
/* global document, window, location, history, navigator, performance,
   sessionStorage, requestAnimationFrame, setTimeout, matchMedia, scrollTo,
   scrollY, innerWidth, innerHeight, getComputedStyle, addEventListener,
   dispatchEvent, Event, MutationObserver, IntersectionObserver */
(function () {
  var root = document.documentElement;
  root.classList.add("tb-motion");
  var REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EASE = "cubic-bezier(0.7, 0, 0.2, 1)";
  var BAR = 52; // the compact title bar, px

  function header() {
    return document.querySelector('header[data-print="hide"]');
  }
  function headerBottom() {
    var h = header();
    return h ? Math.max(0, h.getBoundingClientRect().bottom) : 0;
  }
  // A screen change that already has its own motion (a card that grows, a
  // swipe back, the splash) skips the big loading poster.
  var skipUntil = 0;
  function skipPoster(ms) {
    skipUntil = performance.now() + ms;
    root.classList.add("tb-skip-poster");
    setTimeout(function () {
      if (performance.now() >= skipUntil)
        root.classList.remove("tb-skip-poster");
    }, ms + 20);
  }
  function main() {
    return document.querySelector("#content main");
  }
  function rgb(c) {
    var m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    var p = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(Number);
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
    if (performance.now() < skipUntil) {
      lifts.forEach(function (a) {
        try {
          a.finish();
        } catch {
          // not available here: carry on without it
        }
      });
      return;
    }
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
    setTimeout(
      function () {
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
            } catch {
              // not available here: carry on without it
            }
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
            {
              duration: 420,
              delay: 520,
              easing: "ease-out",
              fill: "backwards",
            },
          );
      },
      Math.max(0, hold - age),
    );
  }

  // ---- 2. The big title shrinks into a compact bar as you scroll ---------
  // The bar slides down from under the header, inside a window of its own
  // height, so it never covers the header.
  var barWrap = document.createElement("div");
  barWrap.className = "tb-compact-wrap";
  var bar = document.createElement("div");
  bar.className = "tb-compact";
  barWrap.appendChild(bar);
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
    var color = current.banner
      ? getComputedStyle(current.banner).backgroundColor
      : "rgb(243, 240, 233)";
    statusBar(color);
    remember(color);
    if (current.banner) {
      bar.style.background = color;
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
      var hb = headerBottom();
      barWrap.style.top = hb + "px";
      var t = current.title;
      if (t && !REDUCE) {
        var travel = Math.max(1, r.height - BAR);
        var p = Math.min(1, Math.max(0, (hb - r.top) / travel));
        t.style.transformOrigin = "50% 100%";
        t.style.transform = "scale(" + (1 - 0.32 * p) + ")";
        t.style.opacity = String(1 - 0.85 * p);
      }
      if (r.bottom < hb + BAR + 4 && scrollY > 10)
        bar.setAttribute("data-shown", "");
      else bar.removeAttribute("data-shown");
    });
  }
  addEventListener("scroll", onScroll, { passive: true });

  // ---- 3. Voting: a bubble pops up and the count rolls -------------------
  // One job per colour: the pop is pink ("now") whatever the choice.
  var VOTE_COLOR = {};
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("button[aria-pressed]");
    if (!btn || REDUCE || btn.getAttribute("aria-pressed") === "true") return;
    if (!btn.closest('[role="group"]')) return;
    var r = btn.getBoundingClientRect();
    var x = e.clientX || r.left + r.width / 2,
      y = e.clientY || r.top + r.height / 2;
    var label = btn.textContent.trim();
    var color = VOTE_COLOR[label] || "var(--brand-pink, #fd5c57)";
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
          {
            transform: "translateY(-1.6rem) scale(1.15)",
            opacity: 1,
            offset: 0.25,
          },
          {
            transform: "translateY(-3.4rem) scale(1)",
            opacity: 1,
            offset: 0.6,
          },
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
      [
        { transform: "scale(1)" },
        { transform: "scale(0.92)" },
        { transform: "scale(1)" },
      ],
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
        {
          transform: "translateY(" + -dy * 110 + "%)",
          opacity: 0,
          offset: 0.25,
        },
        { transform: "translateY(0)", opacity: 1 },
      ],
      { duration: 480, easing: "cubic-bezier(0.3, 1.4, 0.5, 1)" },
    );
  }
  function watchCounts() {
    document
      .querySelectorAll('[class*="_counts_"] span, [class*="_choiceCount_"]')
      .forEach(function (s) {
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
  // Design (Jan 2): "ביטול" under the sheet's button closes it.
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-tb-cancel]");
    if (!b || !backdrop) return;
    e.preventDefault();
    closeSheet(backdrop);
  });
  // The banner's "לכתוב נקודה" opens the sheet straight away.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-compose]");
    var c = a && composer();
    if (!c || c.getAttribute("data-tb-sheet") !== "closed") return;
    e.preventDefault();
    openSheet(c);
  });
  function composer() {
    return document.querySelector('[class*="_composer_"]');
  }
  function setupComposer() {
    var c = composer();
    if (c && !c.hasAttribute("data-tb-sheet")) {
      c.setAttribute("data-tb-sheet", "closed");
      c.setAttribute("role", "button");
      c.setAttribute("aria-label", "לכתוב טוקבק");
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
    if (ta)
      setTimeout(
        function () {
          ta.focus({ preventScroll: true });
        },
        REDUCE ? 0 : 380,
      );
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
      c.setAttribute("aria-label", "לכתוב טוקבק");
      c.tabIndex = 0;
    };
    if (REDUCE) return done();
    c.animate(
      [
        { transform: "translateY(" + (fromY || 0) + "px)" },
        { transform: "translateY(100%)" },
      ],
      {
        duration: 300,
        easing: "cubic-bezier(0.5, 0, 0.7, 0.4)",
        fill: "forwards",
      },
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
        c.animate(
          [{ transform: "translateY(" + dy + "px)" }, { transform: "none" }],
          {
            duration: 260,
            easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
          },
        );
        c.style.transform = "";
      }
    });
  }
  // A posted point closes the sheet.
  function watchPosted(node) {
    var t = (node.textContent || "").trim();
    if ((t === "ההצעה פורסמה." || t === "הטוקבק פורסם.") && backdrop) closeSheet(composer());
  }

  // ---- 5. Touch: pull to refresh ---------------------
  var ptr = document.createElement("div");
  ptr.className = "tb-ptr";
  ptr.setAttribute("aria-hidden", "true");
  var BUBBLE = "M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z";
  var COLORS = [
    "#3766e6",
    "#3766e6",
    "#3766e6",
    "#3766e6",
    "#3766e6",
    "#fd5c57",
    "#3766e6",
    "#3766e6",
  ];
  var svg = '<svg viewBox="0 0 95 56">';
  for (var i = 0; i < 8; i++)
    svg +=
      '<g transform="translate(' +
      (i % 4) * 25 +
      " " +
      Math.floor(i / 4) * 31 +
      ')"><path fill="' +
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
  function onStart(e) {
    if (e.touches.length !== 1 || backdrop || refreshing) return;
    if (
      e.target.closest &&
      e.target.closest(
        '[class*="_poster_"], input, textarea, select, [data-tb-sheet="open"], [role="dialog"]',
      )
    )
      return;
    touch = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      axis: null,
      top: scrollY <= 0,
      // Hebrew is right to left: back is a swipe in from the right edge.
      edge: e.touches[0].clientX > innerWidth - 28 && canGoBack(),
      t0: performance.now(),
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
      if (touch.axis === "x" && !(touch.edge && touch.dx < 0)) {
        touch = null;
        return;
      }
      if (touch.axis === "y" && !(touch.top && touch.dy > 0)) {
        touch = null;
        return;
      }
    }
    e.preventDefault();
    if (touch.axis === "x") backDrag(touch.dx);
    else pull(touch.dy);
  }
  function onEnd() {
    if (!touch) return;
    var t = touch;
    touch = null;
    if (t.axis === "y") release(t.dy);
    else if (t.axis === "x") backRelease(t.dx, performance.now() - t.t0);
  }
  document.addEventListener("touchstart", onStart, { passive: true });
  document.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd, { passive: true });
  document.addEventListener("touchcancel", onEnd, { passive: true });

  function moving() {
    var c = document.getElementById("content");
    var h =
      c && c.parentElement && c.parentElement.querySelector(":scope > header");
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
      c.animate(
        [
          { transform: c.style.transform || "none" },
          { transform: "translateY(" + h + "px)" },
        ],
        {
          duration: 300,
          easing: ease,
        },
      );
      c.style.transform = h ? "translateY(" + h + "px)" : "";
    });
    ptr.animate(
      [{ blockSize: ptr.style.blockSize || "0px" }, { blockSize: h + "px" }],
      {
        duration: 300,
        easing: ease,
      },
    );
    ptr.style.blockSize = h + "px";
  }
  function release(dy) {
    if (dy * 0.5 < 80) {
      settle(0);
      paths.forEach(function (p) {
        p.removeAttribute("data-on");
      });
      return;
    }
    refreshing = true;
    settle(80);
    paths.forEach(function (p) {
      p.setAttribute("data-on", "");
    });
    ptr.setAttribute("data-loading", "");
    // Ask the app to fetch again, the way it does when the tab comes back.
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      dispatchEvent(new Event("focus"));
    } catch {
      // not available here: carry on without it
    }
    setTimeout(function () {
      ptr.removeAttribute("data-loading");
      paths.forEach(function (p) {
        p.removeAttribute("data-on");
      });
      settle(0);
      refreshing = false;
      var m = main();
      if (m && !REDUCE)
        m.animate([{ opacity: 0.4 }, { opacity: 1 }], {
          duration: 420,
          easing: "ease-out",
        });
    }, 1300);
  }

  // ---- 6. Cards rise in as they reach the screen ------------------------
  var risen = new WeakSet();
  var io =
    "IntersectionObserver" in window && !REDUCE
      ? new IntersectionObserver(
          function (entries) {
            var n = 0;
            entries.forEach(function (en) {
              if (!en.isIntersecting) return;
              io.unobserve(en.target);
              en.target.animate(
                [
                  { opacity: 0, transform: "translateY(1.75rem)" },
                  { opacity: 1, transform: "none" },
                ],
                {
                  duration: 520,
                  delay: n++ * 70,
                  easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
                  fill: "backwards",
                },
              );
            });
          },
          { rootMargin: "0px 0px -6% 0px" },
        )
      : null;
  var CARDS =
    'main [class*="_days_"] li, main [class*="_directory_"] > li, main [class*="_list_"] > li, main [class*="_voice_"], main [class*="_tile_"]';
  function watchCards() {
    if (!io) return;
    document.querySelectorAll(CARDS).forEach(function (el) {
      if (risen.has(el)) return;
      risen.add(el);
      // Already on screen when the screen opens: the poster covers those.
      if (el.getBoundingClientRect().top < innerHeight) return;
      io.observe(el);
    });
  }

  // ---- 7. Status bar colour follows the screen's banner -----------------
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement("meta");
    themeMeta.name = "theme-color";
    document.head.appendChild(themeMeta);
  }
  function statusBar(color) {
    if (themeMeta.content !== color) themeMeta.content = color;
  }

  // ---- 8. Each screen is remembered, so a swipe back can show it --------
  var screens = {};
  function historyIdx() {
    var st = history.state;
    return st && typeof st.idx === "number" ? st.idx : 0;
  }
  function remember(color) {
    var b = current.banner;
    var t = current.title || b;
    screens[historyIdx()] = {
      color: color,
      title: t ? t.textContent.replace(/\s+/g, " ").trim() : "",
      height: b ? Math.min(260, b.offsetHeight) : 0,
      ink: b ? getComputedStyle(t || b).color : "rgb(33, 22, 74)",
    };
  }
  function appPath() {
    var base = (window.__TB || "/").replace(/\/$/, "");
    return location.pathname.slice(base.length) || "/";
  }
  function canGoBack() {
    var path = appPath();
    if (path === "/" || path === "/committees" || path === "/mine")
      return false;
    if (path.indexOf("/onboarding") === 0) return false;
    return historyIdx() > 0;
  }

  // ---- 9. Swipe in from the edge to go back -----------------------------
  var peek = null;
  function shell() {
    var c = document.getElementById("content");
    return c && c.parentElement;
  }
  function makePeek() {
    var prev = screens[historyIdx() - 1] || {
      color: "rgb(55, 102, 230)",
      title: "",
      height: 180,
    };
    peek = document.createElement("div");
    peek.className = "tb-peek";
    var top = document.createElement("div");
    top.className = "tb-peek-banner";
    top.style.background = prev.color;
    top.style.color = prev.ink || "";
    top.style.blockSize = Math.max(120, prev.height) + "px";
    top.style.marginBlockStart = headerBottom() + "px";
    top.textContent = prev.title;
    peek.appendChild(top);
    var shade = document.createElement("div");
    shade.className = "tb-peek-shade";
    peek.appendChild(shade);
    document.body.appendChild(peek);
    var sh = shell();
    if (sh) sh.style.background = "transparent";
  }
  function backDrag(dx) {
    if (!peek) makePeek();
    var w = innerWidth;
    var x = Math.min(0, dx);
    moving().forEach(function (el) {
      el.style.transform = "translateX(" + x + "px)";
      el.style.boxShadow = "0.5rem 0 1.5rem rgb(33 22 74 / 0.18)";
    });
    var p = Math.min(1, -x / w);
    peek.style.transform = "translateX(" + 30 * (1 - p) + "%)";
    peek.lastChild.style.opacity = String(0.35 * (1 - p));
  }
  function endPeek() {
    moving().forEach(function (el) {
      el.style.transform = "";
      el.style.boxShadow = "";
    });
    var sh = shell();
    if (sh) sh.style.background = "";
    if (peek) peek.remove();
    peek = null;
  }
  function backRelease(dx, ms) {
    if (!peek) return;
    var w = innerWidth;
    var go = -dx > w * 0.33 || (-dx / Math.max(1, ms) > 0.5 && -dx > 40);
    var ease = "cubic-bezier(0.2, 0.9, 0.3, 1)";
    var to = go ? -w : 0;
    var els = moving();
    var anims = els.map(function (el) {
      return el.animate(
        [
          { transform: el.style.transform || "none" },
          { transform: "translateX(" + to + "px)" },
        ],
        { duration: 280, easing: ease, fill: "forwards" },
      );
    });
    peek.animate(
      [
        { transform: peek.style.transform || "none" },
        { transform: go ? "none" : "translateX(30%)" },
      ],
      { duration: 280, easing: ease, fill: "forwards" },
    );
    anims[0].finished.then(function () {
      if (go) {
        skipPoster(1200);
        history.back();
        // Let the earlier screen draw before the peek goes.
        setTimeout(function () {
          anims.forEach(function (a) {
            a.cancel();
          });
          endPeek();
        }, 120);
      } else {
        anims.forEach(function (a) {
          a.cancel();
        });
        endPeek();
      }
    });
  }

  // ---- 10. A card grows into its screen ---------------------------------
  document.addEventListener(
    "click",
    function (e) {
      if (
        REDUCE ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey
      )
        return;
      var a = e.target.closest && e.target.closest("main a[href]");
      if (!a) return;
      var href = a.getAttribute("href") || "";
      if (!/\/(sessions|committees)\/\d+$/.test(href)) return;
      var card = a.closest(
        'main [class*="_days_"] li, main [class*="_directory_"] > li',
      );
      if (!card) return;
      card = card.firstElementChild || card;
      var r = card.getBoundingClientRect();
      var cs = getComputedStyle(card);
      var ghost = document.createElement("div");
      ghost.className = "tb-grow";
      ghost.style.background = cs.backgroundColor;
      var inner = card.cloneNode(true);
      inner.style.inlineSize = r.width + "px";
      inner.style.margin = "0";
      ghost.appendChild(inner);
      ghost.style.clipPath =
        "inset(" +
        r.top +
        "px " +
        (innerWidth - r.right) +
        "px " +
        (innerHeight - r.bottom) +
        "px " +
        r.left +
        "px)";
      inner.style.transform = "translate(" + r.left + "px," + r.top + "px)";
      document.body.appendChild(ghost);
      skipPoster(1400);
      var ease = "cubic-bezier(0.3, 0, 0.1, 1)";
      ghost.animate(
        [
          { clipPath: ghost.style.clipPath },
          { clipPath: "inset(0px 0px 0px 0px)" },
        ],
        { duration: 440, easing: ease, fill: "forwards" },
      );
      ghost.animate(
        [
          { backgroundColor: cs.backgroundColor },
          { backgroundColor: "rgb(243, 240, 233)" },
        ],
        {
          duration: 440,
          easing: "ease-in",
          fill: "forwards",
        },
      );
      inner.animate(
        [
          { opacity: 1, transform: inner.style.transform },
          {
            opacity: 0,
            transform:
              "translate(" + r.left + "px," + (r.top - 40) + "px) scale(1.04)",
          },
        ],
        { duration: 260, easing: "ease-in", fill: "forwards" },
      );
      var start = performance.now();
      (function reveal() {
        var m = main();
        var ready = m && !card.isConnected;
        if (!ready && performance.now() - start < 1500)
          return requestAnimationFrame(reveal);
        setTimeout(
          function () {
            ghost
              .animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 260,
                easing: "ease-out",
                fill: "forwards",
              })
              .finished.then(function () {
                ghost.remove();
              });
            var b = banner();
            if (b)
              b.animate(
                [
                  { opacity: 0, transform: "translateY(-0.75rem)" },
                  { opacity: 1, transform: "none" },
                ],
                { duration: 380, easing: "ease-out" },
              );
          },
          Math.max(0, 440 - (performance.now() - start)),
        );
      })();
    },
    true,
  );

  // ---- 11. Toasts: short confirmations rise above the tab bar ----------
  var toastBox = document.createElement("div");
  toastBox.className = "tb-toasts";
  toastBox.setAttribute("aria-hidden", "true"); // the page's own status still speaks
  var TOASTABLE = /(נשמרה|נשמרו|נשמר|פורסמה|בוטלה|נמחקה)\.?$/;
  var lastToast = new WeakMap();
  function toastFrom(el) {
    var text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (
      !text ||
      text.length > 60 ||
      /טרם|טוענ|בודק/.test(text) ||
      !TOASTABLE.test(text)
    ) {
      el.removeAttribute("data-tb-toasted");
      return;
    }
    el.setAttribute("data-tb-toasted", "");
    if (lastToast.get(el) === text + "|" + Math.floor(performance.now() / 400))
      return;
    lastToast.set(el, text + "|" + Math.floor(performance.now() / 400));
    toast(text);
  }
  function toast(text) {
    var t = document.createElement("div");
    t.className = "tb-toast";
    t.textContent = text;
    toastBox.appendChild(t);
    while (toastBox.children.length > 2) toastBox.firstChild.remove();
    var inA = REDUCE
      ? null
      : t.animate(
          [
            { opacity: 0, transform: "translateY(120%) scale(0.96)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 360, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.2)" },
        );
    setTimeout(function () {
      if (!t.isConnected) return;
      t.animate(
        [{ opacity: 1 }, { opacity: 0, transform: "translateY(40%)" }],
        {
          duration: 260,
          easing: "ease-in",
          fill: "forwards",
        },
      ).finished.then(function () {
        t.remove();
      });
    }, 2000);
    return inA;
  }

  // ---- 12. The bell jumps when something new arrives --------------------
  var lastBadge = null;
  function bellBounce() {
    var bell = document.querySelector('header [class*="_bell_"]');
    if (!bell || REDUCE) return;
    bell.animate(
      [
        { transform: "rotate(0)" },
        { transform: "rotate(-18deg)", offset: 0.15 },
        { transform: "rotate(14deg)", offset: 0.35 },
        { transform: "rotate(-9deg)", offset: 0.55 },
        { transform: "rotate(5deg)", offset: 0.75 },
        { transform: "rotate(0)" },
      ],
      { duration: 800, easing: "ease-out" },
    );
    var badge = bell.querySelector('[class*="_badge_"]');
    if (badge)
      badge.animate(
        [
          { transform: "scale(0)" },
          { transform: "scale(1.35)", offset: 0.6 },
          { transform: "scale(1)" },
        ],
        { duration: 480, easing: "cubic-bezier(0.3, 1.6, 0.5, 1)" },
      );
  }
  function watchBell() {
    var badge = document.querySelector(
      'header [class*="_bell_"] [class*="_badge_"]',
    );
    var text = badge ? badge.textContent : "";
    if (lastBadge !== null && text && text !== lastBadge && !splashing)
      bellBounce();
    if (lastBadge === null && text && !splashing) {
      // The unread count is already there when the app opens: greet it once.
      setTimeout(bellBounce, 600);
    }
    if (text || lastBadge !== null) lastBadge = text;
  }

  // ---- 13. Splash: the logo on blue, then into the app ------------------
  var splashing = false;
  function splash() {
    var shown = false;
    try {
      shown = sessionStorage.getItem("tb-splash") === "1";
      sessionStorage.setItem("tb-splash", "1");
    } catch {
      // not available here: carry on without it
    }
    var standalone =
      matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if ((shown && !standalone) || REDUCE) return;
    splashing = true;
    skipPoster(4000);
    var sp = document.createElement("div");
    sp.className = "tb-splash";
    sp.setAttribute("aria-hidden", "true");
    var word = document.createElement("span");
    word.className = "tb-splash-word";
    word.textContent = "טוקבק";
    var bubbles = '<svg viewBox="0 0 95 25" class="tb-splash-bubbles">';
    for (var i = 0; i < 4; i++)
      bubbles +=
        '<path transform="translate(' +
        i * 25 +
        ' 0)" style="animation-delay:' +
        (0.35 + i * 0.08) +
        's" fill="' +
        (i === 2 ? "#fcd37b" : "#f2f0e8") +
        '" d="' +
        BUBBLE +
        '"/>';
    sp.innerHTML = bubbles + "</svg>";
    sp.appendChild(word);
    document.body.appendChild(sp);
    var t0 = performance.now();
    (function leave() {
      var logo = document.querySelector('header a[class*="_logo_"]');
      var m = main();
      if ((!logo || !m) && performance.now() - t0 < 5000)
        return requestAnimationFrame(leave);
      var wait = Math.max(0, 1300 - (performance.now() - t0));
      setTimeout(function () {
        var ease = "cubic-bezier(0.7, 0, 0.2, 1)";
        var b = banner();
        var vw = innerWidth,
          vh = innerHeight;
        var frames = [{ clipPath: "inset(0px 0px 0px 0px)", opacity: 1 }];
        if (b) {
          var r = b.getBoundingClientRect();
          var to =
            "inset(" +
            r.top +
            "px " +
            (vw - r.right) +
            "px " +
            (vh - r.bottom) +
            "px " +
            r.left +
            "px)";
          frames.push(
            { clipPath: to, opacity: 1, offset: 0.8 },
            { clipPath: to, opacity: 0 },
          );
        } else frames.push({ clipPath: "inset(0px 0px 100% 0px)", opacity: 1 });
        sp.animate(frames, { duration: 760, easing: ease, fill: "forwards" });
        sp.querySelector("svg").animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 220,
          fill: "forwards",
        });
        // The word flies to the logo's place in the header.
        if (logo) {
          var lr = logo.getBoundingClientRect(),
            wr = word.getBoundingClientRect();
          var k = lr.height / wr.height;
          var flyer = word.cloneNode(true);
          flyer.className = "tb-splash-word tb-splash-flyer";
          flyer.style.left = wr.left + "px";
          flyer.style.top = wr.top + "px";
          document.body.appendChild(flyer);
          word.style.visibility = "hidden";
          logo.style.visibility = "hidden";
          flyer
            .animate(
              [
                { transform: "none", color: "#f2f0e8" },
                {
                  transform:
                    "translate(" +
                    (lr.left + lr.width / 2 - (wr.left + wr.width / 2)) +
                    "px," +
                    (lr.top + lr.height / 2 - (wr.top + wr.height / 2)) +
                    "px) scale(" +
                    k * 1.05 +
                    ")",
                  color: getComputedStyle(logo).color,
                },
              ],
              { duration: 640, easing: ease, fill: "forwards" },
            )
            .finished.then(function () {
              logo.style.visibility = "";
              flyer.remove();
            });
        }
        setTimeout(function () {
          sp.remove();
          splashing = false;
          watchBell();
          lastBadge = null;
          watchBell();
        }, 800);
      }, wait);
    })();
  }

  // ---- 14. The notifications sheet closes with a swipe up --------------
  (function () {
    var y0 = null,
      sheet = null;
    document.addEventListener(
      "touchstart",
      function (e) {
        sheet = e.target.closest && e.target.closest('[role="dialog"]');
        if (!sheet || !sheet.querySelector('[aria-label="סגירת התראות"]'))
          return (sheet = null);
        y0 = e.touches[0].clientY;
      },
      { passive: true },
    );
    document.addEventListener(
      "touchmove",
      function (e) {
        if (!sheet || y0 == null) return;
        var dy = e.touches[0].clientY - y0;
        if (
          dy < 0 &&
          sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 2
        )
          sheet.style.translate = "0 " + dy + "px";
      },
      { passive: true },
    );
    document.addEventListener("touchend", function (e) {
      if (!sheet || y0 == null) return;
      var dy = (e.changedTouches[0] || {}).clientY - y0;
      var s = sheet;
      sheet = null;
      y0 = null;
      if (s.style.translate && dy < -70) {
        var close = s.querySelector('[aria-label="סגירת התראות"]');
        s.style.translate = "";
        if (close) close.click();
      } else s.style.translate = "";
    });
  })();

  // ---- Watching the page --------------------------------------------------
  var queued = false;
  function sweep() {
    queued = false;
    takeOver();
    setupComposer();
    watchCounts();
    watchCards();
    watchBell();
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
        if (span && span.getAttribute("role") === "status") {
          watchPosted(span);
          toastFrom(span);
        }
      } else {
        var t = m.target;
        if (t.nodeType === 1 && lastText.has(t)) {
          var b = lastText.get(t);
          lastText.set(t, t.textContent);
          roll(t, b);
        }
        if (t.nodeType === 1 && t.getAttribute("role") === "status") {
          watchPosted(t);
          toastFrom(t);
        }
      }
    }
    if (!queued) {
      queued = true;
      requestAnimationFrame(sweep);
    }
  }).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  function mount() {
    document.body.appendChild(barWrap);
    document.body.appendChild(ptr);
    document.body.appendChild(toastBox);
    splash();
    sweep();
  }
  if (document.body) mount();
  else addEventListener("DOMContentLoaded", mount);
})();
