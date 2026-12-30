import type { Topic } from "@shared/schemas/topics";
import { Checkbox } from "../../components";
import { TopicDisc } from "./TopicIcon";
import styles from "./TopicPicker.module.css";

/**
 * The topics as big circles, in onboarding and in the Personal Area. The caller
 * puts a named group around it.
 */
export function TopicPicker({
  topics,
  chosen,
  disabled = false,
  onChange,
}: {
  topics: Topic[];
  chosen: string[];
  disabled?: boolean;
  onChange: (id: string, isChosen: boolean) => void;
}) {
  return (
    <div className={styles.grid}>
      {topics.map((topic) => (
        <Checkbox
          variant="disc"
          key={topic.id}
          checked={chosen.includes(topic.id)}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(topic.id, checked)}
        >
          <TopicDisc id={topic.id} />
          {topic.name_he}
        </Checkbox>
      ))}
    </div>
  );
}
