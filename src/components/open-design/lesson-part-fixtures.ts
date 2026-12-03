import type { TeachingArtifact } from "@/lib/open-design/project";

type Part<K extends TeachingArtifact["kind"]> = Extract<TeachingArtifact, { kind: K }>;

/** Bản nháp mẫu của ba loại học liệu mới, dùng chung cho các test của AI Studio. */
export const outlineArtifact: Part<"outline"> = {
  kind: "outline",
  title: "Vòng lặp for",
  outline: {
    summary: "Buổi 3 của khoá Python cơ bản.",
    objectives: ["Viết được vòng lặp for duyệt danh sách"],
    sections: [
      { title: "Khởi động", minutes: 10, points: ["Ôn lại biến"], activity: "Hỏi nhanh" },
      { title: "Cú pháp for", minutes: 25, points: ["for x in ds"], activity: "" },
    ],
  },
};

export const readingArtifact: Part<"reading"> = {
  kind: "reading",
  title: "Bài đọc: vòng lặp for",
  reading: {
    summary: "Giải thích cú pháp và cách dùng.",
    sections: [
      {
        heading: "Cú pháp",
        paragraphs: ["Vòng lặp for duyệt lần lượt từng phần tử."],
        bullets: ["Thụt lề thân vòng lặp"],
        code: { language: "python", content: "for x in [1, 2]:\n    print(x)", caption: "" },
      },
    ],
    key_takeaways: ["for duyệt từng phần tử"],
  },
};

export const exerciseArtifact: Part<"exercise"> = {
  kind: "exercise",
  title: "Tổng dãy số",
  exercise: {
    description: "Đọc n và n số nguyên từ stdin, in ra tổng.",
    difficulty: "easy",
    languages: ["python", "cpp"],
    starter_code: "n = int(input())\n",
    test_cases: [
      { input: "3\n1 2 3\n", expected_output: "6", is_hidden: false },
      { input: "1\n-5\n", expected_output: "-5", is_hidden: true },
    ],
  },
};
