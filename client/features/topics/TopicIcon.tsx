import { illustrationFor, type Illustration } from "./artwork";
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

const feedArt: Partial<Record<Illustration, string>> = {
  education: "reading",
  security: "disc",
  welfare: "equal",
};

export function IllustrationIcon({
  name,
  label,
  compact = false,
}: {
  name: Illustration;
  label?: string;
  compact?: boolean;
}) {
  const image = compact ? (feedArt[name] ?? name) : name;
  return (
    <span className={compact ? styles.compact : styles.icon}>
      <img src={`/art/${image}.svg`} alt={label ?? ""} />
      {image === "disc" && (
        <img className={styles.helmet} src="/art/helmet.svg" alt="" />
      )}
    </span>
  );
}
