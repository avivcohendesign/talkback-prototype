import { useId, useState } from "react";
import { SituationPicker } from "../personalization/SituationPicker";
import { useSituations } from "../personalization/useSituations";
import { ChoiceStep } from "./ChoiceStep";
import { changedChoices } from "./steps";
import {
  CHOOSE_SITUATIONS,
  CONTINUE,
  FINISH,
  SITUATIONS_NOTE,
  SITUATIONS_TEXT,
  SITUATIONS_TITLE,
} from "./text";

/**
 * "מה מתאר אותך?" (specs/16-personalization.md). The choices are saved on this
 * device by "המשך", and nothing is sent anywhere. "דילוג" changes nothing.
 */
export function SituationsStep({
  isLast,
  onDone,
}: {
  isLast: boolean;
  onDone: () => void;
}) {
  const titleId = useId();
  const { chosen, choose } = useSituations();
  // Starts from what is marked already, also in the box that stays closed.
  const [draft, setDraft] = useState<string[] | null>(null);
  const selected = draft ?? chosen;
  const changes = changedChoices(chosen, selected);

  return (
    <ChoiceStep
      titleId={titleId}
      title={SITUATIONS_TITLE}
      text={SITUATIONS_TEXT}
      colour="red"
      next={{
        label:
          !selected.length && !changes.length
            ? CHOOSE_SITUATIONS
            : isLast
              ? FINISH
              : CONTINUE,
        disabled: !selected.length && !changes.length,
        onClick: () => {
          for (const { id, isChosen } of changes) choose(id, isChosen);
          onDone();
        },
      }}
      onSkip={onDone}
    >
      <div role="group" aria-labelledby={titleId}>
        <SituationPicker
          chosen={selected}
          onChange={(id, isChosen) =>
            setDraft(
              isChosen
                ? [...selected, id]
                : selected.filter((other) => other !== id),
            )
          }
        />
      </div>
      <p>{SITUATIONS_NOTE}</p>
    </ChoiceStep>
  );
}
