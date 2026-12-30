import { parseKnessetId } from "@shared/knesset";
import { useParams } from "react-router";
import { ExplanationPanel } from "../../features/explanations/ExplanationPanel";
import { SessionHeader } from "../../features/sessions/SessionHeader";
import { useSessionTalkbacks } from "../../features/talkbacks/hooks";
import { SuggestionProvider } from "../../features/talkbacks/SuggestionProvider";
import { TalkbackPanel } from "../../features/talkbacks/TalkbackPanel";
import NotFoundPage from "../NotFoundPage";
import styles from "./SessionDetailPage.module.css";

/**
 * One session. The only screen all three tracks contribute to, so it is a
 * FRAME with three slots (D-9). Each slot lives in its owner's feature
 * folder; tracks edit their slot, not this file.
 *
 *   SessionHeader     Track A   features/sessions/
 *   ExplanationPanel  Track B   features/explanations/
 *   TalkbackPanel     Track C   features/talkbacks/
 *
 * SuggestionProvider lets a point of the explanation start a suggestion.
 *
 * Design (Dec 30, "פלואו מעודכן"): one long page, no tabs. Under the banner,
 * cream panels on white: the agenda, "על מה מדברים?", a navy block with how
 * many people took part, "נקודות לחשיבה", then the talkbacks. The writing bar
 * stays at the bottom of the screen.
 */
export default function SessionDetailPage() {
  const id = parseKnessetId(useParams().id);
  if (id === undefined) return <NotFoundPage />;

  return (
    <SuggestionProvider key={id} sessionId={id}>
      <main className={styles.page}>
        <SessionHeader sessionId={id} part="banner" />
        <div className={styles.flow}>
          <SessionHeader sessionId={id} part="agenda" />
          <ExplanationPanel sessionId={id} part="about" />
          <Participants sessionId={id} />
          <ExplanationPanel sessionId={id} part="points" />
          <TalkbackPanel sessionId={id} />
        </div>
      </main>
    </SuggestionProvider>
  );
}

/**
 * Design: "84 · אזרחים הביעו את עמדתם לקראת הוועדה". In the demo the number is
 * the talkbacks plus every vote on them.
 */
function Participants({ sessionId }: { sessionId: number }) {
  const { data } = useSessionTalkbacks(sessionId);
  if (!data) return null;
  const count = data.talkbacks.reduce(
    (sum, t) => sum + 1 + t.support_count + t.oppose_count + t.unsure_count,
    0,
  );
  if (!count) return null;
  return (
    <section className={styles.count} aria-label="השתתפות">
      <p className={styles.number}>{count.toLocaleString("he")}</p>
      <p>אזרחים הביעו את עמדתם לקראת הוועדה</p>
    </section>
  );
}
