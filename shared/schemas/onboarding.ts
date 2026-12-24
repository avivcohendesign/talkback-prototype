import { z } from "zod";

/*
 * First-run onboarding (Track C, specs/15-onboarding.md): whether this person
 * finished it.
 *   GET  /api/me/onboarding
 *   POST /api/me/onboarding/complete   (no body)
 */

export const onboardingStateSchema = z.object({
  /** When the flow was finished or skipped to its end. Null: not yet. */
  completed_at: z.string().nullable(),
});

export type OnboardingState = z.infer<typeof onboardingStateSchema>;
