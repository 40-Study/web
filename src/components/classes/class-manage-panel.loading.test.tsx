/**
 * Trang quản lý lớp lúc dữ liệu còn đang tải: nhãn tab không được ghi "(0)", khối "Cần làm" không được kết luận
 * "không có việc nào". Chỉ khi truy vấn thành công mới hiện số / lời kết luận.
 */

import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
const { absenceHook } = vi.hoisted(() => ({ absenceHook: vi.fn() }));
vi.mock("@/hooks/queries/use-absence-requests", () => ({ useTeacherAbsenceRequests: absenceHook }));

import { ClassManagePanel } from "./class-manage-panel";
import { ClassOverviewTab, summarizeSessions } from "./class-overview-tab";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { render } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

const CLASS_ID = "c1";

beforeEach(() => {
  resetMockApi();
  absenceHook.mockReset();
  absenceHook.mockReturnValue({ data: undefined, isLoading: false });
});

describe("ClassManagePanel — số trên nhãn tab", () => {
  it("chưa tải xong học viên / giảng viên: nhãn tab không có số", async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url === `/classes/${CLASS_ID}`) return Promise.resolve(envelope({ id: CLASS_ID, name: "Lớp A", status: "active", student_count: 1 }));
      return new Promise(() => undefined); // các truy vấn còn lại treo ở trạng thái đang tải
    });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    await screen.findByRole("heading", { name: /Lớp A/ });
    expect(screen.getByRole("tab", { name: "Học viên" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Giảng viên" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /\(0\)/ })).toBeNull();
  });

  it("tải xong: nhãn tab có số", async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url === `/classes/${CLASS_ID}`) return Promise.resolve(envelope({ id: CLASS_ID, name: "Lớp A", status: "active", student_count: 0 }));
      if (url.endsWith("/teachers")) return Promise.resolve(envelope({ teachers: [], total: 0 }));
      if (url.endsWith("/students")) return Promise.resolve(envelope({ students: [], total: 0, page: 1, page_size: 100 }));
      return Promise.resolve(envelope({ data: [], total: 0, page: 1, page_size: 20 }));
    });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    expect(await screen.findByRole("tab", { name: "Học viên (0)" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("tab", { name: "Giảng viên (0)" })).toBeTruthy());
  });
});

describe("ClassOverviewTab — khối Cần làm", () => {
  const summary = summarizeSessions([]);
  const base = { summary, canWrite: false, pendingAbsences: 0, onOpenTab: vi.fn() };

  it("đang tải: hiện khung chờ, chưa nói 'Không có việc nào đang chờ'", () => {
    render(<ClassOverviewTab {...base} query={{ isLoading: true, isError: false, error: null, refetch: vi.fn() }} />);
    expect(screen.getByText("Đang tải việc cần làm…")).toBeTruthy();
    expect(screen.queryByText("Không có việc nào đang chờ.")).toBeNull();
  });

  it("đơn xin vắng còn đang tải: vẫn chưa kết luận", () => {
    render(
      <ClassOverviewTab {...base} absencesLoading query={{ isLoading: false, isError: false, error: null, data: { sessions: [] }, refetch: vi.fn() }} />
    );
    expect(screen.queryByText("Không có việc nào đang chờ.")).toBeNull();
  });

  it("tải xong và không có việc: hiện lời kết luận", () => {
    render(
      <ClassOverviewTab {...base} query={{ isLoading: false, isError: false, error: null, data: { sessions: [] }, refetch: vi.fn() }} />
    );
    expect(screen.getByText("Không có việc nào đang chờ.")).toBeTruthy();
  });
});
