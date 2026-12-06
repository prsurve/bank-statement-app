// Vercel serverless function — the only place the GitHub token is ever used.
// Never expose GITHUB_TOKEN to client-side code; it's read from server env vars only.

// Best-effort rate limit: 5 submissions per IP per hour. This Map lives in one
// serverless instance's memory, so it resets on cold starts and isn't shared
// between instances. It blunts casual spam; it is not a hard guarantee.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map(); // ip -> { count, resetAt }

function rateLimited(ip, now = Date.now()) {
  for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k); // keep the Map small
  const entry = hits.get(ip);
  if (!entry) { hits.set(ip, { count: 1, resetAt: now + WINDOW_MS }); return false; }
  if (entry.count >= MAX_PER_WINDOW) return true;
  entry.count++;
  return false;
}

function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd) return fwd.split(",")[0].trim();
  return req.headers["x-real-ip"] || (req.socket && req.socket.remoteAddress) || "unknown";
}

// "@user" in an issue body would notify that GitHub user; a zero-width space after "@" stops it.
const neutralizeMentions = (s) => s.replace(/@/g, "@\u200b");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const contentType = String(req.headers["content-type"] || "");
  if (!/^application\/json\b/i.test(contentType)) {
    return res.status(415).json({ error: "Content-Type must be application/json." });
  }

  if (rateLimited(clientIp(req))) {
    res.setHeader("Retry-After", "3600");
    return res.status(429).json({ error: "Too many feedback submissions. Please try again later." });
  }

  const { message, email, honeypot } = req.body || {};

  if (honeypot) {
    // Bots tend to fill every field, including this hidden one. Pretend success
    // without hitting the GitHub API or telling the bot anything useful.
    return res.status(200).json({ ok: true });
  }

  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Feedback message is required." });
  }
  if (message.length > 4000) {
    return res.status(400).json({ error: "Feedback is too long (max 4000 characters)." });
  }
  if (email && (typeof email !== "string" || email.length > 200)) {
    return res.status(400).json({ error: "Invalid email." });
  }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO; // "owner/repo"
  if (!token || !repo) {
    console.error("Feedback endpoint missing GITHUB_TOKEN or GITHUB_REPO env vars");
    return res.status(500).json({ error: "Feedback isn't configured on the server yet." });
  }

  const clean = neutralizeMentions(message.trim());
  const firstLine = clean.split("\n")[0].slice(0, 60).trim();
  const title = `Feedback: ${firstLine}${clean.length > firstLine.length ? "…" : ""}`;
  // Issues in a public repo are world-readable, so only include the submitter's
  // email when the repo is explicitly declared private.
  const repoIsPrivate = process.env.FEEDBACK_REPO_PRIVATE === "true";
  const from = repoIsPrivate && email && email.trim() ? neutralizeMentions(email.trim()) : "anonymous";
  const body = [
    clean,
    "",
    "---",
    `From: ${from}`,
    `Submitted: ${new Date().toISOString()}`,
    `User agent: ${neutralizeMentions(String(req.headers["user-agent"] || "unknown"))}`,
  ].join("\n");

  try {
    const ghRes = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "ledger-lens-feedback-form",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title, body, labels: ["feedback"] }),
    });

    if (!ghRes.ok) {
      const errText = await ghRes.text();
      console.error("GitHub issue creation failed", ghRes.status, errText);
      return res.status(502).json({ error: "Couldn't submit feedback right now. Please try again later." });
    }

    const issue = await ghRes.json();
    return res.status(200).json({ ok: true, issueUrl: issue.html_url });
  } catch (err) {
    console.error("Feedback endpoint error", err);
    return res.status(500).json({ error: "Something went wrong submitting feedback." });
  }
}
