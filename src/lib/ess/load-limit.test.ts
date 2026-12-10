import { describe, expect, it } from "vitest";
import { withLoadLimit } from "./payroll-data";

describe("Payroll load limit", () => {
  it("turns a request that never finishes into an error", async () => {
    await expect(withLoadLimit(new Promise(() => {}), 20)).rejects.toThrow("taking too long");
  });
  it("returns the result when Payroll answers in time", async () => {
    await expect(withLoadLimit(Promise.resolve(7), 50)).resolves.toBe(7);
  });
});
