// Prototype only. Answers the app's /api requests with the sample data in
// data.json, so the screens can be clicked through without a server.
// The app's own code is not changed: this file is added to the page only
// by prototype/vite.config.ts.
(function () {
  var D = window.__TALKBACK_DATA__;
  function json(v, s) {
    return new Response(JSON.stringify(v), {
      status: s || 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  function talkbacks(sid) {
    return D.talkbacks.map(function (t, i) {
      return {
        id: "00000000-0000-4000-8000-00000000000" + (i + 1),
        session_id: sid,
        body: t.body,
        support_count: t.support,
        oppose_count: t.oppose,
        unsure_count: t.unsure,
        score: t.support - t.oppose,
        created_at: "2026-12-22T10:00:00Z",
      };
    });
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p;
    try {
      p = new URL(url, location.href).pathname;
    } catch (e) {
      p = url;
    }
    var i = p.indexOf("/api/");
    if (i < 0) {
      if (/supabase/.test(url)) return Promise.resolve(json({}, 401));
      return realFetch(input, init);
    }
    p = p.slice(i);
    var m;
    if (p === "/api/sessions") return Promise.resolve(json(D.sessions));
    if ((m = p.match(/^\/api\/sessions\/(-?\d+)\/talkbacks$/)))
      return Promise.resolve(
        json({ posting_enabled: true, talkbacks: talkbacks(+m[1]) }),
      );
    if ((m = p.match(/^\/api\/sessions\/(-?\d+)\/explanation$/)))
      return Promise.resolve(
        json({
          session_id: +m[1],
          summary_he:
            "הסבר קצר על הישיבה יופיע כאן: על מה מדברים, למה זה חשוב, ומי מגיע לדיון. (טקסט לדוגמה)",
          provider: "gemini",
          model: null,
          generated_at: "2026-12-22T10:00:00Z",
        }),
      );
    if ((m = p.match(/^\/api\/sessions\/(-?\d+)$/))) {
      var s =
        D.sessions.filter(function (x) {
          return x.id == +m[1];
        })[0] || D.sessions[0];
      return Promise.resolve(json(s));
    }
    if (p === "/api/freshness")
      return Promise.resolve(json({ status: "fresh" }));
    if (p === "/api/committees") return Promise.resolve(json(D.committees));
    if ((m = p.match(/^\/api\/committees\/(\d+)$/))) {
      var c = D.committees.filter(function (x) {
        return x.id == +m[1];
      })[0];
      return Promise.resolve(
        c
          ? json(c)
          : json({ error: { code: "not_found", message: "לא נמצא" } }, 404),
      );
    }
    if (p === "/api/topics") return Promise.resolve(json(D.topics));
    if (p.indexOf("/api/talkbacks/mine") === 0)
      return Promise.resolve(json({ talkback_ids: [], votes: [] }));
    return Promise.resolve(
      json({ error: { code: "not_found", message: "לא זמין באב-טיפוס" } }, 404),
    );
  };
})();
