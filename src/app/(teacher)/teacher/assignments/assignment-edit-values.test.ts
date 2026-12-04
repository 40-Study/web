/**
 * "Sửa đề": chỉ gửi trường đã đổi, kiểm giờ như backend (#253), đổi lỗi backend sang lỗi theo ô.
 */
import { describe, expect, it } from "vitest";
import { BusinessApiError } from "@/services/business-request";
import type { AssignmentResponseDTO } from "@/services/assignment.service";
import {
  DUE_IN_PAST_MESSAGE,
  DESCRIPTION_REQUIRED_MESSAGE,
  INVALID_TIME_MESSAGE,
  TIME_RANGE_MESSAGE,
  buildEditPayload,
  draftFromAssignment,
  isBlankHtml,
  mapEditError,
  touchesJudging,
  validateEditDraft,
} from "./assignment-edit-values";

const NOW = new Date("2026-12-04T03:00:00Z"); // 10:00 giờ VN

const base = {
  id: "a1",
  type: "homework",
  title: "Two Pointers cơ bản",
  description: "<p>Đề</p>",
  difficulty: "medium",
  language: ["cpp", "python"],
  starter_code: "",
  time_limit: 2,
  memory_limit: 256,
  start_time: "2026-12-01T01:00:00Z",
  end_time: "2026-12-10T16:59:00Z",
  allow_late_submission: false,
  late_penalty_percent: 10,
  max_late_days: 3,
  grace_period_minutes: 15,
} as unknown as AssignmentResponseDTO;

describe("draftFromAssignment + buildEditPayload", () => {
  it("điền sẵn theo giờ Việt Nam; không đổi gì thì body rỗng", () => {
    const d = draftFromAssignment(base);
    expect(d.dueAt).toBe("2026-12-10T23:59");
    expect(d.startAt).toBe("2026-12-01T08:00");
    expect(d.language).toBe("cpp, python");
    expect(buildEditPayload(d, d)).toEqual({});
  });

  it("chỉ gửi trường đã đổi, số và giờ đúng kiểu", () => {
    const d = draftFromAssignment(base);
    const next = { ...d, title: "  Hai con trỏ  ", dueAt: "2026-12-12T23:59", maxLateDays: "0", allowLate: true };
    expect(buildEditPayload(d, next)).toEqual({
      title: "Hai con trỏ",
      end_time: "2026-12-12T16:59:00.000Z",
      max_late_days: 0,
      allow_late_submission: true,
    });
  });

  it("đổi ngôn ngữ / giới hạn là đổi phần ảnh hưởng tới chấm; đổi mô tả thì không", () => {
    const d = draftFromAssignment(base);
    expect(touchesJudging(buildEditPayload(d, { ...d, timeLimit: "3" }))).toBe(true);
    expect(touchesJudging(buildEditPayload(d, { ...d, title: "Tên khác hẳn" }))).toBe(false);
    expect(touchesJudging(buildEditPayload(d, { ...d, description: "<p>Đề mới</p>" }))).toBe(false);
  });

  it("tắt cho nộp muộn: không gửi trừ điểm / số ngày; bật thì gửi", () => {
    const d = draftFromAssignment(base);
    expect(buildEditPayload(d, { ...d, latePenalty: "50", maxLateDays: "9" })).toEqual({});
    expect(buildEditPayload(d, { ...d, allowLate: true, latePenalty: "50" })).toEqual({ allow_late_submission: true, late_penalty_percent: 50 });
  });

  it("bài không phải code: không gửi ngôn ngữ, code mẫu, giới hạn", () => {
    const d = draftFromAssignment(base);
    expect(buildEditPayload(d, { ...d, language: "text", timeLimit: "5", starterCode: "x" }, { isCode: false })).toEqual({});
  });
});

