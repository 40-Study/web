/**
 * Class dùng chung cho mọi control dạng ô nhập (Input, Textarea, SelectTrigger): viền --input, nền card,
 * vòng focus --ring. Một nơi duy nhất để chỉnh diện mạo ô nhập của toàn app.
 */
export const fieldBaseClassName =
  "border border-input bg-card ring-offset-background placeholder:text-muted-foreground transition-colors duration-150 hover:border-muted-foreground/60 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:placeholder:text-slate-400 dark:hover:border-slate-500";

/** Viền đỏ khi ô có lỗi (aria-invalid). */
export const fieldInvalidClassName =
  "border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/40 dark:border-red-500/70";
