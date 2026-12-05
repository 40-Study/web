import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { fieldBaseClassName, focusRingClassName } from "./field-styles";
import { Input } from "./input";
import { Switch } from "./switch";
import { Tabs, TabsList, TabsTrigger } from "./tabs";
import { Textarea } from "./textarea";

/**
 * Một vòng focus duy nhất cho cả app: vòng mềm 3px sát mép, không ring-offset. Khoảng hở của ring-offset đặt
 * giữa viền và vòng tạo cảm giác "viền đôi", nên primitive nào cũng không được mang nó.
 */
describe("vòng focus dùng chung", () => {
  it("hằng dùng chung là vòng 3px mềm, không offset", () => {
    expect(focusRingClassName).toContain("focus-visible:ring-[3px]");
    expect(focusRingClassName).toContain("focus-visible:ring-ring/75");
    expect(focusRingClassName).not.toContain("ring-offset");
  });

  it("ô nhập đổi viền sang màu vòng thay vì chồng thêm viền", () => {
    expect(fieldBaseClassName).toContain(focusRingClassName);
    expect(fieldBaseClassName).toContain("focus-visible:border-ring");
    expect(fieldBaseClassName).not.toContain("ring-offset");
  });

  it("Input, Textarea, Button, Tabs, Switch, Checkbox dùng vòng chung và không có ring-offset", () => {
    render(
      <div>
        <Input aria-label="input" />
        <Textarea aria-label="textarea" />
        <Button>nút</Button>
        <Switch aria-label="switch" />
        <Checkbox aria-label="checkbox" />
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Tab</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
    );
    for (const el of [
      screen.getByLabelText("input"),
      screen.getByLabelText("textarea"),
      screen.getByRole("button", { name: "nút" }),
      screen.getByRole("switch", { name: "switch" }),
      screen.getByRole("checkbox", { name: "checkbox" }),
      screen.getByRole("tab", { name: "Tab" }),
    ]) {
      // Checkbox 16px dùng ring-2 để vầng sáng không phình to hơn chính điều khiển.
      const small = el.getAttribute("role") === "checkbox";
      expect(el.className).toContain(small ? "focus-visible:ring-2" : "focus-visible:ring-[3px]");
      expect(el.className).not.toContain("ring-offset");
    }
  });
});
