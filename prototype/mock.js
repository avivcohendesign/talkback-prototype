// Prototype only. Answers the app's /api requests with the sample data in
// data.json, so the screens can be clicked through without a server.
// The app's own code is not changed: this file is added to the page only
// by prototype/vite.config.ts.
(function () {
  // Demo (Jan 2): every visit starts from the beginning, at sign-in and then
  // the opening screens. A visit is a tab: reloading inside it keeps going.
  // A screen of the screen tree (?as=…) keeps its own state.
  (function freshStart() {
    try {
      var params = new URLSearchParams(location.search);
      if (params.get("as") || sessionStorage.getItem("tb-demo-started")) return;
      sessionStorage.setItem("tb-demo-started", "1");
      Object.keys(localStorage)
        .filter(function (k) {
          return k.indexOf("talkback-prototype") === 0;
        })
        .forEach(function (k) {
          localStorage.removeItem(k);
        });
      var base = "/talkback-prototype/";
      if (location.pathname.indexOf(base) === 0 && location.pathname !== base + "signin")
        history.replaceState(null, "", base + "signin");
    } catch (e) {}
  })();
  var D = window.__TALKBACK_DATA__;
  // Demo (Jan 2, "פלואו מעודכן"): the nine topics of the topic screen, in its
  // order. Sessions that pointed at a topic that is gone move to the nearest.
  D.topics = [
    ["economy", "יוקר המחיה"],
    ["policing", "משטרה ופשיעה"],
    ["housing", "דיור"],
    ["education", "חינוך"],
    ["justice", "משפט וממשל"],
    ["health", "בריאות"],
    ["security", "ביטחון וחוץ"],
    ["military", 'צה"ל ומילואים'],
    ["welfare", "עבודה ורווחה"],
  ].map(function (t, i) {
    return { id: t[0], name_he: t[1], sort_order: i };
  });
  var TOPIC_MOVE = { environment: "health" };
  function retopic(ids) {
    var out = [];
    (ids || []).forEach(function (id) {
      id = TOPIC_MOVE[id] || id;
      if (out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }
  // Demo: the sample week always lies just ahead, so suggesting and voting are
  // open. Moves every session by whole weeks, keeping the weekdays.
  (function shiftWeek() {
    var WEEK = 7 * 864e5;
    var first = Math.min.apply(
      null,
      D.sessions.map(function (x) {
        return Date.parse(x.starts_at);
      }),
    );
    var weeks = Math.ceil((Date.now() + 3 * 3600e3 - first) / WEEK);
    if (weeks <= 0) return;
    D.sessions.forEach(function (x) {
      x.starts_at = new Date(
        Date.parse(x.starts_at) + weeks * WEEK,
      ).toISOString();
    });
  })();
  // Demo: the first session is happening now, for the "עכשיו" tag.
  (function liveNow() {
    // No Knesset sessions on Friday and Saturday: the demo then keeps the
    // working days, so the day row never shows a weekend day.
    var wd = new Date().toLocaleDateString("en-US", {
      weekday: "short",
      timeZone: "Asia/Jerusalem",
    });
    if (wd === "Fri" || wd === "Sat") return;
    var first = D.sessions
      .filter(function (x) {
        return !x.is_cancelled;
      })
      .sort(function (a, b) {
        return Date.parse(a.starts_at) - Date.parse(b.starts_at);
      })[0];
    if (first)
      first.starts_at = new Date(
        Math.floor((Date.now() - 25 * 60e3) / 300e3) * 300e3,
      ).toISOString();
  })();
  // Demo: every working day of the next two weeks has 4 or 5 sessions, on
  // different topics. Added after the sample sessions, around them.
  (function fillDays() {
    var POOL = [
      [
        4290,
        ["economy"],
        "הצעת תקציב משרד מבקר המדינה ונציב תלונות הציבור לשנת 2027",
        "מה מבקשים בתקציב השנה, ומה ישתנה לעומת השנה שעברה.",
      ],
      [
        4314,
        ["welfare", "economy"],
        "העלאת שכר המינימום והשפעתה על עסקים קטנים",
        "האם להעלות את שכר המינימום, ואיך זה ישפיע על עובדים ועל מעסיקים.",
      ],
      [
        4304,
        ["health"],
        "המחסור ברופאים בפריפריה ובבתי החולים בצפון",
        "כמה רופאים חסרים, איפה, ומה משרד הבריאות מתכנן.",
      ],
      [
        4,
        ["education"],
        "צמצום הכיתות הצפופות בבתי הספר היסודיים",
        "כמה תלמידים יש בכיתה, וכמה יעלה להוסיף כיתות ומורים.",
      ],
      [
        4316,
        ["environment", "housing"],
        "זיהום אוויר באזור מפרץ חיפה",
        "מה נמדד באוויר, מי אחראי, ומה התוכנית להפחית את הזיהום.",
      ],
      [
        3,
        ["housing", "economy"],
        "מחירי הדירות ותוכנית דירה בהנחה",
        "מי זכאי, כמה דירות נמכרו, והאם התוכנית מורידה מחירים.",
      ],
      [
        4305,
        ["justice"],
        "הצעת חוק לקיצור הליכים בבתי משפט לענייני משפחה",
        "איך לקצר את ההמתנה לדיונים בגירושין ובמזונות.",
      ],
      [
        4317,
        ["security", "policing"],
        "היערכות כוחות ההצלה לרעידת אדמה",
        "האם המדינה מוכנה, ומה חסר בכוחות ההצלה ובמקלטים.",
      ],
      [
        4321,
        ["welfare", "justice"],
        "פערי השכר בין נשים לגברים במגזר הציבורי",
        "כמה גדול הפער, ומה החוק מחייב לפרסם.",
      ],
      [
        4315,
        ["welfare", "housing"],
        "דיור לעולים חדשים בשנה הראשונה בארץ",
        "איפה גרים עולים כשהם מגיעים, וכמה עולה הסיוע.",
      ],
      [
        4300,
        ["economy", "welfare"],
        "יוקר המחיה ומחירי מוצרי היסוד",
        "למה המחירים עולים, ומה אפשר לעשות כדי להוריד אותם.",
      ],
      [
        4304,
        ["health", "welfare"],
        "תורים ארוכים לטיפול נפשי במרפאות הציבוריות",
        "כמה זמן מחכים לטיפול, ומה הקופות עושות כדי לקצר.",
      ],
      [
        4,
        ["education", "welfare"],
        "הזנה בבתי הספר: ארוחה חמה לכל תלמיד",
        "מי מקבל ארוחה בבית הספר היום, וכמה יעלה להרחיב.",
      ],
      [
        4316,
        ["environment"],
        "מעבר לאנרגיה סולארית על גגות מבני ציבור",
        "כמה גגות אפשר לכסות בפאנלים, ומי ישלם על זה.",
      ],
      [
        4290,
        ["economy", "housing"],
        "הארכת מבצע המשכנתאות לזוגות צעירים",
        "מי ייהנה מההארכה, וכמה זה יעלה לקופת המדינה.",
      ],
      [
        4289,
        ["military", "welfare"],
        "מצב המילואימניקים והסיוע לעסקים שלהם",
        "איזה סיוע מקבלים משרתי מילואים, ומה עוד חסר.",
      ],
      [
        4310,
        ["education", "justice"],
        "הגנה על ילדים ברשתות החברתיות",
        "מה אפשר לחייב את הרשתות לעשות, ואיך שומרים על פרטיות.",
      ],
      [
        4313,
        ["welfare"],
        "פניות הציבור בנושא קצבאות נכות",
        "על מה מתלוננים, וכמה זמן לוקח לקבל תשובה.",
      ],
      [
        4299,
        ["housing", "environment"],
        "חיזוק התחבורה הציבורית בנגב ובגליל",
        "אילו קווים חסרים, ומה התוכנית לשנים הקרובות.",
      ],
      [
        6,
        ["education", "economy"],
        "שילוב בינה מלאכותית במשרדי הממשלה",
        "איפה כבר משתמשים בכלים כאלה, ומה הסיכונים.",
      ],
      [
        4312,
        ["welfare", "economy"],
        "עובדים זרים בחקלאות ובבנייה",
        "כמה עובדים חסרים, ואיך שומרים על הזכויות שלהם.",
      ],
      [
        7,
        ["justice", "economy"],
        "דוח מבקר המדינה על ניהול משק המים",
        "מה המבקר מצא, ומה המשרדים עשו מאז.",
      ],
      [
        4311,
        ["health", "welfare"],
        "מניעת שימוש באלכוהול בקרב בני נוער",
        "מה עובד במניעה, וכמה כסף מושקע בזה.",
      ],
      [
        4295,
        ["policing", "justice"],
        "מיגור הפשיעה והאלימות בחברה הערבית",
        "מה המצב השנה, ואילו צעדים הממשלה מתכננת.",
      ],
    ];
    var names = {};
    D.committees.forEach(function (c) {
      names[c.id] = c.name;
    });
    var dayKey = function (t) {
      return new Date(t).toLocaleDateString("en-CA", {
        timeZone: "Asia/Jerusalem",
      });
    };
    var weekday = function (t) {
      return new Date(dayKey(t) + "T12:00:00Z").getUTCDay();
    };
    var template = D.sessions[1];
    var next = 100;
    var used = 0;
    var start = Date.now();
    for (var d = 0; d < 14; d++) {
      var noon = start + d * 864e5;
      if (weekday(noon) > 3) continue; // Thursday to Saturday stay empty
      var key = dayKey(noon);
      var have = D.sessions.filter(function (x) {
        return dayKey(x.starts_at) === key;
      }).length;
      var want = d % 2 ? 5 : 4;
      for (var k = have; k < want; k++) {
        var row = POOL[used++ % POOL.length];
        var hour = 7 + k * 1.5; // 9:00 to 15:00 Israel time
        var at = new Date(key + "T00:00:00Z");
        at.setUTCMinutes(Math.round(hour * 60));
        var id = next++;
        var item = {
          id: id * 10,
          item_id: id * 10,
          ordinal: 1,
          name: row[2],
          item_type_id: 1,
          item_status_id: null,
          removed_at: null,
        };
        D.sessions.push(
          Object.assign({}, template, {
            id: id,
            committee_id: row[0],
            committee_name: names[row[0]] || template.committee_name,
            starts_at: at.toISOString(),
            is_cancelled: false,
            report_status: null,
            topic_ids: row[1],
            agenda: [item],
            items: [item],
            summary_he: row[3],
            talkback_count: 12 + ((id * 7) % 90),
          }),
        );
      }
    }
    // Demo (Jan 2, "אין ישיבות היום"): Thursdays have no sessions, so the
    // empty day can be seen. Thursday's sessions move to Wednesday, except
    // one happening right now.
    D.sessions.forEach(function (x) {
      x.topic_ids = retopic(x.topic_ids);
      var t = Date.parse(x.starts_at);
      if (weekday(t) === 4 && Math.abs(t - Date.now()) > 3 * 3600e3)
        x.starts_at = new Date(t - 864e5).toISOString();
    });
    D.sessions.sort(function (a, b) {
      return Date.parse(a.starts_at) - Date.parse(b.starts_at);
    });
    // Every day has at least one cancelled session (not the one happening
    // now): the third of the day, or the last if there are fewer.
    var byDay = {};
    D.sessions.forEach(function (x) {
      (byDay[dayKey(x.starts_at)] = byDay[dayKey(x.starts_at)] || []).push(x);
    });
    var nowMs = Date.now();
    Object.keys(byDay).forEach(function (key) {
      var day = byDay[key];
      if (
        day.some(function (x) {
          return x.is_cancelled;
        })
      )
        return;
      var pick = day[Math.min(2, day.length - 1)];
      if (
        Math.abs(Date.parse(pick.starts_at) - nowMs) < 3600e3 &&
        day.length > 1
      )
        pick = day[day.length - 1] === pick ? day[0] : day[day.length - 1];
      pick.is_cancelled = true;
    });
  })();
  // Demo: votes and suggestions made in this tab (kept until it is closed).
  var VOTES = {}; // talkback id -> vote
  var MINE = {}; // session id -> my suggestion ids
  var ADDED = {}; // session id -> my suggestions
  var made = 0;
  // Demo (Jan 2, "עמוד ישיבה · הדו״ח נשלח"): session 6 already happened and
  // its report went out, with the demo user's point third.
  (function sentReport() {
    var s6 = D.sessions.filter(function (x) {
      return x.id === 6;
    })[0];
    if (!s6) return;
    // The last Sunday to Wednesday before today, at 10:00 Israel time.
    var back = new Date(Date.now() - 864e5);
    while (
      ["Sun", "Mon", "Tue", "Wed"].indexOf(
        back.toLocaleDateString("en-US", {
          weekday: "short",
          timeZone: "Asia/Jerusalem",
        }),
      ) < 0
    )
      back = new Date(back.getTime() - 864e5);
    var day = back.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
    s6.starts_at = new Date(day + "T08:00:00Z").toISOString();
    s6.is_cancelled = false;
    s6.report_status = "locked";
    var top = D.talkbacks
      .map(function (t) {
        return t.support - t.oppose;
      })
      .sort(function (a, b) {
        return b - a;
      });
    var id = "00000000-0000-4000-9000-000006000900";
    ADDED[6] = [
      {
        id: id,
        session_id: 6,
        body: "שהכלים יהיו זמינים גם בערבית ובאמהרית, לא רק בעברית.",
        support_count: Math.max(1, (top[2] || 10) + 1),
        oppose_count: 1,
        unsure_count: 0,
        score: 0,
        created_at: new Date(Date.now() - 4 * 864e5).toISOString(),
      },
    ];
    // Third: a little below the second, a little above the third.
    ADDED[6][0].support_count = Math.round(((top[1] || 20) + (top[2] || 10)) / 2) + 1;
    MINE[6] = [id];
  })();
  var pad = function (n) {
    return ("000000" + n).slice(-6);
  };
  var idOf = function (sid, i) {
    return "00000000-0000-4000-8000-" + pad(sid) + pad(i + 1);
  };
  function counted(t) {
    var v = VOTES[t.id];
    var r = Object.assign({}, t);
    if (v === "support") r.support_count += 1;
    if (v === "oppose") r.oppose_count += 1;
    if (v === "unsure") r.unsure_count += 1;
    r.score = r.support_count - r.oppose_count;
    return r;
  }
  // Demo (Jan 2, עמוד ועדה): what the committee deals with, and the reports
  // the public sent it. Not from the Knesset: made up for the prototype.
  var ABOUT = {
    "ועדת הכספים":
      "הוועדה דנה בתקציב המדינה, במסים ובמדיניות הכלכלית, ומאשרת את ההעברות בין סעיפי התקציב.",
    "ועדת הכלכלה":
      "הוועדה עוסקת במחירים, בתחבורה, בתקשורת ובתחרות במשק, ומפקחת על הרגולטורים בתחומים האלה.",
    "ועדת החינוך התרבות והספורט":
      "הוועדה עוסקת במערכת החינוך, בהשכלה הגבוהה, בתרבות ובספורט, ומפקחת על משרד החינוך.",
    "ועדת העבודה והרווחה":
      "הוועדה עוסקת בזכויות עובדים, בביטוח הלאומי ובשירותי הרווחה, ומפקחת על המשרדים שאחראים עליהם.",
    "ועדת הבריאות":
      "הוועדה עוסקת במערכת הבריאות, בקופות החולים ובבתי החולים, ומפקחת על משרד הבריאות.",
    "ועדת המדע והטכנולוגיה":
      "הוועדה עוסקת במחקר ופיתוח, בתשתיות תקשורת ובחדשנות טכנולוגית, ומפקחת על הגופים הממשלתיים שאחראים עליהם.",
    "ועדת החוקה, חוק ומשפט":
      "הוועדה דנה בחוקי יסוד, במערכת המשפט ובזכויות האדם, ומכינה הצעות חוק בתחומים האלה.",
    "ועדת הפנים והגנת הסביבה":
      "הוועדה עוסקת בשלטון המקומי, בתכנון ובנייה ובאיכות הסביבה.",
  };
  var REPORTS = [
    "רגולציה על שימוש בבינה מלאכותית",
    "הרחבת הסיבים האופטיים לפריפריה",
    "תקציב הרשות לחדשנות",
    "קיצור התורים במרפאות",
    "הנגשת שירותי הממשלה בשפות נוספות",
  ];
  function committeeExtras(c) {
    var n = c.id % 3;
    return {
      about_he:
        ABOUT[c.name] ||
        "הוועדה דנה בהצעות חוק ובנושאים שבתחום האחריות שלה, ומפקחת על משרדי הממשלה שאחראים עליהם.",
      reports: [0, 1, 2].slice(0, 3 - (c.id % 2)).map(function (k) {
        var d = new Date(Date.now() - (k + 1) * (9 + n) * 864e5);
        return {
          title: REPORTS[(c.id + k) % REPORTS.length],
          date: d.toISOString().slice(0, 10),
          points: 5,
          session_id: 6,
        };
      }),
    };
  }
  function json(v, s) {
    return new Response(JSON.stringify(v), {
      status: s || 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  function talkbacks(sid) {
    var base = D.talkbacks.map(function (t, i) {
      return {
        id: idOf(sid, i),
        session_id: sid,
        body: t.body,
        // Demo only: the design shows who wrote each talkback.
        author_label: t.author,
        support_count: t.support,
        oppose_count: t.oppose,
        unsure_count: t.unsure,
        score: t.support - t.oppose,
        created_at: "2026-12-22T10:00:00Z",
      };
    });
    return base
      .concat(ADDED[sid] || [])
      .map(counted)
      .sort(function (a, b) {
        return b.score - a.score;
      });
  }
  // The demo user's personal area (prototype/fake-supabase.ts signs them in).
  // Kept in this browser; cleared on sign-out (prototype/fake-supabase.ts).
  // A screen of the screen tree passes ?as=guest|user|new instead: then the
  // state lives only in that frame, so frames do not affect each other.
  var AS = new URLSearchParams(location.search).get("as");
  var prefs, notePrefs, completedAt;
  function save() {
    if (AS) return;
    try {
      localStorage.setItem(
        "talkback-prototype-me",
        JSON.stringify({
          prefs: prefs,
          notePrefs: notePrefs,
          completed_at: completedAt,
        }),
      );
    } catch (e) {}
  }
  var loaded = false;
  function load() {
    if (AS) {
      if (loaded) return;
      loaded = true;
      prefs =
        AS === "user"
          ? { committee_ids: [2, 3], topic_ids: ["economy", "housing"] }
          : { committee_ids: [], topic_ids: [] };
      notePrefs = { participation_updates: true, topic_reminders: true };
      completedAt = AS === "new" ? null : "2026-12-01T10:00:00Z";
      return;
    }
    var saved = {};
    try {
      saved = JSON.parse(localStorage.getItem("talkback-prototype-me") || "{}");
    } catch (e) {}
    prefs = saved.prefs || { committee_ids: [], topic_ids: [] };
    notePrefs = saved.notePrefs || {
      participation_updates: true,
      topic_reminders: true,
    };
    completedAt = saved.completed_at || null;
  }
  load();
  function sessionRef(id) {
    var s =
      D.sessions.filter(function (x) {
        return x.id === id;
      })[0] || D.sessions[0];
    return {
      session_id: s.id,
      committee_id: s.committee_id,
      committee_name: s.committee_name,
      title: s.title || null,
      starts_at: s.starts_at,
    };
  }
  function bodyOf(init) {
    try {
      return JSON.parse((init && init.body) || "{}");
    } catch (e) {
      return {};
    }
  }
  function me(p, init) {
    var method = ((init && init.method) || "GET").toUpperCase();
    load();
    if (p === "/api/me/preferences") {
      if (method === "PUT") {
        prefs = bodyOf(init);
        save();
      }
      return json(prefs);
    }
    if (p === "/api/me/onboarding/complete") {
      completedAt = new Date().toISOString();
      save();
      return json({ completed_at: completedAt });
    }
    if (p === "/api/me/onboarding") return json({ completed_at: completedAt });
    if (p === "/api/me/notification-preferences") {
      if (method === "PUT") {
        notePrefs = bodyOf(init);
        save();
      }
      return json(notePrefs);
    }
    if (p === "/api/me/push-config")
      return json({ supported_by_server: false, vapid_public_key: null });
    if (p.indexOf("/api/me/notifications") === 0) {
      if (method === "POST") return new Response(null, { status: 204 });
      return json({
        items: [
          {
            id: "00000000-0000-4000-8000-0000000000a1",
            type: "reminder_24h",
            title: "מחר בוועדת הכלכלה",
            body: "עוד אפשר לכתוב טוקבק לפני הישיבה.",
            committee_name: "ועדת הכלכלה",
            detail: "נשארו 24 שעות",
            detail_alert: true,
            session_title: "מחירי החשמל לשנת 2027",
            url: "/sessions/5",
            is_read: false,
            created_at: new Date(Date.now() - 40 * 60e3).toISOString(),
          },
          {
            id: "00000000-0000-4000-8000-0000000000a2",
            type: "entered_top5",
            title: "הנקודה שלך בין המובילות",
            body: "הנקודה שלך נכנסה לחמש המובילות.",
            committee_name: "ועדת הכספים",
            detail: "מקום 5 מתוך 26",
            session_title: "תקציב תחבורה ציבורית",
            url: "/sessions/2",
            is_read: false,
            created_at: new Date(Date.now() - 3 * 3600e3).toISOString(),
          },
          {
            id: "00000000-0000-4000-8000-0000000000a3",
            type: "report_locked",
            title: "הדו״ח לוועדת החינוך נחתם",
            body: "ישיבה בנושא שבחרת נקבעה לשבוע הבא.",
            committee_name: "ועדת החינוך",
            detail: "יום ד׳ · 10:00",
            session_title: "צפיפות בכיתות",
            url: "/sessions/4/report",
            is_read: true,
            created_at: new Date(Date.now() - 3 * 86400e3).toISOString(),
          },
        ],
        unread_count: 2,
        has_more: false,
      });
    }
    if (p === "/api/me/activity") {
      var open = function (id, authored, supported) {
        var r = sessionRef(id);
        r.lock_at = r.starts_at;
        r.has_authored = authored;
        r.has_supported = supported;
        r.has_voted = authored || supported;
        r.is_live_draft = false;
        r.is_locking_pending = false;
        return r;
      };
      var past = sessionRef(6);
      past.entry_type = "locked";
      past.role_tier = "authored_in_top5";
      past.participants_count = 84;
      past.locked_at = past.starts_at;
      past.is_cancelled = false;
      past.rescheduled_after_lock = false;
      past.has_page = true;
      // Demo only: the reader's own talkback and where it stands.
      past.my_body = "להוסיף כיתות ומורים לפני שמוסיפים עוד תלמידים לכל כיתה.";
      var out = sessionRef(2);
      out.entry_type = "locked";
      out.role_tier = "participated_only";
      out.participants_count = 40;
      out.locked_at = out.starts_at;
      out.is_cancelled = false;
      out.rescheduled_after_lock = false;
      out.has_page = true;
      out.my_body = "לפרסם בשפה פשוטה כמה כסף מתוכנן לכל משרד, ולמה.";
      out.my_rank = 9;
      out.my_total = 40;
      var o1 = open(5, true, false);
      o1.my_body =
        "עוד יום, עוד דיון של שעות שבסוף לא משנה כלום לאזרח הפשוט. תפסיקו להצטלם לוועדה ותתחילו להביא תוצאות.";
      o1.my_support = 12;
      o1.my_oppose = 3;
      o1.my_rank = 4;
      o1.my_total = 38;
      var o2 = open(8, true, false);
      o2.my_body =
        "שהדיון יתקיים גם בערבית, כדי שכל מי שההחלטה נוגעת בו יוכל להבין ולהשתתף.";
      o2.my_support = 4;
      o2.my_oppose = 1;
      o2.my_rank = 11;
      o2.my_total = 26;
      return json({
        summary: { locked_count: 3, in_top5_count: 1 },
        open_sessions: [o1, o2],
        history: { items: [past, out], has_more: false },
      });
    }
    if (p.indexOf("/api/me/push-subscriptions") === 0)
      return new Response(null, { status: 204 });
    return null;
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = input instanceof Request ? input.url : String(input || "");
    var p;
    try {
      p = new URL(url, location.href).pathname;
    } catch (e) {
      p = url;
    }
    var i = p.indexOf("/api/");
    if (i < 0) {
      if (/\/auth\/v1\/settings/.test(url))
        return Promise.resolve(
          json({
            external: { email: true, google: true },
            disable_signup: false,
            mailer_autoconfirm: true,
          }),
        );
      if (/\/auth\/v1\/settings/.test(url))
        return Promise.resolve(
          json({
            external: { email: true, google: true },
            disable_signup: false,
            mailer_autoconfirm: true,
          }),
        );
      if (/supabase/.test(url)) return Promise.resolve(json({}, 401));
      return realFetch(input, init);
    }
    p = p.slice(i);
    var m;
    if (p.indexOf("/api/me/") === 0) {
      var answer = me(p, init);
      if (answer) return Promise.resolve(answer);
    }
    if (p === "/api/sessions") {
      var ids = [];
      try {
        ids = new URL(url, location.href).searchParams
          .getAll("committee_id")
          .map(Number);
      } catch (e) {}
      return Promise.resolve(
        json(
          ids.length
            ? D.sessions.filter(function (x) {
                return ids.indexOf(x.committee_id) >= 0;
              })
            : D.sessions,
        ),
      );
    }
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
          provider: "mock",
          model: null,
          generated_at: "2026-12-22T10:00:00Z",
          // The shape of the developers' explanation (Dec 30). Sample text.
          content: {
            on_the_table:
              "הסבר קצר על הישיבה יופיע כאן: על מה מדברים, למה זה חשוב, ומי מגיע לדיון (טקסט לדוגמה)",
            impact:
              "כאן יופיע הסבר קצר על הקשר בין הדיון לחיים שלך: מי עשוי להיות מושפע מההחלטות, באילו תחומים, ומה כדאי לדעת לפני שמגיבים (טקסט לדוגמה)",
            topics: [],
            points: [
              "מי ייהנה מההחלטה, ומי עלול להיפגע ממנה? (לדוגמה)",
              "כמה זה יעלה, ומאיפה יגיע הכסף? (לדוגמה)",
              "איך יידעו אם זה עובד? (לדוגמה)",
            ],
            facts: [],
            situations: [],
          },
          fixed_id: null,
          document: null,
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
          ? json(Object.assign({}, c, committeeExtras(c)))
          : json({ error: { code: "not_found", message: "לא נמצא" } }, 404),
      );
    }
    if (p === "/api/topics") return Promise.resolve(json(D.topics));
    if (p.indexOf("/api/talkbacks/mine") === 0) {
      var sidq = 0;
      try {
        sidq = +new URL(url, location.href).searchParams.get("session_id");
      } catch (e) {}
      var prefix = "00000000-0000-4000-8000-" + pad(sidq);
      var mineVotes = Object.keys(VOTES)
        .filter(function (id) {
          return (
            id.indexOf(prefix) === 0 || (MINE[sidq] || []).indexOf(id) >= 0
          );
        })
        .map(function (id) {
          return { talkback_id: id, vote: VOTES[id] };
        });
      return Promise.resolve(
        json({ talkback_ids: MINE[sidq] || [], votes: mineVotes }),
      );
    }
    var method = (
      (init && init.method) ||
      (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    if ((m = p.match(/^\/api\/talkbacks\/([0-9a-f-]+)\/vote$/))) {
      if (method === "DELETE") delete VOTES[m[1]];
      else VOTES[m[1]] = bodyOf(init).vote;
      return new Promise(function (done) {
        setTimeout(function () {
          done(new Response(null, { status: 204 }));
        }, 250);
      });
    }
    if (p === "/api/talkbacks" && method === "POST") {
      var input2 = bodyOf(init);
      var sid2 = +input2.session_id;
      made += 1;
      var created = {
        id: "00000000-0000-4000-9000-" + pad(sid2) + pad(made),
        session_id: sid2,
        body: String(input2.body || "").trim(),
        support_count: 0,
        oppose_count: 0,
        unsure_count: 0,
        score: 0,
        created_at: new Date().toISOString(),
      };
      (ADDED[sid2] = ADDED[sid2] || []).push(created);
      (MINE[sid2] = MINE[sid2] || []).push(created.id);
      return Promise.resolve(json(created, 201));
    }
    if (
      (m = p.match(/^\/api\/talkbacks\/([0-9a-f-]+)$/)) &&
      method === "DELETE"
    ) {
      Object.keys(ADDED).forEach(function (k) {
        ADDED[k] = ADDED[k].filter(function (t) {
          return t.id !== m[1];
        });
        MINE[k] = (MINE[k] || []).filter(function (id) {
          return id !== m[1];
        });
      });
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(
      json({ error: { code: "not_found", message: "לא זמין באב-טיפוס" } }, 404),
    );
  };
})();
