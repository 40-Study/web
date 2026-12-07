/** Ô chọn ngân hàng: danh sách có tìm kiếm, chọn bằng chuột / bàn phím, giữ giá trị cũ không có trong danh sách. */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { searchVietnamBanks, VIETNAM_BANKS } from "@/lib/vietnam-banks";
import { BankCombobox } from "./bank-combobox";

afterEach(cleanup);

function setup(value = "") {
  const onChange = vi.fn();
  const onBlur = vi.fn();
  render(<BankCombobox id="bank" value={value} onChange={onChange} onBlur={onBlur} />);
  return { onChange, onBlur, trigger: () => screen.getByRole("combobox") };
}

const open = () => fireEvent.click(screen.getByRole("combobox"));
const search = (text: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value: text } });

describe("BankCombobox", () => {
  it("chưa chọn: hiện gợi ý, bấm mở danh sách ngân hàng", () => {
    const { trigger } = setup();
    expect(trigger().textContent).toContain("Chọn ngân hàng");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    open();
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("option").length).toBe(VIETNAM_BANKS.length);
  });

  it("gõ để lọc, không phân biệt dấu và theo cả tên đầy đủ / mã", () => {
    setup();
    open();
    search("a chau");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([expect.stringContaining("ACB")]);
    search("ngoai thuong");
    expect(screen.getByRole("option").textContent).toContain("Vietcombank");
    search("không có ngân hàng này");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("Không tìm thấy ngân hàng phù hợp.")).toBeTruthy();
  });

  it("bấm một ngân hàng: trả tên ngắn, đóng danh sách, báo blur", () => {
    const { onChange, onBlur, trigger } = setup();
    open();
    fireEvent.click(screen.getByRole("option", { name: /^MB Bank/ }));
    expect(onChange).toHaveBeenCalledWith("MB Bank");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(onBlur).toHaveBeenCalled();
  });

  it("bàn phím: mũi tên xuống rồi Enter chọn mục kế tiếp trong kết quả lọc", () => {
    const { onChange } = setup();
    open();
    search("bank");
    const results = searchVietnamBanks("bank");
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(results[1].name);
  });

  it("giá trị đã lưu từ trước không có trong danh sách vẫn hiện nguyên văn", () => {
    const { trigger } = setup("Ngân hàng cũ gõ tay");
    expect(trigger().textContent).toContain("Ngân hàng cũ gõ tay");
  });

  it("mục đang chọn được đánh dấu aria-selected", () => {
    setup("Techcombank");
    open();
    const selected = screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true");
    expect(selected.map((o) => o.textContent)).toEqual([expect.stringContaining("Techcombank")]);
  });
});
