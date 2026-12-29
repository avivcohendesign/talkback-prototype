import type { CSSProperties } from "react";

/** Design: every committee keeps one colour from the palette, so it can be
 *  recognised at a glance: a small square on session cards, its number in the
 *  committee list and its banner. Picked by id, the same everywhere. */
const PALETTE = [
  { bg: "var(--brand-blue)", ink: "var(--brand-cream)" },
  { bg: "var(--brand-coral)", ink: "var(--brand-ink)" },
  { bg: "var(--brand-pink)", ink: "var(--brand-ink)" },
  { bg: "var(--brand-yellow)", ink: "var(--brand-ink)" },
  { bg: "var(--brand-green)", ink: "var(--brand-cream)" },
] as const;

export function committeeColor(id: number) {
  return PALETTE[Math.abs(id) % PALETTE.length];
}

/** As CSS custom properties: --committee and --committee-ink. */
export function committeeStyle(id: number) {
  const { bg, ink } = committeeColor(id);
  return { "--committee": bg, "--committee-ink": ink } as CSSProperties;
}
