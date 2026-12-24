import {
  addDays,
  israelDayRange,
  israelToday,
  KNESSET_ODATA_BASE,
  KNESSET_STATUS,
  SESSION_TYPE,
} from "@shared/knesset";
import { z } from "zod";
import type {
  CommitteeUpsert,
  SessionItemUpsert,
  SessionUpsert,
} from "./types";

const id = z.number().int().positive().max(2147483647);
const integer = z.number().int();
const date = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value).toISOString());
const name = z.string().trim().min(1);
const committees = z.object({
  Id: id,
  Name: name,
  KnessetNum: id,
  CommitteeTypeID: integer.nullable(),
  CommitteeTypeDesc: z.string().nullable(),
  CategoryDesc: z.string().nullable(),
  ParentCommitteeID: integer.nullable(),
  StartDate: date.nullable(),
  FinishDate: date.nullable(),
  LastUpdatedDate: date.nullable(),
});
const sessions = z.object({
  Id: id,
  CommitteeID: id,
  KnessetNum: id,
  Number: integer.nullable(),
  StartDate: date,
  FinishDate: date.nullable(),
  Location: z.string().nullable(),
  Note: z.string().nullable(),
  StatusID: integer,
  TypeID: integer,
  LastUpdatedDate: date.nullable(),
});
const items = z.object({
  Id: id,
  CommitteeSessionID: id,
  ItemID: integer,
  Ordinal: integer,
  Name: name,
  ItemTypeID: integer,
  StatusID: integer.nullable(),
  LastUpdatedDate: date.nullable(),
});

export function chunks<T>(rows: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let offset = 0; offset < rows.length; offset += size) {
    groups.push(rows.slice(offset, offset + size));
  }
  return groups;
}

async function readPageBody(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512 * 1024) {
        await reader.cancel();
        throw new Error("Knesset page exceeds size limit");
      }
      text += decoder.decode(value, { stream: true });
    }
    try {
      return JSON.parse(text + decoder.decode());
    } catch {
      return null;
    }
  } finally {
    reader.releaseLock();
  }
}

