/**
 * A-02 (QA hồi quy 03/10/2026): nút làm bài ở /my-assignments từng là <button> không có onClick. A-07: lối vào "Điểm của
 * tôi". Bố cục mới: mặc định tab "Cần làm" nhóm theo hạn, mỗi dòng có tên lớp, tab theo ?tab=, lọc lớp + tìm tên.
 * Đồng hồ ghim ở 10:00 giờ VN thứ Tư 02/12/2026 để nhóm hạn không đổi theo giờ chạy test.
 */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { clickTab } from "@/test/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  usePathname: () => "/my-assignments",
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const at = (days: number, hhmm = "22:00") => {
  const day = new Date(Date.UTC(2026, 11, 2 + days)).toISOString().slice(0, 10);
  return `${day}T${hhmm}:00+07:00`;
};
const base = { description: "", language: ["python"], time_limit: 2, is_published: true, allow_late_submission: false, max_late_days: 0, grace_period_minutes: 0 };
const REACT = { class_id: "k1", class_name: "Lớp ReactJS K12" };
const PY = { class_id: "k2", class_name: "Lớp Python Data K3" };

const ASSIGNMENTS: Record<string, unknown>[] = [
  { ...base, ...REACT, id: "a-open", title: "Bài đang mở", end_time: at(3) },
  { ...base, ...REACT, id: "a-graded", title: "Bài đã chấm", end_time: at(5), my_submission: { id: "s1", status: "graded", score: 9, max_score: 10 } },
  { ...base, ...PY, id: "a-sent", title: "Bài đã nộp", end_time: at(5), my_submission: { id: "s2", status: "submitted", score: null, max_score: null } },
  { ...base, ...PY, id: "a-closed", title: "Bài đã đóng", end_time: at(-30) },
  { ...base, ...PY, id: "a-late", title: "Bài nộp muộn", end_time: at(-1), allow_late_submission: true, max_late_days: 3 },
  { ...base, ...REACT, id: "a-today", title: "Bài hạn hôm nay", end_time: at(0, "23:00") },
  { ...base, ...REACT, id: "a-later", title: "Bài hạn xa", end_time: at(20) },
  { ...base, ...PY, id: "a-draft", title: "Bài chưa công bố", is_published: false, end_time: at(9) },
];

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: ASSIGNMENTS, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { user?: { id: string } }) => unknown) => selector({ user: { id: "student-1" } }),
}));

// next/dynamic bọc import động bằng lazy (cần Suspense); thay bằng component đồng bộ ghi lại props.
vi.mock("next/dynamic", () => ({
  default: () =>
    function WorkOverlayStub(props: { assignmentId: string; userId: string; onClose: () => void }) {
      return (
        <div data-testid="work-overlay">
          <span>{props.assignmentId}</span>
          <span>{props.userId}</span>
          <button onClick={props.onClose}>dong-bai</button>
        </div>
      );
    },
}));

vi.mock("@/services/livestream-classroom.service", () => ({
  livestreamClassroomService: { listSessions: vi.fn(), getAssignments: vi.fn() },
}));

// eslint-disable-next-line import/first
import MyAssignmentsPage from "./page";

