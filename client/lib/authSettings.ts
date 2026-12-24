import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  SUPABASE_ENABLED,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "./config";

const authSettings = z.object({
  external: z.object({ email: z.boolean(), google: z.boolean() }),
  disable_signup: z.boolean(),
  mailer_autoconfirm: z.boolean().optional(),
});

export function useAuthSettings() {
  return useQuery({
    queryKey: ["auth-settings"],
    enabled: SUPABASE_ENABLED,
    queryFn: async ({ signal }) => {
      const response = await fetch(new URL("/auth/v1/settings", SUPABASE_URL), {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
        signal,
      });
      if (!response.ok)
        throw new Error("Could not read authentication settings.");
      return authSettings.parse(await response.json());
    },
  });
}

export function authErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  switch (code) {
    case "invalid_credentials":
      return "כתובת המייל או הסיסמה שגויות.";
    case "email_not_confirmed":
      return "יש לאמת את כתובת המייל לפני ההתחברות.";
    case "email_exists":
    case "user_already_exists":
      return "אם כבר יש לך חשבון, אפשר לעבור למסך ההתחברות.";
    case "weak_password":
      return "הסיסמה אינה עומדת בדרישות האבטחה.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "התקבלו יותר מדי בקשות. אפשר לנסות שוב בהמשך.";
    case "signup_disabled":
      return "הרשמה לחשבונות חדשים אינה זמינה כרגע.";
    case "email_provider_disabled":
      return "התחברות במייל אינה זמינה כרגע.";
    case "provider_disabled":
      return "התחברות עם Google עדיין אינה מופעלת.";
    default:
      return "פעולת ההתחברות לא הושלמה. אפשר לנסות שוב.";
  }
}
