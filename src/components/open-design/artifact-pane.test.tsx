import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArtifactPane } from "./artifact-pane";
import { newProject, type TeachingArtifact } from "@/lib/open-design/project";

const artifact: TeachingArtifact = {
  kind: "slides",
  title: "Bài học",
  slides: [
    {
      title: "Trang đầu",
      subtitle: "Mô tả",
      bullets: ["Ý A", "Ý B"],
      notes: "Ghi chú",
      layout: "content",
    },
    { title: "Trang cuối", subtitle: "", bullets: ["Ý C"], notes: "", layout: "split" },
  ],
};
function Harness({ busy = false }: { busy?: boolean }) {
  const [draft, setDraft] = useState(artifact);
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  return (
    <>
      <ArtifactPane
        project={newProject()}
        draft={draft}
        dirty
        busy={busy}
        exporting={false}
        valid
        slideIndex={index}
        onSlideIndex={setIndex}
        tab={tab}
        onTab={setTab}
        onChange={setDraft}
        onSave={() => {}}
        onRestore={() => {}}
        onTheme={() => {}}
        onPowerPoint={() => {}}
        onHTML={() => {}}
        onJSON={() => {}}
        quizKey={0}
      />
      <output data-testid="draft">{JSON.stringify(draft)}</output>
    </>
  );
}

describe("AI Studio: chỉnh từng khối và trang", () => {
  it("chọn trang ngay trong chế độ sửa, sửa một khối giữ nguyên các trang khác", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn slide 2" }));
    const title = screen.getByRole("textbox", { name: "Sửa tiêu đề trên slide" });
    fireEvent.focus(title);
    title.textContent = "Trang đã sửa";
    fireEvent.input(title);
    fireEvent.keyDown(title, { key: "Enter" });
    const draft = JSON.parse(screen.getByTestId("draft").textContent!);
    expect(draft.slides[0]).toEqual(artifact.slides[0]);
    expect(draft.slides[1].title).toBe("Trang đã sửa");
    expect(draft.slides[1].bullets).toEqual(["Ý C"]);
  });
  it("Escape khôi phục khối đang sửa, preview không cho sửa nội dung", () => {
    render(<Harness />);
    const title = screen.getByRole("textbox", { name: "Sửa tiêu đề trên slide" });
    fireEvent.focus(title);
    title.textContent = "Huỷ thay đổi";
    fireEvent.input(title);
    fireEvent.keyDown(title, { key: "Escape" });
    expect(JSON.parse(screen.getByTestId("draft").textContent!).slides[0].title).toBe("Trang đầu");
    fireEvent.click(screen.getByRole("radio", { name: "Xem trước" }));
    expect(screen.queryByRole("textbox", { name: "Sửa tiêu đề trên slide" })).toBeNull();
  });
  it("thêm rồi xoá trang cuối giữ trang được chọn hợp lệ và không xoá trang cuối cùng", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Thêm slide" }));
    expect((screen.getByRole("textbox", { name: "Tiêu đề slide" }) as HTMLInputElement).value).toBe(
      "Slide mới"
    );
    fireEvent.click(screen.getByRole("button", { name: "Xoá slide" }));
    expect((screen.getByRole("textbox", { name: "Tiêu đề slide" }) as HTMLInputElement).value).toBe(
      "Trang cuối"
    );
    fireEvent.click(screen.getByRole("button", { name: "Xoá slide" }));
    expect((screen.getByRole("button", { name: "Xoá slide" }) as HTMLButtonElement).disabled).toBe(
      true
    );
  });
  it("nhân đôi rồi di chuyển trang giữ nguyên nội dung và sửa bản sao độc lập", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Nhân đôi slide" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Ý chính 1" }), {
      target: { value: "Ý riêng" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Chuyển slide xuống" }));
    let draft = JSON.parse(screen.getByTestId("draft").textContent!);
    expect(draft.slides.map((s: { title: string }) => s.title)).toEqual([
      "Trang đầu",
      "Trang cuối",
      "Trang đầu",
    ]);
    expect(draft.slides[0].bullets[0]).toBe("Ý A");
    expect(draft.slides[2].bullets[0]).toBe("Ý riêng");
    fireEvent.click(screen.getByRole("button", { name: "Chuyển slide lên" }));
    draft = JSON.parse(screen.getByTestId("draft").textContent!);
    expect(draft.slides[1].bullets[0]).toBe("Ý riêng");
  });
  it("khoá chỉnh trực tiếp và form khi đang tạo nội dung", () => {
    render(<Harness busy />);
    expect(screen.queryByRole("textbox", { name: "Sửa tiêu đề trên slide" })).toBeNull();
    expect(
      (screen.getByRole("textbox", { name: "Tiêu đề slide" }) as HTMLInputElement).matches(
        ":disabled"
      )
    ).toBe(true);
  });

  it("có chỉnh sửa chưa lưu thì hiện thêm nhãn \"Chưa lưu\" cạnh \"Bản nháp\"", () => {
    render(<Harness />);
    expect(screen.getByText("Bản nháp")).toBeTruthy();
    expect(screen.getByText("Chưa lưu").getAttribute("role")).toBe("status");
  });
});
