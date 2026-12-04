/** B2 "Danh sách học viên": tham số lọc/sắp xếp gửi backend, aria-sort, ô đỏ theo tín hiệu, tìm kiếm có debounce. */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { CLASS_A, CLASS_B, makeRow } from "./test-fixtures";

const svc = vi.hoisted(() => ({ listStudents: vi.fn(), listAllStudents: vi.fn() }));
const roster = vi.hoisted(() => ({ rows: [] as unknown[] }));
const getMyStudents = vi.hoisted(() => vi.fn());
const downloadCsv = vi.hoisted(() => vi.fn());

vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, ...svc } };
});
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({
    data: [
      { ...CLASS_A, course_name: "C++ nâng cao", teacher_role: "primary" },
      { ...CLASS_B, course_name: "Nhập môn", teacher_role: "primary" },
      { id: "sub", name: "Dạy thay", course_id: "c9", teacher_role: "substitute" },
    ],
    isLoading: false,
  }),
  useMyStudents: () => ({ data: roster.rows }),
}));
vi.mock("@/components/chat/message-user-button", () => ({ MessageUserButton: () => null }));
vi.mock("@/services/teacher.service", () => ({ teacherService: { getMyStudents } }));
vi.mock("@/lib/csv-export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/csv-export")>()),
  downloadCsv,
}));

// eslint-disable-next-line import/first
import { DEFAULT_LIST_STATE, StudentListView, buildInsightListParams, nextSort, sortHint } from "./student-list-view";
// eslint-disable-next-line import/first
import { unassignedStudents } from "./unassigned-students";

beforeEach(() => {
  vi.clearAllMocks();
  roster.rows = [];
  svc.listStudents.mockResolvedValue({
    items: [
      makeRow(),
      makeRow({
        student: { id: "s2", name: "Hoàng Minh Khôi", user_name: "khoi" },
        class: CLASS_B,
        alert_level: "none",
        open_alerts: 0,
        signals: [],
        inactive_days: 0,
        metrics: { ...makeRow().metrics, attendance_rate: 100, avg_score: 94 },
      }),
    ],
    total: 2,
    page: 1,
    page_size: 20,
  });
});

describe("buildInsightListParams / nextSort", () => {
  it("bỏ bộ lọc 'tất cả', giữ sắp xếp và phân trang", () => {
    expect(buildInsightListParams(DEFAULT_LIST_STATE)).toEqual({
      q: undefined,
      course_id: undefined,
      class_id: undefined,
      alert_level: undefined,
      sort: "alert_level",
      order: "desc",
      page: 1,
      page_size: 20,
    });
    expect(
      buildInsightListParams({ ...DEFAULT_LIST_STATE, q: "  long ", classId: "k1", alertLevel: "none", page: 3 })
    ).toMatchObject({ q: "long", class_id: "k1", alert_level: "none", page: 3 });
  });

  it("cột mới: chỉ số và Học gần nhất tăng dần (lâu chưa học lên đầu), cảnh báo giảm dần; bấm lại thì đảo chiều", () => {
    expect(nextSort(DEFAULT_LIST_STATE, "attendance_rate")).toEqual({ sort: "attendance_rate", order: "asc" });
    expect(nextSort(DEFAULT_LIST_STATE, "last_active")).toEqual({ sort: "last_active", order: "asc" });
    expect(nextSort(DEFAULT_LIST_STATE, "alert_level")).toEqual({ sort: "alert_level", order: "asc" });
    expect(sortHint("last_active", "asc")).toBe("lâu chưa học nhất lên đầu");
  });
});

