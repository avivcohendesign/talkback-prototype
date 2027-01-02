import type { CSSProperties } from "react";
import { illustrationFor, type Illustration } from "./artwork";
import { ILLUSTRATION_COLOR, YELLOW } from "./colors";
import styles from "./TopicIcon.module.css";

export function TopicIcon({
  id,
  label,
  compact = false,
}: {
  id: string;
  label?: string;
  compact?: boolean;
}) {
  return (
    <IllustrationIcon
      name={illustrationFor(id)}
      label={label}
      compact={compact}
    />
  );
}

/** The drawing that the small icons use, where it isn't the big one's. */
const feedArt: Partial<Record<Illustration, string>> = {
  education: "reading",
  welfare: "workers",
};

const smallArt = (name: Illustration) => feedArt[name] ?? name;

/** The topic's drawing without its circle, for small navy icons in tags. */
export function topicGlyph(id: string) {
  return `${import.meta.env.BASE_URL}art/glyph/${smallArt(illustrationFor(id))}.svg`;
}

/**
 * A topic as a big circle, for choosing: grey until it is chosen, and then in
 * the colour of its icon. /art/glyph holds the drawings without their circle.
 */
export function TopicDisc({ id }: { id: string }) {
  const art = smallArt(illustrationFor(id));
  const colour = ILLUSTRATION_COLOR[art];
  return (
    <span
      className={styles.disc}
      style={
        {
          "--disc": colour,
          "--glyph": `url(/art/glyph/${art}.svg)`,
          // White doesn't show on yellow.
          "--on-disc":
            colour === YELLOW ? "var(--brand-ink)" : "var(--brand-white)",
        } as CSSProperties
      }
    />
  );
}

export function IllustrationIcon({
  name,
  label,
  compact = false,
}: {
  name: Illustration;
  label?: string;
  compact?: boolean;
}) {
  const image = compact ? smallArt(name) : name;
  return (
    <span className={compact ? styles.compact : styles.icon}>
      <img src={`/art/${image}.svg`} alt={label ?? ""} />
    </span>
  );
}
