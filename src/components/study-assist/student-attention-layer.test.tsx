import { fireEvent, render, screen } from "@testing-library/react";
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
vi.mock("@/hooks/use-study-signals", () => ({ useStudySignals: vi.fn() }));
vi.mock("./study-quiz-modal", () => ({ StudyQuizModal: () => null }));

import { StudentAttentionLayer } from "./student-attention-layer";

const OPT_OUT_KEY = "study-attention-camera-opt-out";
const lastEnabled = () => camera.enabledCalls[camera.enabledCalls.length - 1];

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
