import { BookOpen, Briefcase, Calculator, Code, FlaskConical, Languages, Music, Palette, Users, type LucideIcon } from "lucide-react";

/**
 * Backend lưu `icon_url` của danh mục dưới hai dạng: URL ảnh, hoặc tên icon lucide ("code", "calculator"...).
 * Giá trị thứ hai không phải URL nên không được đưa vào `<img src>` (sinh request 404 và icon vỡ).
 */
const LUCIDE_ICONS_BY_NAME: Record<string, LucideIcon> = {
  code: Code,
  calculator: Calculator,
  languages: Languages,
  flask: FlaskConical,
  "flask-conical": FlaskConical,
  palette: Palette,
  briefcase: Briefcase,
  music: Music,
  users: Users,
};

export function isCategoryIconUrl(icon: string): boolean {
  return /^(https?:)?\/\//i.test(icon) || icon.startsWith("/") || icon.startsWith("data:image/");
}

export function CategoryIcon({ icon, className }: { icon?: string | null; className?: string }) {
  const value = icon?.trim();
  if (value && isCategoryIconUrl(value)) {
    // eslint-disable-next-line @next/next/no-img-element -- icon nhỏ do backend quản lý, không cần optimizer
    return <img src={value} alt="" className={className} />;
  }
  const Icon = (value && LUCIDE_ICONS_BY_NAME[value.toLowerCase()]) || BookOpen;
  return <Icon className={className} />;
}