describe("StudentListView", () => {
  it("bảng chỉ số: phần trăm/điểm kiểu Việt, mức cảnh báo, ô đỏ khi có tín hiệu tương ứng", async () => {
    renderWithQuery(<StudentListView />);
    const rows = await screen.findAllByTestId("insight-row");
    expect(rows).toHaveLength(2);
    const cells = within(rows[0]).getAllByRole("cell");
    expect(cells[2].textContent).toBe("62,5% (đang cảnh báo)");
    expect(cells[2].className).toContain("text-red-700");
    expect(screen.getByRole("columnheader", { name: /Điểm TB \(\/10\)/ })).toBeTruthy();
    expect(cells[4].textContent).toBe("5,8");
    expect(cells[4].className).not.toContain("text-red-700");
    expect(cells[5].textContent).toContain("Cao");
    expect(cells[6].textContent).toBe("7 ngày trước");
    expect(cells[3].textContent).toBe("55%");
    expect(within(rows[1]).getAllByRole("cell")[6].textContent).toBe("hôm nay");
    expect(svc.listStudents).toHaveBeenCalledWith(expect.objectContaining({ sort: "alert_level", order: "desc", page: 1 }));
  });

  it("bấm tiêu đề cột: gửi sort/order mới và cập nhật aria-sort", async () => {
    const user = userEvent.setup();
    renderWithQuery(<StudentListView />);
    await screen.findAllByTestId("insight-row");
    const header = screen.getByRole("columnheader", { name: /Chuyên cần/ });
    expect(header.getAttribute("aria-sort")).toBe("none");
    expect(screen.getByRole("columnheader", { name: /Cảnh báo/ }).getAttribute("aria-sort")).toBe("descending");

    await user.click(within(header).getByRole("button"));
    await waitFor(() =>
      expect(svc.listStudents).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "attendance_rate", order: "asc" }))
    );
    expect(header.getAttribute("aria-sort")).toBe("ascending");

    await user.click(within(header).getByRole("button"));
    await waitFor(() =>
      expect(svc.listStudents).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "attendance_rate", order: "desc" }))
    );
    expect(header.getAttribute("aria-sort")).toBe("descending");
  });

  it("tìm kiếm gửi q sau debounce; lọc lớp gửi class_id; lớp dạy thay không có trong bộ lọc", async () => {
    const user = userEvent.setup();
    renderWithQuery(<StudentListView />);
    await screen.findAllByTestId("insight-row");
    await user.type(screen.getByRole("textbox", { name: "Tìm học viên" }), "long");
    await waitFor(() => expect(svc.listStudents).toHaveBeenLastCalledWith(expect.objectContaining({ q: "long", page: 1 })));

    await user.click(screen.getByRole("combobox", { name: "Lớp" }));
    expect(screen.queryByRole("option", { name: "Dạy thay" })).toBeNull();
    await user.click(await screen.findByRole("option", { name: "K12-A" }));
    await waitFor(() =>
      expect(svc.listStudents).toHaveBeenLastCalledWith(expect.objectContaining({ class_id: CLASS_B.id, q: "long" }))
    );
  });

  it("không khớp bộ lọc: trạng thái rỗng riêng", async () => {
    svc.listStudents.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20 });
    const user = userEvent.setup();
    renderWithQuery(<StudentListView />);
    expect(await screen.findByText("Chưa có học viên nào trong lớp của bạn")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "Tìm học viên" }), "zz");
    expect(await screen.findByText("Không tìm thấy học viên phù hợp")).toBeTruthy();
  });
});

describe("Xuất CSV theo bộ lọc và học viên chưa xếp lớp", () => {
  it("xuất mọi dòng khớp bộ lọc đang áp, ghép mã HS/phụ huynh/SĐT từ /teachers/me/students", async () => {
    svc.listAllStudents.mockResolvedValue([makeRow()]);
    getMyStudents.mockResolvedValue([
      { id: "s1", name: "Trần Hải Long", student_id: "HS-1042", parent_name: "Trần Văn Hùng", parent_phone: "0901", status: "active", enrolled_at: "" },
    ]);
    const user = userEvent.setup();
    renderWithQuery(<StudentListView />);
    await screen.findAllByTestId("insight-row");
    await user.type(screen.getByRole("textbox", { name: "Tìm học viên" }), "long");
    await waitFor(() => expect(svc.listStudents).toHaveBeenLastCalledWith(expect.objectContaining({ q: "long" })));
    await user.click(screen.getByRole("button", { name: "Xuất CSV (theo bộ lọc)" }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
    expect(svc.listAllStudents).toHaveBeenCalledWith(expect.objectContaining({ q: "long", sort: "alert_level" }));
    const csv = downloadCsv.mock.calls[0][1] as string;
    expect(csv).toContain("HS-1042");
    expect(csv).toContain("0901");
    expect(csv).toContain("K11-B");
    expect(csv).toContain("5,8");
  });

  it("mục Chưa xếp lớp: chỉ học viên không ở lớp nào, có lối vào hồ sơ", async () => {
    roster.rows = [
      { id: "s9", name: "Lê Khoá Riêng", student_id: "HS-9", course_name: "Python", status: "active", enrolled_at: "" },
      { id: "s1", name: "Trần Hải Long", class_id: "k1", class_name: "K11-B", course_name: "C++", status: "active", enrolled_at: "" },
      { id: "s1", name: "Trần Hải Long", course_name: "Python", status: "active", enrolled_at: "" },
    ];
    renderWithQuery(<StudentListView />);
    const list = await screen.findByRole("list", { name: "Học viên chưa xếp lớp" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByRole("link", { name: "Lê Khoá Riêng" }).getAttribute("href")).toBe("/teacher/students/s9");
    expect(list.textContent).toContain("Mã HS: HS-9 · Python");
    expect(unassignedStudents(roster.rows as never).map((s) => s.id)).toEqual(["s9"]);
  });
});
