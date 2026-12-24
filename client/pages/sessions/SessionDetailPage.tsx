import { parseKnessetId } from "@shared/knesset";
import { useParams } from "react-router";
import { Separator } from "../../components";
import { ExplanationPanel } from "../../features/explanations/ExplanationPanel";
import { SessionHeader } from "../../features/sessions/SessionHeader";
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
 */
export default function SessionDetailPage() {
  const id = parseKnessetId(useParams().id);
  if (id === undefined) return <NotFoundPage />;

  return (
    <main className={styles.page}>
      <div className={styles.context}>
        <SessionHeader sessionId={id} />
        <Separator />
        <ExplanationPanel sessionId={id} />
      </div>
      <TalkbackPanel sessionId={id} />
    </main>
  );
}
