"use client";
import Link from "next/link";
import { BookmarkPlus, Eye, FilePenLine, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KIND_META, savedRecordForActiveVersion, type DesignProject, type TeachingArtifact } from "@/lib/open-design/project";
import { normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import { KindIcon } from "./kind-icon";
import { ArtifactPaneMenu } from "./artifact-pane-menu";

type MenuProps = Parameters<typeof ArtifactPaneMenu>[0];

/**
 * Đầu panel kết quả. Hàng 1: loại, tiêu đề, trạng thái bản nháp và nút đóng. Hàng 2: chuyển Xem trước / Chỉnh sửa,
 * phiên bản, rồi nút chính "Lưu vào bài giảng" cùng menu "…".
 */
export function ArtifactPaneHeader({
  project,
  draft,
  tab,
  onTab,
  onRestore,
  onSaveToLesson,
  saving,
  onClose,
  ...menu
}: Omit<MenuProps, "kind" | "theme"> & {
  project: DesignProject;
  draft: TeachingArtifact;
  tab: "preview" | "edit";
  onTab: (tab: "preview" | "edit") => void;
  onRestore: (id: string) => void;
  onSaveToLesson?: () => void;
  saving: boolean;
  onClose?: () => void;
}) {
  const isAdmin = useAuthStore((s) => normalizeRole(s.activeRole) === "SYSTEM_ADMIN");
  // Chỉ báo "đã lưu" khi phiên bản đang xem chính là bản đã lưu và chưa sửa tiếp; sửa dở thì quay về "Bản nháp · Chưa lưu".
  const saved = menu.dirty ? undefined : savedRecordForActiveVersion(project);
  return (
    <header className="shrink-0 border-b">
      <div className="flex items-center gap-2 px-3 pb-1 pt-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary" title={KIND_META[draft.kind].label}>
          <KindIcon kind={draft.kind} className="h-4 w-4" />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold leading-snug" title={draft.title}>
          {draft.title}
        </h2>
        {saved ? (
          <Badge
            variant="success"
            className="shrink-0 font-medium"
            title={`${saved.course_title} › ${saved.lesson_title}`}
          >
            Đã lưu vào bài giảng
          </Badge>
        ) : (
          <Badge variant="outline" className="shrink-0 font-normal text-muted-foreground">
            Bản nháp
          </Badge>
        )}
        {/* Trang sửa khoá học thuộc khu giảng viên, quản trị viên không vào được. */}
        {saved && !isAdmin && (
          <Link
            className="shrink-0 text-xs font-medium text-primary hover:underline max-sm:hidden"
            href={`/teacher/courses/${saved.course_id}/edit`}
          >
            Mở khoá học
          </Link>
        )}
        {menu.dirty && (
          <Badge variant="warning" role="status" className="shrink-0 font-medium">
            Chưa lưu
          </Badge>
        )}
        {onClose && (
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Đóng kết quả" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 pb-2.5 pt-1">
        <ToggleGroup
          type="single"
          value={tab}
          onValueChange={(value) => value && onTab(value as typeof tab)}
          className="inline-flex gap-0 rounded-full bg-muted p-0.5"
          aria-label="Chế độ xem"
        >
          {(
            [
              ["preview", "Xem trước", Eye],
              ["edit", "Chỉnh sửa", FilePenLine],
            ] as const
          ).map(([value, label, Icon]) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="h-7 gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {project.versions.length > 1 && (
          <Select value={project.activeVersion ?? ""} onValueChange={(value) => onRestore(value)}>
            <SelectTrigger aria-label="Phiên bản" disabled={menu.busy} className="h-8 w-auto gap-1.5 px-2.5 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {project.versions.map((v, i) => (
                <SelectItem value={v.id} key={v.id}>
                  {`v${i + 1} · ${v.artifact.kind === "slides" ? "Slide" : KIND_META[v.artifact.kind].label}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {onSaveToLesson && (
            <Button
              size="sm"
              disabled={!menu.valid || menu.busy || saving}
              onClick={onSaveToLesson}
              title="Lưu bản nháp vào một bài giảng của bạn"
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <BookmarkPlus className="mr-1.5 hidden h-4 w-4 sm:block" />
              )}
              Lưu vào bài giảng
            </Button>
          )}
          <ArtifactPaneMenu kind={draft.kind} theme={project.theme} {...menu} />
        </div>
      </div>
    </header>
  );
}
