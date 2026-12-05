/**
 * Vòng focus bàn phím DUY NHẤT của app (shadcn v4): một vòng mềm 3px sát mép, không ring-offset (khoảng hở giữa
 * viền và vòng tạo cảm giác "viền đôi"). Mọi primitive trong components/ui (Button, Input, Select, Tabs, Switch,
 * Checkbox...) dùng chung hằng này để toàn app đổi một chỗ. Điều khiển có viền thêm `focus-visible:border-ring`
 * để viền đổi sang màu vòng thay vì chồng thêm một viền thứ hai.
 */
export const focusRingClassName =
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/**
 * Class dùng chung cho mọi control dạng ô nhập (Input, Textarea, SelectTrigger): viền --input, nền card,
 * vòng focus dùng chung ở trên. Một nơi duy nhất để chỉnh diện mạo ô nhập của toàn app.
 */
export const fieldBaseClassName = `border border-input bg-card placeholder:text-muted-foreground transition-colors duration-150 hover:border-muted-foreground/60 ${focusRingClassName} focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50 dark:placeholder:text-slate-400 dark:hover:border-slate-500`;

/** Viền đỏ khi ô có lỗi (aria-invalid). */
export const fieldInvalidClassName =
  "border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/40 dark:border-red-500/70";
