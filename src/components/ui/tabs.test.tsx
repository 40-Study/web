import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

describe("TabsContent", () => {
  it("panel không hoạt động dùng forceMount + className flex vẫn mang data-state=inactive và class hidden", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
        <TabsContent value="a" className="flex">
          panel-a
        </TabsContent>
        <TabsContent value="b" forceMount className="flex" data-testid="panel-b">
          panel-b
        </TabsContent>
      </Tabs>
    );
    const b = screen.getByTestId("panel-b");
    expect(b.getAttribute("data-state")).toBe("inactive");
    // Tailwind không chạy trong jsdom (css: false): kiểm class chặn display bị đè, chứ không đo style tính toán.
    expect(b.className).toContain("data-[state=inactive]:hidden");
    expect(screen.getByText("panel-a").getAttribute("data-state")).toBe("active");
  });

  it("className flex của chỗ gọi không làm mất class ẩn (tailwind-merge giữ cả hai)", () => {
    render(
      <Tabs defaultValue="a">
        <TabsContent value="a" forceMount className="flex" data-testid="p" />
      </Tabs>
    );
    const cls = screen.getByTestId("p").className;
    expect(cls).toContain("flex");
    expect(cls).toContain("data-[state=inactive]:hidden");
  });
});
