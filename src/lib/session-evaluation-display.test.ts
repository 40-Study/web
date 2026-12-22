import { describe, expect, it } from "vitest";
import { interventionReasonLabel } from "./session-evaluation-display";

describe("interventionReasonLabel", () => {
  it("đổi mã lý do của phòng live sang tiếng Việt, kể cả mã của luật cũ", () => {
    expect(interventionReasonLabel("off_tab_30s")).toBe("Rời tab học liên tục 30 giây");
    expect(interventionReasonLabel("inattentive_30s")).toBe("Không nhìn vào bài học liên tục 30 giây (camera)");
    expect(interventionReasonLabel("repeated_absence_60s")).toBe("Rời tab nhiều lần trong 1 phút");
    expect(interventionReasonLabel("low_focus_2_bins")).toBe("Điểm tập trung thấp 2 lần liên tiếp");
  });

  it("giữ nguyên câu đã viết sẵn và dùng 'Kiểm tra nhanh' khi trống", () => {
    expect(interventionReasonLabel("Rời khỏi màn hình học khi video đang chạy")).toBe("Rời khỏi màn hình học khi video đang chạy");
    expect(interventionReasonLabel("")).toBe("Kiểm tra nhanh");
    expect(interventionReasonLabel(null)).toBe("Kiểm tra nhanh");
  });
});
