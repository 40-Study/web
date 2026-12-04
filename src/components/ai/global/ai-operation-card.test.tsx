import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createSession = vi.hoisted(() => vi.fn());
const updateSession = vi.hoisted(() => vi.fn());
const cancelSession = vi.hoisted(() => vi.fn());
const createEvent = vi.hoisted(() => vi.fn());
const updateAssignment = vi.hoisted(() => vi.fn());
const createLeave = vi.hoisted(() => vi.fn());
const saveNote = vi.hoisted(() => vi.fn());
const createDirect = vi.hoisted(() => vi.fn());
const sendMessage = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());
const startNow = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());

vi.mock("@/services/session.service", () => ({ sessionService: { createSession, updateSession, cancelSession } }));
vi.mock("@/services/personal-event.service", () => ({ personalEventService: { create: createEvent } }));
vi.mock("@/services/assignment.service", () => ({ assignmentService: { update: updateAssignment } }));
vi.mock("@/services/teacher-leave-request.service", () => ({ teacherLeaveRequestService: { create: createLeave } }));
vi.mock("@/services/session-evaluation-note.service", () => ({ sessionEvaluationNoteService: { saveParentNote: saveNote } }));
vi.mock("@/services/conversation.service", () => ({ conversationService: { createDirect, sendMessage } }));
vi.mock("@/services/start-class-now.service", () => ({ startClassNowService: { start: startNow } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: vi.fn(), info: vi.fn() } }));

import { ApiError, NetworkError } from "@/lib/errors";
import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";
import { AiActionCards } from "./ai-action-cards";

const create: AiChatAction = {
  kind: "create_class_session",
  target_id: "class-1",
  label: "Thêm buổi học tối thứ hai",
  payload: { class_id: "class-1", class_name: "React K12", date: "2026-12-14", start_time: "18:00", end_time: "20:00", topic: "Ôn tập hooks" },
};
const reschedule: AiChatAction = {
  kind: "reschedule_class_session",
  target_id: "sess-1",
  label: "Dời buổi học",
  payload: { class_id: "class-1", date: "2026-12-15", start_time: "19:00", end_time: "21:00" },
};
const cancel: AiChatAction = {
  kind: "cancel_class_session",
  target_id: "sess-2",
  label: "Huỷ buổi học ngày 16",
  payload: { class_id: "class-1", class_name: "React K12", session_id: "sess-2", session_date: "2026-12-16", start_time: "18:00", end_time: "20:00", cancel_reason: "Giáo viên bận" },
};

const startNowCard: AiChatAction = {
  kind: "start_class_now",
  target_id: "class-1",
  label: "Dạy ngay lớp React K12 (45 phút)",
  payload: { class_id: "class-1", class_name: "React K12", duration_minutes: 45, topic: "Ôn tập hooks" },
};

function Harness({ actions, onStatus = vi.fn() }: { actions: AiChatAction[]; onStatus?: (i: number, s: ChatActionStatus) => boolean | void }) {
  return <AiActionCards actions={actions} onStatus={onStatus} />;
}

beforeEach(() => {
  for (const f of [createSession, updateSession, cancelSession, createEvent, updateAssignment, createLeave, saveNote, createDirect, sendMessage, toastSuccess, startNow, push]) f.mockReset();
  createSession.mockResolvedValue({ id: "s" });
  updateSession.mockResolvedValue({ id: "s" });
  cancelSession.mockResolvedValue({});
  createEvent.mockResolvedValue({ id: "e" });
  updateAssignment.mockResolvedValue({});
  createLeave.mockResolvedValue({ id: "l" });
  saveNote.mockResolvedValue({});
  createDirect.mockImplementation((id: string) => Promise.resolve({ id: `conv-${id}` }));
  sendMessage.mockResolvedValue({ id: "m" });
  startNow.mockResolvedValue({ session_id: "s", livestream_id: "live-7", join_url: "/rooms/live-7", already_running: false });
});

