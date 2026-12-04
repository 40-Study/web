import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { OrgScheduleConflict } from "@/services/org-facility.service";
import { OrgScheduleConflictsPanel } from "./org-schedule-conflicts-panel";

const session = (id: string, name: string, start: string, end: string) => ({ session_id: id, class_id: `c-${id}`, class_name: name, start_time: start, end_time: end });

describe("OrgScheduleConflictsPanel", () => {
  it("không có xung đột: không hiện gì", () => {
    const { container } = render(<OrgScheduleConflictsPanel conflicts={[]} />);
    expect(container.textContent).toBe("");
  });

  it("liệt kê xung đột phòng và giảng viên với ngày, lớp và giờ", () => {
    const conflicts: OrgScheduleConflict[] = [
      { type: "room", date: "2027-03-05", resource_id: "r1", resource_name: "P101 · Cơ sở 1", sessions: [session("1", "Toán 10A", "09:00:00", "10:00:00"), session("2", "Lý 10B", "09:30", "10:30")] },
      { type: "teacher", date: "2027-03-06", resource_id: "t1", resource_name: "Cô Lan", sessions: [session("3", "Hoá 11", "14:00", "15:00"), session("4", "Sinh 11", "14:30", "15:30")] },
    ];
    render(<OrgScheduleConflictsPanel conflicts={conflicts} />);
    expect(screen.getByRole("alert").textContent).toContain("2 xung đột lịch");
    const items = screen.getAllByRole("listitem");
    expect(items[0].textContent).toBe("Phòng P101 · Cơ sở 1 (05/03): Toán 10A 09:00–10:00 trùng Lý 10B 09:30–10:30");
    expect(items[1].textContent).toContain("Giảng viên Cô Lan (06/03)");
  });
});
