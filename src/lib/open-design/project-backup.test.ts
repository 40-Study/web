import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MESSAGE_TEXT_MAX,
  backupUnreadableProjects,
  clearUnreadableBackups,
  fitReply,
  loadProjects,
  newProject,
  projectBackupStorageKey,
  projectStorageKey,
  readUnreadableBackups,
  saveProjects,
  unreadableBackupKeys,
} from "./project";

const USER = "u-teacher";
const OTHER_USER = "u-other";
const CORRUPT = '[{"bad":1}]';
const OTHER_CORRUPT = '[{"bad":2}]';

/** Các giá trị đang nằm trong mọi khoá backup của người dùng (trừ khoá chính). */
function backupValues(userID = USER): string[] {
  return unreadableBackupKeys(userID).map((key) => localStorage.getItem(key) ?? "");
}

describe("unreadable stored projects", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("copies the raw stored value to the backup key", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    expect(backupUnreadableProjects(USER)).toBe(true);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
  });

  it("keeps the same value backed up once when backup is called again", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    expect(backupUnreadableProjects(USER)).toBe(true);
    expect(backupValues()).toEqual([CORRUPT]);
  });

  it("keeps a different unreadable value under its own key and reports success for it", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem(projectStorageKey(USER), OTHER_CORRUPT);
    expect(backupUnreadableProjects(USER)).toBe(true);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
    expect(backupValues()).toEqual(expect.arrayContaining([CORRUPT, OTHER_CORRUPT]));
  });

  it("reports failure when the browser refuses the backup write", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    expect(backupUnreadableProjects(USER)).toBe(false);
    setItem.mockRestore();
  });

  it("reports no backup when nothing is stored", () => {
    expect(backupUnreadableProjects(USER)).toBe(false);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBeNull();
  });

  it("first save after a failed load leaves the original bytes in the backup key", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    expect(() => loadProjects(USER)).toThrow();
    backupUnreadableProjects(USER);
    saveProjects(USER, [newProject()]);
    expect(localStorage.getItem(projectStorageKey(USER))).not.toBe(CORRUPT);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
  });
});

describe("backup keys", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("does not add a backup key when a value backed up earlier is seen again", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem(projectStorageKey(USER), OTHER_CORRUPT);
    backupUnreadableProjects(USER);
    expect(backupValues()).toHaveLength(2);

    // Giá trị B đã nằm dưới khoá uuid; sao lưu lại B không được tạo khoá thứ ba.
    localStorage.setItem(projectStorageKey(USER), OTHER_CORRUPT);
    expect(backupUnreadableProjects(USER)).toBe(true);
    expect(backupValues()).toHaveLength(2);
    expect(backupValues()).toEqual(expect.arrayContaining([CORRUPT, OTHER_CORRUPT]));
  });

  it("exports each backup as its key and raw text, keeping corrupt input verbatim", () => {
    const duplicateKeys = '[{"a":1,"a":2}]';
    localStorage.setItem(projectStorageKey(USER), duplicateKeys);
    backupUnreadableProjects(USER);
    const entries = readUnreadableBackups(USER);
    expect(entries).toEqual([{ key: projectBackupStorageKey(USER), raw: duplicateKeys }]);
  });

  it("includes the main key in the export only when asked", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    expect(readUnreadableBackups(USER)).toEqual([]);
    expect(readUnreadableBackups(USER, true)).toEqual([{ key: projectStorageKey(USER), raw: CORRUPT }]);
  });

  it("clears only this user's backup keys", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem(projectStorageKey(OTHER_USER), CORRUPT);
    backupUnreadableProjects(OTHER_USER);
    localStorage.setItem("fortex:teacher-tools:v2:other", "keep");
    clearUnreadableBackups(USER);
    expect(unreadableBackupKeys(USER)).toEqual([]);
    expect(localStorage.getItem(projectStorageKey(USER))).toBe(CORRUPT);
    expect(backupValues(OTHER_USER)).toEqual([CORRUPT]);
    expect(localStorage.getItem("fortex:teacher-tools:v2:other")).toBe("keep");
  });

  it("returns no keys and does not throw when the browser blocks storage", () => {
    vi.spyOn(Storage.prototype, "length", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(unreadableBackupKeys(USER)).toEqual([]);
    expect(readUnreadableBackups(USER)).toEqual([]);
    expect(() => clearUnreadableBackups(USER)).not.toThrow();
    expect(backupUnreadableProjects(USER)).toBe(false);
  });
});

describe("fitReply", () => {
  const FALLBACK = "Đã tạo 2 slide. Bạn có thể trình chiếu.";

  it("keeps the model's message as is, without appending the web summary", () => {
    expect(fitReply("Xin chào", FALLBACK)).toBe("Xin chào");
    expect(fitReply("  Xin chào \n", FALLBACK)).toBe("Xin chào");
  });

  it("uses the fallback only when the model said nothing", () => {
    expect(fitReply("", FALLBACK)).toBe(FALLBACK);
    expect(fitReply("  \n ", FALLBACK)).toBe(FALLBACK);
  });

  it("cuts a message over the limit with an ellipsis and stays within the limit", () => {
    const reply = fitReply("x".repeat(MESSAGE_TEXT_MAX + 500), FALLBACK);
    expect(reply.length).toBeLessThanOrEqual(MESSAGE_TEXT_MAX);
    expect(reply.endsWith("…")).toBe(true);
  });

  it("does not split an emoji surrogate pair at the cut", () => {
    const message = "a".repeat(MESSAGE_TEXT_MAX - 2) + "😀".repeat(3);
    const reply = fitReply(message, FALLBACK);
    expect(reply.length).toBeLessThanOrEqual(MESSAGE_TEXT_MAX);
    expect(reply).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});
