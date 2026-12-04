/**
 * Trang Nhật ký hoạt động (contract C2): bảng thật từ API, bộ lọc nằm trên URL, đủ trạng thái
 * loading/lỗi/rỗng, và KHÔNG còn banner "chưa ghi nhận" của bản stub.
 */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditLogItem } from "@/services/audit-log.service";
import AdminAuditLogsPage from "./page";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/admin/audit-logs",
  useSearchParams: () => new URLSearchParams(search),
}));

const ACTOR = "3f2a9c1e-7b4d-4e0a-9d51-0c8f6a2b1e34";

function log(overrides: Partial<AuditLogItem>): AuditLogItem {
  return {
    id: "l1",
    created_at: "2026-10-03T03:00:00Z",
    actor: { id: "a1", name: "Quản Trị Viên", email: "admin@40study.test" },
    action: "user.lock",
    target_type: "user",
    target_id: "u-123",
    status_code: 200,
    ip: "203.0.113.7",
    metadata: null,
    ...overrides,
  };
}

let queryResult: Record<string, unknown>;
const useAuditLogs = vi.fn((params: unknown) => {
  void params;
  return queryResult;
});
vi.mock("@/hooks/queries/use-audit-logs", () => ({
  useAuditLogs: (params: unknown) => useAuditLogs(params),
  useAuditLogActions: () => ({ data: ["user.lock", "course.approve"] }),
}));

function ok(items: AuditLogItem[], total = items.length) {
  queryResult = {
    data: { items, total, page: 1, page_size: 20 },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  };
}

beforeEach(() => {
  replace.mockClear();
  useAuditLogs.mockClear();
  search = "";
  ok([]);
});

