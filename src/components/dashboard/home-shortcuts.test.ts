/**
 * QA4 S3: ô truy cập nhanh "Trợ lý AI" từng trỏ /ai-chat khi route chỉ redirect về /home.
 * G1 (29/11): /ai-chat là trang chat thật nên ô quay lại. Mọi ô phải trỏ tới một trang thật.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SHORTCUTS } from "./home-dashboard";

const APP_DIR = path.join(__dirname, "..", "..", "app", "(app)");

describe("Home quick-access shortcuts", () => {
  it("có ô Trợ lý AI trỏ /ai-chat", () => {
    expect(SHORTCUTS.find((s) => s.title === "Trợ lý AI")?.href).toBe("/ai-chat");
  });

  it("mỗi ô trỏ tới một trang có thật, không phải trang chỉ redirect", () => {
    for (const s of SHORTCUTS) {
      const page = path.join(APP_DIR, s.href.replace(/^\//, ""), "page.tsx");
      expect(existsSync(page), s.href).toBe(true);
      expect(readFileSync(page, "utf8"), s.href).not.toMatch(/^\s*redirect\(/m);
    }
  });
});
