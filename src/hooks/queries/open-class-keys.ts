/** Query key của danh sách lớp đang mở theo khoá (tách riêng để use-cart / use-courses invalidate được mà không import vòng). */
export const openClassKeys = {
  all: ["open-classes"] as const,
  course: (courseId: string) => [...openClassKeys.all, courseId] as const,
};
