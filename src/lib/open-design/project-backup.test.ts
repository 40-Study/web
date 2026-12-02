import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MESSAGE_TEXT_MAX,
  backupUnreadableProjects,
  clearUnreadableBackups,
  readUnreadableBackups,
  unreadableBackupKeys,
  fitReply,
  loadProjects,
  newProject,
  projectBackupStorageKey,
  projectStorageKey,
  saveProjects,
} from "./project";

const USER = "u-teacher";
const CORRUPT = '[{"bad":1}]';
const OTHER_CORRUPT = '[{"bad":2}]';

/** Các khoá trong localStorage có tiền tố backup của người dùng, trừ khoá chính. */
function backupValues(): string[] {
  const prefix = projectBackupStorageKey(USER);
  const values: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) values.push(localStorage.getItem(key) ?? "");
  }
  return values;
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

  it("does not add a backup key when the same value is backed up again after another value", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem(projectStorageKey(USER), OTHER_CORRUPT);
    backupUnreadableProjects(USER);
    expect(backupValues()).toHaveLength(2);

    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    expect(backupUnreadableProjects(USER)).toBe(true);
    expect(backupValues()).toHaveLength(2);
  });

  it("lists every backup key and reads each value back, parsing JSON values", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem(projectStorageKey(USER), "not json");
    backupUnreadableProjects(USER);
    expect(unreadableBackupKeys(USER)).toHaveLength(2);
    expect(readUnreadableBackups(USER)).toEqual(expect.arrayContaining([[{ bad: 1 }], "not json"]));
  });

  it("clears only the backup keys of this user", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem("fortex:teacher-tools:v2:other", "keep");
    clearUnreadableBackups(USER);
    expect(unreadableBackupKeys(USER)).toEqual([]);
    expect(localStorage.getItem(projectStorageKey(USER))).toBe(CORRUPT);
    expect(localStorage.getItem("fortex:teacher-tools:v2:other")).toBe("keep");
  });
});

describe("fitReply", () => {
  const SUMMARY = "Đã tạo 2 slide. Bạn có thể trình chiếu.";

  it("keeps a short message whole", () => {
    expect(fitReply("Xin chào", SUMMARY)).toBe(`Xin chào\n\n${SUMMARY}`);
  });

  it("cuts the message, not the summary, and stays within the limit", () => {
    const reply = fitReply("x".repeat(MESSAGE_TEXT_MAX + 500), SUMMARY);
    expect(reply.length).toBeLessThanOrEqual(MESSAGE_TEXT_MAX);
    expect(reply.endsWith(`…\n\n${SUMMARY}`)).toBe(true);
  });

  it("does not split an emoji surrogate pair at the cut", () => {
    const message = "a".repeat(MESSAGE_TEXT_MAX - SUMMARY.length - 4) + "😀".repeat(3);
    const reply = fitReply(message, SUMMARY);
    expect(reply.length).toBeLessThanOrEqual(MESSAGE_TEXT_MAX);
    expect(reply).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});
