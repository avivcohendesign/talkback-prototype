import { parseKnessetId } from "@shared/knesset";
import { useCallback, useEffect } from "react";
import { Link, useParams } from "react-router";
import { QueryState } from "../../components";
import { useSessionReport } from "../../features/report/hooks";
import { ReportView } from "../../features/report/ReportView";
import { toCommittee } from "../../features/report/text";
import { APP_NAME } from "../../lib/config";
import NotFoundPage from "../NotFoundPage";

/**
 * The public committee report (specs/12-committee-report.md). Owner: Track C.
 * Authors are anonymous (D-12).
 */
export default function SessionReportPage() {
  const id = parseKnessetId(useParams().id);
  const query = useSessionReport(id);
  const { refetch } = query;
  const onLockDue = useCallback(() => void refetch(), [refetch]);

  // Also the suggested file name when the report is saved as a PDF. The server
  // writes a title into this page too, so it must be reset when leaving.
  const committee = query.data?.session.committee_name;
  useEffect(() => {
    if (committee)
      document.title = `הדו״ח ${toCommittee(committee)} | ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [committee]);

  if (id === undefined) return <NotFoundPage />;

  return (
    <main>
      <p data-print="hide">
        <Link to={`/sessions/${id}`}>חזרה לישיבה</Link>
      </p>
      <QueryState query={query} what="הדו״ח">
        {(report) => <ReportView report={report} onLockDue={onLockDue} />}
      </QueryState>
    </main>
  );
}
