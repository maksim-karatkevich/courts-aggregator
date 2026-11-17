import { describe, expect, it } from "vitest";
import { isValidMcpToken } from "@/features/mcp/check-token";

describe("isValidMcpToken", () => {
  it("accepts the exact secret", () => {
    expect(isValidMcpToken("abc123", "abc123")).toBe(true);
  });

  it("rejects a different secret of the same length", () => {
    expect(isValidMcpToken("abc124", "abc123")).toBe(false);
  });

  it("rejects a different length without throwing", () => {
    expect(isValidMcpToken("abc", "abc123")).toBe(false);
    expect(isValidMcpToken("abc1234", "abc123")).toBe(false);
  });

  it("rejects non-ASCII input of the same character count without throwing", () => {
    expect(isValidMcpToken("abc12ł", "abc123")).toBe(false);
  });

  it("rejects when the secret is unset or empty", () => {
    expect(isValidMcpToken("abc", undefined)).toBe(false);
    expect(isValidMcpToken("", "")).toBe(false);
  });
});
