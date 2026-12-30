import type { ExplanationContent } from "@shared/schemas/explanations";
import { SITUATIONS } from "@shared/situations";
import { lettersOnly } from "@shared/text";
import { z } from "zod";
import { wholeWords } from "./hebrew";

/*
 * What may be saved from the model's answer (specs/16-personalization.md, "The
 * answer and the checks"). The prompt asks for all of this too, but only code
 * can promise it. A bad group, point or impact is dropped, so that it
 * doesn't cost the whole text. A bad main text or a bad topic does.
 */

/** What the text may rely on: the names and numbers that were published. */
export type AnswerSource = {
  committee: string;
  titles: string[];
  topicIds: string[];
};

/** The part of the answer that made it unusable. Logged, never shown. */
export type AnswerProblem = "shape" | "topics" | "on_the_table" | "points";

// Loose on purpose: only strings and lists. Everything else is checked below.
const answerShape = z.object({
  terms_explained: z.array(z.unknown()).catch([]),
  on_the_table: z.string(),
  impact: z.string().catch(""),
  topics: z.array(z.unknown()),
  points: z.array(z.unknown()).catch([]),
  situations: z.array(z.unknown()).catch([]),
});
const groupShape = z.object({
  id: z.string(),
  quote: z.string(),
  connection: z.string(),
  points: z.array(z.unknown()).catch([]),
});

const situationIds = new Set(SITUATIONS.map((situation) => situation.id));

// Promises, judgements and camps. One that is in the agenda itself is allowed.
const BLOCKED_WORDS = [
  ...`
    יפתור תפתור יפתרו לפתור ישפר תשפר ישפרו לשפר יפגע תפגע יפגעו לפגוע
    יקל תקל יקלו להקל יחזק תחזק יחזקו לחזק יחליש תחליש יחלישו להחליש
    יעזור תעזור יעזרו לעזור יועיל תועיל יועילו להועיל
    יזיק תזיק יזיקו להזיק ירוויח תרוויח ירוויחו להרוויח
    יפסיד תפסיד יפסידו להפסיד תומך תומכת תומכים תומכות
    מתנגד מתנגדת מתנגדים מתנגדות מבקרים עוול עוולה עוולות
    היסטורי היסטורית היסטוריים היסטוריות מהפכה מהפכני מהפכנית
    הרסני הרסנית הרסניים הרסניות שערורייה שערוריה
  `
    .trim()
    .split(/\s+/),
  "סוף סוף",
];
const blockedWord = wholeWords(BLOCKED_WORDS);

/**
 * This group is shown only when the agenda names Arab citizens, a place of
 * theirs, or racism. In a test the small model chose it for a bill about
 * threats, which reads as a stereotype. A town that isn't here is missed.
 */
const NAMES_ARAB_SOCIETY =
  /ערבי|דרוז|בדוא|בדווי|מוסלמ|שרעי|צ'רקס|פלסטי?ני|מיעוט|גזענות|הלאום|לא מוכרים|מזרח ירושלים|(?<!\p{L})[בלמה]?כפר(?!\p{L})|נצרת|רהט|אום אל|סח'נין|סכנין|טמרה|שפרעם|טייבה|קלנסווה/u;

/** The prompt's opening for a tour, which has nothing to choose points from. */
const TOUR_OPENING = "הוועדה יוצאת לסיור";

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

const countWords = (text: string) =>
  text.split(" ").filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** Runs of digits, where 1,500 is one number. */
const numbersIn = (text: string) =>
  text.replace(/(?<=\d),(?=\d{3}(?!\d))/g, "").match(/\d+/g) ?? [];

const blockedIn = (text: string) =>
  [...tidy(text).matchAll(blockedWord)].map((match) => match[1]);

/**
 * Whether the words are in one of these texts, which hold letters only. The
 * model copies "לחברה הערבית" as "החברה הערבית", because Hebrew drops the ה
 * after ב, כ and ל. That is still a quote.
 */
function isQuoted(words: string, texts: string[]): boolean {
  const quote = lettersOnly(words);
  if (!quote) return false;
  const forms = [quote];
  if (/^ה.{3}/u.test(quote))
    forms.push(...["ב", "כ", "ל"].map((prefix) => prefix + quote.slice(1)));
  return texts.some((text) => forms.some((form) => text.includes(form)));
}

