"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateDirectConversation } from "@/hooks/queries/use-conversations";
import { TEACHER_FORBIDDEN_MESSAGE } from "@/lib/teacher-messaging-copy";
import { contactsState } from "./teacher-contacts";
import { TeacherContactPicker } from "./teacher-contact-picker";
import {
  useParentTeacherContacts,
  useStudentTeacherContacts,
  type TeacherContactsQuery,
} from "./use-teacher-contacts";

type Audience = "student" | "parent" | "teacher";
type ContactAudience = Exclude<Audience, "teacher">;

const SHAKE_MS = 150;

/** Dưới `sm` hộp của giáo viên là sheet toàn màn (100dvh): ô tìm ở trên, danh sách tự cuộn, chừa vùng an toàn dưới. */
const TEACHER_DIALOG_CLASS =
  "flex flex-col sm:max-w-lg max-sm:m-0 max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none max-sm:pb-[env(safe-area-inset-bottom)]";

/** Thông điệp trạng thái rỗng theo vai — "chưa có khoá" và "thiếu dữ liệu GV" là 2 câu khác nhau (N12). */
const EMPTY_COPY: Record<ContactAudience, { noCourses: string; missing: string }> = {
  student: {
    noCourses: "Bạn chưa đăng ký khoá học nào nên chưa có giáo viên để nhắn tin.",
    missing: "Bạn đang có khoá học nhưng chưa tải được thông tin giáo viên. Vui lòng thử lại sau.",
  },
  parent: {
    noCourses: "Con của bạn chưa đăng ký khoá học nào (hoặc bạn chưa liên kết với con) nên chưa có giáo viên để nhắn tin.",
    missing: "Con của bạn đang có khoá học nhưng chưa tải được thông tin giáo viên. Vui lòng thử lại sau.",
  },
};

function ContactsBody({
  audience,
  query,
  onPick,
  isCreating,
}: {
  audience: ContactAudience;
  query: TeacherContactsQuery;
  onPick: (teacherId: string) => void;
  isCreating: boolean;
}) {
  if (query.isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="py-4 space-y-3">
        <p className="text-sm text-muted-foreground">Không tải được danh sách giáo viên.</p>
        <Button size="sm" variant="outline" onClick={query.refetch}>Thử lại</Button>
      </div>
    );
  }
  const state = contactsState(query.result);
  if (state !== "ready") {
    return (
      <p className="text-sm text-muted-foreground py-4">
        {state === "no-courses" ? EMPTY_COPY[audience].noCourses : EMPTY_COPY[audience].missing}
      </p>
    );
  }
  return (
    <div className="space-y-1 py-2 max-h-80 overflow-y-auto">
      {query.result.contacts.map((t) => (
        <Button
          key={t.id}
          type="button"
          variant="ghost"
          disabled={isCreating}
          onClick={() => onPick(t.id)}
          className="h-auto w-full justify-start gap-3 whitespace-normal p-2.5 text-left font-normal hover:bg-muted/50"
        >
          <Avatar src={t.avatar} fallback={t.name[0] ?? "?"} size="sm" />
          <span className="min-w-0">
            <span className="block text-sm font-medium truncate">{t.name}</span>
            <span className="block text-xs text-muted-foreground truncate">{t.contexts.join(" · ")}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}

// Mỗi vai một component riêng để chỉ hook của vai đó được mount (phụ huynh không gọi /enrollments,
// học sinh không gọi /me/children).
function StudentContacts(props: { onPick: (id: string) => void; isCreating: boolean }) {
  return <ContactsBody audience="student" query={useStudentTeacherContacts()} {...props} />;
}
function ParentContacts(props: { onPick: (id: string) => void; isCreating: boolean }) {
  return <ContactsBody audience="parent" query={useParentTeacherContacts()} {...props} />;
}

/**
 * Modal "Tin nhắn mới" — chọn giáo viên để bắt đầu hội thoại (`POST /conversations/direct`).
 * Học sinh: giáo viên các khoá đang học (E1). Phụ huynh: giáo viên các khoá của con (E2).
 * Giáo viên: danh bạ học viên và phụ huynh liên hệ được (`GET /teachers/me/contacts`).
 */
export function NewConversationDialog({
  audience,
  currentUserId = "",
  open,
  onOpenChange,
  onCreated,
}: {
  audience: Audience;
  /** Cần cho audience "teacher" để nhận ra hội thoại DM đã có với từng liên hệ. */
  currentUserId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (conversationId: string) => void;
}) {
  const isTeacher = audience === "teacher";
  const createConv = useCreateDirectConversation(isTeacher ? { forbiddenMessage: TEACHER_FORBIDDEN_MESSAGE } : undefined);
  const [failedUserId, setFailedUserId] = useState<string | null>(null);
  // Dòng bị từ chối rung ngắn rồi trả về bình thường (phản hồi invalid-action; toast do hook tạo hội thoại hiện).
  useEffect(() => {
    if (!failedUserId) return;
    const t = setTimeout(() => setFailedUserId(null), SHAKE_MS);
    return () => clearTimeout(t);
  }, [failedUserId]);

  const handlePick = (userId: string) => {
    createConv.mutate(userId, {
      onSuccess: (conv) => {
        onCreated(conv.id);
        onOpenChange(false);
      },
      onError: () => setFailedUserId(userId),
    });
  };
  const openExisting = (conversationId: string) => {
    onCreated(conversationId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={isTeacher ? TEACHER_DIALOG_CLASS : "max-w-sm"}>
        <DialogHeader>
          <DialogTitle>
            {isTeacher ? "Tin nhắn mới" : audience === "parent" ? "Nhắn tin cho giáo viên của con" : "Nhắn tin cho giáo viên"}
          </DialogTitle>
        </DialogHeader>
        {open &&
          (isTeacher ? (
            <TeacherContactPicker
              currentUserId={currentUserId}
              pendingUserId={createConv.isPending ? (createConv.variables ?? null) : null}
              failedUserId={failedUserId}
              onStart={handlePick}
              onOpenExisting={openExisting}
            />
          ) : audience === "parent" ? (
            <ParentContacts onPick={handlePick} isCreating={createConv.isPending} />
          ) : (
            <StudentContacts onPick={handlePick} isCreating={createConv.isPending} />
          ))}
      </DialogContent>
    </Dialog>
  );
}
