import { describe, expect, it } from "vitest";
import {
  invitationUsable,
  makeToken,
  normalizeUsername,
  tokenHash,
  validToken,
} from "../../src/modules/authentication/credentials";

describe("credential boundaries", () => {
  it("normalizes case without silently changing invalid usernames", () => {
    expect(normalizeUsername("Maria.CFQ")).toBe("maria.cfq");
    for (const name of ["ab", " spaced ", "maría", "a".repeat(33), null])
      expect(() => normalizeUsername(name)).toThrow();
  });
  it("creates distinct URL-safe capabilities and stores only a digest", () => {
    const first = makeToken();
    expect(validToken(first)).toBe(true);
    expect(first).not.toBe(makeToken());
    expect(tokenHash(first)).toHaveLength(64);
    expect(tokenHash(first)).not.toContain(first);
    expect(validToken("short")).toBe(false);
  });
  it("rejects consumed, revoked, and exactly expired invitations", () => {
    const now = new Date("2026-11-29T18:00:00Z");
    const invitation = {
      expiresAt: new Date(now.getTime() + 1),
      consumedAt: null,
      revokedAt: null,
    };
    expect(invitationUsable(invitation, now)).toBe(true);
    expect(invitationUsable({ ...invitation, expiresAt: now }, now)).toBe(
      false,
    );
    expect(invitationUsable({ ...invitation, consumedAt: now }, now)).toBe(
      false,
    );
    expect(invitationUsable({ ...invitation, revokedAt: now }, now)).toBe(
      false,
    );
  });
});
