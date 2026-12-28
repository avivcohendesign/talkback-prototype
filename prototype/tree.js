// Prototype only: the "screen tree". Every app screen at phone size (each in
// its own frame, running the real app), laid out right to left by flow, with
// arrows. Shown only in the Figma code layer (window.__TB_TREE, set by the
// Figma build); the demo site is the app alone.
// Inside a frame, ?next=N, ?skip=1 and ?scroll=id move the app to the step.
(function () {
  var params = new URLSearchParams(location.search);
  var base = window.__TB || "/";

  // ---- inside a screen frame: step the app to the screen it shows
  if (window.top !== window) {
    var next = +params.get("next") || 0;
    var skip = params.get("skip");
    var scroll = params.get("scroll");
    if (!next && !skip && !scroll) return;
    var press = function (label, then) {
      var tries = 0;
      var t = setInterval(function () {
        var b = [].find.call(document.querySelectorAll("button"), function (x) {
          return x.textContent.trim() === label;
        });
        if (b || ++tries > 40) {
          clearInterval(t);
          if (b) b.click();
          setTimeout(then, 350);
        }
      }, 150);
    };
    var step = function (n) {
      if (n > 0)
        return press("הבא", function () {
          step(n - 1);
        });
      if (skip) return press("דילוג", function () {});
      if (scroll) {
        var tries = 0;
        var t = setInterval(function () {
          var el = document.getElementById(scroll);
          if (el || ++tries > 40) {
            clearInterval(t);
            if (el) el.scrollIntoView();
          }
        }, 150);
      }
    };
    step(next);
    return;
  }

  if (!window.__TB_TREE) return;

  // ---- the tree itself
  var PHONE_W = 393,
    PHONE_H = 852,
    GAP = 140,
    LABEL = 64,
    ROW_GAP = 260;
  var rows = [
    {
      title: "כניסה ואונבורדינג",
      screens: [
        ["דף הבית · אורחת", "?as=guest"],
        ["התחברות", "signin?as=guest"],
        ["אונבורדינג 1", "onboarding?as=new"],
        ["אונבורדינג 2", "onboarding?as=new&next=1"],
        ["אונבורדינג 3", "onboarding?as=new&next=2"],
        ["בחירת נושאים", "onboarding?as=new&skip=1"],
        ["דף הבית", "?as=user"],
      ],
    },
    {
      title: "מתוך דף הבית והסרגל התחתון",
      from: [0, 6],
      screens: [
        ["עמוד ישיבה", "sessions/8?as=user"],
        ["עמוד ישיבה · ההצעות", "sessions/8?as=user&scroll=talkbacks-heading"],
        ["אזור אישי", "mine?as=user"],
        ["אזור אישי · אורחת", "mine?as=guest"],
        ["ועדות", "committees?as=user"],
        ["עמוד ועדה", "committees/2?as=user"],
      ],
    },
  ];
  var cols = Math.max.apply(
    null,
    rows.map(function (r) {
      return r.screens.length;
    }),
  );
  var W = cols * PHONE_W + (cols - 1) * GAP + 2 * GAP;
  var rowH = LABEL + PHONE_H;
  var H = rows.length * rowH + (rows.length - 1) * ROW_GAP + 2 * GAP + 60;

  var css = document.createElement("style");
  css.textContent =
    "html{direction:ltr!important}html,body{margin:0!important;padding:0!important;background:#e9e6df!important;min-height:0!important}body{position:relative}#root,body>:not(.tb-tree):not(.tb-zoom):not(script){display:none!important}" +
    ".tb-tree{position:relative;width:" +
    W +
    "px;height:" +
    H +
    "px;transform-origin:0 0;font-family:'Talkback Levit','Narkis Block',sans-serif;direction:rtl}" +
    ".tb-row-title{position:absolute;font:900 44px/1 'Talkback Levit','Narkis Block',sans-serif;color:#080606}" +
    ".tb-screen{position:absolute;width:" +
    PHONE_W +
    "px}" +
    ".tb-screen h3{margin:0 0 18px;height:" +
    (LABEL - 18) +
    "px;display:flex;align-items:flex-end;font:900 26px/1 'Talkback Levit','Narkis Block',sans-serif;color:#080606}" +
    ".tb-screen iframe{display:block;width:" +
    PHONE_W +
    "px;height:" +
    PHONE_H +
    "px;border:0;border-radius:28px;background:#fff;box-shadow:0 0 0 3px #080606}" +
    ".tb-lines{position:absolute;inset:0;pointer-events:none}" +
    ".tb-zoom{position:fixed;inset-block-end:16px;inset-inline-start:16px;display:flex;gap:8px;z-index:9;direction:rtl}" +
    ".tb-zoom button{min-width:44px;height:44px;border:2px solid #080606;border-radius:22px;background:#f9f6ee;font:900 16px 'Talkback Levit','Narkis Block',sans-serif;cursor:pointer;padding:0 14px}";
  document.head.appendChild(css);

  var start = function () {
    var tree = document.createElement("div");
    tree.className = "tb-tree";
    var lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    lines.setAttribute("class", "tb-lines");
    lines.setAttribute("width", W);
    lines.setAttribute("height", H);
    lines.innerHTML =
      '<defs><marker id="tb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#080606"/></marker></defs>';
    tree.appendChild(lines);
    var boxes = [];
    rows.forEach(function (row, r) {
      var top = GAP + 60 + r * (rowH + ROW_GAP);
      var title = document.createElement("div");
      title.className = "tb-row-title";
      title.textContent = row.title;
      title.style.right = GAP + "px";
      title.style.top = (r === 0 ? top - 70 : top - ROW_GAP + 40) + "px";
      tree.appendChild(title);
      boxes[r] = row.screens.map(function (s, i) {
        var right = GAP + i * (PHONE_W + GAP);
        var el = document.createElement("div");
        el.className = "tb-screen";
        el.style.right = right + "px";
        el.style.top = top + "px";
        var h = document.createElement("h3");
        h.textContent = s[0];
        var f = document.createElement("iframe");
        f.title = s[0];
        f.loading = "lazy";
        f.src = base + s[1];
        el.appendChild(h);
        el.appendChild(f);
        tree.appendChild(el);
        var x2 = W - right,
          x1 = x2 - PHONE_W;
        return {
          x1: x1,
          x2: x2,
          top: top + LABEL,
          bottom: top + LABEL + PHONE_H,
        };
      });
    });
    var path = function (d) {
      var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", "#080606");
      p.setAttribute("stroke-width", "4");
      p.setAttribute("marker-end", "url(#tb-arrow)");
      lines.appendChild(p);
    };
    // within a row: right to left (only rows that are a sequence)
    boxes.forEach(function (row, r) {
      if (rows[r].from) return;
      for (var i = 0; i + 1 < row.length; i++) {
        var y = row[i].top + PHONE_H / 2;
        path("M" + (row[i].x1 - 8) + " " + y + " H" + (row[i + 1].x2 + 10));
      }
    });
    // a row that branches from a screen above
    rows.forEach(function (row, r) {
      if (!row.from) return;
      var src = boxes[row.from[0]][row.from[1]];
      var sx = (src.x1 + src.x2) / 2,
        sy = src.bottom + 8;
      var busY = sy + ROW_GAP - 90;
      boxes[r].forEach(function (b) {
        var tx = (b.x1 + b.x2) / 2;
        path(
          "M" +
            sx +
            " " +
            sy +
            " V" +
            busY +
            " H" +
            tx +
            " V" +
            (b.top - LABEL - 10),
        );
      });
    });
    document.body.appendChild(tree);

    // zoom: fit to width by default, with buttons
    var scale = 1;
    var fit = function () {
      return Math.min(1, (window.innerWidth - 16) / W);
    };
    var set = function (s) {
      scale = Math.max(0.1, Math.min(1.5, s));
      tree.style.transform = "scale(" + scale + ")";
      document.body.style.height = H * scale + "px";
      document.body.style.width = W * scale + "px";
    };
    var bar = document.createElement("div");
    bar.className = "tb-zoom";
    [
      [
        "+",
        function () {
          set(scale * 1.25);
        },
      ],
      [
        "−",
        function () {
          set(scale / 1.25);
        },
      ],
      [
        "התאמה למסך",
        function () {
          set(fit());
        },
      ],
    ].forEach(function (z) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = z[0];
      b.onclick = z[1];
      bar.appendChild(b);
    });
    document.body.appendChild(bar);
    set(fit());
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start);
  else start();
})();
