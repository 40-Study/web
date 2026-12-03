import { z } from "zod";
import { OUTPUT_KINDS } from "./project";
export const teachingSkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(200),
  output: z.enum(OUTPUT_KINDS),
  instructions: z.string().trim().min(1).max(8000),
});
export type TeachingSkill = z.infer<typeof teachingSkillSchema>;
export const BUILTIN_SKILLS: TeachingSkill[] = [
  {
    id: "slides",
    name: "Tạo slide",
    description: "Biến tài liệu thành bài giảng có bố cục và ghi chú.",
    output: "slides",
    instructions:
      "Thiết kế slide bài giảng cô đọng: mở đầu, mục tiêu, nội dung chính, ví dụ và tổng kết. Mỗi slide chỉ một thông điệp; có ghi chú giảng viên.",
  },
  {
    id: "quiz",
    name: "Tạo trắc nghiệm",
    description: "Form câu hỏi có đáp án đúng, giải thích và chấm thử.",
    output: "quiz",
    instructions:
      "Tạo câu hỏi trắc nghiệm bám sát tài liệu. Mỗi câu có 4 phương án khác nhau, duy nhất 1 đáp án đúng; tự giải và kiểm tra đáp án, giải thích các bước.",
  },
  {
    id: "outline",
    name: "Lập dàn ý",
    description: "Mục tiêu, các phần của buổi học, thời lượng và hoạt động.",
    output: "outline",
    instructions:
      "Lập dàn ý bài học: mục tiêu đo được, các phần theo trình tự dạy với thời lượng, ý chính và hoạt động trên lớp. Bám khung khoá học, buổi đã dạy và điểm học sinh còn yếu.",
  },
  {
    id: "reading",
    name: "Viết bài đọc",
    description: "Bài đọc đầy đủ để học sinh tự học, có ví dụ và ý cần nhớ.",
    output: "reading",
    instructions:
      "Viết bài đọc để học sinh tự đọc hiểu: mỗi mục có giải thích, ví dụ, mã minh hoạ khi cần và kết thúc bằng các ý cần nhớ. Giữ đúng thuật ngữ trong học liệu của giáo viên.",
  },
  {
    id: "exercise",
    name: "Tạo bài tập lập trình",
    description: "Đề bài, mã khởi đầu, test mẫu và test ẩn chấm tự động.",
    output: "exercise",
    instructions:
      "Soạn bài tập lập trình đọc stdin, in stdout: đề bài rõ định dạng vào/ra và ràng buộc, mã khởi đầu không chứa lời giải, test mẫu công khai và test ẩn bao phủ ca biên.",
  },
];
const listSchema = z.array(teachingSkillSchema).max(20);
export const skillStorageKey = (userID: string) => `fortex:ai-skills:v1:${userID}`;
export function loadCustomSkills(userID: string) {
  const raw = localStorage.getItem(skillStorageKey(userID));
  return raw ? listSchema.parse(JSON.parse(raw)) : [];
}
export function saveCustomSkills(userID: string, skills: TeachingSkill[]) {
  localStorage.setItem(skillStorageKey(userID), JSON.stringify(listSchema.parse(skills)));
}
