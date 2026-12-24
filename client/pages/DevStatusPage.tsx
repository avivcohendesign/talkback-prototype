import { useQuery } from "@tanstack/react-query";
import { QueryState } from "../components";
import { ApiRequestError, api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useAuthSettings } from "../lib/authSettings";

type Status = {
  backend: string;
  database: string;
  gemini: string;
  provider: string;
  show_demo: boolean;
  counts?: (number | null)[][];
  last_sync?: { status: string; started_at: string; error: string | null };
  last_successful_sync?: {
    finished_at: string;
    sessions_upserted: number;
    items_upserted: number;
  } | null;
  data_age_minutes?: number | null;
  sync_write_enabled: boolean;
  sync_read_ok?: boolean;
};

const routes = [
  "/api/health",
  "/api/committees",
  "/api/topics",
  "/api/sessions",
  "/api/me",
];
const labels = [
  "ועדות",
  "דיונים ציבוריים",
  "דיונים ציבוריים עתידיים",
  "פריטי סדר יום פעילים",
];
const geminiLabels: Record<string, string> = {
  configured: "המפתח והמודל מוגדרים בשרת",
  missing_model: "חסר מודל",
  missing_key: "חסר מפתח",
};
const errorLabels: Record<string, string> = {
  database: "כתיבה או קריאה ממסד הנתונים נכשלה",
  budget: "תקציב הבקשות נוצל",
  overlap: "ריצה מקבילה",
  timeout: "חריגה מזמן ההרצה",
  source: "שגיאה במקור הנתונים",
  unknown: "כשל בסנכרון",
};

function syncDate(value: string) {
  return new Date(value).toLocaleString("he-IL", {
    timeZone: "Asia/Jerusalem",
  });
}

async function check(path: string) {
  try {
    await api(path);
    return 200;
  } catch (error) {
    return error instanceof ApiRequestError ? error.status : "שגיאת חיבור";
  }
}

export default function DevStatusPage() {
  const { user, loading } = useAuth();
  const authSettings = useAuthSettings();
  const query = useQuery({
    queryKey: ["dev-status", user?.id],
    enabled: !loading,
    queryFn: async () => {
      const [status, checks] = await Promise.all([
        api<Status>("/api/dev/status"),
        Promise.all(routes.map(check)),
      ]);
      return { status, checks };
    },
  });
  return (
    <main>
      <h1>אבחון תשתיות</h1>
      <QueryState query={query} what="נתוני האבחון">
        {({ status, checks }) => (
          <>
            <ul>
              <li>שרת: {status.backend === "ok" ? "פעיל" : "שגיאה"}</li>
              <li>
                Supabase: {status.database === "ok" ? "מחובר" : "לא זמין"}
              </li>
              <li>
                סנכרון אחרון:{" "}
                {status.last_sync
                  ? `${status.last_sync.status} · ${syncDate(status.last_sync.started_at)}`
                  : status.sync_read_ok
                    ? "אין ריצות"
                    : "הנתון אינו זמין"}
              </li>
              {status.last_sync?.error && (
                <li>שגיאת סנכרון: {errorLabels[status.last_sync.error]}</li>
              )}
              <li>
                סנכרון מוצלח אחרון:{" "}
                {status.last_successful_sync?.finished_at
                  ? `${syncDate(status.last_successful_sync.finished_at)} · ${status.last_successful_sync.sessions_upserted} דיונים · ${status.last_successful_sync.items_upserted} פריטי סדר יום`
                  : status.sync_read_ok
                    ? "אין ריצה מוצלחת מתועדת"
                    : "הנתון אינו זמין"}
              </li>
              {status.data_age_minutes != null && (
                <li>
                  זמן מאז סנכרון מוצלח:{" "}
                  {status.data_age_minutes.toLocaleString("he-IL")} דקות
                </li>
              )}
              <li>
                כתיבת סנכרון בשרת המקומי:{" "}
                {status.sync_write_enabled ? "מופעלת" : "מושבתת"}. סטטוס התזמון
                ב־GitHub אינו מאומת במסך זה.
              </li>
              <li>
                Gemini: {geminiLabels[status.gemini]} · ספק פעיל:{" "}
                {status.provider}. בדיקת הגדרות בלבד.
              </li>
              <li>
                Authentication:{" "}
                {checks[4] === 401 && !user
                  ? "בקשה ללא התחברות נדחתה"
                  : checks[4] === 200
                    ? "החיבור אומת"
                    : "בדיקת החיבור נכשלה"}
              </li>
              <li>
                מייל וסיסמה · נתמך בקוד ·{" "}
                {authSettings.data
                  ? authSettings.data.external.email
                    ? "מופעל ב־Supabase"
                    : "כבוי ב־Supabase"
                  : "מצב Supabase אינו זמין"}
                {authSettings.data?.mailer_autoconfirm === true &&
                  " · אימות מייל אינו נדרש"}
                {authSettings.data?.mailer_autoconfirm === false &&
                  " · נדרש אימות מייל"}
              </li>
              <li>
                Google · נתמך בקוד ·{" "}
                {authSettings.data
                  ? authSettings.data.external.google
                    ? "מופעל ב־Supabase"
                    : "כבוי ב־Supabase"
                  : "מצב Supabase אינו זמין"}
              </li>
              <li>בדיקת כניסה לפי ספק מתבצעת בהתחברות ידנית.</li>
              <li>תצוגת נתוני הדגמה: {status.show_demo ? "פעילה" : "כבויה"}</li>
            </ul>
            {status.counts && (
              <table>
                <thead>
                  <tr>
                    <th scope="col">נתון</th>
                    <th scope="col">כנסת</th>
                    <th scope="col">הדגמה</th>
                  </tr>
                </thead>
                <tbody>
                  {labels.map((label, index) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      <td>{status.counts?.[0][index] ?? "—"}</td>
                      <td>{status.counts?.[1][index] ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <h2>בדיקות API</h2>
            <ul>
              {routes.map((path, index) => (
                <li key={path}>
                  <bdi>
                    {path} · {checks[index]}
                  </bdi>
                </li>
              ))}
            </ul>
          </>
        )}
      </QueryState>
    </main>
  );
}
