import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { classifyForStudent, type StudentAssignment } from "@/lib/student-assignment-grouping";
import { StudentAssignmentRow } from "./student-assignment-row";

const NOW = new Date("2026-12-05T03:00:00Z");

const closed: StudentAssignment = {
  id: "a1",
  type: "homework",
  title: "Bài code tuần 3",
  description: "",
  difficulty: "easy",
  language: ["python"],
  starter_code: "",
  time_limit: 2,
  memory_limit: 256,
  duration_minutes: 0,
  is_published: true,
  show_in_recap: false,
  allow_late_submission: false,
  late_penalty_percent: 0,
  max_late_days: 0,
  grace_period_minutes: 0,
  created_at: "2026-12-01T00:00:00Z",
  end_time: "2026-12-04T17:34:00Z",
};

describe("StudentAssignmentRow — điểm tự chấm chưa được chốt", () => {
  it("đã nộp, bài đã đóng, chưa có điểm chốt: nút khoá 'Chờ chốt điểm', không dẫn tới trang điểm trống", () => {
    const item = { ...closed, my_submission: { id: "s1", status: "submitted", score: null, max_score: null } };
    render(<StudentAssignmentRow entry={classifyForStudent(item, NOW)} onOpen={() => {}} />);
    expect((screen.getByRole("button", { name: "Chờ chốt điểm" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("link", { name: "Xem điểm" })).toBeNull();
    expect(screen.getByText(/sau khi giảng viên chốt/)).toBeTruthy();
  });

  it("đã có điểm chốt: vẫn là link 'Xem điểm' tới /my-grades", () => {
    const item = { ...closed, my_submission: { id: "s1", status: "graded", score: 9, max_score: 10 } };
    render(<StudentAssignmentRow entry={classifyForStudent(item, NOW)} onOpen={() => {}} />);
    expect(screen.getByRole("link", { name: "Xem điểm" }).getAttribute("href")).toBe("/my-grades");
    expect(screen.queryByText(/sau khi giảng viên chốt/)).toBeNull();
  });
});