const rowOf = (title: string) => screen.getByText(title).closest("li") as HTMLElement;
const titlesShown = () => screen.queryAllByRole("listitem").map((li) => li.querySelector("p")?.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  nav.search = "";
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T03:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("/my-assignments — làm bài và điểm", () => {
  it("'Làm bài' mở màn làm bài của đúng bài tập, với id học viên đang đăng nhập", () => {
    render(<MyAssignmentsPage />);
    expect(screen.queryByTestId("work-overlay")).toBeNull();

    fireEvent.click(within(rowOf("Bài đang mở")).getByRole("button", { name: "Làm bài" }));

    const overlay = screen.getByTestId("work-overlay");
    expect(overlay.textContent).toContain("a-open");
    expect(overlay.textContent).toContain("student-1");
  });

  it("đóng màn làm bài thì quay lại danh sách", () => {
    render(<MyAssignmentsPage />);
    fireEvent.click(within(rowOf("Bài đang mở")).getByRole("button", { name: "Làm bài" }));
    fireEvent.click(screen.getByRole("button", { name: "dong-bai" }));

    expect(screen.queryByTestId("work-overlay")).toBeNull();
  });

  it("bài đã đóng chưa nộp không có nút làm bài: nút bị khoá ở tab 'Đã đóng'", () => {
    nav.search = "tab=closed";
    render(<MyAssignmentsPage />);
    expect(screen.queryByRole("button", { name: "Làm bài" })).toBeNull();
    const btn = within(rowOf("Bài đã đóng")).getByRole("button", { name: "Đã đóng" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it("có lối vào 'Điểm của tôi'", () => {
    render(<MyAssignmentsPage />);
    expect(screen.getByRole("link", { name: /Điểm của tôi/ }).getAttribute("href")).toBe("/my-grades");
  });

  // QA3 Q19: "2s" cạnh đồng hồ trông như đếm ngược. Giới hạn chạy test nay chỉ nằm trong màn làm bài code.
  it("danh sách không còn ghi giới hạn thời gian chạy test", () => {
    render(<MyAssignmentsPage />);
    expect(screen.queryByText(/Giới hạn/)).toBeNull();
    expect(screen.queryByText("2s")).toBeNull();
  });

  it("S5-02: bài đã nộp/đã chấm ở tab 'Đã nộp' có nhãn trạng thái và không tính vào số bài cần làm", () => {
    render(<MyAssignmentsPage />);
    // Cần làm: bài mở, bài hạn hôm nay, bài hạn xa, bài nộp muộn = 4, trong đó 1 quá hạn còn nộp muộn.
    expect(screen.getByText("4 bài cần làm · 1 quá hạn còn nộp muộn")).toBeTruthy();
    expect(screen.queryByText("Đã chấm 9/10")).toBeNull();

    nav.search = "tab=submitted";
    render(<MyAssignmentsPage />);
    expect(screen.getAllByText("Đã chấm 9/10")).toHaveLength(1);
    expect(within(rowOf("Bài đã nộp")).getByText("Đã nộp")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Xem bài nộp" })).toHaveLength(2);
  });

  it("tab 'Sắp tới' đổi tên thành 'Chưa mở' (chỉ có bài chưa công bố / chưa tới giờ mở)", () => {
    nav.search = "tab=upcoming";
    render(<MyAssignmentsPage />);
    expect(screen.getByRole("tab", { name: /Chưa mở/ })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Sắp tới" })).toBeNull();
    expect(titlesShown()).toEqual(["Bài chưa công bố"]);
    expect((within(rowOf("Bài chưa công bố")).getByRole("button", { name: "Chưa mở" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("/my-assignments — bố cục việc cần làm", () => {
  it("mặc định tab 'Cần làm', nhóm Quá hạn / Hôm nay / Tuần này / Sau đó theo thứ tự, không lẫn bài đã nộp/đã đóng", () => {
    render(<MyAssignmentsPage />);
    expect(screen.getByRole("tab", { name: /Cần làm/ }).getAttribute("aria-selected")).toBe("true");
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Quá hạn, còn nộp muộn · 1", "Hôm nay · 1", "Tuần này · 1", "Sau đó · 1"]);
    expect(titlesShown()).toEqual(["Bài nộp muộn", "Bài hạn hôm nay", "Bài đang mở", "Bài hạn xa"]);
    expect(screen.queryByText("Bài đã đóng")).toBeNull();
    expect(screen.queryByText("Bài đã nộp")).toBeNull();
    expect(screen.queryByText("Bài chưa công bố")).toBeNull();
    expect(rowOf("Bài nộp muộn").getAttribute("data-overdue")).toBe("true");
    expect(within(rowOf("Bài nộp muộn")).getByText(/Quá hạn, còn nộp muộn · /)).toBeTruthy();
  });

  it("mỗi dòng có tên lớp và loại bài; không bao giờ hiện id lớp", () => {
    const { container } = render(<MyAssignmentsPage />);
    expect(within(rowOf("Bài đang mở")).getByText(/Lớp ReactJS K12/)).toBeTruthy();
    expect(within(rowOf("Bài đang mở")).getByText("Code · python")).toBeTruthy();
    expect(container.textContent).not.toMatch(/\bk1\b|\bk2\b/);
  });

  it("bài không có tên lớp: ẩn dòng lớp, không thay bằng id", () => {
    const original = ASSIGNMENTS[0];
    ASSIGNMENTS[0] = { ...original, class_name: undefined as never };
    try {
      render(<MyAssignmentsPage />);
      expect(rowOf("Bài đang mở").textContent).not.toContain("k1");
      expect(rowOf("Bài đang mở").textContent).toContain("Code · python");
    } finally {
      ASSIGNMENTS[0] = original;
    }
  });

  it("?tab= chọn tab; giá trị lạ (vd. 'all' của bản cũ) về 'Cần làm'", () => {
    nav.search = "tab=closed";
    const first = render(<MyAssignmentsPage />);
    expect(screen.getByRole("tab", { name: /Đã đóng/ }).getAttribute("aria-selected")).toBe("true");
    expect(titlesShown()).toEqual(["Bài đã đóng"]);
    first.unmount();

    nav.search = "tab=all";
    render(<MyAssignmentsPage />);
    expect(screen.getByRole("tab", { name: /Cần làm/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("bấm tab ghi ?tab= vào URL và giữ tham số khác", () => {
    nav.search = "foo=1";
    render(<MyAssignmentsPage />);
    clickTab(screen.getByRole("tab", { name: /Đã nộp/ }));
    expect(nav.replace).toHaveBeenCalledWith("/my-assignments?foo=1&tab=submitted", { scroll: false });
  });

  it("số trên tab theo đúng danh sách đang lọc", () => {
    render(<MyAssignmentsPage />);
    expect(screen.getByRole("tab", { name: "Cần làm 4" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Đã nộp 2" })).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "hôm nay" } });
    expect(screen.getByRole("tab", { name: "Cần làm 1" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /Đã nộp \d/ })).toBeNull();
  });

  it("tìm không dấu theo tên bài hoặc tên lớp; không khớp thì có trạng thái rỗng + 'Xoá bộ lọc'", () => {
    render(<MyAssignmentsPage />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "han xa" } });
    expect(titlesShown()).toEqual(["Bài hạn xa"]);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "khong co gi" } });
    expect(screen.getByText("Không có bài nào khớp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    expect(titlesShown()).toHaveLength(4);
  });

  it("tab trống không có bộ lọc: nói đã làm hết (tab Cần làm)", () => {
    const saved = [...ASSIGNMENTS];
    ASSIGNMENTS.splice(0, ASSIGNMENTS.length, ...saved.filter((a) => a.my_submission || a.id === "a-closed"));
    try {
      render(<MyAssignmentsPage />);
      expect(screen.getByText("Bạn đã làm hết bài tập")).toBeTruthy();
      expect(screen.getByText("Bạn không có bài tập nào cần làm.")).toBeTruthy();
    } finally {
      ASSIGNMENTS.splice(0, ASSIGNMENTS.length, ...saved);
    }
  });

  it("23:30 giờ VN (16:30 UTC): bài hạn 23:00 hôm nay là quá hạn, bài hạn 23:45 vẫn là 'Hôm nay'", () => {
    const saved = [...ASSIGNMENTS];
    ASSIGNMENTS.splice(0, ASSIGNMENTS.length,
      { ...base, ...REACT, id: "x1", title: "Hạn 23:00", end_time: at(0, "23:00"), allow_late_submission: true, max_late_days: 2 },
      { ...base, ...REACT, id: "x2", title: "Hạn 23:45", end_time: at(0, "23:45") },
    );
    try {
      act(() => void vi.setSystemTime(new Date("2026-12-02T16:30:00Z")));
      render(<MyAssignmentsPage />);
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Quá hạn, còn nộp muộn · 1", "Hôm nay · 1"]);
    } finally {
      ASSIGNMENTS.splice(0, ASSIGNMENTS.length, ...saved);
    }
  });
});
