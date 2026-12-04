"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail, Lock, ShieldCheck, Trash2, Users, ChevronRight, Check, Plus, LogOut, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAuthStore, type UnifiedRole } from "@/stores/auth.store";
import { ApplyTeacherButton } from "@/components/teacher-application/apply-teacher-button";
import { isIncorrectCurrentPasswordError, useMyRoles } from "@/hooks/queries/use-auth";
import { isSelectableRole } from "@/lib/role-resolution";
import { getErrorMessage } from "@/lib/error-messages";
import {
  ACCOUNT_DELETE_COMMON_WARNING,
  ACCOUNT_DELETE_TEACHER_WARNING,
  DELETE_PASSWORD_FIELD_MESSAGE,
  hasTeacherRole,
  isDeleteAccountPasswordError,
} from "@/lib/account-deletion";
import { validateNewPassword } from "@/lib/password-policy";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { getOrgRoleLabel, getSystemRoleLabel } from "@/lib/role-labels";
import { getInitials } from "@/lib/initials";

// ─── Schemas ────────────────────────────────────────────────────────────────

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    newPassword: z.string().superRefine((value, ctx) => {
      // Cùng luật và câu với backend (strong_password), dùng chung với đăng ký và đặt lại mật khẩu.
      const message = value ? validateNewPassword(value) : "Vui lòng nhập mật khẩu mới";
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

const deleteAccountSchema = z.object({
  password: z.string().min(1, "Vui lòng nhập mật khẩu để xác nhận"),
});

type ChangePasswordData = z.infer<typeof changePasswordSchema>;
type DeleteAccountData = z.infer<typeof deleteAccountSchema>;

/** Một tên cho tính năng đổi vai: dùng ở menu avatar (header) và Cài đặt (Q6-T10). */
const SWITCH_ROLE_LABEL = "Chuyển vai trò";

// ─── Role Helpers ──────────────────────────────────────────────────────────

const ROLE_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: string }> = {
  STUDENT: { label: "Học sinh", color: "text-blue-600", bgColor: "bg-blue-100", icon: "🎓" },
  TEACHER: { label: "Giảng viên", color: "text-emerald-700", bgColor: "bg-emerald-100", icon: "👨‍🏫" },
  PARENT: { label: "Phụ huynh", color: "text-violet-600", bgColor: "bg-violet-100", icon: "👨‍👩‍👧" },
  ORG_OWNER: { label: "Quản lý tổ chức", color: "text-amber-700", bgColor: "bg-amber-100", icon: "🏢" },
  SYSTEM_ADMIN: { label: "Quản trị hệ thống", color: "text-red-600", bgColor: "bg-red-100", icon: "⚙️" },
  TEACHER_APPLICANT: { label: "Ứng viên giáo viên", color: "text-muted-foreground", bgColor: "bg-muted", icon: "📝" },
};

// QA-C-09: nhãn lấy từ bảng chung `getSystemRoleLabel` (màn chọn vai lúc login, danh sách thành viên cũng dùng) để
// cùng một vai không lúc là "Quản lý tổ chức", lúc là "Chủ tổ chức". ROLE_CONFIG chỉ còn giữ màu và icon.
// QA5 S5-05: vai TRONG tổ chức (ORG_STUDENT, ORG_TEACHER, mã tuỳ biến) không có trong bảng vai hệ thống nên lộ
// nguyên mã; dùng `getOrgRoleLabel` khi vai thuộc tổ chức, và mượn màu/icon của vai hệ thống tương ứng.
function getRoleConfig(role: string, inOrganization = false) {
  const base =
    ROLE_CONFIG[role] ||
    ROLE_CONFIG[role.replace(/^ORG_/, "")] ||
    { label: role, color: "text-muted-foreground", bgColor: "bg-muted", icon: "👤" };
  return { ...base, label: inOrganization ? getOrgRoleLabel(role) : getSystemRoleLabel(role) };
}

const isOrgRole = (r: Pick<UnifiedRole, "type" | "organization_id"> | null | undefined) =>
  !!r && (r.type === "organization" || !!r.organization_id);

// ─── Props ──────────────────────────────────────────────────────────────────

interface AccountSettingsProps {
  user: { email: string; has2FA: boolean; lastPasswordChange?: Date | string; name?: string; avatar?: string };
  onPasswordChange?: (currentPassword: string, newPassword: string) => Promise<void>;
  onDeleteAccount?: (password: string) => Promise<void>;
  onSwitchRole?: (role: UnifiedRole) => Promise<void>;
  onAddAccount?: () => void;
  onLogout?: () => void;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function AccountSettings({
  user,
  onPasswordChange,
  onDeleteAccount,
  onSwitchRole,
  onAddAccount,
  onLogout,
}: AccountSettingsProps) {
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [switchAccountOpen, setSwitchAccountOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Get roles from store
  const { roles, activeRole, activeUnifiedRole, activeOrg, user: sessionUser } = useAuthStore();
  // L1: cùng nguồn đếm với menu avatar ở header (header.tsx): chỉ vai web có khu vực thật (`isSelectableRole`), nên
  // một vai Phụ huynh + một vai tuỳ biến của tổ chức không hiện hàng "Chuyển vai trò" ở đây mà ẩn ở header.
  const { data: myRolesData } = useMyRoles();
  const switchableRoleCount = (myRolesData?.roles ?? roles ?? []).filter(isSelectableRole).length;
  // QA-C-09: trang Cài đặt không truyền name/avatar nên header hộp thoại từng ghi "Người dùng"; lấy từ phiên.
  const displayName = user.name?.trim() || sessionUser?.name?.trim() || "";
  const displayAvatar = user.avatar || sessionUser?.avatar;

  const passwordForm = useForm<ChangePasswordData>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });
  const deleteForm = useForm<DeleteAccountData>({ resolver: zodResolver(deleteAccountSchema), defaultValues: { password: "" } });

  // Q10-STU-03 / Q10-PG-02: đóng hộp thoại bằng bất kỳ đường nào (Esc, Huỷ, bấm ra ngoài, X) đều xoá mật khẩu đã gõ và
  // lỗi cũ của trường: không để mật khẩu nằm lại trong hộp thoại đã đóng (máy dùng chung) hay hiện lỗi cũ ở lần mở sau.
  const handlePasswordDialogChange = (open: boolean) => {
    setPasswordDialogOpen(open);
    if (!open) passwordForm.reset();
  };
  const handleDeleteDialogChange = (open: boolean) => {
    setDeleteDialogOpen(open);
    if (!open) deleteForm.reset();
  };

  const handleSwitchRole = async (role: UnifiedRole) => {
    if (role.role_name === activeRole && role.organization_id === activeOrg?.id) return;
    setIsLoading(true);
    try {
      await onSwitchRole?.(role);
      setSwitchAccountOpen(false);
    } catch { /* toast shown in hook */ } finally { setIsLoading(false); }
  };

  const handlePasswordSubmit = async (data: ChangePasswordData) => {
    setIsLoading(true);
    try {
      await onPasswordChange?.(data.currentPassword, data.newPassword);
      handlePasswordDialogChange(false);
    } catch (error) {
      // Sai mật khẩu hiện tại: lỗi CHỈ hiện dưới ô nhập (P-N1); useChangePassword bỏ toast cho đúng lỗi
      // này (N-06). Các lỗi khác vẫn do toast của hook báo.
      if (isIncorrectCurrentPasswordError(error)) {
        passwordForm.setError("currentPassword", { message: getErrorMessage(error) });
      }
    } finally { setIsLoading(false); }
  };

  const handleDeleteSubmit = async (data: DeleteAccountData) => {
    setIsLoading(true);
    try {
      await onDeleteAccount?.(data.password);
      handleDeleteDialogChange(false);
    } catch (error) {
      // Q9-PG-05: chỉ đóng hộp thoại khi xoá thành công. Sai mật khẩu giữ hộp thoại mở, lỗi hiện dưới ô nhập; các lỗi
      // khác (số dư, 5xx) đã có toast của hook và hộp thoại cũng giữ nguyên để không phải gõ lại.
      if (isDeleteAccountPasswordError(error)) {
        deleteForm.setError("password", { message: DELETE_PASSWORD_FIELD_MESSAGE }, { shouldFocus: true });
      }
    } finally { setIsLoading(false); }
  };

  const formatLastPasswordChange = () => {
    if (!user.lastPasswordChange) return "Chưa đổi lần nào";
    const date = new Date(user.lastPasswordChange);
    const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000);
    if (diffDays === 0) return "Đổi hôm nay";
    if (diffDays < 30) return `Đổi ${diffDays} ngày trước`;
    return `Đổi ${Math.floor(diffDays / 30)} tháng trước`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Tài khoản</h2>
        <p className="text-sm text-muted-foreground mt-1">Quản lý thông tin đăng nhập và bảo mật</p>
      </div>

      {/* Switch Account. Q6-PG-16: chỉ một vai thì hộp thoại chỉ có đúng vai đang dùng, không có gì để chuyển. */}
      {switchableRoleCount > 1 && (
        <div className="bg-card rounded-2xl border border-border/70 p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-4">
              <div className="shrink-0 p-2.5 bg-indigo-50 rounded-xl"><Users className="h-5 w-5 text-indigo-500" /></div>
              <div className="min-w-0">
                {/* Q6-T10: cùng một tên "Chuyển vai trò" với menu avatar ở header. */}
                <p className="font-medium text-foreground">{SWITCH_ROLE_LABEL}</p>
                <p className="text-sm text-muted-foreground">
                  {activeUnifiedRole ? (
                    <>
                      Đang dùng: <span className={getRoleConfig(activeRole || "", isOrgRole(activeUnifiedRole)).color}>{getRoleConfig(activeRole || "", isOrgRole(activeUnifiedRole)).label}</span>
                      {activeOrg && <span className="text-muted-foreground"> • {activeOrg.name}</span>}
                    </>
                  ) : (
                    `${switchableRoleCount} vai trò khả dụng`
                  )}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" className="shrink-0 rounded-xl gap-1" onClick={() => setSwitchAccountOpen(true)}>
              Chuyển
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Phase 3: lối vào nộp hồ sơ giảng viên cho user đã có vai trò (tự ẩn khi đã là TEACHER). */}
      <ApplyTeacherButton />

      {/* Email — display only */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-2.5 bg-blue-50 rounded-xl dark:bg-blue-500/10"><Mail className="h-5 w-5 text-blue-500" /></div>
          <div>
            <p className="font-medium text-foreground">Địa chỉ email</p>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
      </div>

      {/* Password */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-2.5 bg-amber-50 rounded-xl dark:bg-amber-500/10"><Lock className="h-5 w-5 text-amber-500" /></div>
            <div>
              <p className="font-medium text-foreground">Mật khẩu</p>
              <p className="text-sm text-muted-foreground">{formatLastPasswordChange()}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setPasswordDialogOpen(true)}>
            Đổi mật khẩu
          </Button>
        </div>
      </div>

      {/* 2FA — coming soon */}
      <div className="bg-card rounded-2xl border border-border/70 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4">
            <div className="shrink-0 p-2.5 bg-green-50 rounded-xl"><ShieldCheck className="h-5 w-5 text-green-500" /></div>
            <div className="min-w-0">
              {/* Q6-T10: ở 390px huy hiệu tự xuống dòng nguyên khối, không bị bẻ thành "Sắp ra / mắt". */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="font-medium text-foreground">Xác thực hai lớp (2FA)</p>
                <Badge variant="secondary" className="shrink-0 whitespace-nowrap text-xs">Sắp ra mắt</Badge>
              </div>
              <p className="text-sm text-muted-foreground">Bảo vệ tài khoản an toàn hơn</p>
            </div>
          </div>
          <Switch className="shrink-0" checked={false} disabled aria-label="2FA — chưa khả dụng" />
        </div>
      </div>

      {/* Delete Account */}
      <div className="bg-card rounded-2xl border border-red-100 p-5 shadow-sm dark:border-red-500/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-2.5 bg-red-50 rounded-xl dark:bg-red-500/10"><Trash2 className="h-5 w-5 text-red-500" /></div>
            <div>
              <p className="font-medium text-red-600">Xoá tài khoản</p>
              <p className="text-sm text-muted-foreground">Vô hiệu hoá tài khoản và đăng xuất ngay</p>
            </div>
          </div>
          <Button variant="destructive" size="sm" className="rounded-xl" onClick={() => setDeleteDialogOpen(true)}>
            Xoá
          </Button>
        </div>
      </div>

      {/* Change Password Dialog */}
      <Dialog open={passwordDialogOpen} onOpenChange={handlePasswordDialogChange}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Đổi mật khẩu</DialogTitle></DialogHeader>
          <form method="post" onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)} className="space-y-4">
            <Input label="Mật khẩu hiện tại" type="password" autoComplete="current-password" {...passwordForm.register("currentPassword")} error={passwordForm.formState.errors.currentPassword?.message} />
            <Input label="Mật khẩu mới" type="password" autoComplete="new-password" {...passwordForm.register("newPassword")} error={passwordForm.formState.errors.newPassword?.message} />
            <PasswordChecklist password={passwordForm.watch("newPassword")} />
            <Input label="Xác nhận mật khẩu mới" type="password" autoComplete="new-password" {...passwordForm.register("confirmPassword")} error={passwordForm.formState.errors.confirmPassword?.message} />
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => handlePasswordDialogChange(false)}>Huỷ</Button>
              <Button type="submit" className="rounded-xl" disabled={isLoading}>{isLoading ? "Đang cập nhật..." : "Cập nhật mật khẩu"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Account Dialog — requires password */}
      <Dialog open={deleteDialogOpen} onOpenChange={handleDeleteDialogChange}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="text-red-600">Xoá tài khoản</DialogTitle></DialogHeader>
          <p className="text-muted-foreground text-sm">{ACCOUNT_DELETE_COMMON_WARNING}</p>
          {hasTeacherRole(myRolesData?.roles ?? roles ?? []) && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{ACCOUNT_DELETE_TEACHER_WARNING}</p>
          )}
          <form method="post" onSubmit={deleteForm.handleSubmit(handleDeleteSubmit)} className="space-y-4 mt-2">
            <Input label="Mật khẩu xác nhận" type="password" autoComplete="current-password" placeholder="Nhập mật khẩu để xác nhận" {...deleteForm.register("password")} error={deleteForm.formState.errors.password?.message} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => handleDeleteDialogChange(false)}>Huỷ</Button>
              <Button type="submit" variant="destructive" className="rounded-xl" disabled={isLoading}>{isLoading ? "Đang xoá..." : "Xoá tài khoản"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Switch Account Dialog */}
      <Dialog open={switchAccountOpen} onOpenChange={setSwitchAccountOpen}>
        {/* QA-C-09: nút X mặc định (icon xám) chìm trên nền gradient; tự vẽ nút trắng trong header. */}
        <DialogContent className="rounded-2xl max-w-sm p-0 overflow-hidden" showCloseButton={false}>
          <DialogTitle className="sr-only">{SWITCH_ROLE_LABEL}</DialogTitle>
          {/* Current user header */}
          <div className="relative p-5 pr-12 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-xl">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSwitchAccountOpen(false)}
              aria-label="Đóng hộp thoại"
              className="absolute right-3 top-3 h-7 w-7 rounded-full p-1.5 text-white hover:bg-white/20 hover:text-white focus-visible:ring-white focus-visible:ring-offset-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
            <div className="flex items-center gap-3">
              {displayAvatar ? (
                <img src={displayAvatar} alt="" className="w-14 h-14 rounded-full border-2 border-white/30" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
                  {getInitials(displayName || user.email)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{displayName || user.email}</p>
                {displayName && <p className="text-sm text-white/80 truncate">{user.email}</p>}
              </div>
            </div>
          </div>

          {/* Role list */}
          <div className="p-2">
            <p className="px-3 py-2 text-xs font-medium text-muted-foreground uppercase">Vai trò của bạn</p>
            <div className="space-y-1">
              {roles.map((role, idx) => {
                const config = getRoleConfig(role.role_name, isOrgRole(role));
                const isActive = role.role_name === activeRole && role.organization_id === activeOrg?.id;
                return (
                  <Button
                    key={`${role.role_name}-${role.organization_id || idx}`}
                    variant="ghost"
                    onClick={() => handleSwitchRole(role)}
                    disabled={isLoading}
                    className={cn(
                      "h-auto w-full justify-start gap-3 whitespace-normal rounded-xl px-3 py-2.5 text-left text-base font-normal",
                      isActive ? "bg-indigo-50 hover:bg-indigo-50 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/10" : "hover:bg-muted/50"
                    )}
                  >
                    <span className={cn("w-10 h-10 rounded-full flex items-center justify-center text-lg", config.bgColor)}>
                      {config.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={cn("font-medium", isActive ? "text-indigo-600 dark:text-indigo-400" : "text-foreground")}>
                        {config.label}
                      </p>
                      {role.organization_name && (
                        <p className="text-xs text-muted-foreground truncate">{role.organization_name}</p>
                      )}
                    </div>
                    {isActive && <Check className="h-5 w-5 text-indigo-600 shrink-0 dark:text-indigo-400" />}
                  </Button>
                );
              })}
            </div>

            {roles.length === 0 && (
              <p className="px-3 py-4 text-sm text-muted-foreground text-center">Chưa có vai trò nào</p>
            )}
          </div>

          {/* Actions */}
          <div className="p-2 border-t border-border space-y-1">
            {onAddAccount && (
              <Button
                variant="ghost"
                onClick={() => { setSwitchAccountOpen(false); onAddAccount(); }}
                className="h-auto w-full justify-start gap-3 whitespace-normal rounded-xl px-3 py-2.5 text-left text-base font-normal hover:bg-muted/50"
              >
                <span className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                  <Plus className="h-5 w-5 text-muted-foreground" />
                </span>
                <span className="font-medium text-foreground">Thêm tài khoản khác</span>
              </Button>
            )}
            {onLogout && (
              <Button
                variant="ghost"
                onClick={() => { setSwitchAccountOpen(false); onLogout(); }}
                className="group h-auto w-full justify-start gap-3 whitespace-normal rounded-xl px-3 py-2.5 text-left text-base font-normal hover:bg-red-50 dark:hover:bg-red-500/10"
              >
                <span className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center group-hover:bg-red-100 dark:bg-red-500/10 dark:group-hover:bg-red-500/15">
                  <LogOut className="h-5 w-5 text-red-500" />
                </span>
                <span className="font-medium text-red-600 dark:text-red-400">Đăng xuất</span>
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
