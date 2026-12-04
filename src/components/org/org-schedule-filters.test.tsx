import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { OrgBranch } from "@/services/org-facility.service";
import { EMPTY_ORG_SCHEDULE_FILTER, OrgScheduleFilters } from "./org-schedule-filters";

const room = (id: string, branch_id: string, name: string) => ({ id, organization_id: "o", branch_id, name, is_active: true });
const BRANCHES: OrgBranch[] = [
  { id: "b1", organization_id: "o", name: "Cơ sở 1", is_active: true, rooms: [room("r1", "b1", "P101")] },
  { id: "b2", organization_id: "o", name: "Cơ sở 2", is_active: true, rooms: [room("r2", "b2", "P201")] },
];
const TEACHERS = [{ id: "t1", user_name: "lan", full_name: "Cô Lan" }, { id: "t2", user_name: "minh" }];

describe("OrgScheduleFilters", () => {
  it("chọn giảng viên giữ nguyên các bộ lọc khác; hiện tên đầy đủ, không có thì tên đăng nhập", async () => {
    const onChange = vi.fn();
    render(<OrgScheduleFilters value={{ ...EMPTY_ORG_SCHEDULE_FILTER, branch_id: "b1" }} onChange={onChange} teachers={TEACHERS} branches={BRANCHES} />);
    await userEvent.click(screen.getByRole("combobox", { name: "Giảng viên" }));
    expect(screen.getByRole("option", { name: "minh" })).toBeTruthy();
    await userEvent.click(screen.getByRole("option", { name: "Cô Lan" }));
    expect(onChange).toHaveBeenCalledWith({ teacher_id: "t1", branch_id: "b1", room_id: "" });
  });

  it("đổi chi nhánh bỏ phòng đã chọn", async () => {
    const onChange = vi.fn();
    render(<OrgScheduleFilters value={{ teacher_id: "", branch_id: "b1", room_id: "r1" }} onChange={onChange} teachers={[]} branches={BRANCHES} />);
    await userEvent.click(screen.getByRole("combobox", { name: "Chi nhánh" }));
    await userEvent.click(screen.getByRole("option", { name: "Cơ sở 2" }));
    expect(onChange).toHaveBeenCalledWith({ teacher_id: "", branch_id: "b2", room_id: "" });
  });

  it("danh sách phòng chỉ gồm phòng của chi nhánh đang chọn; chưa chọn chi nhánh thì kèm tên chi nhánh", async () => {
    const { unmount } = render(<OrgScheduleFilters value={{ teacher_id: "", branch_id: "b2", room_id: "" }} onChange={vi.fn()} teachers={[]} branches={BRANCHES} />);
    await userEvent.click(screen.getByRole("combobox", { name: "Phòng" }));
    expect(screen.getByRole("option", { name: "P201" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /P101/ })).toBeNull();
    unmount();
    render(<OrgScheduleFilters value={EMPTY_ORG_SCHEDULE_FILTER} onChange={vi.fn()} teachers={[]} branches={BRANCHES} />);
    await userEvent.click(screen.getByRole("combobox", { name: "Phòng" }));
    expect(screen.getByRole("option", { name: "P101 · Cơ sở 1" })).toBeTruthy();
  });
});
