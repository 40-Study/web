import { describe, expect, it } from "vitest";
import { oneOffClassSessionDto } from "./one-off-class-session";

describe("oneOffClassSessionDto", () => {
  // Form trả giờ theo trường local (= giờ tường VN): 03/12/2026 12:40-12:50.
  const startTime = new Date(2026, 11, 3, 12, 40).toISOString();
  const endTime = new Date(2026, 11, 3, 12, 50).toISOString();

  it("ngày + giờ trong ngày theo giờ tường, tiêu đề thành chủ đề, mô tả + địa điểm vào ghi chú", () => {
    expect(oneOffClassSessionDto({ title: " test 2 ", description: "Buổi bù", location: " P.101 ", startTime, endTime })).toEqual({
      date: "2026-12-03",
      start_time: "12:40",
      end_time: "12:50",
      topic: "test 2",
      notes: "Buổi bù\nĐịa điểm: P.101",
    });
  });

  it("không mô tả, không địa điểm: không gửi ghi chú", () => {
    expect(oneOffClassSessionDto({ title: "test 2", description: "", location: "", startTime, endTime }).notes).toBeUndefined();
  });
});
