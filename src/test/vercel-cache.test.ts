import { describe, expect, it } from "vitest";
import config from "../../vercel.json";

describe("Vercel cache policy", () => {
  it.each(["/", "/index.html", "/login", "/home", "/documents", "/approvals/current"])(
    "disables caching for %s",
    (path) => {
      const rule = config.headers.find((entry) => new RegExp(`^${entry.source}$`).test(path));
      expect(rule?.headers.find((header) => header.key === "Cache-Control")?.value).toBe(
        "no-cache, no-store, must-revalidate",
      );
    },
  );
});