import { describe, it, expect, vi } from "vitest";
import { downloadBlob } from "../download.js";

describe("downloadBlob (bug 9)", () => {
  it("attaches the link, clicks it, removes it, and revokes later", () => {
    const calls = [];
    const a = { click: () => calls.push("click") };
    const doc = {
      createElement: () => a,
      body: { appendChild: () => calls.push("append"), removeChild: () => calls.push("remove") },
    };
    const url = { createObjectURL: () => "blob:x", revokeObjectURL: () => calls.push("revoke") };
    vi.useFakeTimers();
    downloadBlob(new Blob(["x"]), "f.csv", { doc, url });
    expect(calls).toEqual(["append", "click", "remove"]);
    expect(a.download).toBe("f.csv");
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual(["append", "click", "remove", "revoke"]);
    vi.useRealTimers();
  });
});