describe("thẻ ghi dữ liệu: chỉ thực hiện sau khi xác nhận", () => {
  it("thêm buổi học: hiện giờ Asia/Saigon, không gọi API khi chưa xác nhận, rồi gọi createSession đúng ngày/giờ", async () => {
    const onStatus = vi.fn();
    render(<Harness actions={[create]} onStatus={onStatus} />);
    expect(screen.getByText("Lớp: React K12")).toBeTruthy();
    expect(screen.getByText("Thứ hai, 14/12/2026 · 18:00–20:00")).toBeTruthy();
    expect(createSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận thêm buổi" }));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(0, "sent"));
    expect(createSession).toHaveBeenCalledWith("class-1", { date: "2026-12-14", start_time: "18:00", end_time: "20:00", topic: "Ôn tập hooks" });
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "sent"]);
    expect(toastSuccess).toHaveBeenCalledWith("Đã thêm buổi học", expect.anything());
  });

  it("đổi giờ: hiện giờ mới, gọi updateSession với ngày và giờ mới", async () => {
    render(<Harness actions={[reschedule]} />);
    expect(screen.getByText(/Giờ mới: Thứ ba, 15\/12\/2026 · 19:00–21:00/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi giờ" }));
    await waitFor(() => expect(updateSession).toHaveBeenCalledTimes(1));
    expect(updateSession).toHaveBeenCalledWith("class-1", "sess-1", { date: "2026-12-15", start_time: "19:00", end_time: "21:00" });
  });

  it("huỷ buổi học: kiểu nguy hiểm, bấm một lần chưa gọi API, hộp xác nhận nêu giờ buổi học", async () => {
    render(<Harness actions={[cancel]} />);
    expect(screen.getByText(/Buổi học: Thứ tư, 16\/12\/2026 · 18:00–20:00/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Huỷ buổi học" }));
    expect(cancelSession).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/Thứ tư, 16\/12\/2026 · 18:00–20:00/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Giữ buổi học" }));
    expect(cancelSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Huỷ buổi học" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Huỷ buổi học" }));
    await waitFor(() => expect(cancelSession).toHaveBeenCalledWith("class-1", "sess-2", "Giáo viên bận"));
  });

  it("gia hạn bài tập: cả lớp, gọi cập nhật bài tập với hạn mới (không có bulk-extend)", async () => {
    render(<Harness actions={[{ kind: "extend_assignment_deadline", target_id: "as-1", label: "Gia hạn", payload: { assignment_id: "as-1", end_time: "2026-12-20T23:59:00+07:00", previous_end_time: "2026-12-18T23:59:00+07:00" } }]} />);
    expect(screen.getByText(/Hạn cũ: Thứ sáu, 18\/12\/2026/)).toBeTruthy();
    expect(screen.getByText("Áp dụng cho cả lớp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gia hạn" }));
    await waitFor(() => expect(updateAssignment).toHaveBeenCalledWith("as-1", { end_time: "2026-12-20T23:59:00+07:00" }));
  });

  it("việc riêng: thiếu giờ kết thúc thì mặc định một giờ, đúng múi giờ", async () => {
    render(<Harness actions={[{ kind: "create_personal_event", target_id: "x", label: "Họp phụ huynh", payload: { title: "Họp phụ huynh", start_time: "2026-12-18T23:30:00+07:00" } }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Thêm vào lịch" }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent).toHaveBeenCalledWith({ title: "Họp phụ huynh", start_time: "2026-12-18T23:30:00+07:00", end_time: "2026-12-19T00:30:00+07:00", is_all_day: false });
  });

  it("xin nghỉ: lý do sửa được và bắt buộc, gửi kèm buổi học", async () => {
    render(<Harness actions={[{ kind: "create_leave_request", target_id: "sess-9", label: "Xin nghỉ", payload: { reason: "Ốm" } }]} />);
    const box = screen.getByLabelText("Lý do xin nghỉ: Xin nghỉ") as HTMLTextAreaElement;
    expect(box.value).toBe("Ốm");
    fireEvent.change(box, { target: { value: "" } });
    expect((screen.getByRole("button", { name: "Gửi đơn xin nghỉ" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box, { target: { value: "Việc gia đình" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi đơn xin nghỉ" }));
    await waitFor(() => expect(createLeave).toHaveBeenCalledWith({ session_id: "sess-9", reason: "Việc gia đình" }));
  });

  it("ghi chú đánh giá của phụ huynh: gửi nội dung đã sửa cho đúng đánh giá của con", async () => {
    render(<Harness actions={[{ kind: "add_evaluation_note", target_id: "ev-1", label: "Ghi chú", text: "Con hơi mệt hôm đó", payload: { child_id: "kid-1", evaluation_id: "ev-1", note: "Con hơi mệt hôm đó" } }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu ghi chú" }));
    await waitFor(() => expect(saveNote).toHaveBeenCalledWith("kid-1", "ev-1", "Con hơi mệt hôm đó"));
  });

  it("thiếu dữ liệu bắt buộc trong thẻ: báo rõ và không cho xác nhận", () => {
    render(<Harness actions={[{ kind: "create_class_session", target_id: "class-1", label: "Thêm", payload: { class_id: "class-1" } }]} />);
    expect(screen.getByRole("alert").textContent).toContain("thiếu giờ học");
    expect((screen.getByRole("button", { name: "Xác nhận thêm buổi" }) as HTMLButtonElement).disabled).toBe(true);
    expect(createSession).not.toHaveBeenCalled();
  });

  it("Bỏ qua: không gọi API, báo đã bỏ", () => {
    const onStatus = vi.fn();
    render(<Harness actions={[create]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(onStatus).toHaveBeenCalledWith(0, "dismissed");
    expect(createSession).not.toHaveBeenCalled();
  });
});

describe("thẻ Dạy ngay", () => {
  it("không gọi API khi chưa xác nhận; xác nhận gọi start-now rồi vào phòng theo join_url", async () => {
    const onStatus = vi.fn();
    render(<Harness actions={[startNowCard]} onStatus={onStatus} />);
    expect(screen.getByText("Thời lượng: 45 phút")).toBeTruthy();
    expect(startNow).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/live-7"));
    expect(startNow).toHaveBeenCalledWith("class-1", { duration_minutes: 45, topic: "Ôn tập hooks" });
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "sent"]);
  });

  it("thiếu thời lượng thì dùng 60 phút, không gửi chủ đề rỗng", async () => {
    render(<Harness actions={[{ ...startNowCard, payload: { class_id: "class-1" } }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    await waitFor(() => expect(startNow).toHaveBeenCalledWith("class-1", { duration_minutes: 60 }));
  });

  it("503 ERR_ROOM_NOT_OPEN: báo thử lại sau, thẻ về chờ và bấm lại được (không kẹt 'đang xử lý')", async () => {
    startNow.mockRejectedValueOnce(new ApiError(503, "ERR_ROOM_NOT_OPEN", "room not open"));
    const onStatus = vi.fn();
    render(<Harness actions={[startNowCard]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    expect((await screen.findByRole("alert")).textContent).toContain("thử lại sau ít giây");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "pending"]);
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/live-7"));
  });

  it("409 trùng buổi của chính lớp: câu của backend + gợi ý thời lượng ngắn hơn", async () => {
    startNow.mockRejectedValueOnce(new ApiError(409, "ERR_START_NOW_CLASS_OVERLAP", "Giờ này trùng với buổi đang diễn ra của lớp React K12."));
    render(<Harness actions={[startNowCard]} />);
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    const text = (await screen.findByRole("alert")).textContent;
    expect(text).toContain("buổi đang diễn ra của lớp React K12");
    expect(text).toContain("thời lượng ngắn hơn");
  });

  it("409 trùng buổi của giảng viên ở lớp khác: câu của backend, KHÔNG gợi ý rút ngắn", async () => {
    startNow.mockRejectedValueOnce(new ApiError(409, "ERR_START_NOW_TEACHER_OVERLAP", "Bạn đang dạy lớp Vue K3 vào giờ này."));
    render(<Harness actions={[startNowCard]} />);
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    const text = (await screen.findByRole("alert")).textContent;
    expect(text).toContain("Bạn đang dạy lớp Vue K3");
    expect(text).not.toContain("ngắn hơn");
  });

  it("409 chung của backend cũ: câu trung lập; mất mạng cũng cho thử lại", async () => {
    startNow.mockRejectedValueOnce(new ApiError(409, "ERR_CONFLICT", "buổi học trùng giờ với một buổi khác của lớp này hoặc của giảng viên lớp"));
    const onStatus = vi.fn();
    render(<Harness actions={[startNowCard]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    const text = (await screen.findByRole("alert")).textContent;
    expect(text).toContain("của lớp hoặc của bạn");
    expect(text).not.toContain("ngắn hơn");

    startNow.mockRejectedValueOnce(new NetworkError());
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    await waitFor(() => expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "pending", "sending", "pending"]));
  });
});

describe("thẻ ghi dữ liệu: lỗi và trạng thái", () => {
  it("API từ chối (4xx): hiện đúng lỗi tiếng Việt của API trong thẻ, trả về chờ để thử lại", async () => {
    createSession.mockRejectedValueOnce(new ApiError(409, "ERR_CONFLICT", "Lớp đã có buổi học trùng giờ này"));
    const onStatus = vi.fn();
    render(<Harness actions={[create]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận thêm buổi" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Lớp đã có buổi học trùng giờ này");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "pending"]);
    expect((screen.getByRole("button", { name: "Xác nhận thêm buổi" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("mất mạng khi làm: không rõ kết cục nên giữ 'đang xử lý' (không cho làm lần hai)", async () => {
    updateSession.mockRejectedValueOnce(new NetworkError());
    const onStatus = vi.fn();
    render(<Harness actions={[reschedule]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi giờ" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Chưa rõ");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending"]);
  });

  it("đang xử lý: nút khoá và bấm đúp chỉ gọi một lần", async () => {
    let release!: (v: unknown) => void;
    createSession.mockReturnValueOnce(new Promise((r) => (release = r)));
    render(<Harness actions={[create]} />);
    const confirm = screen.getByRole("button", { name: "Xác nhận thêm buổi" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(await screen.findByRole("button", { name: "Đang xử lý…" })).toBeTruthy();
    release({ id: "s" });
    await waitFor(() => expect(createSession).toHaveBeenCalledTimes(1));
  });

  it("trạng thái đã lưu: đã xong / đang xử lý khi tải lại không còn nút xác nhận", () => {
    const { rerender } = render(<AiActionCards actions={[create]} statuses={["sent"]} onStatus={vi.fn()} />);
    expect(screen.getByText(/Đã thêm buổi học/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Xem kết quả/ }).getAttribute("href")).toBe("/teacher/classes/class-1");
    rerender(<AiActionCards actions={[create]} statuses={["sending"]} onStatus={vi.fn()} />);
    expect(screen.getByText(/Có thể đã thực hiện/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xác nhận thêm buổi" })).toBeNull();
  });

  it("open_tuition chỉ là liên kết điều hướng", () => {
    render(<Harness actions={[{ kind: "open_tuition", target_id: "kid-1", label: "Xem học phí của An", href: "/parent/children/kid-1/tuition" }]} />);
    expect(screen.getByRole("link", { name: "Xem học phí của An" }).getAttribute("href")).toBe("/parent/children/kid-1/tuition");
  });
});

describe("Gửi tất cả", () => {
  const parents: AiChatAction[] = ["An", "Bình", "Chi"].map((n, i) => ({
    kind: "message_parent",
    target_id: `p-${i}`,
    recipient_user_id: `user-${i}`,
    label: `Nhắn phụ huynh ${n}`,
    text: `Chào phụ huynh ${n}, mai lớp nghỉ.`,
  }));

  it("chỉ hiện khi có từ hai thẻ nhắn tin chưa gửi; một thẻ thì không", () => {
    const { rerender } = render(<Harness actions={[parents[0]]} />);
    expect(screen.queryByRole("button", { name: /Gửi tất cả/ })).toBeNull();
    rerender(<Harness actions={parents} />);
    expect(screen.getByRole("button", { name: "Gửi tất cả (3)" })).toBeTruthy();
  });

  it("gửi lần lượt từng thẻ sau khi bấm; lỗi của một thẻ hiện ở thẻ đó, các thẻ khác vẫn gửi", async () => {
    sendMessage.mockImplementation((conv: string) =>
      conv === "conv-user-1" ? Promise.reject(new ApiError(403, "ERR_FORBIDDEN", "Bạn không thể nhắn cho người này")) : Promise.resolve({ id: "m" })
    );
    const statuses: Record<number, ChatActionStatus[]> = {};
    const onStatus = vi.fn((i: number, s: ChatActionStatus) => {
      (statuses[i] ??= []).push(s);
    });
    render(<Harness actions={parents} onStatus={onStatus} />);
    expect(createDirect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Gửi tất cả (3)" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Đã gửi 2 · 1 thẻ lỗi/));
    expect(createDirect.mock.calls.map((c) => c[0])).toEqual(["user-0", "user-1", "user-2"]);
    expect(statuses[0]).toEqual(["sending", "sent"]);
    expect(statuses[1]).toEqual(["sending", "pending"]);
    expect(statuses[2]).toEqual(["sending", "sent"]);
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(["Bạn không thể nhắn cho người này"]);
  });
});
