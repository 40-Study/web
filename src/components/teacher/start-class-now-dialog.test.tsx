import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  push: vi.fn(),
  pathname: "/teacher/schedule",
  classes: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => mocks.pathname,
}));
vi.mock("@/services/start-class-now.service", () => ({ startClassNowService: { start: mocks.start } }));
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({ data: mocks.classes, isLoading: false }),
}));
vi.mock("@/hooks/queries/use-courses", () => ({
  useMyCourses: () => ({ data: [{ id: "course-1", title: "React" }], isLoading: false }),
}));

import { StartClassNowDialog } from "./start-class-now-dialog";

const cls = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  course_id: "course-1",
  name: `Lớp ${id}`,
  status: "active",
  ...extra,
});

function renderDialog(props: Partial<React.ComponentProps<typeof StartClassNowDialog>> = {}) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StartClassNowDialog open onOpenChange={() => {}} {...props} />
    </QueryClientProvider>
  );
}

const submitButton = () => screen.getByRole("button", { name: /Bắt đầu và vào phòng/ });

describe("StartClassNowDialog", () => {
  beforeEach(() => {
    mocks.start.mockReset();
    mocks.push.mockReset();
    mocks.pathname = "/teacher/schedule";
    mocks.classes = [];
    window.localStorage.clear();
  });

  it("on a class page skips the class pick, sends duration and topic, then enters the room", async () => {
    mocks.start.mockResolvedValue({ session_id: "s1", livestream_id: "live-9", room_name: "r", join_url: "/rooms/live-9" });
    renderDialog({ fixedClassId: "c1", fixedClassName: "Lớp React K5" });
    expect(screen.getByText("Lớp React K5")).toBeTruthy();
    expect(screen.queryByText("Chọn lớp")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Chủ đề/), { target: { value: "  Ôn tập chương 3 " } });
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/rooms/live-9"));
    expect(mocks.start).toHaveBeenCalledWith("c1", { duration_minutes: 60, topic: "Ôn tập chương 3" });
  });

  it("omits an empty topic", async () => {
    mocks.start.mockResolvedValue({ session_id: "s1", livestream_id: "live-1" });
    renderDialog({ fixedClassId: "c1" });
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    expect(mocks.start).toHaveBeenCalledWith("c1", { duration_minutes: 60 });
  });

  it("auto-selects the only class", async () => {
    mocks.classes = [cls("only")];
    mocks.start.mockResolvedValue({ session_id: "s1", livestream_id: "live-2" });
    renderDialog();
    await waitFor(() => expect((submitButton() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/rooms/live-2"));
    expect(mocks.start.mock.calls[0][0]).toBe("only");
  });

  it("prefills the class from the current class page URL", async () => {
    mocks.classes = [cls("a"), cls("b")];
    mocks.pathname = "/teacher/classes/b/attendance";
    mocks.start.mockResolvedValue({ session_id: "s1", livestream_id: "live-3" });
    renderDialog();
    await waitFor(() => expect((submitButton() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.start.mock.calls[0][0]).toBe("b"));
  });

  it("falls back to the class taught last time, then leaves the pick empty", async () => {
    mocks.classes = [cls("a"), cls("b")];
    window.localStorage.setItem("start-class-now:last-class", "a");
    mocks.start.mockResolvedValue({ session_id: "s1", livestream_id: "live-4" });
    const { unmount } = renderDialog();
    await waitFor(() => expect((submitButton() as HTMLButtonElement).disabled).toBe(false));
    unmount();

    window.localStorage.clear();
    renderDialog();
    expect((submitButton() as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it("ignores substitute-only and archived classes", async () => {
    mocks.classes = [cls("sub", { teacher_role: "substitute" }), cls("old", { status: "archived" }), cls("mine")];
    renderDialog();
    // Chỉ còn một lớp hợp lệ nên được tự chọn.
    await waitFor(() => expect((submitButton() as HTMLButtonElement).disabled).toBe(false));
  });

  it("keeps the dialog open with a retry hint when the room cannot open (503 ERR_ROOM_NOT_OPEN), and allows a retry", async () => {
    mocks.start.mockRejectedValueOnce(
      new ApiError(503, "ERR_ROOM_NOT_OPEN", "room not open")
    );
    renderDialog({ fixedClassId: "c1" });
    fireEvent.click(submitButton());
    expect((await screen.findByRole("alert")).textContent).toContain("thử lại sau ít giây");
    expect(mocks.push).not.toHaveBeenCalled();
    mocks.start.mockResolvedValueOnce({ session_id: "s1", livestream_id: "live-5" });
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/rooms/live-5"));
    expect(mocks.start).toHaveBeenCalledTimes(2);
  });

  it("room not open with a session_id: shows the LiveKit reason and retries the SAME session instead of creating another", async () => {
    mocks.start.mockRejectedValueOnce(
      new ApiError(503, "ERR_ROOM_NOT_OPEN", "Chưa mở được phòng học. Hãy thử lại sau ít giây.", undefined, {
        code: "ERR_ROOM_NOT_OPEN",
        reason: "LIVEKIT_UNREACHABLE",
        session_id: "sess-1",
        class_id: "c1",
      })
    );
    renderDialog({ fixedClassId: "c1" });
    fireEvent.change(screen.getByLabelText(/Chủ đề/), { target: { value: "Ôn tập" } });
    fireEvent.click(submitButton());
    const alert = (await screen.findByRole("alert")).textContent ?? "";
    expect(alert).toContain("không kết nối được");
    expect(alert).toContain("Thử mở lại");
    expect(mocks.push).not.toHaveBeenCalled();

    const retry = screen.getByRole("button", { name: /Thử mở lại/ });
    expect(screen.queryByRole("button", { name: /Bắt đầu và vào phòng/ })).toBeNull();
    mocks.start.mockResolvedValueOnce({ session_id: "sess-1", livestream_id: "live-7", already_running: true });
    fireEvent.click(retry);
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/rooms/live-7"));
    expect(mocks.start).toHaveBeenLastCalledWith("c1", { duration_minutes: 60, session_id: "sess-1" });
  });

  it("retrying a session that is no longer running goes back to starting a new one", async () => {
    mocks.start.mockRejectedValueOnce(
      new ApiError(503, "ERR_ROOM_NOT_OPEN", "room not open", undefined, { session_id: "sess-2" })
    );
    renderDialog({ fixedClassId: "c1" });
    fireEvent.click(submitButton());
    const retry = await screen.findByRole("button", { name: /Thử mở lại/ });
    mocks.start.mockRejectedValueOnce(
      new ApiError(409, "ERR_START_NOW_SESSION_GONE", "Buổi học này không còn diễn ra nên không mở lại phòng được.")
    );
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("không còn diễn ra"));
    expect(submitButton()).toBeTruthy();
    expect(mocks.start).toHaveBeenLastCalledWith("c1", { duration_minutes: 60, session_id: "sess-2" });
  });

  it("overlap with the teacher's other class shows the server message without a shorten hint; class overlap adds the hint", async () => {
    mocks.start.mockRejectedValueOnce(new ApiError(409, "ERR_START_NOW_TEACHER_OVERLAP", "Bạn đang dạy lớp Vue K3 vào giờ này."));
    renderDialog({ fixedClassId: "c1" });
    fireEvent.click(submitButton());
    const teacher = (await screen.findByRole("alert")).textContent;
    expect(teacher).toContain("Bạn đang dạy lớp Vue K3");
    expect(teacher).not.toContain("ngắn hơn");
    mocks.start.mockRejectedValueOnce(new ApiError(409, "ERR_START_NOW_CLASS_OVERLAP", "Lớp đang có buổi khác vào giờ này."));
    fireEvent.click(submitButton());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("thời lượng ngắn hơn"));
    // Backend đã có sẵn gợi ý trong câu: không nối thêm lần hai.
    mocks.start.mockRejectedValueOnce(new ApiError(409, "ERR_START_NOW_CLASS_OVERLAP", "Trùng buổi 19:00. Hãy chọn thời lượng ngắn hơn."));
    fireEvent.click(submitButton());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Trùng buổi 19:00. Hãy chọn thời lượng ngắn hơn."));
  });

  it("goes to join_url from the backend, also when the running session is returned", async () => {
    mocks.start.mockResolvedValueOnce({ session_id: "s1", livestream_id: "live-8", join_url: "/rooms/live-8", already_running: true });
    renderDialog({ fixedClassId: "c1" });
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/rooms/live-8"));
  });

  it("ignores an off-site join_url", async () => {
    mocks.start.mockResolvedValue({ session_id: "s1", livestream_id: "live-9", join_url: "https://evil.example/x" });
    renderDialog({ fixedClassId: "c1" });
    fireEvent.click(submitButton());
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/rooms/live-9"));
  });

  it("a double submit creates one session", async () => {
    let resolve!: (value: unknown) => void;
    mocks.start.mockImplementation(() => new Promise((r) => { resolve = r; }));
    renderDialog({ fixedClassId: "c1" });
    const form = submitButton().closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.start).toHaveBeenCalledTimes(1));
    resolve({ session_id: "s1", livestream_id: "live-6" });
    await waitFor(() => expect(mocks.push).toHaveBeenCalledTimes(1));
  });
});
