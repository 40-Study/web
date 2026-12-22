import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const camera = vi.hoisted(() => ({ enabledCalls: [] as boolean[], status: "starting" }));

vi.mock("@/hooks/use-attention-camera", () => ({
  useAttentionCamera: (enabled: boolean) => {
    camera.enabledCalls.push(enabled);
    return {
      status: enabled ? camera.status : "off",
      error: "",
      gazeRef: { current: { gaze: null, quality: "none" } },
      setQuizActive: vi.fn(),
      noteInteraction: vi.fn(),
    };
  },
}));
const signals = vi.hoisted(() => ({ options: undefined as { onBinClosed?: (bin: unknown) => void } | undefined }));
vi.mock("@/hooks/use-study-signals", () => ({
  useStudySignals: (_m: unknown, _l: unknown, _e: unknown, _s: unknown, options: { onBinClosed?: (bin: unknown) => void }) => {
    signals.options = options;
    return { attention: { state: "drifting", focusScore: 61 } };
  },
}));
vi.mock("./study-quiz-modal", () => ({ StudyQuizModal: () => null }));

import { StudentAttentionLayer } from "./student-attention-layer";

const OPT_OUT_KEY = "study-attention-camera-opt-out";
const lastEnabled = () => camera.enabledCalls[camera.enabledCalls.length - 1];

describe("StudentAttentionLayer nhịp lớp", () => {
  beforeEach(() => window.localStorage.clear());

  it("gửi trạng thái chú ý hiện tại cho giáo viên và gói riêng khi đóng bin", () => {
    const publishPulse = vi.fn();
    render(<StudentAttentionLayer sessionId="s1" publishPulse={publishPulse} />);
    expect(publishPulse).toHaveBeenCalledWith(expect.objectContaining({ kind: "heartbeat", state: "drifting", focus_score: 61, camera_on: false }), false);
    signals.options?.onBinClosed?.({ state: "distracted", focus_score: 30, camera_mode: "on" });
    // Gói đóng bin mang điểm đang hiển thị (61), không phải điểm riêng của bin (30): hai số khác nhau từng làm lệch chữ/số.
    expect(publishPulse).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "bin", state: "distracted", focus_score: 61, camera_on: true }), true);
  });

  it("học sinh đã tắt chia sẻ thì không gửi gì", () => {
    window.localStorage.setItem("class-pulse-sharing-opt-out", "1");
    const publishPulse = vi.fn();
    render(<StudentAttentionLayer sessionId="s1" publishPulse={publishPulse} />);
    signals.options?.onBinClosed?.({ state: "distracted", focus_score: 30, camera_mode: "on" });
    expect(publishPulse).not.toHaveBeenCalled();
  });
});

describe("StudentAttentionLayer camera", () => {
  beforeEach(() => {
    camera.enabledCalls.length = 0;
    camera.status = "starting";
    window.localStorage.clear();
  });

  it("asks for the camera as soon as the student joins", () => {
    render(<StudentAttentionLayer sessionId="s1" />);
    expect(camera.enabledCalls[0]).toBe(true);
    expect(screen.getByText(/cho phép camera nếu trình duyệt hỏi/i)).toBeTruthy();
  });

  it("does not start the camera for a student who switched it off before", () => {
    window.localStorage.setItem(OPT_OUT_KEY, "1");
    render(<StudentAttentionLayer sessionId="s1" />);
    expect(camera.enabledCalls.every((enabled) => !enabled)).toBe(true);
    expect(screen.getByRole("button", { name: /bật camera/i })).toBeTruthy();
  });

  it("remembers turning the camera off and on again", () => {
    render(<StudentAttentionLayer sessionId="s1" />);
    fireEvent.click(screen.getByRole("button", { name: /tắt camera/i }));
    expect(lastEnabled()).toBe(false);
    expect(window.localStorage.getItem(OPT_OUT_KEY)).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: /bật camera/i }));
    expect(lastEnabled()).toBe(true);
    expect(window.localStorage.getItem(OPT_OUT_KEY)).toBeNull();
  });
});

describe("StudentAttentionLayer không đè thanh nút", () => {
  beforeEach(() => window.localStorage.clear());

  it("đặt thẻ camera phía trên thanh nút ở đáy phòng và không chặn chạm vùng trống", async () => {
    render(<StudentAttentionLayer sessionId="s1" />);
    const anchor = screen.getByTestId("attention-camera-anchor");
    const main = anchor.parentElement as HTMLElement;
    const rect = (top: number, height: number) =>
      ({ top, bottom: top + height, left: 0, right: 390, width: 390, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    vi.spyOn(main, "getBoundingClientRect").mockReturnValue(rect(0, 700));
    // LiveKit dựng thanh nút sau khi kết nối: lớp phủ phải đo lại khi cây DOM đổi.
    const actions = Object.assign(document.createElement("div"), { className: "rl-actions" });
    vi.spyOn(actions, "getBoundingClientRect").mockReturnValue(rect(636, 64));
    main.append(actions);
    // 64px thanh nút + 12px khoảng cách
    await waitFor(() => expect(anchor.style.bottom).toBe("76px"));
    expect(anchor.className).toContain("pointer-events-none");
    expect(anchor.className).toContain("max-w-[calc(100%-1.5rem)]");
    vi.restoreAllMocks();
  });
});