describe("AdminAuditLogsPage", () => {
  it("hiện dòng nhật ký thật: người thao tác, nhãn hành động, đối tượng, IP — và bỏ banner stub", () => {
    ok([
      log({}),
      log({ id: "l2", action: "future.action", actor: null, target_type: "", target_id: null, ip: null }),
    ]);
    render(<AdminAuditLogsPage />);

    const row = screen.getByText("Quản Trị Viên").closest("tr")!;
    expect(within(row).getByText("admin@40study.test")).toBeTruthy();
    expect(within(row).getByText("Khoá tài khoản")).toBeTruthy();
    expect(within(row).getByText("Người dùng: u-123")).toBeTruthy();
    expect(within(row).getByText("203.0.113.7")).toBeTruthy();
    expect(within(row).getByText("03/10/2026 10:00")).toBeTruthy(); // giờ Việt Nam

    const unknown = screen.getByText("future.action").closest("tr")!; // mã lạ hiện nguyên mã
    expect(within(unknown).getByText("Tài khoản không còn")).toBeTruthy();
    expect(screen.queryByText(/chưa ghi nhận nhật ký/i)).toBeNull();
  });

  it("QA4-A02: thao tác vai trò tổ chức hiện tên người dùng và dòng phụ tổ chức + vai trò", () => {
    ok([
      log({
        action: "user.org_role_revoke",
        target_id: "52ed9bd3",
        metadata: { organization_name: "QA3 Org 261104", role_code: "9b1c0d2e-role-uuid", role_name: "QA3_TEACHER", target_user_name: "Đặng Bá Quân" },
      }),
    ]);
    render(<AdminAuditLogsPage />);

    const row = screen.getByText("Người dùng: Đặng Bá Quân").closest("tr")!;
    expect(within(row).getByText("Tổ chức QA3 Org 261104 · Vai trò Qa3 Teacher")).toBeTruthy();
    expect(within(row).queryByText(/52ed9bd3/)).toBeNull();
    expect(within(row).queryByText(/9b1c0d2e/)).toBeNull();
  });

  // ADM-L9 (smoke 2): ở 390px bảng 7 cột cuộn ngang, cột "Hành động" bị cắt/rớt nhiều dòng. Dưới sm mỗi dòng
  // thành thẻ xếp dọc; tiêu đề cột ẩn đi nên mỗi ô phải mang nhãn cột (data-label) để thẻ vẫn đọc được.
  it("mỗi ô của dòng có data-label trùng tiêu đề cột, để dưới sm hiện thành thẻ có nhãn", () => {
    ok([log({})]);
    render(<AdminAuditLogsPage />);
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent ?? "");
    const row = screen.getByText("Quản Trị Viên").closest("tr")!;
    const labels = Array.from(row.querySelectorAll("td")).map((td) => td.getAttribute("data-label"));
    expect(labels).toEqual(headers.map((h) => h || null));
    expect(labels.slice(0, 6)).toEqual(["Thời gian", "Người thao tác", "Hành động", "Đối tượng", "Kết quả", "IP"]);
  });

  it("metadata chỉ mở khi bấm Chi tiết và hiện dạng văn bản (không render HTML)", () => {
    ok([log({ metadata: { old: "0", new: "10", note: "<img src=x onerror=alert(1)>" } })]);
    const { container } = render(<AdminAuditLogsPage />);
    expect(screen.queryByText(/"old"/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Chi tiết" }));
    expect(screen.getByText(/"new": "10"/)).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ẩn chi tiết" }));
    expect(screen.queryByText(/"old"/)).toBeNull();
  });

  it("dòng không có metadata thì không có nút Chi tiết", () => {
    ok([log({ metadata: null })]);
    render(<AdminAuditLogsPage />);
    expect(screen.queryByRole("button", { name: "Chi tiết" })).toBeNull();
  });

  it("rỗng, đang tải và lỗi đều có trạng thái riêng", () => {
    ok([]);
    const { unmount } = render(<AdminAuditLogsPage />);
    expect(screen.getByText("Chưa có nhật ký hoạt động nào")).toBeTruthy();
    unmount();

    queryResult = { data: undefined, isLoading: true, isError: false, error: null, refetch: vi.fn() };
    const loading = render(<AdminAuditLogsPage />);
    expect(screen.queryByText("Chưa có nhật ký hoạt động nào")).toBeNull();
    loading.unmount();

    queryResult = { data: undefined, isLoading: false, isError: true, error: new Error("boom"), refetch: vi.fn() };
    render(<AdminAuditLogsPage />);
    expect(screen.queryByText("Chưa có nhật ký hoạt động nào")).toBeNull();
    expect(screen.getByRole("button", { name: /thử lại/i })).toBeTruthy();
  });

  it("bộ lọc đọc từ URL và truyền xuống query", () => {
    search = `action=course.approve&actor_id=${ACTOR}&from=2026-10-01&to=2026-10-05&page=3`;
    ok([log({})], 100);
    render(<AdminAuditLogsPage />);
    expect(useAuditLogs).toHaveBeenLastCalledWith({
      page: 3, page_size: 20, action: "course.approve", actor_id: ACTOR, from: "2026-10-01", to: "2026-10-05",
    });
    expect(screen.getByLabelText("Lọc theo hành động").textContent).toContain("Duyệt khoá học");
    expect((screen.getByLabelText("Từ ngày") as HTMLInputElement).value).toBe("2026-10-01");
  });

  it("đổi bộ lọc ghi lên URL và về trang 1; chọn Tất cả xoá tham số", async () => {
    search = "page=4&action=user.lock";
    ok([log({})], 100);
    const { rerender } = render(<AdminAuditLogsPage />);
    // Mô phỏng Next: sau mỗi router.replace URL đổi và trang render lại với query mới. (Mock cũ giữ URL
    // cố định nên mỗi bước đều tính từ query gốc — khác thực tế, và che mất lỗi mất Từ ngày, ADM-L8.)
    const commitUrl = () => {
      search = String(replace.mock.lastCall?.[0]).split("?")[1] ?? "";
      rerender(<AdminAuditLogsPage />);
    };

    fireEvent.click(screen.getByLabelText("Lọc theo hành động"));
    fireEvent.click(await screen.findByRole("option", { name: "Duyệt khoá học" }));
    expect(replace).toHaveBeenLastCalledWith("/admin/audit-logs?action=course.approve", { scroll: false });
    commitUrl();

    fireEvent.click(screen.getByLabelText("Lọc theo hành động"));
    fireEvent.click(await screen.findByRole("option", { name: "Tất cả hành động" }));
    expect(replace).toHaveBeenLastCalledWith("/admin/audit-logs", { scroll: false });
    commitUrl();

    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-10-02" } });
    expect(replace).toHaveBeenLastCalledWith("/admin/audit-logs?from=2026-10-02", { scroll: false });
  });

  it("phân trang: chỉ hiện khi nhiều trang, Sau/Trước đổi ?page=", () => {
    ok([log({})], 20);
    const { unmount } = render(<AdminAuditLogsPage />);
    expect(screen.queryByRole("button", { name: "Sau" })).toBeNull();
    unmount();

    search = "page=2";
    ok([log({})], 45); // 3 trang
    render(<AdminAuditLogsPage />);
    expect(screen.getByText(/Trang 2\/3/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    expect(replace).toHaveBeenLastCalledWith("/admin/audit-logs?page=3", { scroll: false });
    fireEvent.click(screen.getByRole("button", { name: "Trước" }));
    expect(replace).toHaveBeenLastCalledWith("/admin/audit-logs", { scroll: false });
  });
  // L7 (QA 261009): backend trả 400 INVALID_FILTER cho actor_id không phải UUID; gõ dở dang không được bắn request.
  describe("L7 — ô lọc theo ID người thao tác", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const typeActor = (value: string) => {
      fireEvent.change(screen.getByLabelText("Lọc theo ID người thao tác"), { target: { value } });
      act(() => {
        vi.advanceTimersByTime(600); // qua mốc debounce
      });
    };
    const actorIdsQueried = () => useAuditLogs.mock.calls.map((c) => (c[0] as { actor_id: string }).actor_id);

    it("gõ dở UUID: không ghi lên URL, không truyền xuống query, có gợi ý định dạng", () => {
      render(<AdminAuditLogsPage />);
      typeActor("3f2a9c1e-7b4d");
      expect(replace).not.toHaveBeenCalled();
      expect(actorIdsQueried().every((id) => id === "")).toBe(true);
      expect(screen.getByText(/UUID đầy đủ/)).toBeTruthy();
    });

    it("đủ UUID: ghi ?actor_id= và hết gợi ý; chữ hoa vẫn hợp lệ", () => {
      render(<AdminAuditLogsPage />);
      typeActor(`  ${ACTOR.toUpperCase()}  `);
      expect(replace).toHaveBeenLastCalledWith(`/admin/audit-logs?actor_id=${encodeURIComponent(ACTOR.toUpperCase())}`, { scroll: false });
      expect(screen.queryByText(/UUID đầy đủ/)).toBeNull();
    });

    it("xoá ô: bỏ ?actor_id= khỏi URL", () => {
      search = `actor_id=${ACTOR}`;
      render(<AdminAuditLogsPage />);
      typeActor("");
      expect(replace).toHaveBeenLastCalledWith("/admin/audit-logs", { scroll: false });
    });

    it("sửa dở một UUID đang lọc: URL/query giữ nguyên giá trị hợp lệ cũ, không gửi giá trị dở", () => {
      search = `actor_id=${ACTOR}`;
      render(<AdminAuditLogsPage />);
      typeActor(ACTOR.slice(0, -3));
      expect(replace).not.toHaveBeenCalled();
      expect(actorIdsQueried().every((id) => id === ACTOR)).toBe(true);
    });

    it("link chia sẻ có actor_id sai dạng: không gửi lên API (tránh 400), ô nhập hiện giá trị kèm gợi ý", () => {
      search = "actor_id=a1";
      render(<AdminAuditLogsPage />);
      expect(actorIdsQueried().every((id) => id === "")).toBe(true);
      expect((screen.getByLabelText("Lọc theo ID người thao tác") as HTMLInputElement).value).toBe("a1");
      expect(screen.getByText(/UUID đầy đủ/)).toBeTruthy();
    });
  });
});
