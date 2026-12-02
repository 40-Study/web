import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CourseMediaStep } from "./course-media-step";
import {
  initialCourseFormData,
  type CourseFormData,
  type UpdateCourseFormField,
} from "./course-form-model";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { post } }));
vi.mock("@/hooks/use-video-upload", () => ({
  useVideoUpload: () => ({
    upload: vi.fn(),
    progress: 0,
    isUploading: false,
    uploadId: null,
    error: null,
    reset: vi.fn(),
  }),
}));
vi.mock("@/components/ui/safe-image", () => ({
  SafeImage: ({ src, alt }: { src: string; alt: string }) => (
    <span role="img" aria-label={alt} data-src={src} />
  ),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function deferred() {
  let resolve!: (v: unknown) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
function Harness() {
  const [form, setForm] = useState<CourseFormData>({
    ...initialCourseFormData,
    thumbnail_url: "/old-cover.png",
    thumbnail_preview: "/old-cover.png",
  });
  const [busy, setBusy] = useState(false);
  const update: UpdateCourseFormField = (key, value) =>
    setForm((old) => ({ ...old, [key]: value }));
  return (
    <>
      <CourseMediaStep formData={form} update={update} onThumbnailUploadingChange={setBusy} />
      <output data-testid="url">{form.thumbnail_url}</output>
      <output data-testid="busy">{String(busy)}</output>
    </>
  );
}
function select(container: HTMLElement, name = "cover.png") {
  const input = container.querySelector('input[accept="image/*"]')!;
  fireEvent.change(input, {
    target: { files: [new File(["image"], name, { type: "image/png" })] },
  });
}
beforeEach(() => {
  post.mockReset();
  let i = 0;
  URL.createObjectURL = vi.fn(() => `blob:cover-${++i}`);
  URL.revokeObjectURL = vi.fn();
});

describe("course cover upload consistency", () => {
  it("a failed replacement cannot retain the old saved URL or claim the new preview was uploaded; same file can be retried", async () => {
    const upload = deferred();
    post
      .mockReturnValueOnce(upload.promise)
      .mockResolvedValueOnce({ data: { data: { url: "/retry.png" } } });
    const { container } = render(<Harness />);
    select(container);
    expect(screen.getByTestId("url").textContent).toBe("");
    expect(screen.queryByText("Đã tải lên")).toBeNull();
    await act(async () => upload.reject(new Error("offline")));
    expect(screen.getByTestId("url").textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Thử tải ảnh lại" }));
    await waitFor(() => expect(screen.getByTestId("url").textContent).toBe("/retry.png"));
    expect(post).toHaveBeenCalledTimes(2);
  });
  it("removing a cover during upload prevents a late response from attaching the removed image", async () => {
    const upload = deferred();
    post.mockReturnValue(upload.promise);
    const { container } = render(<Harness />);
    select(container);
    fireEvent.click(screen.getByRole("button", { name: "Xoá ảnh bìa" }));
    await act(async () => upload.resolve({ data: { data: { url: "/removed.png" } } }));
    expect(screen.getByTestId("url").textContent).toBe("");
    expect(screen.getByTestId("busy").textContent).toBe("false");
    expect(screen.queryByRole("img", { name: "Xem trước ảnh bìa" })).toBeNull();
  });
  it("an earlier upload cannot overwrite a newer cover or unlock its pending save", async () => {
    const first = deferred(),
      second = deferred();
    post.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { container } = render(<Harness />);
    select(container, "one.png");
    select(container, "two.png");
    await act(async () => first.resolve({ data: { data: { url: "/one.png" } } }));
    expect(screen.getByTestId("url").textContent).toBe("");
    expect(screen.getByTestId("busy").textContent).toBe("true");
    await act(async () => second.resolve({ data: { data: { url: "/two.png" } } }));
    expect(screen.getByTestId("url").textContent).toBe("/two.png");
    expect(screen.getByTestId("busy").textContent).toBe("false");
  });
});
