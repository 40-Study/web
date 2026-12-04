/** Huy hiệu "Đã lưu vào bài giảng" phản ánh đúng phiên bản đang xem; sửa dở thì quay về "Bản nháp" kèm "Chưa lưu". */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ArtifactPane } from "./artifact-pane";
import { newProject, type DesignProject, type TeachingArtifact } from "@/lib/open-design/project";

const artifact: TeachingArtifact = {
  kind: "slides",
  title: "Bài học",
  slides: [{ title: "Trang đầu", subtitle: "", bullets: ["Ý A"], notes: "", layout: "content" }],
};

function projectWith(activeVersion: string, versionID?: string): DesignProject {
  return {
    ...newProject(),
    versions: [
      { id: "v1", artifact, prompt: "a", createdAt: "2026-12-04T00:00:00Z" },
      { id: "v2", artifact, prompt: "b", createdAt: "2026-12-04T01:00:00Z" },
    ],
    activeVersion,
    messages: [
      {
        id: "m1",
        role: "assistant",
        text: "ok",
        files: [],
        skills: [],
        hasArtifact: true,
        saved: {
          lesson_id: "l1",
          lesson_title: "Bài 1",
          course_id: "c1",
          course_title: "Khoá 1",
          kind: "slides",
          saved_at: "2026-12-04T02:00:00Z",
          version_id: versionID,
        },
      },
      { id: "m2", role: "assistant", text: "trả lời thường", files: [], skills: [], hasArtifact: false },
    ],
  };
}

function renderPane(project: DesignProject, dirty = false) {
  render(
    <ArtifactPane
      project={project}
      draft={artifact}
      dirty={dirty}
      busy={false}
      exporting={false}
      valid
      slideIndex={0}
      onSlideIndex={() => {}}
      tab="preview"
      onTab={() => {}}
      onChange={() => {}}
      onSave={() => {}}
      onRestore={() => {}}
      onTheme={() => {}}
      onPowerPoint={() => {}}
      onHTML={() => {}}
      onJSON={() => {}}
      quizKey={0}
    />
  );
}

describe("huy hiệu đã lưu trong header panel", () => {
  afterEach(cleanup);

  it("xem đúng phiên bản đã lưu: hiện Đã lưu, dù sau đó có tin nhắn trả lời thường", () => {
    renderPane(projectWith("v1", "v1"));
    expect(screen.getByText("Đã lưu vào bài giảng")).toBeTruthy();
    expect(screen.queryByText("Bản nháp")).toBeNull();
  });

  it("xem phiên bản khác chưa từng lưu: về Bản nháp", () => {
    renderPane(projectWith("v2", "v1"));
    expect(screen.queryByText("Đã lưu vào bài giảng")).toBeNull();
    expect(screen.getByText("Bản nháp")).toBeTruthy();
  });

  it("sửa tiếp sau khi lưu: về Bản nháp kèm Chưa lưu", () => {
    renderPane(projectWith("v1", "v1"), true);
    expect(screen.queryByText("Đã lưu vào bài giảng")).toBeNull();
    expect(screen.getByText("Bản nháp")).toBeTruthy();
    expect(screen.getByText("Chưa lưu")).toBeTruthy();
  });

  it("bản ghi cũ không có version_id: chỉ hiện ở phiên bản mới nhất", () => {
    renderPane(projectWith("v2"));
    expect(screen.getByText("Đã lưu vào bài giảng")).toBeTruthy();
    cleanup();
    renderPane(projectWith("v1"));
    expect(screen.queryByText("Đã lưu vào bài giảng")).toBeNull();
  });
});
