/** Bản ghi "đã lưu vào bài giảng" chỉ áp dụng cho đúng phiên bản bản nháp đã được lưu. */
import { describe, expect, it } from "vitest";
import { savedRecordForActiveVersion, type SavedRecord } from "./project";

const record = (extra: Partial<SavedRecord> = {}): SavedRecord => ({
  lesson_id: "l1",
  lesson_title: "Bài 1",
  course_id: "c1",
  course_title: "Khoá 1",
  kind: "slides",
  saved_at: "2026-12-04T00:00:00Z",
  ...extra,
});

describe("savedRecordForActiveVersion", () => {
  const versions = [{ id: "v1" }, { id: "v2" }];

  it("khớp đúng phiên bản đang xem, không tính phiên bản khác", () => {
    const messages = [{ saved: record({ version_id: "v1" }) }, {}];
    expect(savedRecordForActiveVersion({ messages, versions, activeVersion: "v1" })?.lesson_id).toBe("l1");
    expect(savedRecordForActiveVersion({ messages, versions, activeVersion: "v2" })).toBeUndefined();
  });

  it("không phụ thuộc tin nhắn trả lời thường đứng sau; lấy lần lưu mới nhất của phiên bản", () => {
    const messages = [
      { saved: record({ version_id: "v2", lesson_id: "cu" }) },
      { saved: record({ version_id: "v2", lesson_id: "moi" }) },
      {},
    ];
    expect(savedRecordForActiveVersion({ messages, versions, activeVersion: "v2" })?.lesson_id).toBe("moi");
  });

  it("bản ghi cũ không có version_id chỉ áp dụng cho phiên bản mới nhất", () => {
    const messages = [{ saved: record() }];
    expect(savedRecordForActiveVersion({ messages, versions, activeVersion: "v2" })).toBeTruthy();
    expect(savedRecordForActiveVersion({ messages, versions, activeVersion: "v1" })).toBeUndefined();
  });

  it("chưa lưu gì hoặc chưa có phiên bản: không có bản ghi", () => {
    expect(savedRecordForActiveVersion({ messages: [{}], versions, activeVersion: "v1" })).toBeUndefined();
    expect(savedRecordForActiveVersion({ messages: [{ saved: record() }], versions: [], activeVersion: null })).toBeUndefined();
  });
});
