/**
 * Lối vào học MỘT khoá cho học viên ("Tiếp tục học", "Học bài"): `/courses/:slug/learn` chọn bài chưa học đầu tiên
 * rồi chuyển hẳn tới trình phát `/learn/:slug/:lessonId`. Mọi nút vào học đi qua đây để không có hai cách vào lệch nhau
 * (một nơi mở bài 1, nơi khác mở bài đang học dở).
 */
export const courseLearnHref = (slug: string) => `/courses/${encodeURIComponent(slug)}/learn`;
