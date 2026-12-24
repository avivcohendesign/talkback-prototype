import type { SessionReport } from "@shared/schemas/report";
import { sessionIdParamSchema } from "@shared/schemas/sessions";
import type { Context } from "hono";
import type { AppEnv } from "../env";
import { escapeHtml } from "../lib/html";
import { reportUrl } from "../lib/reports/email";
import { loadReport } from "../lib/reports/load";
import { createAdminClient } from "../lib/supabase";

/*
 * GET /sessions/:id/report - the browser app's page, with a title and a link
 * preview for this report. Apps that show previews don't run JavaScript, so the
 * Worker writes the tags into index.html.
 *
 * The caller is never identified here, so the tags can't say anything personal.
 * Any problem returns the plain page: the app shows its own error.
 */

function shorten(text: string, max: number) {
  const characters = [...text.replace(/\s+/g, " ").trim()];
  return characters.length > max
    ? `${characters
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`
    : characters.join("");
}

function previewOf({ state, session, participants_count, top }: SessionReport) {
  const committee = shorten(session.committee_name, 80);
  switch (state) {
    case "locked":
      return {
        title: `הדו״ח לקראת הדיון: ${committee}`,
        description: `${participants_count} אזרחים השתתפו. הנקודה המובילה: ${shorten(top[0]?.text ?? "", 140)}`,
      };
    case "live_draft":
      return {
        title: `טיוטה חיה של הדו״ח: ${committee}`,
        description: `${participants_count} אזרחים כבר משתתפים. אפשר עוד להצביע ולהשפיע על הנקודות שייכנסו לדו״ח.`,
      };
    case "early_draft":
      return {
        title: `הדו״ח מתחיל להיבנות: ${committee}`,
        description:
          "אפשר להציע נקודות לדיון ולהצביע. הנקודות המובילות ייכנסו לדו״ח לוועדה.",
      };
    case "insufficient_data":
      return {
        title: `דו״ח לוועדה: ${committee}`,
        description: "לישיבה הזו לא הופק דו״ח.",
      };
  }
}

export async function reportPage(c: Context<AppEnv>) {
  if (!c.env.ASSETS) return c.notFound();
  const page = await c.env.ASSETS.fetch(new Request(c.req.url));
  const id = sessionIdParamSchema.safeParse(c.req.param());
  if (!id.success || !page.ok) return page;

  const { origin } = new URL(c.req.url);
  let report: SessionReport | null;
  try {
    report = await loadReport(c.env, createAdminClient(c.env), id.data.id, {
      origin,
    });
  } catch {
    console.error("report preview failed");
    return page;
  }
  if (!report) return page;

  const { title, description } = previewOf(report);
  const tags = [
    `name="description" content="${escapeHtml(description)}"`,
    `property="og:title" content="${escapeHtml(title)}"`,
    `property="og:description" content="${escapeHtml(description)}"`,
    'property="og:type" content="article"',
    `property="og:url" content="${escapeHtml(reportUrl(origin, id.data.id))}"`,
    `property="og:image" content="${escapeHtml(origin)}/og-report.jpg"`,
    'property="og:image:width" content="1200"',
    'property="og:image:height" content="630"',
    'property="og:site_name" content="טוקבק"',
    'property="og:locale" content="he_IL"',
    'name="twitter:card" content="summary_large_image"',
  ]
    .map((attributes) => `<meta ${attributes}>`)
    .join("");

  const preview = new HTMLRewriter()
    .on("title", {
      element(element) {
        element.setInnerContent(`${title} | טוקבק`);
      },
    })
    .on("head", {
      element(element) {
        element.append(tags, { html: true });
      },
    })
    .transform(page);
  const headers = new Headers(preview.headers);
  // The ETag is the file's, and the file doesn't change with the report.
  headers.delete("ETag");
  headers.set("Cache-Control", "no-cache");
  return new Response(preview.body, { status: preview.status, headers });
}
