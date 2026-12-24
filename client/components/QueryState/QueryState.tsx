import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiRequestError } from "../../lib/api";
import { Button } from "../Button";
import { Card } from "../Card";
import { Spinner } from "../Spinner";
import styles from "./QueryState.module.css";

export type QueryStateProps<T> = {
  query: UseQueryResult<T>;
  /** What to call the thing being loaded, e.g. "הישיבות". */
  what: string;
  /** True when the loaded data counts as "nothing here". */
  isEmpty?: (data: T) => boolean;
  /** Shown when isEmpty() is true. */
  empty?: ReactNode;
  /** Draws the data. */
  children: (data: T) => ReactNode;
};

/**
 * The four states every fetched screen has - loading, failed, empty, and
 * data - in one place, so no page forgets one.
 *
 *     <QueryState query={sessionsQuery} what="הישיבות"
 *       isEmpty={(d) => d.length === 0} empty={<p>אין ישיבות השבוע.</p>}>
 *       {(sessions) => <SessionList sessions={sessions} />}
 *     </QueryState>
 *
 * A 501 from the server means "this endpoint isn't built yet" (Phase 1
 * stubs), and gets its own calm message instead of an error.
 */
export function QueryState<T>({
  query,
  what,
  isEmpty,
  empty,
  children,
}: QueryStateProps<T>) {
  if (query.isPending) {
    return (
      <div className={styles.centered}>
        <Spinner size="lg" label={`טוען את ${what}`} />
      </div>
    );
  }

  if (query.isError) {
    const error = query.error;
    if (error instanceof ApiRequestError && error.status === 401) {
      return (
        <p role="alert">לא ניתן לאמת את ההתחברות. יש להתנתק ולהתחבר שוב.</p>
      );
    }
    if (error instanceof ApiRequestError && error.code === "not_implemented") {
      return (
        <Card padding="lg">
          <p className={styles.muted}>המסך הזה עדיין בבנייה. בקרוב!</p>
        </Card>
      );
    }
    if (error instanceof ApiRequestError && error.status === 404) {
      return (
        <Card padding="lg">
          <p role="alert">לא מצאנו את {what}.</p>
        </Card>
      );
    }
    return (
      <Card padding="lg">
        <p role="alert">לא הצלחנו לטעון את {what}.</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          לנסות שוב
        </Button>
      </Card>
    );
  }

  if (isEmpty?.(query.data)) {
    return (
      <Card padding="lg">
        <div className={styles.muted}>
          {empty ?? <p>אין כאן כלום עדיין.</p>}
        </div>
      </Card>
    );
  }

  return <>{children(query.data)}</>;
}
