import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";

declare const __LOCAL_DEV__: boolean;

export const localDiagnosticsOnly = createMiddleware<AppEnv>(
  async (c, next) => {
    if (
      typeof __LOCAL_DEV__ === "undefined" ||
      !__LOCAL_DEV__ ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(c.req.url).hostname)
    ) {
      return fail(c, 404, "not_found", "Not found.");
    }
    c.header("Cache-Control", "no-store");
    await next();
  },
);
