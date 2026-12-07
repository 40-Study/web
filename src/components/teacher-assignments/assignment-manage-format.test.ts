/** Giờ Việt Nam cho ô datetime-local, điểm máy chấm thang 10, luật hết cửa sổ nộp ("Cho 0 điểm"). */
import { describe, expect, it } from "vitest";
import { machineScoreToTen } from "@/lib/submission-grading";
import { rescaleFromTen } from "@/hooks/queries/use-assignment-manage";
import {
  formatMachineScore,
  fromDateTimeLocalValue,
  submissionWindowClosed,
  toDateTimeLocalValue,
  vnTodayRange,
} from "./assignment-manage-format";

describe("giờ Việt Nam", () => {
  it("datetime-local hiểu theo giờ VN, không theo múi giờ máy", () => {
    expect(toDateTimeLocalValue("2026-12-05T16:59:00Z")).toBe("2026-12-05T23:59");
    expect(fromDateTimeLocalValue("2026-12-05T23:59")).toBe("2026-12-05T16:59:00.000Z");
    expect(fromDateTimeLocalValue("hỏng")).toBeNull();
    expect(toDateTimeLocalValue(null)).toBe("");
  });

  it("hôm nay theo giờ VN", () => {
    expect(vnTodayRange(new Date("2026-12-04T18:00:00Z"))).toEqual({
      from: "2026-12-04T17:00:00.000Z",
      to: "2026-12-05T16:59:59.999Z",
    });
  });
});

describe("điểm thang 10", () => {
  it("điểm máy chấm (thang 100) sang thang 10, dấu phẩy thập phân", () => {
    expect(machineScoreToTen(70)).toBe(7);
    expect(machineScoreToTen(67)).toBe(6.7);
    expect(machineScoreToTen(72.4)).toBe(7.2);
    expect(machineScoreToTen(130)).toBe(10);
    expect(formatMachineScore(67)).toBe("6,7/10");
    expect(formatMachineScore(undefined)).toBe("—");
  });

  it("điểm nhập thang 10 đổi về thang của cột sổ điểm", () => {
    expect(rescaleFromTen(7.5, 10)).toBe(7.5);
    expect(rescaleFromTen(7.5, 100)).toBe(75);
    expect(rescaleFromTen(8.333, 20)).toBe(16.67);
    expect(rescaleFromTen(9, undefined)).toBe(9);
  });
});

describe("submissionWindowClosed", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  const ref = { status: "past_due" as const, end_time: "2026-12-05T00:00:00Z", closed_at: undefined };
  it("đóng sớm thì luôn hết cửa sổ", () => {
    expect(submissionWindowClosed({ ...ref, status: "closed" }, { allow_late_submission: true }, now)).toBe(true);
  });
  it("không cho nộp muộn: qua hạn + ân hạn", () => {
    expect(submissionWindowClosed(ref, { allow_late_submission: false, grace_period_minutes: 15 }, now)).toBe(true);
  });
  it("cho nộp muộn có giới hạn ngày: còn trong thời gian nộp muộn thì chưa hết", () => {
    expect(submissionWindowClosed(ref, { allow_late_submission: true, max_late_days: 7 }, now)).toBe(false);
    expect(submissionWindowClosed(ref, { allow_late_submission: true, max_late_days: 3 }, now)).toBe(true);
  });
  it("cho nộp muộn không giới hạn: chỉ hết khi đóng sớm", () => {
    expect(submissionWindowClosed(ref, { allow_late_submission: true, max_late_days: 0 }, now)).toBe(false);
  });
  it("chưa có luật nộp muộn thì theo status của backend", () => {
    expect(submissionWindowClosed(ref, undefined, now)).toBe(true);
    expect(submissionWindowClosed({ ...ref, status: "open" }, undefined, now)).toBe(false);
  });
});

describe("draftEditHref", () => {
  it("mở cây ở đúng lớp và buổi chứa bài; thiếu buổi hoặc lớp thì bỏ phần đó", async () => {
    const { draftEditHref } = await import("./assignment-manage-format");
    expect(draftEditHref("c1", "s1")).toBe("/teacher/assignments?tab=all&view=tree&classId=c1&sessionId=s1");
    expect(draftEditHref("c1")).toBe("/teacher/assignments?tab=all&view=tree&classId=c1");
    expect(draftEditHref(null, "s1")).toBe("/teacher/assignments?tab=all&view=tree");
  });
});
