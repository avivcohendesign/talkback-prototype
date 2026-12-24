/*
 * The email provider interface (D-7). Track C owns this folder.
 *
 * Route code depends only on this interface. The real provider comes in a
 * later phase, chosen by EMAIL_PROVIDER.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface EmailProvider {
  /** The name stored in report_deliveries.provider, e.g. "mock". */
  readonly name: string;
  /** Sends one message. Throws if it could not be sent. */
  send(message: EmailMessage): Promise<{ id: string }>;
}