async function readPages<T>(
  fetcher: typeof fetch,
  entity: string,
  filter: string,
  schema: z.ZodType<T>,
  select: string,
) {
  const endpoint = new URL(entity, KNESSET_ODATA_BASE);
  const first = new URL(endpoint);
  first.search = new URLSearchParams({
    $filter: filter,
    $select: select,
    $orderby: "Id",
    $count: "true",
  }).toString();
  const page = z.object({
    value: z.array(schema),
    "@odata.nextLink": z.string().optional(),
    "@odata.count": z.number().int().nonnegative().optional(),
  });
  const rows: T[] = [];
  const seen = new Set<string>();
  let expectedCount: number | undefined;
  let url: URL | undefined = first;
  while (url) {
    if (
      url.origin !== endpoint.origin ||
      url.pathname !== endpoint.pathname ||
      seen.has(url.href)
    ) {
      throw new Error("Invalid Knesset pagination link");
    }
    seen.add(url.href);
    const response = await fetcher(url, {
      headers: { Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      throw new Error(`Knesset ${entity}: HTTP ${response.status}`);
    const result = page.safeParse(await readPageBody(response));
    if (!result.success)
      throw new Error(
        `Invalid Knesset ${entity} data at ${result.error.issues[0]?.path.join(".")}`,
      );
    const count = result.data["@odata.count"];
    if (seen.size === 1) expectedCount = count;
    if (
      expectedCount === undefined ||
      (count !== undefined && count !== expectedCount)
    ) {
      throw new Error(`Missing or inconsistent Knesset count: ${entity}`);
    }
    if (expectedCount > 3_000)
      throw new Error(`Knesset entity exceeds row limit: ${entity}`);
    rows.push(...result.data.value);
    if (rows.length > expectedCount)
      throw new Error(`Inconsistent Knesset page size: ${entity}`);
    const next: string | undefined = result.data["@odata.nextLink"];
    url = next ? new URL(next, url) : undefined;
  }
  if (rows.length !== expectedCount) {
    throw new Error(`Incomplete Knesset data: ${entity}`);
  }
  return rows;
}

export async function collectKnesset(fetcher: typeof fetch, now: Date) {
  const dates = await readPages(
    fetcher,
    "KNS_KnessetDates",
    "IsCurrent eq true",
    z.object({ KnessetNum: id }),
    "KnessetNum",
  );
  const numbers = [...new Set(dates.map((row) => row.KnessetNum))];
  if (numbers.length !== 1)
    throw new Error("Could not identify the current Knesset");
  const knessetNum = numbers[0];
  const scope = `KnessetNum eq ${knessetNum}`;
  const committeeRows: CommitteeUpsert[] = (
    await readPages(
      fetcher,
      "KNS_Committee",
      scope,
      committees,
      Object.keys(committees.shape).join(","),
    )
  ).map((row) => ({
    id: row.Id,
    knesset_num: row.KnessetNum,
    name: row.Name,
    type_id: row.CommitteeTypeID,
    type_desc: row.CommitteeTypeDesc,
    category_desc: row.CategoryDesc,
    parent_committee_id: row.ParentCommitteeID,
    start_date: row.StartDate,
    finish_date: row.FinishDate,
    source_updated_at: row.LastUpdatedDate,
  }));
  const from = addDays(israelToday(now), -7);
  const { start } = israelDayRange(from);
  const sourceSessions = await readPages(
    fetcher,
    "KNS_CommitteeSession",
    `${scope} and StartDate ge ${start.toISOString()}`,
    sessions,
    Object.keys(sessions.shape).join(","),
  );
  const committeeIds = new Set(committeeRows.map((row) => row.id));
  if (
    committeeIds.size !== committeeRows.length ||
    committeeRows.some((row) => row.knesset_num !== knessetNum)
  ) {
    throw new Error("Invalid Knesset committee scope");
  }
  if (
    new Set(sourceSessions.map((row) => row.Id)).size !==
      sourceSessions.length ||
    sourceSessions.some(
      (row) =>
        row.KnessetNum !== knessetNum ||
        Date.parse(row.StartDate) < start.getTime(),
    )
  ) {
    throw new Error("Invalid Knesset session scope");
  }
  const unmapped: string[] = [];
  const sessionRows: SessionUpsert[] = [];
  for (const row of sourceSessions) {
    const knownType =
      row.TypeID === SESSION_TYPE.OPEN ||
      row.TypeID === SESSION_TYPE.CLASSIFIED;
    const knownStatus =
      row.StatusID === KNESSET_STATUS.ACTIVE ||
      row.StatusID === KNESSET_STATUS.CANCELLED;
    if (!knownType) {
      unmapped.push(`Session ${row.Id}: unknown type ${row.TypeID}`);
    }
    if (!knownStatus)
      unmapped.push(`Session ${row.Id}: unknown status ${row.StatusID}`);
    if (!committeeIds.has(row.CommitteeID)) {
      unmapped.push(`Session ${row.Id}: unknown committee ${row.CommitteeID}`);
      continue;
    }
    const isPublic = row.TypeID === SESSION_TYPE.OPEN && knownStatus;
    sessionRows.push({
      id: row.Id,
      committee_id: row.CommitteeID,
      knesset_num: row.KnessetNum,
      number: row.Number,
      starts_at: row.StartDate,
      finished_at: row.FinishDate,
      location: isPublic ? row.Location : null,
      note: isPublic ? row.Note : null,
      knesset_status_id: row.StatusID,
      is_classified: row.TypeID === SESSION_TYPE.CLASSIFIED,
      snapshot_public: isPublic,
      source_updated_at: row.LastUpdatedDate,
    });
  }
  const agendaRows: SessionItemUpsert[] = [];
  const itemIds = new Set<number>();
  for (const group of chunks(
    sessionRows.filter((row) => row.snapshot_public).map((row) => row.id),
    40,
  )) {
    const rows = await readPages(
      fetcher,
      "KNS_CmtSessionItem",
      `CommitteeSessionID in (${group.join(",")})`,
      items,
      Object.keys(items.shape).join(","),
    );
    const groupIds = new Set(group);
    for (const row of rows) {
      if (itemIds.has(row.Id))
        throw new Error("Duplicate Knesset agenda item ID");
      itemIds.add(row.Id);
      if (!groupIds.has(row.CommitteeSessionID))
        throw new Error("Knesset agenda item outside requested scope");
      agendaRows.push({
        id: row.Id,
        session_id: row.CommitteeSessionID,
        item_id: row.ItemID,
        ordinal: row.Ordinal,
        name: row.Name,
        item_type_id: row.ItemTypeID,
        item_status_id: row.StatusID,
        removed_at: null,
        source_updated_at: row.LastUpdatedDate,
      });
    }
  }
  return {
    knesset_num: knessetNum,
    committees: committeeRows,
    sessions: sessionRows,
    items: agendaRows,
    unmapped,
    counts: {
      committees: committeeRows.length,
      fetched_sessions: sourceSessions.length,
      sessions: sessionRows.length,
      upcoming: sessionRows.filter(
        (row) => Date.parse(row.starts_at) > now.getTime(),
      ).length,
      upcoming_public_active: sessionRows.filter(
        (row) =>
          row.snapshot_public &&
          row.knesset_status_id === KNESSET_STATUS.ACTIVE &&
          Date.parse(row.starts_at) > now.getTime(),
      ).length,
      items: agendaRows.length,
      cancelled: sourceSessions.filter(
        (row) => row.StatusID === KNESSET_STATUS.CANCELLED,
      ).length,
      classified: sourceSessions.filter(
        (row) => row.TypeID === SESSION_TYPE.CLASSIFIED,
      ).length,
    },
  };
}

// OData has no snapshot token. Compare complete reads before making
// absence meaningful. Keep deterministic ordering even if the server
// changes page boundaries between the reads.
export async function collectStableKnesset(fetcher: typeof fetch, now: Date) {
  const read = async () => {
    const snapshot = await collectKnesset(fetcher, now);
    for (const rows of [
      snapshot.committees,
      snapshot.sessions,
      snapshot.items,
    ]) {
      rows.sort((a, b) => a.id - b.id);
    }
    const comparable = JSON.stringify(snapshot);
    if (new TextEncoder().encode(comparable).byteLength > 1_000_000)
      throw new Error("Knesset snapshot too large");
    return { snapshot, comparable };
  };
  const first = await read();
  const second = await read();
  if (first.comparable !== second.comparable) {
    throw new Error("Knesset snapshot changed during collection");
  }
  return second.snapshot;
}
