/**
 * Form giao bài và form sửa đề hiểu ô giờ cùng một cách (GIỜ VIỆT NAM, cùng helper), không theo múi giờ của máy; "Yêu cầu chi
 * tiết" rỗng kiểu Tiptap ("<p></p>") không qua được kiểm tra bắt buộc.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { createContext, useContext } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AssignmentResponseDTO } from "@/services/assignment.service";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/editor", () => ({
  TiptapEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="Yêu cầu chi tiết" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock("@/components/ui/select", () => {
  const Ctx = createContext<(v: string) => void>(() => undefined);
  return {
    Select: ({ onValueChange, children }: { onValueChange: (v: string) => void; children: React.ReactNode }) => (
      <Ctx.Provider value={onValueChange}>{children}</Ctx.Provider>
    ),
    SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => {
      const onValueChange = useContext(Ctx);
      return <button type="button" onClick={() => onValueChange(value)}>{children}</button>;
    },
  };
});

import { AssignmentCreateFormCard } from "./assignment-create-form-card";

function renderCreate() {
  const onCreate = vi.fn();
  render(<AssignmentCreateFormCard enabled classWide targetLabel="K / L / cả lớp" pending={false} onCreate={onCreate} />);
  fireEvent.change(screen.getByLabelText("Tên bài tập *"), { target: { value: "Bài về nhà 1" } });
  return { onCreate, submit: () => screen.getByRole("button", { name: "Tạo bài tập cho cả lớp" }) as HTMLButtonElement };
}

describe("Form giao bài", () => {
  it("giao cả lớp: không có lập trình trực tiếp; chọn Bài tập lập trình thì có ngôn ngữ và gửi type homework", () => {
    const { onCreate, submit } = renderCreate();
    expect(screen.queryByRole("button", { name: "Lập trình trực tiếp" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Yêu cầu chi tiết"), { target: { value: "<p>Viết hàm</p>" } });
    expect(screen.queryByLabelText(/Ngôn ngữ/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Bài tập lập trình" }));
    fireEvent.change(screen.getByLabelText(/Ngôn ngữ/), { target: { value: "java" } });
    fireEvent.click(submit());
    expect(onCreate.mock.calls[0][0]).toMatchObject({ type: "homework", language: ["java"] });
    expect(onCreate.mock.calls[0][0].starter_code).toBeUndefined();
  });

  it("hạn nộp hiểu theo giờ Việt Nam; form sửa đọc lại ra đúng ô đó", () => {
    const { onCreate, submit } = renderCreate();
    fireEvent.change(screen.getByLabelText("Yêu cầu chi tiết"), { target: { value: "<p>Làm bài 1</p>" } });
    fireEvent.change(screen.getByLabelText("Hạn nộp"), { target: { value: "2099-01-01T10:00" } });
    fireEvent.click(submit());
    expect(onCreate).toHaveBeenCalledTimes(1);
    const values = onCreate.mock.calls[0][0];
    expect(values.end_time).toBe("2099-01-01T03:00:00.000Z");

    // Cùng mốc đó mở ở form sửa: ô hiện lại đúng "2099-01-01T10:00".
    const created = {
      id: "a1",
      type: "homework",
      title: values.title,
      description: values.description,
      difficulty: "medium",
      language: [],
      starter_code: "",
      time_limit: 2,
      memory_limit: 256,
      end_time: values.end_time,
      allow_late_submission: false,
      late_penalty_percent: 10,
      max_late_days: 3,
      grace_period_minutes: 15,
    } as unknown as AssignmentResponseDTO;
    render(
      <AssignmentCreateFormCard
        mode="edit"
        assignment={created}
        isCode={false}
        submissionCount={0}
        pending={false}
        cancelHref="/teacher/assignments/a1"
        onSave={vi.fn()}
      />
    );
    const dueInputs = screen.getAllByLabelText("Hạn nộp") as HTMLInputElement[];
    expect(dueInputs[dueInputs.length - 1].value).toBe("2099-01-01T10:00");
  });

  it("“Yêu cầu chi tiết” rỗng kiểu Tiptap không tạo được bài", () => {
    const { onCreate, submit } = renderCreate();
    for (const empty of ["<p></p>", "<p> &nbsp; </p>", "<p><br></p>"]) {
      fireEvent.change(screen.getByLabelText("Yêu cầu chi tiết"), { target: { value: empty } });
      expect(submit().disabled).toBe(true);
    }
    fireEvent.click(submit());
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Yêu cầu chi tiết"), { target: { value: "<p>Có nội dung</p>" } });
    expect(submit().disabled).toBe(false);
  });
});
