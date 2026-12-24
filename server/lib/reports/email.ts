import { sessionSourceUrl } from "@shared/knesset";
import { reportDisclaimer, supportLine } from "@shared/reportText";
import type { ReportData } from "@shared/schemas/report";
import type { EmailMessage } from "../email";
import { escapeHtml as e } from "../html";
import { reportTitle, type ReportSession } from "./session";

const when = new Intl.DateTimeFormat("he-IL", {
  timeZone: "Asia/Jerusalem",
  dateStyle: "full",
  timeStyle: "short",
});

export const reportUrl = (origin: string, sessionId: number) =>
  `${origin}/sessions/${sessionId}/report`;

/** The report as an email, in plain text and in HTML. No PDF: the page prints. */
export function renderReportEmail(
  session: ReportSession,
  data: ReportData,
  origin: string,
): Omit<EmailMessage, "to"> {
  const committee = session.committees.name.replace(/\s+/g, " ").trim();
  const isLocked = session.session_reports?.status === "locked";
  const heading = `${isLocked ? "דו״ח" : "טיוטת דו״ח"} לקראת הדיון: ${committee}`;
  const title = reportTitle(session);
  const time = when.format(new Date(session.starts_at));
  const disclaimer = reportDisclaimer(data.participants_count);
  const url = reportUrl(origin, session.id);
  const source = sessionSourceUrl(session.committee_id, session.id);
  const notes = [
    ...(isLocked
      ? []
      : ["ההשתתפות עוד פתוחה, והדו״ח יכול להשתנות עד לחתימתו."]),
    ...(session.is_cancelled ? ["הישיבה בוטלה אחרי חתימת הדו״ח."] : []),
  ];

  const text = [
    heading,
    ...(title ? [title] : []),
    time,
    ...notes,
    "",
    ...data.ranked_points.flatMap((point) => [
      `${point.rank}. ${point.text}`,
      `   ${supportLine(point)}`,
      "",
    ]),
    disclaimer,
    "",
    `לדו״ח המלא: ${url}`,
    ...(source ? [`לעמוד הישיבה באתר הכנסת: ${source}`] : []),
  ].join("\n");

  const points = data.ranked_points.map(
    (point) =>
      `<li style="margin:0 0 16px"><div style="white-space:pre-wrap">${e(point.text)}</div>` +
      `<div style="color:#555555;font-size:14px">${e(supportLine(point))}</div></li>`,
  );
  const paragraph = (content: string) =>
    `<p style="margin:0 0 16px">${content}</p>`;
  const html = [
    "<!doctype html>",
    `<html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${e(heading)}</title></head>`,
    '<body dir="rtl" style="margin:0;padding:24px;background:#ffffff;color:#1a1a1a;font-family:Arial,sans-serif;line-height:1.5;text-align:right">',
    '<div style="max-width:640px;margin:0 auto">',
    `<h1 style="font-size:22px;margin:0 0 16px">${e(heading)}</h1>`,
    ...(title ? [paragraph(e(title))] : []),
    paragraph(e(time)),
    ...notes.map((note) => paragraph(`<strong>${e(note)}</strong>`)),
    '<ol style="padding:0 24px 0 0;margin:0 0 24px">',
    ...points,
    "</ol>",
    paragraph(`<small>${e(disclaimer)}</small>`),
    paragraph(`<a href="${e(url)}">לדו״ח המלא</a>`),
    ...(source
      ? [paragraph(`<a href="${e(source)}">לעמוד הישיבה באתר הכנסת</a>`)]
      : []),
    "</div></body></html>",
  ].join("\n");

  return { subject: heading, text, html };
}
