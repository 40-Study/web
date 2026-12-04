/** Tóm tắt thống kê vắng trên đơn của giảng viên + đọc absence_stats từ lỗi 409. */
import { describe, expect, it } from "vitest";
import { absenceStatsSummary } from "./absence-warning-dialog";
import { absenceStatsFromError } from "@/services/absence-request.service";
import { BusinessApiError } from "@/services/business-request";
import { ApiError } from "@/lib/errors";

const stats = {
  month: "2027-02", month_absences: 3, class_sessions: 12, class_absences: 3, class_absence_rate: 0.25, consecutive_absences: 2,
  warnings: [{ code: "MONTHLY_ABSENCES", message: "m" }],
};

describe("absenceStatsSummary", () => {
  it("tháng, tỉ lệ lớp (%), liên tiếp", () => {
    expect(absenceStatsSummary(stats)).toBe("Tháng 02/2027: 3 buổi vắng · Lớp: 3/12 buổi (25%) · Liên tiếp: 2");
  });
});

describe("absenceStatsFromError", () => {
  it("chỉ đọc absence_stats của 409 ERR_ABSENCE_CONFIRM_REQUIRED", () => {
    const err = new BusinessApiError(409, "ERR_ABSENCE_CONFIRM_REQUIRED", "x", undefined, undefined, { absence_stats: stats });
    expect(absenceStatsFromError(err)).toEqual(stats);
    expect(absenceStatsFromError(new BusinessApiError(409, "ERR_ABSENCE_REQUEST_DUPLICATE", "x", undefined, undefined, { absence_stats: stats }))).toBeNull();
    expect(absenceStatsFromError(new ApiError(409, "ERR_ABSENCE_CONFIRM_REQUIRED", "x"))).toBeNull();
    expect(absenceStatsFromError(new Error("x"))).toBeNull();
  });
});
