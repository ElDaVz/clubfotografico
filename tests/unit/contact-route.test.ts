import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/authentication/throttle", () => ({
  throttle: vi.fn(),
}));

import { POST } from "../../src/app/api/contact/route";

const request = (body: Record<string, string>, origin = "https://club.test") =>
  new Request("https://club.test/api/contact", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("public contact delivery", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends to the configured club inbox and only reports accepted delivery", async () => {
    vi.stubEnv("NEXTAUTH_URL", "https://club.test");
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("CONTACT_INBOX_EMAIL", "club@example.test");
    vi.stubEnv("CONTACT_FROM_EMAIL", "Club <hello@example.test>");
    const send = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", send);

    const response = await POST(
      request({ email: "member@example.test", phone: "+502 1234 5678" }),
    );
    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"to":["club@example.test"]'),
      }),
    );
    expect(await response.json()).toEqual({ ok: true });
  });

  it("rejects invalid email and untrusted origin without contacting Resend", async () => {
    vi.stubEnv("NEXTAUTH_URL", "https://club.test");
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const badEmail = await POST(request({ email: "not-an-email", phone: "" }));
    expect(badEmail.status).toBe(400);
    const badOrigin = await POST(
      request({ email: "a@example.test", phone: "" }, "https://evil.test"),
    );
    expect(badOrigin.status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });

  it("returns a truthful failure when Resend rejects the message", async () => {
    vi.stubEnv("NEXTAUTH_URL", "https://club.test");
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("CONTACT_INBOX_EMAIL", "club@example.test");
    vi.stubEnv("CONTACT_FROM_EMAIL", "Club <hello@example.test>");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 500 })),
    );
    const response = await POST(
      request({ email: "member@example.test", phone: "" }),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      error: "No se pudo enviar tu mensaje. Intenta más tarde.",
    });
  });

  it("does not claim delivery when Resend is not configured", async () => {
    vi.stubEnv("NEXTAUTH_URL", "https://club.test");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("CONTACT_INBOX_EMAIL", "");
    vi.stubEnv("CONTACT_FROM_EMAIL", "");
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const response = await POST(
      request({ email: "member@example.test", phone: "" }),
    );
    expect(response.status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });
});
