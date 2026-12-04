import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { OrgRoomSelect } from "./org-room-select";

const room = (id: string, name: string, over = {}) => ({ id, organization_id: "o", branch_id: "b", name, is_active: true, ...over });
const TREE = [
  { id: "b1", organization_id: "o", name: "Cơ sở 1", is_active: true, rooms: [room("r1", "P101", { capacity: 30 }), room("r2", "P102", { is_active: false })] },
  { id: "b2", organization_id: "o", name: "Cơ sở cũ", is_active: false, rooms: [room("r3", "P201")] },
];

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockResolvedValue(envelope(TREE));
});

describe("OrgRoomSelect", () => {
  it("nhóm phòng theo chi nhánh, bỏ phòng và chi nhánh ngừng hoạt động", async () => {
    renderWithQuery(<OrgRoomSelect id="room" orgId="o" value="" onChange={vi.fn()} />);
    await userEvent.click(await screen.findByRole("combobox"));
    expect(screen.getByRole("option", { name: "P101 · 30 chỗ" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /P102/ })).toBeNull();
    expect(screen.queryByRole("option", { name: /P201/ })).toBeNull();
  });

  it("phòng đang chọn nhưng đã ngừng hoạt động vẫn hiện để không mất giá trị", async () => {
    renderWithQuery(<OrgRoomSelect id="room" orgId="o" value="r2" onChange={vi.fn()} />);
    await userEvent.click(await screen.findByRole("combobox"));
    expect(screen.getByRole("option", { name: /P102 \(ngừng hoạt động\)/ })).toBeTruthy();
  });

  it("chọn 'chưa xếp phòng' trả chuỗi rỗng", async () => {
    const onChange = vi.fn();
    renderWithQuery(<OrgRoomSelect id="room" orgId="o" value="r1" onChange={onChange} emptyLabel="Dùng phòng của lớp" />);
    await userEvent.click(await screen.findByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: "Dùng phòng của lớp" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("lớp cá nhân (không có tổ chức) hoặc không tải được danh sách: không hiện ô", async () => {
    const { container, unmount } = renderWithQuery(<OrgRoomSelect id="room" orgId={null} value="" onChange={vi.fn()} />);
    expect(container.textContent).toBe("");
    expect(mockApi.get).not.toHaveBeenCalled();
    unmount();
    mockApi.get.mockRejectedValue(new Error("403"));
    const failed = renderWithQuery(<OrgRoomSelect id="room" orgId="o" value="" onChange={vi.fn()} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(failed.container.textContent).toBe("");
  });
});
