/**
 * Ô giờ luôn 24 giờ "HH:mm" (không SA/CH theo locale). Test ĐỎ nếu quay lại <input type="time">, nếu "1150" không thành
 * "11:50", hoặc nếu ô phát ra giá trị không phải "HH:mm" hợp lệ / không đồng bộ lại khi cha đổi giá trị.
 */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TimeInput24h } from "./time-input-24h";

function Harness({ initial = "", onValue }: { initial?: string; onValue?: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <TimeInput24h aria-label="Giờ" value={value} onValueChange={(v) => { setValue(v); onValue?.(v); }} />
      <button type="button" onClick={() => setValue("07:15")}>đặt lại</button>
      <output data-testid="value">{value}</output>
    </>
  );
}

const field = () => screen.getByLabelText("Giờ") as HTMLInputElement;

describe("TimeInput24h", () => {
  it("là ô chữ (không phải type=time) nên không bị locale 12 giờ chi phối", () => {
    render(<Harness />);
    expect(field().type).toBe("text");
    expect(field().inputMode).toBe("numeric");
    expect(field().placeholder).toBe("HH:mm");
  });

  it("gõ 1150 hiện 11:50 và phát ra đúng '11:50' (chỉ khi đủ giờ hợp lệ)", async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    await userEvent.type(field(), "1150");
    expect(field().value).toBe("11:50");
    expect(screen.getByTestId("value").textContent).toBe("11:50");
    expect(onValue.mock.calls.map((c) => c[0]).filter(Boolean)).toEqual(["11:50"]);
  });

  it("giờ 24 (13:30, 00:50) giữ nguyên, không đổi sang SA/CH", async () => {
    render(<Harness />);
    await userEvent.type(field(), "1330");
    expect(screen.getByTestId("value").textContent).toBe("13:30");
    await userEvent.clear(field());
    await userEvent.type(field(), "0050");
    expect(screen.getByTestId("value").textContent).toBe("00:50");
  });

  it("đang gõ dở thì phát '' ; giờ ngoài khoảng (25:00) bị đánh dấu không hợp lệ", async () => {
    render(<Harness />);
    await userEvent.type(field(), "11:5");
    expect(screen.getByTestId("value").textContent).toBe("");
    await userEvent.clear(field());
    await userEvent.type(field(), "2500");
    expect(screen.getByTestId("value").textContent).toBe("");
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("rời ô KHÔNG tự đổi bản nháp ngắn thành giờ khác: '2' và '11:5' giữ nguyên, báo lỗi, giá trị ''", async () => {
    render(<Harness />);
    await userEvent.type(field(), "2");
    await userEvent.tab();
    expect(field().value).toBe("2");
    expect(screen.getByTestId("value").textContent).toBe("");
    expect(field().getAttribute("aria-invalid")).toBe("true");

    await userEvent.clear(field());
    await userEvent.type(field(), "11:5");
    await userEvent.tab();
    expect(field().value).toBe("11:5");
    expect(screen.getByTestId("value").textContent).toBe("");
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("giờ ngoài khoảng (25:30) hiện trạng thái lỗi bằng token destructive, sửa lại thì hết", async () => {
    render(<Harness />);
    await userEvent.type(field(), "2530");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(field().className).toContain("aria-[invalid=true]:border-destructive");
    await userEvent.clear(field());
    await userEvent.type(field(), "2359");
    expect(field().getAttribute("aria-invalid")).toBeNull();
  });

  it("xoá số '1' đầu của 11:50 ra '1:50' (không âm thầm thành 01:50); gõ lại '1' ở đầu thì về 11:50", async () => {
    render(<Harness initial="11:50" />);
    field().focus();
    field().setSelectionRange(1, 1);
    await userEvent.keyboard("{Backspace}");
    expect(field().value).toBe("1:50");
    expect(screen.getByTestId("value").textContent).toBe("");
    await userEvent.tab();
    expect(field().getAttribute("aria-invalid")).toBe("true");

    field().focus();
    field().setSelectionRange(0, 0);
    await userEvent.keyboard("1");
    expect(field().value).toBe("11:50");
    expect(screen.getByTestId("value").textContent).toBe("11:50");
    expect(field().getAttribute("aria-invalid")).toBeNull();
  });

  it("gõ chèn giữa chuỗi giữ nguyên vị trí con trỏ sau khi định dạng", async () => {
    render(<Harness initial="11:50" />);
    field().focus();
    field().setSelectionRange(1, 1);
    await userEvent.keyboard("{Backspace}");
    field().setSelectionRange(1, 1);
    await userEvent.keyboard("2");
    expect(field().value).toBe("12:50");
    expect(field().selectionStart).toBe(2);
  });

  it("dán giờ 12 giờ được đổi sang 24 giờ", async () => {
    render(<Harness />);
    field().focus();
    await userEvent.paste("12:50 SA");
    expect(field().value).toBe("00:50");
    expect(screen.getByTestId("value").textContent).toBe("00:50");
    await userEvent.clear(field());
    await userEvent.paste("1:30 CH");
    expect(screen.getByTestId("value").textContent).toBe("13:30");
  });

  it("dán văn bản lạ bị từ chối: ô trống, báo lỗi, giá trị ''", async () => {
    render(<Harness initial="10:00" />);
    field().focus();
    await userEvent.paste("sáng nay");
    expect(field().value).toBe("");
    expect(screen.getByTestId("value").textContent).toBe("");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    await userEvent.type(field(), "0900");
    expect(field().getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByTestId("value").textContent).toBe("09:00");
  });

  it("đồng bộ lại khi cha đặt giá trị mới (đặt lại form)", async () => {
    render(<Harness initial="08:00" />);
    expect(field().value).toBe("08:00");
    await userEvent.click(screen.getByRole("button", { name: "đặt lại" }));
    expect(field().value).toBe("07:15");
  });

  it("aria-invalid từ cha (lỗi form) được giữ", () => {
    render(<TimeInput24h aria-label="Giờ" value="10:00" aria-invalid onValueChange={() => {}} />);
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });
});
