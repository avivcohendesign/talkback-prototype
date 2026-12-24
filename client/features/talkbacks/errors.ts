import { PARTICIPATION_ERROR } from "@shared/participation";
import { ApiRequestError } from "../../lib/api";

/*
 * Failures of posting and voting, for the hooks and the components.
 */

/** A participation rule said no. The server words these for the user. */
export function isRefusal(error: unknown): error is ApiRequestError {
  return (
    error instanceof ApiRequestError &&
    Object.values<string>(PARTICIPATION_ERROR).includes(error.code)
  );
}

/** The suggestion was deleted, or its session is hidden by now. */
export function isGone(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 404;
}

/** Why it failed, in the user's words. `fallback` is for anything unknown. */
export function failureText(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError && error.status === 401)
    return "לא ניתן לאמת את ההתחברות. יש להתנתק ולהתחבר שוב.";
  return isRefusal(error) ? error.message : fallback;
}
