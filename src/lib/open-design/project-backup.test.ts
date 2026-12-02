import { beforeEach, describe, expect, it } from "vitest";
import {
  MESSAGE_TEXT_MAX,
  backupUnreadableProjects,
  loadProjects,
  newProject,
  projectBackupStorageKey,
  projectStorageKey,
  projectSchema,
  saveProjects,
} from "./project";

const USER = "u-teacher";
const CORRUPT = '[{"bad":1}]';

describe("unreadable stored projects", () => {
  beforeEach(() => localStorage.clear());

  it("copies the raw stored value to the backup key", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    expect(backupUnreadableProjects(USER)).toBe(true);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
  });

  it("keeps the first unreadable value when backup is called again", () => {
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    backupUnreadableProjects(USER);
    localStorage.setItem(projectStorageKey(USER), '[{"bad":2}]');
    backupUnreadableProjects(USER);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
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

describe("message text limit", () => {
  it("accepts a reply at the limit and rejects one character over", () => {
    const base = newProject();
    const withText = (text: string) => ({
      ...base,
      messages: [{ id: "m1", role: "assistant" as const, text, files: [], skills: [] }],
    });
    expect(projectSchema.safeParse(withText("a".repeat(MESSAGE_TEXT_MAX))).success).toBe(true);
    expect(projectSchema.safeParse(withText("a".repeat(MESSAGE_TEXT_MAX + 1))).success).toBe(false);
  });
});
