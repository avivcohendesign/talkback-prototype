import { z } from "zod";

/*
 * Votes on talkbacks (Track C). 3-way (S-3). A vote can be changed (PUT, an
 * upsert) and removed (DELETE). Voting on your own talkback is forbidden
 * (D-14).
 */

export const voteValueSchema = z.enum(["support", "oppose", "unsure"], {
  error: "יש לבחור: תומך/ת, מתנגד/ת או לא בטוח/ה",
});

/** PUT /api/talkbacks/:id/vote */
export const castVoteSchema = z.object({ vote: voteValueSchema });

export type VoteValue = z.infer<typeof voteValueSchema>;
export type CastVoteInput = z.infer<typeof castVoteSchema>;
