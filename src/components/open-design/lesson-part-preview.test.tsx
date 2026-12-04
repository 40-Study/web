import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ArtifactPane } from "./artifact-pane";
import { exerciseArtifact, outlineArtifact, readingArtifact } from "./lesson-part-fixtures";
import { artifactSchema, newProject, type TeachingArtifact } from "@/lib/open-design/project";

function Harness({ initial, onJSON }: { initial: TeachingArtifact; onJSON?: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [tab, setTab] = useState<"edit" | "preview">("preview");
  return (
    <>
      <ArtifactPane
        project={newProject(initial.kind)}
        draft={draft}
        dirty={false}
        busy={false}
        exporting={false}
        valid={artifactSchema.safeParse(draft).success}
        slideIndex={0}
        onSlideIndex={() => {}}
        tab={tab}
        onTab={setTab}
        onChange={setDraft}
        onSave={() => {}}
        onRestore={() => {}}
        onTheme={() => {}}
        onPowerPoint={() => {
          throw new Error("không xuất PowerPoint cho loại này");
        }}
        onHTML={() => {
          throw new Error("không xuất HTML cho loại này");
        }}
        onJSON={onJSON ?? (() => {})}
        quizKey={0}
        onSaveToLesson={() => {}}
      />
      <output data-testid="draft">{JSON.stringify(draft)}</output>
    </>
  );
}

describe("AI Studio: xem trước và sửa dàn ý, bài đọc, bài tập lập trình", () => {
  it("dàn ý: hiện mục tiêu, từng phần kèm thời lượng và tổng thời lượng", () => {
    render(<Harness initial={outlineArtifact} />);
    const goals = screen.getByRole("region", { name: "Mục tiêu bài học" });
    expect(within(goals).getByText("Viết được vòng lặp for duyệt danh sách")).toBeTruthy();
    const parts = screen.getByRole("list", { name: "Các phần của buổi học" });
    expect(within(parts).getByText("Cú pháp for")).toBeTruthy();
    expect(within(parts).getByText("25 phút")).toBeTruthy();
    expect(screen.getByText("Tổng thời lượng: 35 phút")).toBeTruthy();
  });

  it("bài đọc: hiện đoạn văn, khối code và ý cần nhớ", () => {
    render(<Harness initial={readingArtifact} />);
    expect(screen.getByText("Vòng lặp for duyệt lần lượt từng phần tử.")).toBeTruthy();
    expect(document.querySelector("pre code")?.textContent).toContain("for x in [1, 2]:");
    expect(
      within(screen.getByRole("region", { name: "Ghi nhớ" })).getByText("for duyệt từng phần tử")
    ).toBeTruthy();
  });

  it("bài tập: phân biệt test mẫu và test ẩn, mục tải về trong menu xuất JSON", async () => {
    let downloads = 0;
    render(<Harness initial={exerciseArtifact} onJSON={() => (downloads += 1)} />);
    expect(screen.getByText("2 test · 1 ẩn")).toBeTruthy();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(within(rows[1]).getByText("Mẫu")).toBeTruthy();
    expect(within(rows[2]).getByText("Ẩn")).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Thêm tuỳ chọn" }));
    await user.click(await screen.findByRole("menuitem", { name: "Tải JSON" }));
    expect(downloads).toBe(1);
  });

  it("bài tập: đề bài viết bằng Markdown được hiển thị đã định dạng, không lộ ** hay dấu `", () => {
    const description = "Đọc **n** số nguyên rồi in `tổng`.\n\n- Dòng 1: n\n- Dòng 2: n số";
    render(
      <Harness
        initial={{ ...exerciseArtifact, exercise: { ...exerciseArtifact.exercise, description } }}
      />
    );
    const statement = screen.getByRole("region", { name: "Đề bài" });
    expect(statement.textContent).not.toMatch(/\*\*|`/);
    expect(within(statement).getByText("n").tagName).toBe("STRONG");
    expect(within(statement).getByText("tổng").tagName).toBe("CODE");
    expect(within(statement).getAllByRole("listitem").length).toBe(2);
  });

  it("sửa tay: đổi kết quả mong đợi và đánh dấu test ẩn cập nhật đúng bản nháp", () => {
    render(<Harness initial={exerciseArtifact} />);
    fireEvent.click(screen.getByRole("radio", { name: /Chỉnh sửa/ }));
    fireEvent.change(screen.getByLabelText("Kết quả mong đợi test 1"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: /Thêm test/ }));
    const draft = JSON.parse(screen.getByTestId("draft").textContent ?? "{}");
    expect(draft.exercise.test_cases[0].expected_output).toBe("7");
    expect(draft.exercise.test_cases).toHaveLength(3);
    // Test vừa thêm còn trống nên bản nháp chưa lưu được vào bài giảng.
    expect(screen.getByRole("button", { name: /Lưu vào bài giảng/ })).toHaveProperty(
      "disabled",
      true
    );
  });
});
