import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageSkeleton, SectionSkeleton } from "./page-skeletons";

describe("page-skeletons", () => {
  it("PageSkeleton báo trạng thái đang tải cho trình đọc màn hình", () => {
    render(<PageSkeleton kind="table" label="Đang tải lớp học" />);
    const region = screen.getByRole("status");
    expect(region.getAttribute("aria-busy")).toBe("true");
    expect(region.textContent).toContain("Đang tải lớp học");
  });

  it("SectionSkeleton vẽ đúng số dòng của danh sách", () => {
    const { container } = render(<SectionSkeleton kind="list" count={3} />);
    expect(container.querySelectorAll(".rounded-lg.border")).toHaveLength(3);
  });
});
