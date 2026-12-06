import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LessonContextChips } from "./lesson-context-chips";

const lessons = [
  { id: "l1", title: "Hooks cơ bản", course_title: "React" },
  { id: "l2", title: "Props và state", course_title: "React" },
];

describe("LessonContextChips", () => {
  it("không có bài giảng thì không vẽ gì", () => {
    const { container } = render(<LessonContextChips lessons={[]} disabled={false} onRemove={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it("mỗi bài là một chip: bấm tên mở bộ chọn, bấm x bỏ đúng bài", () => {
    const onPick = vi.fn();
    const onRemove = vi.fn();
    render(<LessonContextChips lessons={lessons} disabled={false} onRemove={onRemove} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "Đổi bài giảng đã gắn: Hooks cơ bản" }));
    expect(onPick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Bỏ gắn bài giảng Props và state" }));
    expect(onRemove).toHaveBeenCalledWith("l2");
  });

  it("đang khoá thì không bấm được", () => {
    render(<LessonContextChips lessons={lessons} disabled onRemove={() => {}} onPick={() => {}} />);
    expect((screen.getByRole("button", { name: "Đổi bài giảng đã gắn: Hooks cơ bản" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bỏ gắn bài giảng Hooks cơ bản" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
