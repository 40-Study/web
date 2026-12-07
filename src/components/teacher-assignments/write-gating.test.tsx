/**
 * Backend #253: "Cho 0 điểm" chỉ hiện khi `zero_grade_allowed && can_write`; `can_write === false` (scope=org, không phải chủ tổ
 * chức) ẩn mọi thao tác ghi của dòng. Backend cũ chưa trả các cờ này thì giữ hành vi cũ (việc cần làm: hiện; danh sách: không).
 */
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { assignmentItem, todo } from "@/test/assignment-manage-fixtures";
import { zeroGradeVisible } from "./assignment-manage-format";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/hooks/queries/use-classes", () => ({ useMyClasses: () => ({ data: [] }) }));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { getTodo: vi.fn(), list: vi.fn() },
}));

import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { TodoView } from "./todo-view";
import { AllAssignmentsList } from "./all-assignments-list";

const m = vi.mocked(svc);

describe("zeroGradeVisible — ma trận", () => {
  it.each([
    [{}, true, true],
    [{}, false, false],
    [{ zero_grade_allowed: true, can_write: true }, false, true],
    [{ zero_grade_allowed: true }, false, true],
    [{ zero_grade_allowed: false, can_write: true }, true, false],
    [{ zero_grade_allowed: true, can_write: false }, true, false],
    [{ zero_grade_allowed: false, can_write: false }, true, false],
    [{ can_write: false }, true, false],
  ])("%j (fallback %s) → %s", (flags, fallback, expected) => {
    expect(zeroGradeVisible(flags, fallback)).toBe(expected);
  });
});

const overdue = (flags: object) =>
  assignmentItem({ id: "a2", title: "Đệ quy cơ bản", status: "past_due", unresolved_missing_count: 2, ...flags });

function renderTodoWith(items: ReturnType<typeof assignmentItem>[], extra: Parameters<typeof todo>[0] = {}) {
  m.getTodo.mockResolvedValue(todo({ badge_count: 1, overdue_missing: { count: items.length, items }, ...extra }));
  return renderWithProviders(<TodoView scope="org" onShowAll={vi.fn()} />);
}

beforeEach(() => vi.clearAllMocks());

describe("Việc cần làm — Cho 0 điểm", () => {
  it("backend cũ (không có cờ): vẫn hiện như trước", async () => {
    renderTodoWith([overdue({})]);
    expect(await screen.findByRole("button", { name: "Cho 0 điểm học viên chưa nộp Đệ quy cơ bản" })).toBeTruthy();
  });

  it("zero_grade_allowed=false: ẩn, các thao tác khác còn", async () => {
    renderTodoWith([overdue({ zero_grade_allowed: false, can_write: true })]);
    expect(await screen.findByRole("button", { name: "Nhắc nộp Đệ quy cơ bản" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cho 0 điểm/ })).toBeNull();
  });

  it("zero_grade_allowed && can_write: hiện", async () => {
    renderTodoWith([overdue({ zero_grade_allowed: true, can_write: true })]);
    expect(await screen.findByRole("button", { name: "Cho 0 điểm học viên chưa nộp Đệ quy cơ bản" })).toBeTruthy();
  });
});

describe("Việc cần làm — can_write=false ẩn mọi thao tác ghi", () => {
  it("quá hạn, chờ chốt, treo, sắp hết hạn, nháp", async () => {
    const ro = { can_write: false, zero_grade_allowed: true };
    renderTodoWith([overdue(ro)], {
      awaiting_finalization: { count: 1, items: [assignmentItem({ id: "a1", ...ro })] },
      stuck_submissions: { count: 1, items: [assignmentItem({ id: "a3", title: "Bài treo", stuck_pending_count: 1, ...ro })] },
      due_soon: { count: 1, items: [assignmentItem({ id: "a4", title: "Bài sắp hạn", ...ro })] },
      unpublished: { count: 1, items: [assignmentItem({ id: "a5", title: "Bài nháp", status: "draft", ...ro })] },
    });
    expect(await screen.findByRole("heading", { name: /Quá hạn/ })).toBeTruthy();
    for (const name of [/Cho 0 điểm/, /Nhắc/, /Gia hạn chung/, /Chốt hàng loạt/, /Chấm lại/, /Giao ngay/]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    for (const name of [/Chấm nhanh/, /Chấm tay/, /Sửa đề/]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
    // Đường xem (chỉ đọc) vẫn còn.
    expect(screen.getByRole("link", { name: "Xem bài nộp Bài treo" })).toBeTruthy();
  });

  it("nháp được ghi: có “Sửa đề” mở màn sửa, không còn link Khoá → Lớp → Buổi", async () => {
    renderTodoWith([], { unpublished: { count: 1, items: [assignmentItem({ id: "a5", title: "Bài nháp", status: "draft" })] } });
    const link = await screen.findByRole("link", { name: "Sửa đề Bài nháp" });
    expect(link.getAttribute("href")).toBe("/teacher/assignments/a5/edit");
    expect(screen.queryByText(/Khoá → Lớp → Buổi/)).toBeNull();
  });
});

describe("Việc cần làm — nháp gắn buổi", () => {
  it("nháp có session_id: giữ link công bố ở Khoá → Lớp → Buổi cạnh Sửa đề; bài hẹn giờ thì không", async () => {
    renderTodoWith([], {
      unpublished: {
        count: 2,
        items: [
          assignmentItem({ id: "d1", title: "Nháp buổi", status: "draft", session_id: "s1" }),
          assignmentItem({ id: "d2", title: "Hẹn giờ buổi", status: "scheduled", session_id: "s2", start_time: "2099-01-01T00:00:00Z" }),
        ],
      },
    });
    expect((await screen.findByRole("link", { name: "Công bố Nháp buổi ở Khoá → Lớp → Buổi" })).getAttribute("href")).toBe(
      "/teacher/assignments?tab=all&view=tree&classId=c1&sessionId=s1"
    );
    expect(screen.getByRole("link", { name: "Sửa đề Nháp buổi" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sửa đề Hẹn giờ buổi" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Công bố Hẹn giờ buổi/ })).toBeNull();
  });
});

describe("Danh sách — Cho 0 điểm + can_write", () => {
  function renderList(items: ReturnType<typeof assignmentItem>[]) {
    m.list.mockResolvedValue({ items, total: items.length, page: 1, page_size: 20 });
    return renderWithProviders(<AllAssignmentsList scope="org" />);
  }

  it("backend cũ: không có nút (giữ như trước)", async () => {
    renderList([overdue({})]);
    expect(await screen.findByRole("link", { name: "Chấm nhanh Đệ quy cơ bản" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cho 0 điểm/ })).toBeNull();
  });

  it("zero_grade_allowed && can_write: có nút", async () => {
    renderList([overdue({ zero_grade_allowed: true, can_write: true })]);
    expect(await screen.findByRole("button", { name: "Cho 0 điểm học viên chưa nộp Đệ quy cơ bản" })).toBeTruthy();
  });

  it("can_write=false: chỉ còn “Mở”, không chấm nhanh / cho 0", async () => {
    renderList([overdue({ zero_grade_allowed: true, can_write: false })]);
    expect(await screen.findByRole("link", { name: "Mở Đệ quy cơ bản" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Chấm nhanh/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Cho 0 điểm/ })).toBeNull();
  });
});
