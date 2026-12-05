import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { classifyForStudent, type StudentAssignment } from "@/lib/student-assignment-grouping";
import { StudentAssignmentRow } from "./student-assignment-row";

const NOW = new Date("2026-12-05T03:00:00Z");

const base: StudentAssignment = {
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

describe("StudentAssignmentRow — gia hạn riêng", () => {
  it("được duyệt gia hạn: hiện hạn riêng, vẫn có nút Làm bài dù hạn chung đã qua", () => {
    const item = { ...base, effective_end_time: "2026-12-08T17:00:00Z", extension_until: "2026-12-08T17:00:00Z", has_extension: true };
    render(<StudentAssignmentRow entry={classifyForStudent(item, NOW)} onOpen={() => {}} />);
    expect(screen.getByText(/Hạn riêng \(đã gia hạn\)/).textContent).toContain("09/12/2026");
    expect(screen.getByRole("button", { name: "Làm bài" })).toBeTruthy();
  });

  it("không gia hạn: hiện hạn chung như cũ", () => {
    render(<StudentAssignmentRow entry={classifyForStudent({ ...base, end_time: "2026-12-06T17:00:00Z" }, NOW)} onOpen={() => {}} />);
    expect(screen.getByText(/Hạn:/).textContent).toContain("07/12/2026");
    expect(screen.queryByText(/Hạn riêng/)).toBeNull();
  });
});
