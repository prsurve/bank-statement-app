import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import handler from "../../../api/feedback.js";

function call(body, { ip = "1.1.1.1", type = "application/json", method = "POST" } = {}) {
  const req = { method, body, headers: { "content-type": type, "x-forwarded-for": ip, "user-agent": "ua @bob" } };
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  return handler(req, res).then(() => res);
}

let sent;
beforeEach(() => {
  process.env.GITHUB_TOKEN = "t"; process.env.GITHUB_REPO = "o/r";
  delete process.env.FEEDBACK_REPO_PRIVATE;
  sent = null;
  vi.stubGlobal("fetch", vi.fn(async (_u, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => ({ html_url: "u" }) }; }));
});
afterEach(() => vi.unstubAllGlobals());

describe("api/feedback", () => {
  it("rejects non-JSON content types", async () => {
    expect((await call({ message: "hi" }, { ip: "2.0.0.1", type: "text/plain" })).code).toBe(415);
  });
  it("omits the email unless the repo is private", async () => {
    await call({ message: "hi", email: "a@b.com" }, { ip: "2.0.0.2" });
    expect(sent.body).not.toContain("a@b.com");
    process.env.FEEDBACK_REPO_PRIVATE = "true";
    await call({ message: "hi", email: "a@b.com" }, { ip: "2.0.0.3" });
    expect(sent.body).toContain("a@​b.com");
  });
  it("neutralizes @mentions in title, body and user agent", async () => {
    await call({ message: "ping @octocat please" }, { ip: "2.0.0.4" });
    expect(sent.body).toContain("@​octocat");
    expect(sent.title).toContain("@​octocat");
    expect(sent.body).not.toMatch(/@(?!​)/);
  });
  it("rate-limits to 5 per IP per hour", async () => {
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await call({ message: "hi" }, { ip: "9.9.9.9" })).code);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429, 429]);
    expect((await call({ message: "hi" }, { ip: "9.9.9.8" })).code).toBe(200);
  });
});
