import { parseKnessetId } from "@shared/knesset";
import { useEffect } from "react";
import { useParams } from "react-router";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { QueryState } from "../../components";
import { useSession } from "../../features/sessions/hooks";
import { useSessionTalkbacks } from "../../features/talkbacks/hooks";
import { toCommittee } from "../../features/report/text";
import { APP_NAME } from "../../lib/config";
import NotFoundPage from "../NotFoundPage";
import styles from "./SessionReportPage.module.css";

const DAY = new Intl.DateTimeFormat("he-IL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jerusalem",
});
const HEBREW_YEAR = new Intl.DateTimeFormat("en-u-ca-hebrew", {
  year: "numeric",
  timeZone: "Asia/Jerusalem",
});

/** 5787 → תשפ״ז: the Hebrew year in letters, without the thousands. */
function hebrewYear(at: Date) {
  let n = Number(HEBREW_YEAR.format(at).replace(/\D/g, "")) % 1000;
  const letters: [number, string][] = [
    [400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"],
    [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"],
    [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"],
    [3, "ג"], [2, "ב"], [1, "א"],
  ];
  let out = "";
  for (const [value, letter] of letters)
    while (n >= value) {
      out += letter;
      n -= value;
    }
  out = out.replace("יה", "טו").replace("יו", "טז");
  return out.length > 1 ? `${out.slice(0, -1)}״${out.slice(-1)}` : `${out}׳`;
}

/**
 * Design (Jan 2, "עמוד דוח 5 תגובות"): the report as a letter to the
 * committee, on cream paper with a navy shadow. The date and the Hebrew year,
 * the Knesset mark, "דו״ח לוועדת …", a short introduction, the points that got
 * the most support in white boxes, the closing, and a navy strip at the end.
 * Demo: built from the session and its talkbacks, not from the report API.
 */
export default function SessionReportPage() {
  const id = parseKnessetId(useParams().id);
  const session = useSession(id ?? 0);
  const talkbacks = useSessionTalkbacks(id ?? 0);
  const committee = session.data?.committee_name;

  useEffect(() => {
    if (committee)
      document.title = `הדו״ח ${toCommittee(committee)} | ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [committee]);

  if (id === undefined) return <NotFoundPage />;

  return (
    <main className={styles.page} data-report-page="">
      <QueryState query={session} what="הדו״ח">
        {(s) => {
          const rows = [...(talkbacks.data?.talkbacks ?? [])]
            .sort((a, b) => b.score - a.score)
            .slice(0, 3);
          const votes = (talkbacks.data?.talkbacks ?? []).reduce(
            (sum, t) => sum + t.support_count + t.oppose_count,
            0,
          );
          const at = new Date(s.starts_at);
          const topic = s.items?.[0]?.name ?? "סדר היום";
          return (
            <article className={styles.paper}>
              <header className={styles.head}>
                <p>{DAY.format(at)}</p>
                <p>{hebrewYear(at)}</p>
              </header>
              <span className={styles.mark} aria-hidden="true">
                <InterfaceIcon name="house" />
              </span>
              <h1>דו״ח {toCommittee(s.committee_name)}</h1>
              <p className={styles.intro}>
                לקראת הדיון בנושא ״{topic}״ הזמנו את הציבור לכתוב מה חשוב לו
                שיעלה בוועדה. התקבלו{" "}
                {(talkbacks.data?.talkbacks.length ?? 0).toLocaleString("he")}{" "}
                טוקבקים ו־{votes.toLocaleString("he")} הצבעות. לפניכם{" "}
                {rows.length === 3 ? "השלושה" : "אלה"} שקיבלו את התמיכה הרבה
                ביותר:
              </p>
              <ol className={styles.points}>
                {rows.map((t) => (
                  <li key={t.id}>
                    <p className={styles.support}>
                      {t.support_count.toLocaleString("he")} בעד
                    </p>
                    <p className={styles.quote}>״{t.body}״</p>
                    <p className={styles.who}>
                      {(t as { author_label?: string }).author_label ?? "אזרח/ית"}
                    </p>
                  </li>
                ))}
              </ol>
              <p className={styles.closing}>
                נבקש שהוועדה תתייחס לבקשות האלה במהלך הדיון. את תשובתכם נפרסם
                לציבור בטוקבק.
              </p>
              <p className={styles.sign}>בברכה, טוקבק · הסדנא לידע ציבורי</p>
            </article>
          );
        }}
      </QueryState>
      <footer className={styles.strip}>
        טוקבק: להשמיע את דעות הציבור בוועדות בכנסת. הסדנא לידע ציבורי.
      </footer>
    </main>
  );
}
