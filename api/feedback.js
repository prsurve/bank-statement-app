// Vercel serverless function — the only place the GitHub token is ever used.
// Never expose GITHUB_TOKEN to client-side code; it's read from server env vars only.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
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

  const firstLine = message.trim().split("\n")[0].slice(0, 60).trim();
  const title = `Feedback: ${firstLine}${message.trim().length > firstLine.length ? "…" : ""}`;
  const body = [
    message.trim(),
    "",
    "---",
    `From: ${email && email.trim() ? email.trim() : "anonymous"}`,
    `Submitted: ${new Date().toISOString()}`,
    `User agent: ${req.headers["user-agent"] || "unknown"}`,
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
