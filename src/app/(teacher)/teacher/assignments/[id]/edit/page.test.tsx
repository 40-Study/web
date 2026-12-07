/**
 * "Sửa đề": điền sẵn từ GET /assignments/:id, PUT chỉ gửi trường đã đổi, lỗi giờ của backend hiện ở đúng ô, sửa test case gửi
 * PUT .../testcases/:tcId (hỏi lại khi đã có bài nộp vì sẽ chấm lại).
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createContext, useContext } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { stats } from "@/test/assignment-manage-fixtures";
import { BusinessApiError } from "@/services/business-request";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "a1" }),
  useRouter: () => ({ replace: vi.fn(), push: nav.push }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/editor", () => ({
  TiptapEditor: ({
    value,
    onChange,
    ariaInvalid,
    ariaDescribedBy,
  }: {
    value: string;
    onChange: (v: string) => void;
    ariaInvalid?: boolean;
    ariaDescribedBy?: string;
  }) => (
    <textarea
      aria-label="Yêu cầu chi tiết"
      aria-invalid={ariaInvalid || undefined}
      aria-describedby={ariaDescribedBy}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));
vi.mock("@/components/ui/select", () => {
  const Ctx = createContext<(v: string) => void>(() => undefined);
  return {
    Select: ({ onValueChange, children }: { onValueChange: (v: string) => void; children: React.ReactNode }) => (
      <Ctx.Provider value={onValueChange}>{children}</Ctx.Provider>
    ),
    SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => {
      const onValueChange = useContext(Ctx);
      return <button type="button" onClick={() => onValueChange(value)}>{children}</button>;
    },
  };
});
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: {
    getStats: vi.fn(),
    update: vi.fn(),
    getTestCases: vi.fn(),
    createTestCase: vi.fn(),
    updateTestCase: vi.fn(),
    deleteTestCase: vi.fn(),
  },
}));
vi.mock("@/services/assignment.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment.service")>()),
  assignmentService: { getById: vi.fn() },
}));

import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { assignmentService } from "@/services/assignment.service";
import TeacherAssignmentEditPage from "./page";

const m = vi.mocked(svc);
const DAY = 86_400_000;

const detail = {
  id: "a1",
  type: "homework",
  title: "Two Pointers cơ bản",
  description: "<p>Đề cũ</p>",
  difficulty: "medium",
  language: ["cpp"],
  starter_code: "int main(){}",
  time_limit: 2,
  memory_limit: 256,
  start_time: new Date(Date.now() - DAY).toISOString(),
  end_time: new Date(Date.now() + 5 * DAY).toISOString(),
  allow_late_submission: false,
  late_penalty_percent: 10,
  max_late_days: 3,
  grace_period_minutes: 15,
  is_published: true,
};

const tc = (id: string, order: number, patch = {}) => ({
  id,
  assignment_id: "a1",
  input: `in-${id}`,
  expected_output: `out-${id}`,
  is_hidden: false,
  display_order: order,
  ...patch,
});

function setup(submitted = 0, ref: Partial<ReturnType<typeof stats>["assignment"]> = {}) {
  const s = stats({ submitted_count: submitted });
  s.assignment = { ...s.assignment, ...ref };
  m.getStats.mockResolvedValue(s);
  return renderWithProviders(<TeacherAssignmentEditPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(assignmentService.getById).mockResolvedValue(detail as never);
  m.getTestCases.mockResolvedValue([tc("t1", 0), tc("t2", 1, { is_hidden: true })]);
  m.update.mockResolvedValue(detail as never);
});

describe("Sửa đề — đề bài", () => {
  it("điền sẵn giá trị hiện tại; đổi tên + ân hạn chỉ gửi đúng hai trường", async () => {
    setup();
    const title = (await screen.findByLabelText("Tên bài tập *")) as HTMLInputElement;
    expect(title.value).toBe("Two Pointers cơ bản");
    expect((screen.getByLabelText("Ngôn ngữ (phân cách bởi dấu phẩy) *") as HTMLInputElement).value).toBe("cpp");
    expect((screen.getByLabelText("Code mẫu") as HTMLTextAreaElement).value).toBe("int main(){}");
    expect((screen.getByLabelText("Ân hạn (phút)") as HTMLInputElement).value).toBe("15");
    // Chưa đổi gì: không lưu được.
    expect((screen.getByRole("button", { name: "Lưu thay đổi" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(title, { target: { value: "Hai con trỏ" } });
    fireEvent.change(screen.getByLabelText("Ân hạn (phút)"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => expect(m.update).toHaveBeenCalledWith("a1", { title: "Hai con trỏ", grace_period_minutes: 30 }));
    expect(await screen.findByText("Đã lưu thay đổi.")).toBeTruthy();
  });

  it("ERR_INVALID_TIME_RANGE / ERR_VALIDATION của backend hiện ở đúng ô", async () => {
    m.update.mockRejectedValueOnce(new BusinessApiError(400, "ERR_INVALID_TIME_RANGE", "range"));
    setup();
    const due = await screen.findByLabelText("Hạn nộp");
    fireEvent.change(due, { target: { value: "2099-01-01T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText("Giờ mở bài phải trước hạn nộp.")).toBeTruthy();
    expect(due.getAttribute("aria-invalid")).toBe("true");

    m.update.mockRejectedValueOnce(
      new BusinessApiError(400, "ERR_VALIDATION", "x", undefined, undefined, {
        errors: [{ field: "memory_limit", message: "Giới hạn bộ nhớ phải từ 64 đến 1500 MB." }],
      })
    );
    fireEvent.change(screen.getByLabelText("Giới hạn bộ nhớ (MB)"), { target: { value: "512" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText("Giới hạn bộ nhớ phải từ 64 đến 1500 MB.")).toBeTruthy();
  });

  it("hạn nộp đã qua bị chặn ngay ở ô, không gọi PUT", async () => {
    setup();
    fireEvent.change(await screen.findByLabelText("Hạn nộp"), { target: { value: "2020-01-01T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText("Hạn nộp phải ở tương lai. Hãy chọn lại hạn nộp.")).toBeTruthy();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("đã có bài nộp: đổi giới hạn chấm phải xác nhận trước khi PUT", async () => {
    setup(4);
    fireEvent.change(await screen.findByLabelText("Giới hạn thời gian (giây mỗi test)"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Đã có 4 học viên nộp bài/)).toBeTruthy();
    expect(m.update).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Vẫn lưu" }));
    await waitFor(() => expect(m.update).toHaveBeenCalledWith("a1", { time_limit: 3 }));
  });
});

describe("Sửa đề — luật ô", () => {
  it("time_limit > 20 bị chặn ngay, không gọi PUT", async () => {
    setup();
    const tl = await screen.findByLabelText("Giới hạn thời gian (giây mỗi test)");
    expect(tl.getAttribute("max")).toBe("20");
    fireEvent.change(tl, { target: { value: "21" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText("Giới hạn thời gian phải từ 1 đến 20 giây mỗi test.")).toBeTruthy();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("mô tả Tiptap rỗng: lỗi ở ô, aria-invalid + aria-describedby", async () => {
    setup();
    const editor = await screen.findByLabelText("Yêu cầu chi tiết");
    fireEvent.change(editor, { target: { value: "<p></p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText("Yêu cầu chi tiết không được để trống.")).toBeTruthy();
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    expect(editor.getAttribute("aria-describedby")).toBe("assignment-instructions-error");
    expect(m.update).not.toHaveBeenCalled();
  });

  it("tắt cho nộp muộn: ô trừ điểm / số ngày bị khoá", async () => {
    setup();
    expect((await screen.findByLabelText("Trừ điểm nộp muộn (%)") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Nộp muộn tối đa (ngày)") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Ân hạn (phút)") as HTMLInputElement).disabled).toBe(false);
  });

  it("bài tự luận / trắc nghiệm: ngôn ngữ chỉ hiện chữ, không có bộ test / giới hạn chấm", async () => {
    vi.mocked(assignmentService.getById).mockResolvedValue({ ...detail, language: ["text"] } as never);
    setup(0, { kind: "essay" });
    expect(await screen.findByTestId("assignment-language-readonly")).toBeTruthy();
    expect(screen.getByTestId("assignment-language-readonly").textContent).toMatch(/text/);
    expect(screen.queryByLabelText(/Ngôn ngữ \(/)).toBeNull();
    expect(screen.queryByLabelText("Giới hạn thời gian (giây mỗi test)")).toBeNull();
    expect(screen.queryByRole("heading", { name: /Bộ test/ })).toBeNull();
    expect(m.getTestCases).not.toHaveBeenCalled();
  });

  it("bài code mà chưa có ngôn ngữ: không hiện bộ test", async () => {
    vi.mocked(assignmentService.getById).mockResolvedValue({ ...detail, language: [] } as never);
    setup();
    expect(await screen.findByLabelText("Tên bài tập *")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Bộ test/ })).toBeNull();
  });

  it("sau khi lưu lấy bài server trả về làm mốc (giá trị đã chuẩn hoá)", async () => {
    m.update.mockResolvedValue({ ...detail, title: "Hai con trỏ (đã chuẩn hoá)" } as never);
    setup();
    fireEvent.change(await screen.findByLabelText("Tên bài tập *"), { target: { value: "Hai con trỏ" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() =>
      expect((screen.getByLabelText("Tên bài tập *") as HTMLInputElement).value).toBe("Hai con trỏ (đã chuẩn hoá)")
    );
    expect((screen.getByRole("button", { name: "Lưu thay đổi" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("còn thay đổi chưa lưu: quay lại phải xác nhận; có cảnh báo beforeunload", async () => {
    setup();
    fireEvent.change(await screen.findByLabelText("Tên bài tập *"), { target: { value: "Tên mới hẳn" } });
    const ev = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Quay lại bài tập" }));
    const dialog = await screen.findByRole("dialog");
    expect(nav.push).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Bỏ thay đổi" }));
    expect(nav.push).toHaveBeenCalledWith("/teacher/assignments/a1");
  });
});

const quizStarter = JSON.stringify({
  type: "multiple_choice",
  questions: [
    { question: "1 + 1 bằng mấy?", answers: ["1", "2", "3", "4"], correctIndex: 1 },
    { question: "Thủ đô của Việt Nam?", answers: ["Huế", "Hà Nội", "Đà Nẵng", "Cần Thơ"], correctIndex: 1 },
  ],
});

describe("Sửa đề — bài không phải code", () => {
  it("bài về nhà khai loại tự luận trong starter_code (language rỗng) dù backend cũ trả kind=code: không hỏi ngôn ngữ, không có code mẫu và bộ test", async () => {
    vi.mocked(assignmentService.getById).mockResolvedValue({ ...detail, language: [], starter_code: '{"type":"essay"}' } as never);
    setup();
    expect(await screen.findByLabelText("Tên bài tập *")).toBeTruthy();
    expect(screen.queryByLabelText(/Ngôn ngữ/)).toBeNull();
    expect(screen.queryByTestId("assignment-language-readonly")).toBeNull();
    expect(screen.queryByLabelText("Code mẫu")).toBeNull();
    expect(screen.queryByRole("heading", { name: /Bộ test/ })).toBeNull();
    expect(m.getTestCases).not.toHaveBeenCalled();
  });
});

describe("Sửa đề — câu hỏi bài trắc nghiệm", () => {
  beforeEach(() => {
    vi.mocked(assignmentService.getById).mockResolvedValue({ ...detail, language: [], starter_code: quizStarter } as never);
  });

  it("hiện các câu hỏi và đáp án đúng đã lưu, không có bộ test / code mẫu", async () => {
    setup(0, { kind: "multiple_choice" });
    expect(((await screen.findByLabelText("Câu 1")) as HTMLTextAreaElement).value).toBe("1 + 1 bằng mấy?");
    expect((screen.getByLabelText("Câu 2") as HTMLTextAreaElement).value).toBe("Thủ đô của Việt Nam?");
    expect(screen.getByLabelText("Đáp án đúng của câu 1: B").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByLabelText("Đáp án đúng của câu 2: B").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByLabelText("Code mẫu")).toBeNull();
    expect(screen.queryByRole("heading", { name: /Bộ test/ })).toBeNull();
    expect((screen.getByRole("button", { name: "Lưu câu hỏi" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sửa câu hỏi, đổi đáp án đúng, thêm câu: PUT starter_code mới", async () => {
    m.update.mockResolvedValue({ ...detail, starter_code: "" } as never);
    setup(0, { kind: "multiple_choice" });
    fireEvent.change(await screen.findByLabelText("Câu 1"), { target: { value: "2 + 2 bằng mấy?" } });
    fireEvent.click(screen.getByLabelText("Đáp án đúng của câu 1: D"));
    fireEvent.click(screen.getByRole("button", { name: "Xoá câu 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Thêm câu hỏi" }));
    fireEvent.change(screen.getByLabelText("Câu 2"), { target: { value: "Màu của bầu trời?" } });
    ["Xanh", "Đỏ", "Vàng", "Tím"].forEach((text, i) => {
      fireEvent.change(screen.getAllByLabelText(new RegExp(`^Đáp án ${"ABCD"[i]}`))[1], { target: { value: text } });
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu câu hỏi" }));

    await waitFor(() => expect(m.update).toHaveBeenCalledTimes(1));
    const [id, payload] = m.update.mock.calls[0];
    expect(id).toBe("a1");
    expect(Object.keys(payload)).toEqual(["starter_code"]);
    expect(JSON.parse(payload.starter_code as string)).toEqual({
      type: "multiple_choice",
      questions: [
        { question: "2 + 2 bằng mấy?", answers: ["1", "2", "3", "4"], correctIndex: 3 },
        { question: "Màu của bầu trời?", answers: ["Xanh", "Đỏ", "Vàng", "Tím"], correctIndex: 0 },
      ],
    });
    expect(await screen.findByText("Đã lưu câu hỏi.")).toBeTruthy();
  });

  it("đáp án trống: báo lỗi tại chỗ, không gọi API", async () => {
    setup(0, { kind: "multiple_choice" });
    fireEvent.change((await screen.findAllByLabelText("Đáp án C"))[0], { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu câu hỏi" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Câu 1: hãy nhập đủ 4 đáp án \(thiếu đáp án C\)/);
    expect(m.update).not.toHaveBeenCalled();
  });

  it("đã có bài nộp: hỏi lại (bài nộp cũ giữ điểm) rồi mới PUT", async () => {
    m.update.mockResolvedValue(detail as never);
    setup(3, { kind: "multiple_choice" });
    fireEvent.change(await screen.findByLabelText("Câu 1"), { target: { value: "Sửa đề" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu câu hỏi" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/giữ điểm đã chấm theo đề cũ/)).toBeTruthy();
    expect(m.update).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Vẫn lưu" }));
    await waitFor(() => expect(m.update).toHaveBeenCalledTimes(1));
  });

  it("người chỉ xem: liệt kê câu hỏi, không có nút sửa", async () => {
    setup(0, { kind: "multiple_choice", can_write: false });
    expect(await screen.findByDisplayValue("1 + 1 bằng mấy?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lưu câu hỏi" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm câu hỏi" })).toBeNull();
  });
});

describe("Sửa đề — người chỉ xem (can_write=false)", () => {
  it("không có form, chỉ thông báo; bộ test chỉ liệt kê", async () => {
    setup(0, { can_write: false });
    expect(await screen.findByText(/Bạn chỉ xem được bài này, không sửa được đề/)).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Sửa đề bài" })).toBeNull();
    expect(await screen.findByText("in-t1")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sửa test|Xoá test|Thêm test case/ })).toBeNull();
  });
});

describe("Sửa đề — bộ test", () => {
  it("đang sửa dở một test: mở test khác / thêm test phải xác nhận bỏ nội dung", async () => {
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Sửa test 1" }));
    fireEvent.change(within(screen.getByRole("form", { name: "Sửa test 1" })).getByLabelText("Đầu vào"), { target: { value: "dở" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm test case" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Bỏ nội dung test đang nhập?")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tiếp tục sửa" }));
    expect(screen.getByRole("form", { name: "Sửa test 1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thêm test case" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Bỏ nội dung" }));
    expect(await screen.findByRole("form", { name: "Test mới (3)" })).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Sửa test 1" })).toBeNull();
  });

  it("tải cả test ẩn; sửa test gửi PUT chỉ phần đã đổi", async () => {
    m.updateTestCase.mockResolvedValue(tc("t2", 1, { input: "5 6" }) as never);
    setup();
    expect(await screen.findByText("in-t1")).toBeTruthy();
    expect(screen.getByText(/test ẩn/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sửa test 2" }));
    const form = screen.getByRole("form", { name: "Sửa test 2" });
    fireEvent.change(within(form).getByLabelText("Đầu vào"), { target: { value: "5 6" } });
    fireEvent.click(within(form).getByRole("button", { name: "Lưu test" }));
    await waitFor(() => expect(m.updateTestCase).toHaveBeenCalledWith("a1", "t2", { input: "5 6" }));
    expect(await screen.findByText("Đã lưu test 2.")).toBeTruthy();
  });

  it("đã có bài nộp: sửa test hỏi lại (sẽ chấm lại) rồi mới PUT", async () => {
    m.updateTestCase.mockResolvedValue(tc("t1", 0, { is_hidden: true }) as never);
    setup(3);
    fireEvent.click(await screen.findByRole("button", { name: "Sửa test 1" }));
    const form = screen.getByRole("form", { name: "Sửa test 1" });
    fireEvent.click(within(form).getByRole("checkbox"));
    fireEvent.click(within(form).getByRole("button", { name: "Lưu test" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Bài nộp sẽ được chấm lại/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu và chấm lại" }));
    await waitFor(() => expect(m.updateTestCase).toHaveBeenCalledWith("a1", "t1", { is_hidden: true }));
  });

  it("xoá test cuối của bài đang công bố: nói rõ lý do", async () => {
    m.getTestCases.mockResolvedValue([tc("t1", 0)]);
    m.deleteTestCase.mockRejectedValue(new BusinessApiError(400, "ASSIGNMENT_NO_TEST_CASES", "no tests"));
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Xoá test 1" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Xoá test" }));
    expect(await screen.findByText(/cần ít nhất một test case/)).toBeTruthy();
  });
});
