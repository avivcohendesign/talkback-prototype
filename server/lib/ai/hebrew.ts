/*
 * How titles and answers are compared. Published titles mix several kinds of
 * hyphens and quotation marks, and Hebrew writes short words as prefixes.
 */

/**
 * Hyphens become spaces, every kind of double quotation mark becomes `"`, and
 * repeated spaces become one.
 */
export function normalizeTitle(title: string): string {
  return title
    .replace(/[\p{Pd}\u2212]/gu, " ")
    .replace(
      /[\u201C-\u201F\u05F4\u2033\u00AB\u00BB\uFF02]|['\u2018\u2019\u05F3]{2}/g,
      '"',
    )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Finds these words or expressions, only as whole words, and also after up to
 * two prefix letters: "קרן פיצויים", "לקרן פיצויים". Group 1 is the expression
 * without the prefix.
 */
export function wholeWords(expressions: string[]): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])[ושהבכלמ]{0,2}(${expressions.join("|")})(?![\\p{L}\\p{N}])`,
    "gu",
  );
}
