import { describe, it, expect } from "vitest";
import { buildAuditCiStep } from "./testkit";

describe("#470", () => {
  it("standard nested directory", () => {
    expect(buildAuditCiStep("./pkg/src/nested")).toBe('- name: Audit contract\n  run: "soroban-testkit audit ./pkg/src/nested"');
  });
  it("strict nested directory", () => {
    expect(buildAuditCiStep("./pkg/src/nested", true)).toBe('- name: Audit contract (strict)\n  run: "soroban-testkit audit ./pkg/src/nested --strict"');
  });
  it("escapes paths with spaces and quotes for YAML", () => {
    const step = buildAuditCiStep('./my "pkg"/src');
    expect(step).toContain('run: "soroban-testkit audit \'./my \\"pkg\\"/src\'"');
  });
});
