import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type AssetLink = {
  relation: string[];
  target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
};

const assetLinks = JSON.parse(
  readFileSync(join(process.cwd(), "public", ".well-known", "assetlinks.json"), "utf8"),
) as AssetLink[];

function firstEntry(): AssetLink {
  const entry = assetLinks[0];
  if (!entry) throw new Error("assetlinks.json must contain at least one entry");
  return entry;
}

describe("Android app link verification", () => {
  it("lists exactly one Android target", () => {
    expect(assetLinks).toHaveLength(1);
    const entry = firstEntry();
    expect(entry.relation).toEqual(["delegate_permission/common.handle_all_urls"]);
    expect(entry.target.namespace).toBe("android_app");
  });

  it("verifies the Pinyx ESS TWA package and signing certificate", () => {
    const entry = firstEntry();
    expect(entry.target.package_name).toBe("online.pinyxess.twa");
    expect(entry.target.sha256_cert_fingerprints).toEqual([
      "FA:31:49:68:23:09:A5:5A:62:8B:3C:8B:4B:FE:76:60:13:2D:3D:30:D9:E1:7A:7C:B2:EA:F0:52:0E:98:99:A6",
    ]);
  });
});
