import { describe, expect, it } from "vitest";
import { helpdeskAttachmentPath } from "@/lib/ess/helpdesk";
describe("helpdesk attachment path", () => {
  it("follows Payroll's <client>/<employee>/<uuid>.<ext> rule", () => {
    expect(helpdeskAttachmentPath("c1", "e1", "Salary Slip.PDF", "u1")).toBe("c1/e1/u1.pdf");
    expect(helpdeskAttachmentPath("c1", "e1", "photo.jpeg", "u1")).toBe("c1/e1/u1.jpeg");
  });
});
