import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OptionSelect } from "./option-select";

const OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "DONE", label: "Đã xong", disabled: true },
];

function Harness({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <OptionSelect
      aria-label="Lọc trạng thái"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      options={OPTIONS}
    />
  );
}

describe("OptionSelect", () => {
  it("giá trị rỗng hiện mục 'Tất cả' và chọn lại mục đó trả về chuỗi rỗng", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const trigger = screen.getByRole("combobox", { name: "Lọc trạng thái" });
    expect(trigger.textContent).toContain("Tất cả trạng thái");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: "Chờ duyệt" }));
    expect(onChange).toHaveBeenLastCalledWith("PENDING");
    expect(trigger.textContent).toContain("Chờ duyệt");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: "Tất cả trạng thái" }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("mục disabled không chọn được và trigger disabled thì không mở", () => {
    const onChange = vi.fn();
    const { rerender } = render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Lọc trạng thái" }));
    expect(screen.getByRole("option", { name: "Đã xong" }).getAttribute("aria-disabled")).toBe("true");

    rerender(<OptionSelect aria-label="Khoá" value="PENDING" onValueChange={onChange} options={OPTIONS} disabled />);
    expect((screen.getByRole("combobox", { name: "Khoá" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
