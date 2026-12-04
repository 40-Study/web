/** Class cho nút-thẻ chọn một mục (khoá học, lớp, buổi) trong cột chọn của form bài tập; dùng với <Button variant="outline">. */
export function pickerCardClass(active: boolean): string {
  return `h-auto w-full flex-col items-start justify-start gap-0 whitespace-normal p-3 text-left text-sm font-normal shadow-none ${
    active ? "border-primary-500 bg-primary-50 hover:bg-primary-50 dark:bg-primary-500/10" : "hover:bg-muted/50"
  }`;
}