describe("validateEditDraft", () => {
  const d = draftFromAssignment(base);
  const v = (patch: Partial<typeof d>) => validateEditDraft({ ...d, ...patch }, d, { isCode: true, now: NOW });

  it("hạn nộp đã qua", () => {
    expect(v({ dueAt: "2026-12-03T23:59" }).dueAt).toBe(DUE_IN_PAST_MESSAGE);
  });

  it("giờ mở bài không trước hạn nộp: gắn vào ô vừa đổi", () => {
    expect(v({ startAt: "2026-12-11T08:00" }).startAt).toBe(TIME_RANGE_MESSAGE);
    expect(v({ dueAt: "2026-12-05T08:00", startAt: "2026-12-06T08:00" }).dueAt).toBe(TIME_RANGE_MESSAGE);
  });

  it("không xoá được mốc đã đặt; bài cũ lệch giờ vẫn sửa được tên", () => {
    expect(v({ dueAt: "" }).dueAt).toMatch(/Không xoá được hạn nộp/);
    const skewed = { ...d, startAt: "2026-12-20T08:00" };
    expect(validateEditDraft({ ...skewed, title: "Tên mới hợp lệ" }, skewed, { isCode: true, now: NOW })).toEqual({});
  });

  it("time_limit chỉ 1..20 giây", () => {
    expect(v({ timeLimit: "21" }).timeLimit).toBe("Giới hạn thời gian phải từ 1 đến 20 giây mỗi test.");
    expect(v({ timeLimit: "0" }).timeLimit).toBeTruthy();
    expect(v({ timeLimit: "20" }).timeLimit).toBeUndefined();
  });

  it("tắt cho nộp muộn: trừ điểm / số ngày sai cũng không chặn", () => {
    expect(v({ latePenalty: "120", maxLateDays: "999" })).toEqual({});
  });

  it("bài code: không nhận json / text; bài khác không kiểm ngôn ngữ", () => {
    expect(v({ language: "python, json" }).language).toMatch(/json/);
    expect(validateEditDraft({ ...d, language: "" }, d, { isCode: false, now: NOW }).language).toBeUndefined();
  });

  it("mô tả Tiptap rỗng ('<p></p>', khoảng trắng) là trống", () => {
    expect(v({ description: "<p></p>" }).description).toBe(DESCRIPTION_REQUIRED_MESSAGE);
    expect(v({ description: "<p> &nbsp; </p><p><br></p>" }).description).toBe(DESCRIPTION_REQUIRED_MESSAGE);
    expect(v({ description: "<p>Đề mới</p>" }).description).toBeUndefined();
    expect(isBlankHtml('<p><img src="a.png"></p>')).toBe(false);
  });

  it("số ngoài khoảng và ngôn ngữ rỗng", () => {
    const e = v({ memoryLimit: "32", allowLate: true, latePenalty: "120", graceMinutes: "-1", language: " , " });
    expect(e.memoryLimit).toMatch(/64 đến 1500/);
    expect(e.latePenalty).toMatch(/0 đến 100/);
    expect(e.graceMinutes).toMatch(/0 đến 10080/);
    expect(e.language).toBe("Cần ít nhất một ngôn ngữ.");
  });
});

describe("mapEditError", () => {
  it("ERR_VALIDATION: errors[{field,message}] → ô tương ứng", () => {
    const err = new BusinessApiError(400, "ERR_VALIDATION", "x", undefined, undefined, {
      code: "ERR_VALIDATION",
      errors: [{ field: "title", tag: "min", message: "Tiêu đề tối thiểu 3 ký tự." }, { field: "memory_limit", message: "Bộ nhớ sai." }],
    });
    expect(mapEditError(err, { title: "ab" })).toEqual({
      fieldErrors: { title: "Tiêu đề tối thiểu 3 ký tự.", memoryLimit: "Bộ nhớ sai." },
    });
  });

  it("lỗi thời gian", () => {
    const invalid = new BusinessApiError(400, "ERR_INVALID_TIME", "x", undefined, undefined, { field: "start_time" });
    expect(mapEditError(invalid, {}).fieldErrors).toEqual({ startAt: INVALID_TIME_MESSAGE });
    const range = new BusinessApiError(400, "ERR_INVALID_TIME_RANGE", "x");
    expect(mapEditError(range, { start_time: "2026-12-20T00:00:00Z" }).fieldErrors).toEqual({ startAt: TIME_RANGE_MESSAGE });
    expect(mapEditError(range, { end_time: "2026-12-20T00:00:00Z" }).fieldErrors).toEqual({ dueAt: TIME_RANGE_MESSAGE });
    const past = new BusinessApiError(400, "ERR_DUE_DATE_IN_PAST", "x");
    expect(mapEditError(past, {}).fieldErrors).toEqual({ dueAt: DUE_IN_PAST_MESSAGE });
  });

  it("thân lỗi có `errors` nhưng mã khác (hoặc không mã) vẫn gắn vào ô", () => {
    const other = new BusinessApiError(400, "ERR_INVALID_MEMORY_LIMIT", "x", undefined, undefined, {
      errors: [{ field: "memory_limit", message: "Giới hạn bộ nhớ phải từ 64 đến 1500 MB." }],
    });
    expect(mapEditError(other, {}).fieldErrors).toEqual({ memoryLimit: "Giới hạn bộ nhớ phải từ 64 đến 1500 MB." });
    const noCode = new BusinessApiError(400, "UNKNOWN", "x", undefined, undefined, {
      errors: [{ field: "start_time", message: "Giờ mở bài sai." }],
    });
    expect(mapEditError(noCode, {}).fieldErrors).toEqual({ startAt: "Giờ mở bài sai." });
  });

  it("403: câu chung tiếng Việt", () => {
    expect(mapEditError(new BusinessApiError(403, "ERR_FORBIDDEN", "forbidden"), {}).message).toMatch(/không sửa được đề/);
  });
});
