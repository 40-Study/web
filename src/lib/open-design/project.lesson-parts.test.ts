import { describe, expect, it } from "vitest";
import {
  exerciseArtifact,
  outlineArtifact,
  readingArtifact,
} from "@/components/open-design/lesson-part-fixtures";
import { BUILTIN_SKILLS } from "./skills";
import { OUTPUT_KINDS, artifactSchema, artifactSummary, newProject, projectSchema } from "./project";

describe("AI Studio: schema dàn ý, bài đọc, bài tập lập trình", () => {
  it("nhận cả ba loại mới và có skill dựng sẵn cho mọi loại học liệu", () => {
    for (const artifact of [outlineArtifact, readingArtifact, exerciseArtifact])
      expect(artifactSchema.safeParse(artifact).success).toBe(true);
    expect(BUILTIN_SKILLS.map((skill) => skill.output).sort()).toEqual([...OUTPUT_KINDS].sort());
    expect(projectSchema.safeParse(newProject("exercise")).success).toBe(true);
  });

  it("bỏ dòng trống đang gõ dở thay vì báo bản nháp hỏng", () => {
    const typing = {
      ...outlineArtifact,
      outline: { ...outlineArtifact.outline, objectives: ["Mục tiêu A", "", "  "] },
    };
    const parsed = artifactSchema.parse(typing);
    expect(parsed.kind === "outline" && parsed.outline.objectives).toEqual(["Mục tiêu A"]);
    const emptied = { ...typing, outline: { ...typing.outline, objectives: ["", " "] } };
    expect(artifactSchema.safeParse(emptied).success).toBe(false);
  });

  it("từ chối bài tập không có test mẫu công khai, ngôn ngữ lạ và mục bài đọc rỗng", () => {
    const exercise = exerciseArtifact.exercise;
    const allHidden = exercise.test_cases.map((test) => ({ ...test, is_hidden: true }));
    for (const broken of [
      { ...exerciseArtifact, exercise: { ...exercise, test_cases: allHidden } },
      { ...exerciseArtifact, exercise: { ...exercise, languages: ["dart"] } },
      { ...exerciseArtifact, exercise: { ...exercise, languages: ["python", "python"] } },
      {
        ...readingArtifact,
        reading: { ...readingArtifact.reading, sections: [{ heading: "Rỗng" }] },
      },
      { ...readingArtifact, kind: "outline" },
    ])
      expect(artifactSchema.safeParse(broken).success).toBe(false);
  });

  it("tóm tắt bản nháp nêu số test ẩn", () => {
    expect(artifactSummary(exerciseArtifact)).toBe("2 test (1 ẩn)");
    expect(artifactSummary(outlineArtifact)).toBe("1 mục tiêu, 2 phần");
    expect(artifactSummary(readingArtifact)).toBe("1 mục");
  });
});
