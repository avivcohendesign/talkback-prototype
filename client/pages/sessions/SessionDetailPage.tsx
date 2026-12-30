import { parseKnessetId } from "@shared/knesset";
import { useLocation, useParams } from "react-router";
import { useState } from "react";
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
  // Design (demo, Dec 30): two tabs under the banner. "מה בדיון" is the
  // agenda and the explanation; "טוקבקים" is the talkbacks. A link ending in
  // #talkbacks opens on the talkbacks.
  const { hash } = useLocation();
  const [tab, setTab] = useState<"about" | "talkbacks">(
    hash === "#talkbacks" ? "talkbacks" : "about",
  );
  if (id === undefined) return <NotFoundPage />;

  return (
    <main className={styles.page}>
      <SessionHeader sessionId={id} part="banner" />
      <div className={styles.tabs} role="tablist" aria-label="חלקי הישיבה">
        <button
          type="button"
          role="tab"
          id="session-tab-about"
          aria-controls="session-panel-about"
          aria-selected={tab === "about"}
          className={styles.tab}
          onClick={() => setTab("about")}
        >
          מה בדיון
        </button>
        <button
          type="button"
          role="tab"
          id="session-tab-talkbacks"
          aria-controls="session-panel-talkbacks"
          aria-selected={tab === "talkbacks"}
          className={styles.tab}
          onClick={() => setTab("talkbacks")}
        >
          טוקבקים
        </button>
      </div>
      {/* Both panels stay mounted, so a draft or a vote isn't lost on switching. */}
      <div
        role="tabpanel"
        id="session-panel-about"
        aria-labelledby="session-tab-about"
        hidden={tab !== "about"}
        className={styles.context}
      >
        <SessionHeader sessionId={id} part="agenda" />
        <Separator />
        <ExplanationPanel sessionId={id} />
      </div>
      <div
        role="tabpanel"
        id="session-panel-talkbacks"
        aria-labelledby="session-tab-talkbacks"
        hidden={tab !== "talkbacks"}
        className={styles.talkbacks}
      >
        <TalkbackPanel sessionId={id} />
      </div>
    </main>
  );
}
