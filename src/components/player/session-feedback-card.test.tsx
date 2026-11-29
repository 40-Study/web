/** G3: thẻ phản hồi cuối phiên — điểm null thì không hiện điểm; rewatch tua tới đúng đoạn. */

import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { SessionFeedbackCard } from "./session-feedback-card";
import type { SessionFeedback } from "@/services/learning-session.service";

const base: SessionFeedback = {
  session_id: "s-1",
  focus_score: 74.6,
  label: "distracted",
  active_seconds: 754,
  suggestions: [
    { type: "rewatch", from_seconds: 125, to_seconds: 190, text: "Bạn tua lại đoạn này nhiều lần." },
    { type: "take_break", text: "Nghỉ 5 phút rồi học tiếp." },
  ],
  source: "rule_based",
};

describe("SessionFeedbackCard", () => {
  it("hiện điểm làm tròn, nhãn tiếng Việt, thời gian học tích cực", () => {
    render(<SessionFeedbackCard feedback={base} onSeek={() => {}} onDismiss={() => {}} />);
    expect(screen.getByTestId("focus-score").textContent).toContain("75");
    expect(screen.getByText("Hay bị xao nhãng")).toBeTruthy();
    expect(screen.getByText("Học tích cực: 12 phút")).toBeTruthy();
    expect(screen.getByText("Nghỉ 5 phút rồi học tiếp.")).toBeTruthy();
  });

  it("rewatch → nút tua tới from_seconds", async () => {
    const onSeek = vi.fn();
    render(<SessionFeedbackCard feedback={base} onSeek={onSeek} onDismiss={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Xem lại 2:05–3:10" }));
    expect(onSeek).toHaveBeenCalledWith(125);
  });

  it("focus_score/label null (phiên ngắn) → không hiện điểm hay nhãn", () => {
    render(
      <SessionFeedbackCard
        feedback={{ ...base, focus_score: null, label: null, suggestions: [] }}
        onSeek={() => {}}
        onDismiss={() => {}}
      />
    );
    expect(screen.queryByTestId("focus-score")).toBeNull();
    expect(screen.getByText("Phiên học quá ngắn để chấm điểm tập trung.")).toBeTruthy();
    expect(screen.queryByText("Hay bị xao nhãng")).toBeNull();
  });

  it("nút đóng gọi onDismiss", async () => {
    const onDismiss = vi.fn();
    render(<SessionFeedbackCard feedback={base} onSeek={() => {}} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole("button", { name: "Đóng phản hồi phiên học" }));
    expect(onDismiss).toHaveBeenCalled();
  });
});
