import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPulseStore } from "@/lib/class-pulse-store";
import type { PulsePayload, PulseSample } from "@/lib/class-pulse";
import { ClassPulsePanel } from "./class-pulse-panel";

vi.mock("./class-pulse-timeline-section", () => ({ ClassPulseTimelineSection: () => <div data-testid="pulse-timeline" /> }));

const beat = (over: Partial<PulseSample> = {}): PulsePayload => ({
  kind: "heartbeat",
  state: "focused",
  focus_score: 90,
  tab_hidden: false,
  camera_on: true,
  ts: 1,
  ...over,
});
const people = [
  { identity: "host", name: "Cô Lan", isManager: true },
  { identity: "s1", name: "An" },
  { identity: "s2", name: "Bình" },
  { identity: "s3", name: "Chi" },
];

function renderPanel(store = createPulseStore(), extra: Partial<React.ComponentProps<typeof ClassPulsePanel>> = {}) {
  const props = { onCallOn: vi.fn(), onLowerHand: vi.fn(), onClearHands: vi.fn(), onClose: vi.fn() };
  const view = render(<ClassPulsePanel sessionId="live-1" store={store} participants={people} handQueue={[]} canActOnHands {...props} {...extra} />);
  return { store, props, ...view };
}
const tileNames = () => screen.queryAllByTestId("pulse-tile").map((t) => within(t).getAllByText(/^(An|Bình|Chi)$/)[0].textContent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

describe("ClassPulsePanel", () => {
  it("không liệt kê giáo viên; học sinh chưa có dữ liệu hiện 'Chưa có dữ liệu'", () => {
    renderPanel();
    expect(screen.queryByText("Cô Lan")).toBeNull();
    expect(tileNames()).toHaveLength(3);
    expect(screen.getAllByText("Chưa có dữ liệu")).toHaveLength(3);
    expect(screen.getByTestId("pulse-summary").textContent).toBe("Đang tập trung 0/0");
  });

  it("hiện tóm tắt, huy hiệu rời tab/không bật camera và đưa người cần chú ý lên đầu", () => {
    const store = createPulseStore();
    store.apply("s1", beat({ focus_score: 95 }), Date.now());
    store.apply("s2", beat({ state: "distracted", focus_score: 15, tab_hidden: true, camera_on: false }), Date.now());
    store.apply("s3", beat({ state: "drifting", focus_score: 50 }), Date.now());
    renderPanel(store);
    expect(tileNames()).toEqual(["Bình", "Chi", "An"]);
    expect(screen.getByTestId("pulse-summary").textContent).toBe("Đang tập trung 1/3");
    const binh = screen.getAllByTestId("pulse-tile")[0];
    expect(within(binh).getByText("Mất tập trung")).toBeTruthy();
    expect(within(binh).getByText("Rời tab")).toBeTruthy();
    expect(within(binh).getByText("Không bật camera")).toBeTruthy();
    expect(within(screen.getAllByTestId("pulse-tile")[2]).queryByText("Rời tab")).toBeNull();
  });

  it("ô chuyển xám sau 45 giây không có gói, không cần gói mới", () => {
    const store = createPulseStore();
    store.apply("s1", beat(), Date.now());
    renderPanel(store);
    expect(screen.getAllByTestId("pulse-tile").find((t) => t.textContent?.includes("An"))?.getAttribute("data-status")).toBe("focused");
    act(() => void vi.advanceTimersByTime(50_000));
    expect(screen.getAllByTestId("pulse-tile").find((t) => t.textContent?.includes("An"))?.getAttribute("data-status")).toBe("stale");
    expect(screen.getByTestId("pulse-summary").textContent).toBe("Đang tập trung 0/0");
  });

  it("cập nhật khi có gói mới và khi học sinh vào/ra", () => {
    const store = createPulseStore();
    const { rerender, props } = renderPanel(store);
    act(() => store.apply("s1", beat({ state: "drifting", focus_score: 40 }), Date.now()));
    expect(screen.getByText("Lơ đễnh")).toBeTruthy();
    rerender(<ClassPulsePanel sessionId="live-1" store={store} participants={[...people, { identity: "s4", name: "Dũng" }]} handQueue={[]} canActOnHands {...props} />);
    expect(screen.getAllByTestId("pulse-tile")).toHaveLength(4);
    rerender(<ClassPulsePanel sessionId="live-1" store={store} participants={people.slice(0, 2)} handQueue={[]} canActOnHands {...props} />);
    expect(screen.getAllByTestId("pulse-tile")).toHaveLength(1);
  });

  it("học sinh tắt chia sẻ hiện rõ là lựa chọn của em, không bị tính là mất tín hiệu", () => {
    const store = createPulseStore();
    store.apply("s1", { kind: "off", ts: 1 }, Date.now());
    renderPanel(store);
    expect(screen.getByText("Đã tắt chia sẻ")).toBeTruthy();
    expect(screen.getByTestId("pulse-summary").parentElement?.textContent).toContain("1 tắt chia sẻ");
  });

  it("hàng giơ tay: gọi, hạ một người, hạ tất cả", () => {
    const queue = [
      { identity: "s2", name: "Bình", raisedAt: 1 },
      { identity: "s1", name: "An", raisedAt: 2 },
    ];
    const { props } = renderPanel(createPulseStore(), { handQueue: queue });
    const items = screen.getAllByTestId("hand-queue-item");
    expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining("Bình"), expect.stringContaining("An")]);
    fireEvent.click(screen.getByRole("button", { name: "Gọi Bình phát biểu" }));
    expect(props.onCallOn).toHaveBeenCalledWith("s2");
    fireEvent.click(screen.getByRole("button", { name: "Hạ tay An" }));
    expect(props.onLowerHand).toHaveBeenCalledWith("s1");
    fireEvent.click(screen.getByRole("button", { name: /Hạ tất cả/ }));
    expect(props.onClearHands).toHaveBeenCalled();
  });

  it("người điều hành không phải host chỉ xem hàng", () => {
    renderPanel(createPulseStore(), { handQueue: [{ identity: "s1", name: "An", raisedAt: 1 }], canActOnHands: false });
    expect(screen.getByTestId("hand-queue-item")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Gọi An/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Hạ tất cả/ })).toBeNull();
  });

  it("đóng ngăn", () => {
    const { props } = renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Đóng nhịp lớp" }));
    expect(props.onClose).toHaveBeenCalled();
  });
});
