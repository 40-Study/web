import { beforeEach, describe, expect, it } from "vitest";
import { loadSandboxDraft, sandboxDraftKey, saveSandboxDraft, type SandboxDraft } from "./sandbox-draft";

const LANGS = ["python", "cpp", "java"];
const draft: SandboxDraft = {
  tabs: [
    { id: "t1", fileName: "main.cpp", code: "int main(){}", langId: "cpp" },
    { id: "t2", fileName: "B.java", code: "class B {}", langId: "java" },
  ],
  activeTabId: "t2",
  stdin: "5",
};

beforeEach(() => localStorage.clear());

describe("sandboxDraftKey", () => {
  it("khoá khác nhau theo người dùng và theo ngữ cảnh", () => {
    const keys = new Set([
      sandboxDraftKey("u1"),
      sandboxDraftKey("u2"),
      sandboxDraftKey("u1", "assignment-7"),
      sandboxDraftKey("u1", "assignment-8"),
    ]);
    expect(keys.size).toBe(4);
  });

  it("chưa biết người dùng thì không có khoá (không lưu)", () => {
    expect(sandboxDraftKey(undefined)).toBeNull();
    expect(sandboxDraftKey("")).toBeNull();
  });
});

describe("save/load nháp", () => {
  it("lưu rồi đọc lại đủ file, ngôn ngữ, tab đang mở và stdin", () => {
    const key = sandboxDraftKey("u1");
    saveSandboxDraft(key, draft);
    expect(loadSandboxDraft(key, LANGS)).toEqual(draft);
  });

  it("nháp của người dùng/ngữ cảnh khác không bị đọc nhầm", () => {
    saveSandboxDraft(sandboxDraftKey("u1"), draft);
    expect(loadSandboxDraft(sandboxDraftKey("u2"), LANGS)).toBeNull();
    expect(loadSandboxDraft(sandboxDraftKey("u1", "assignment-7"), LANGS)).toBeNull();
  });

  it("JSON hỏng hoặc sai dạng thì bỏ qua", () => {
    const key = sandboxDraftKey("u1")!;
    localStorage.setItem(key, "{không phải json");
    expect(loadSandboxDraft(key, LANGS)).toBeNull();
    localStorage.setItem(key, JSON.stringify({ tabs: "x" }));
    expect(loadSandboxDraft(key, LANGS)).toBeNull();
  });

  it("bỏ tab có ngôn ngữ không còn hỗ trợ; tab đang mở không tồn tại thì về tab đầu", () => {
    const key = sandboxDraftKey("u1");
    saveSandboxDraft(key, {
      ...draft,
      tabs: [...draft.tabs, { id: "t3", fileName: "x.rb", code: "", langId: "ruby" }],
      activeTabId: "t3",
    });
    const loaded = loadSandboxDraft(key, LANGS)!;
    expect(loaded.tabs.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(loaded.activeTabId).toBe("t1");
  });

  it("không có khoá thì không đọc/ghi", () => {
    saveSandboxDraft(null, draft);
    expect(localStorage.length).toBe(0);
    expect(loadSandboxDraft(null, LANGS)).toBeNull();
  });
});