export function checkAnswer(
  answer: unknown,
  source: AnswerSource,
):
  | {
      content: ExplanationContent;
      /** The hard terms that it says it explained. */
      terms: string[];
    }
  | { problem: AnswerProblem } {
  const parsed = answerShape.safeParse(answer);
  if (!parsed.success) return { problem: "shape" };

  const topics = z.array(z.string()).safeParse(parsed.data.topics).data ?? [];
  if (
    topics.length < 1 ||
    topics.length > 3 ||
    new Set(topics).size !== topics.length ||
    topics.some((id) => !source.topicIds.includes(id)) ||
    (topics.includes("other") && topics.length > 1)
  )
    return { problem: "topics" };

  const onTheTable = tidy(parsed.data.on_the_table);
  // The title doesn't say what the session is about. That is a good answer.
  if (!onTheTable && parsed.data.points.length === 0)
    return {
      content: {
        on_the_table: "",
        impact: "",
        topics,
        points: [],
        facts: [],
        situations: [],
      },
      terms: [],
    };

  const numbers = new Set(
    [source.committee, ...source.titles].flatMap(numbersIn),
  );
  const agendaWords = new Set(source.titles.flatMap(blockedIn));
  /** Nothing invented and nothing loaded. */
  const isClean = (text: string) =>
    numbersIn(text).every((number) => numbers.has(number)) &&
    blockedIn(text).every((word) => agendaWords.has(word));

  const isGoodText = (text: string, maxWords: number) =>
    /\p{Script=Hebrew}/u.test(text) &&
    countWords(text) <= maxWords &&
    isClean(text);

  if (!isGoodText(onTheTable, 90)) return { problem: "on_the_table" };
  const impact = tidy(parsed.data.impact);

  /** The good points of one list, each once. */
  const goodPoints = (list: unknown[]) => {
    const seen = new Set<string>();
    return list
      .filter((point) => typeof point === "string")
      .map(tidy)
      .filter((point) => {
        const letters = lettersOnly(point);
        if (
          !letters ||
          seen.has(letters) ||
          countWords(point) > 5 ||
          [...point].length > 32 ||
          !isClean(point)
        )
          return false;
        seen.add(letters);
        return true;
      });
  };

  const points = goodPoints(parsed.data.points);
  const isTour =
    onTheTable.startsWith(TOUR_OPENING) && parsed.data.points.length === 0;
  // An exhibition or a ceremony, which changes nothing for people.
  const isEvent = !impact && parsed.data.points.length === 0;
  if (points.length < 3 && !isTour && !isEvent) return { problem: "points" };

  // A committee that was set up for a group may name it when the agenda doesn't.
  const quotable = [source.committee, ...source.titles].map(lettersOnly);
  const situations: ExplanationContent["situations"] = [];
  for (const entry of isTour ? [] : parsed.data.situations.slice(0, 4)) {
    const group = groupShape.safeParse(entry).data;
    if (!group || !situationIds.has(group.id)) continue;
    if (situations.some((other) => other.id === group.id)) continue;
    if (!isQuoted(group.quote, quotable)) continue;
    if (
      group.id === "arab-society" &&
      ![source.committee, ...source.titles].some((text) =>
        NAMES_ARAB_SOCIETY.test(text),
      )
    )
      continue;
    const connection = tidy(group.connection);
    if (
      !lettersOnly(connection) ||
      countWords(connection) > 40 ||
      !isClean(connection)
    )
      continue;
    const own = goodPoints(group.points);
    situations.push({
      id: group.id,
      quote: tidy(group.quote),
      connection,
      // Fewer than three are no choice. The group keeps its connection.
      points: own.length < 3 ? [] : own.slice(0, 4),
      proposed: null,
    });
  }

  return {
    content: {
      on_the_table: onTheTable,
      // A visit by itself changes nothing for people.
      impact: !isTour && isGoodText(impact, 45) ? impact : "",
      topics,
      points: points.slice(0, 5),
      facts: [],
      situations,
    },
    terms: parsed.data.terms_explained
      .filter((term) => typeof term === "string")
      .map(tidy)
      .filter(Boolean),
  };
}
