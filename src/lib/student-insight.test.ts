import { describe, expect, it } from "vitest";
import { NetworkError, RateLimitError } from "@/lib/errors";
import { BusinessApiError } from "@/services/business-request";
import type { AlertThresholdValues } from "@/services/student-insight.service";
import {
  EMPTY_THRESHOLD_VALUES,
  draftFromValues,
  formatAvgScore,
  formatInactiveDays,
  formatRate,
  inheritedSource,
  insightErrorMessage,
  thresholdErrorRange,
  validateThresholdDraft,
  valuesFromDraft,
} from "./student-insight";
import { makeThresholds } from "@/components/teacher/student-insights/test-fixtures";

describe("định dạng chỉ số", () => {
  it("phần trăm và điểm kiểu Việt; null là —", () => {
    expect(formatRate(62.5)).toBe("62,5%");
    expect(formatRate(100)).toBe("100%");
    expect(formatRate(null)).toBe("—");
    expect(formatAvgScore(58)).toBe("5,8");
    expect(formatAvgScore(94.4)).toBe("9,4");
    expect(formatAvgScore(null)).toBe("—");
  });

  it("học gần nhất", () => {
    expect(formatInactiveDays(0)).toBe("hôm nay");
    expect(formatInactiveDays(1)).toBe("hôm qua");
    expect(formatInactiveDays(8)).toBe("8 ngày trước");
    expect(formatInactiveDays(null)).toBe("Chưa có");
  });
});

describe("insightErrorMessage", () => {
  it("theo mã nghiệp vụ", () => {
    expect(insightErrorMessage(new BusinessApiError(429, "ERR_RATE_LIMITED", "x"))).toBe(
      "Lớp này vừa được tính lại. Vui lòng thử lại sau 1 phút."
    );
    expect(insightErrorMessage(new BusinessApiError(409, "CLASS_ARCHIVED", "x"))).toBe("Lớp đã lưu trữ nên không thay đổi được.");
    expect(insightErrorMessage(new BusinessApiError(409, "STUDENT_ALERT_NOT_OPEN", "x"))).toBe("Cảnh báo này đã đóng.");
    expect(insightErrorMessage(new BusinessApiError(403, "NOT_STUDENT", "x"))).toBe("Chỉ học viên mới xem được chuỗi ngày học.");
  });

  it("theo status khi không có mã riêng; lỗi mạng", () => {
    expect(insightErrorMessage(new BusinessApiError(404, "ERR_NOT_FOUND", "x"))).toContain("Không tìm thấy");
    expect(insightErrorMessage(new BusinessApiError(403, "FORBIDDEN", "x"))).toContain("không có quyền");
    expect(insightErrorMessage(new RateLimitError(30))).toContain("quá nhanh");
    expect(insightErrorMessage(new NetworkError())).toContain("Không kết nối được");
    expect(insightErrorMessage(new Error("boom"), "Mặc định")).toBe("Mặc định");
  });
});

describe("ngưỡng cảnh báo", () => {
  const err = new BusinessApiError(400, "INVALID_ALERT_THRESHOLD", "x", undefined, undefined, {
    field: "score_window",
    min: 2,
    max: 10,
  });

  it("đọc field/min/max của INVALID_ALERT_THRESHOLD; mã khác hoặc body thiếu thì null", () => {
    expect(thresholdErrorRange(err)).toEqual({ field: "score_window", min: 2, max: 10 });
    expect(insightErrorMessage(err)).toBe("Số bài so sánh phải trong khoảng 2–10.");
    expect(thresholdErrorRange(new BusinessApiError(400, "INVALID_ALERT_THRESHOLD", "x", undefined, undefined, { field: "x" }))).toBeNull();
    expect(thresholdErrorRange(new BusinessApiError(400, "ERR_VALIDATION", "x"))).toBeNull();
  });

  it("nháp ↔ giá trị: ô trống = null (kế thừa), công tắc chưa chạm = null", () => {
    const values: AlertThresholdValues = { ...EMPTY_THRESHOLD_VALUES, absent_consecutive: 3, inactive_enabled: false };
    const draft = draftFromValues(values);
    expect(draft.absent_consecutive).toBe("3");
    expect(draft.missed_consecutive).toBe("");
    expect(draft.inactive_enabled).toBe(false);
    expect(draft.absent_enabled).toBeNull();
    expect(valuesFromDraft(draft)).toEqual(values);
  });

  it("kiểm miền: số nguyên trong khoảng, ô trống bỏ qua", () => {
    const draft = draftFromValues({ ...EMPTY_THRESHOLD_VALUES });
    expect(validateThresholdDraft(draft)).toEqual({});
    expect(
      validateThresholdDraft({ ...draft, absent_consecutive: "0", score_drop_percent: "101", inactive_days: "2.5", score_window: "10" })
    ).toEqual({
      absent_consecutive: "Nhập số nguyên từ 1 đến 20.",
      score_drop_percent: "Nhập số nguyên từ 5 đến 100.",
      inactive_days: "Nhập số nguyên từ 2 đến 60.",
    });
  });

  it("nguồn kế thừa: cấp khác cấp đang sửa thì trả nguồn đó, đang ghi đè thì null", () => {
    const res = makeThresholds({ sources: { absent_consecutive: "class", missed_consecutive: "teacher" } });
    expect(inheritedSource(res, "missed_consecutive")).toBe("teacher");
    expect(inheritedSource(res, "absent_consecutive")).toBeNull();
  });
});
