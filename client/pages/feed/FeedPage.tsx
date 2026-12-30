import { TopicIcon } from "../../features/topics/TopicIcon";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "../../lib/auth";
import { MINE_FEED_PATH } from "../../lib/returnPath";
import { usePreferences } from "../../features/preferences/hooks";
import { Button, Checkbox, QueryState, Tabs } from "../../components";
import { useCommittees } from "../../features/committees/hooks";
import { useSessions } from "../../features/sessions/hooks";
import { FreshnessNotice } from "../../features/sessions/FreshnessNotice";
import { SessionList } from "../../features/sessions/SessionCard";
import { useTopics } from "../../features/topics/hooks";
import { defaultFeedFilters } from "./filters";
import { EmptyPoster } from "../EmptyPoster";
import styles from "./FeedPage.module.css";

function FeedDate({ value }: { value: string }) {
  return (
    <time dateTime={value} dir="ltr">
      {value.split("-").reverse().join(".")}
    </time>
  );
}

/** "2027-01-03" and "2027-01-10" → "3-10/1/27". */
function weekRange(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const end = `${td}/${tm}/${String(ty).slice(2)}`;
  if (fy === ty && fm === tm) return `${fd}-${end}`;
  return `${fd}/${fm}-${end}`;
}

export default function FeedPage() {
  // The tab is in the address, so that a notification can link to it.
  const [searchParams, setSearchParams] = useSearchParams();
  const mine = searchParams.get("view") === "mine";
  const setMine = (next: boolean) =>
    setSearchParams(
      (params) => {
        if (next) params.set("view", "mine");
        else params.delete("view");
        return params;
      },
      { replace: true },
    );
  const { user, loading } = useAuth();
  const preferences = usePreferences({ enabled: mine && !loading });
  const hasInterests = Boolean(
    preferences.data?.topic_ids.length ||
    preferences.data?.committee_ids.length,
  );
  const [filters, setFilters] = useState(defaultFeedFilters);
  const { from, to, committee, topicIds } = filters;
  const committees = useCommittees();
  const topics = useTopics();
  const selectedCommittee = committees.data?.find(
    (row) => String(row.id) === committee,
  );
  const invalidRange = Boolean(from && to && from > to);
  const query = useSessions(
    {
      mine: mine || undefined,
      from: from || undefined,
      to: to || undefined,
      committee_id: committee ? [Number(committee)] : undefined,
      topic_id: topicIds.length ? topicIds : undefined,
    },
    { enabled: !invalidRange && (!mine || hasInterests) },
  );

  const results = invalidRange ? (
    <p role="alert">תאריך הסיום קודם לתאריך ההתחלה.</p>
  ) : (
    <QueryState
      query={query}
      what="הישיבות"
      isEmpty={(sessions) => sessions.length === 0}
      empty={
        <EmptyPoster title="אין ישיבות כאלה">
          אין ישיבות שמתאימות לסינון שנבחר. אפשר לשנות את הסינון ולנסות שוב.
        </EmptyPoster>
      }
    >
      {(sessions) => (
        <SessionList
          sessions={sessions}
          asOf={query.dataUpdatedAt}
          topics={topics.data}
          pickDay
        />
      )}
    </QueryState>
  );
  return (
    <main className={styles.feed}>
      <header className={styles.banner}>
        <h1>
          השבוע <span>בכנסת</span>
        </h1>
        <div className={styles.summary}>
          {/* Design (Dec 30, "פלואו מעודכן"): "שבוע פרלמנטרי 3-10/1/27". */}
          {from && to ? (
            <>
              שבוע פרלמנטרי{" "}
              <bdi dir="ltr">
                {weekRange(from, to)}
              </bdi>
            </>
          ) : from ? (
            <>
              מתאריך <FeedDate value={from} />
            </>
          ) : to ? (
            <>
              עד <FeedDate value={to} />
            </>
          ) : (
            "כל התאריכים"
          )}
          {!invalidRange &&
            (!mine || (user && hasInterests && !loading)) &&
            query.isSuccess && (
              <span>
                {" "}
                ·{" "}
                {query.data.length === 1
                  ? "ישיבה אחת"
                  : `${query.data.length} ישיבות`}
              </span>
            )}
        </div>
      </header>
      <Tabs
        variant="editorial"
        className={styles.views}
        value={mine ? "mine" : "all"}
        onValueChange={(value) => setMine(value === "mine")}
      >
        <Tabs.List aria-label="תצוגת ישיבות">
          <Tabs.Tab value="all">הכול</Tabs.Tab>
          <Tabs.Tab value="mine">שלי</Tabs.Tab>
        </Tabs.List>
        <details className={styles.filtersPanel}>
          <summary>
            <InterfaceIcon name="filter" />
            סינון
            {(committee || topicIds.length > 0) &&
              ` (${topicIds.length + Number(Boolean(committee))})`}
          </summary>
          <div className={styles.filters}>
            <label>
              ועדה
              <select
                value={committee}
                onChange={(event) =>
                  setFilters({ ...filters, committee: event.target.value })
                }
              >
                <option value="">כל הוועדות</option>
                {committees.data?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                    {row.is_demo ? " · הדגמה" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              מתאריך
              <input
                type="date"
                value={from}
                onChange={(event) =>
                  setFilters({ ...filters, from: event.target.value })
                }
              />
            </label>
            <label>
              עד תאריך
              <input
                type="date"
                value={to}
                onChange={(event) =>
                  setFilters({ ...filters, to: event.target.value })
                }
              />
            </label>
            <Button
              variant="editorial"
              onClick={() => setFilters(defaultFeedFilters())}
            >
              איפוס סינון
            </Button>
          </div>
          {selectedCommittee && (
            <p className={styles.selection}>
              ועדה שנבחרה: {selectedCommittee.name}
            </p>
          )}
          {topics.data?.length ? (
            <details className={styles.topics}>
              <summary>נושאים ({topicIds.length})</summary>
              <fieldset className={styles.options}>
                <legend>
                  סינון לפי נושאים · הישיבות יתאימו לפחות לאחד מהנושאים שנבחרו
                </legend>
                {topics.data.map((topic) => (
                  <Checkbox
                    variant="tile"
                    key={topic.id}
                    checked={topicIds.includes(topic.id)}
                    onCheckedChange={(checked) =>
                      setFilters({
                        ...filters,
                        topicIds: checked
                          ? [...topicIds, topic.id]
                          : topicIds.filter((id) => id !== topic.id),
                      })
                    }
                  >
                    <TopicIcon id={topic.id} compact />
                    {topic.name_he}
                  </Checkbox>
                ))}
              </fieldset>
            </details>
          ) : null}
        </details>
        {committees.isError && (
          <p role="status">רשימת הוועדות אינה זמינה לסינון.</p>
        )}
        {topics.isPending && <p role="status">טוענים נושאים…</p>}
        {topics.isError && <p role="status">לא ניתן לטעון את רשימת הנושאים.</p>}

        <Tabs.Panel className={styles.panel} value="all">
          {!mine && results}
        </Tabs.Panel>
        <Tabs.Panel className={styles.panel} value="mine">
          {mine &&
            (loading ? (
              <p role="status">בודקים את מצב ההתחברות…</p>
            ) : !user ? (
              <p>
                כדי לראות ישיבות לפי תחומי העניין שלך,{" "}
                <Link to="/signin" state={{ from: MINE_FEED_PATH }}>
                  יש להתחבר
                </Link>
                .
              </p>
            ) : (
              <>
                {hasInterests && (
                  <p className={styles.intro}>
                    <Link to="/mine">עריכת תחומי עניין</Link>
                  </p>
                )}
                <QueryState
                  query={preferences}
                  what="תחומי העניין"
                  isEmpty={() => !hasInterests}
                  empty={
                    <>
                      <p>עדיין לא בחרת נושאים או ועדות למעקב.</p>
                      <div className={styles.actions}>
                        <Button
                          variant="editorial"
                          nativeButton={false}
                          render={<Link to="/mine" />}
                        >
                          בחירת תחומי עניין
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => setMine(false)}
                        >
                          לכל הישיבות
                        </Button>
                      </div>
                    </>
                  }
                >
                  {() => results}
                </QueryState>
              </>
            ))}
        </Tabs.Panel>
      </Tabs>
      {/* Design (Dec 29): the freshness note sits at the end of the page. */}
      <FreshnessNotice />
    </main>
  );
}
