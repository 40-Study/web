import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// A form submitted before hydration falls back to the browser's native submit. Without
// method="post" that is a GET, which puts the credentials in the URL (history, logs, referrers).

const SRC_DIR = join(__dirname, "..", "..");
const PASSWORD_INPUT = /type=\{?\s*["']password["']/;

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return listSourceFiles(full);
    return /\.tsx$/.test(entry) && !/\.test\.tsx$/.test(entry) ? [full] : [];
  });
}

// Opening tags of every <form ...>, honouring braces so `=>` inside handlers does not end the tag.
function extractFormOpeningTags(rawSource: string): string[] {
  // Comments mention "<form>" in prose; drop them so only real elements are checked.
  const source = rawSource.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const tags: string[] = [];
  const opener = /<form(?=[\s>])/g;
  let match: RegExpExecArray | null;
  while ((match = opener.exec(source)) !== null) {
    let depth = 0;
    let end = match.index;
    for (; end < source.length; end++) {
      const ch = source[end];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0) break;
    }
    tags.push(source.slice(match.index, end + 1));
  }
  return tags;
}

describe("forms with a password field", () => {
  const files = listSourceFiles(SRC_DIR).filter((file) => PASSWORD_INPUT.test(readFileSync(file, "utf8")));

  it("finds the known password forms", () => {
    const names = files.map((file) => relative(SRC_DIR, file));
    expect(names).toEqual(
      expect.arrayContaining([
        join("app", "(auth)", "login", "page.tsx"),
        join("app", "(auth)", "register", "form", "page.tsx"),
        join("app", "(auth)", "reset-password", "page.tsx"),
        join("components", "auth", "auth-modal.tsx"),
        join("components", "settings", "account-settings.tsx"),
      ]),
    );
  });

  it.each(files.map((file) => [relative(SRC_DIR, file), file]))("%s declares method=post on every <form>", (_name, file) => {
    const tags = extractFormOpeningTags(readFileSync(file, "utf8"));
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) {
      expect(tag).toMatch(/\smethod=["']post["']/i);
    }
  });
});
