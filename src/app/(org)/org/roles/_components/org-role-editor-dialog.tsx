"use client";

import { useEffect, useState } from "react";
import { PermissionMatrix, type PermissionMatrixItem } from "@/components/roles/permission-matrix";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { OrgRolePartialSaveError, useOrgRolePermissions, useSaveOrgRole } from "@/hooks/queries/use-org-roles";
import {
  ORG_PERMISSION_GROUPS,
  ORG_ROLE_DESCRIPTION_MAX,
  ORG_ROLE_NAME_MAX,
  ORG_ROLE_NAME_MIN,
  OWNER_ROLE_NOTE,
  describeOrgRoleError,
  isDefaultOrgRole,
  isOrgOwnerRole,
  orgRoleDisplayName,
} from "../_lib/org-roles";

export interface EditableOrgRole {
  id: string;
  name: string;
  description?: string;
}

export interface CatalogState {
  items: readonly PermissionMatrixItem[];
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => unknown;
}

interface OrgRoleEditorDialogProps {
  orgId: string;
  /** Không có: tạo vai mới. */
  role?: EditableOrgRole;
  catalog: CatalogState;
  /** Lỗi mang sang từ bước trước (vd. tạo vai xong nhưng gán quyền lỗi). */
  initialError?: string;
  onClose: () => void;
  /** Tạo vai xong nhưng lưu quyền lỗi: trang chuyển sang sửa vai vừa tạo. */
  onCreatedWithError: (role: EditableOrgRole, message: string) => void;
}

const NAME_LENGTH_ERROR = `Tên vai trò cần từ ${ORG_ROLE_NAME_MIN} đến ${ORG_ROLE_NAME_MAX} ký tự (không tính khoảng trắng đầu cuối).`;
const loadingSkeleton = (
  <div className="space-y-2" aria-busy="true" aria-label="Đang tải danh sách quyền">
    {[1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-6 w-full" />
    ))}
  </div>
);
const DESCRIPTION_LENGTH_ERROR =`Mô tả tối đa ${ORG_ROLE_DESCRIPTION_MAX} ký tự.`;

/** Hộp thoại tạo/sửa vai trò tổ chức: tên, mô tả, quyền. Vai Chủ tổ chức chỉ xem. Vai mặc định không đổi tên được. */
export function OrgRoleEditorDialog({ orgId, role, catalog, initialError, onClose, onCreatedWithError }: OrgRoleEditorDialogProps) {
  const isCreate = !role;
  const readOnly = !!role && isOrgOwnerRole(role.name);
  const canRename = isCreate || (!readOnly && !isDefaultOrgRole(role.name));

  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(initialError ?? null);

  const current = useOrgRolePermissions(role?.id ?? null);
  const currentPerms = current.data;
  // Nạp lại đúng quyền vai đang có khi mở (và sau khi lưu/tải lại).
  useEffect(() => {
    if (currentPerms) setSelected(currentPerms.map((p) => p.name));
  }, [currentPerms]);

  const save = useSaveOrgRole();
  const permsReady = isCreate || !!currentPerms;
  const catalogReady = catalog.items.length > 0;

  const toggle = (permName: string) =>
    setSelected((prev) => (prev.includes(permName) ? prev.filter((n) => n !== permName) : [...prev, permName]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (canRename && (trimmedName.length < ORG_ROLE_NAME_MIN || trimmedName.length > ORG_ROLE_NAME_MAX)) {
      setNameError(NAME_LENGTH_ERROR);
      return;
    }
    if (trimmedDescription.length > ORG_ROLE_DESCRIPTION_MAX) {
      setFormError(DESCRIPTION_LENGTH_ERROR);
      return;
    }
    setNameError(null);
    setFormError(null);

    const renamed = canRename && trimmedName !== (role?.name ?? "");
    const descriptionChanged = trimmedDescription !== (role?.description ?? "").trim();
    try {
      await save.mutateAsync({
        orgId,
        roleId: role?.id,
        name: renamed ? trimmedName : undefined,
        description: trimmedDescription,
        infoChanged: isCreate || renamed || descriptionChanged,
        permissionIds: catalog.items.filter((p) => selected.includes(p.name)).map((p) => p.id),
        currentPermissionIds: (currentPerms ?? []).map((p) => p.id),
      });
      onClose();
    } catch (error) {
      if (error instanceof OrgRolePartialSaveError) {
        onCreatedWithError(
          { id: error.roleId, name: trimmedName, description: trimmedDescription },
          `Đã tạo vai trò nhưng chưa lưu được quyền: ${describeOrgRoleError(error.cause).message}`
        );
        return;
      }
      const view = describeOrgRoleError(error);
      if (view.field === "name") setNameError(view.message);
      else setFormError(view.message);
    }
  };

  const title = isCreate
    ? "Tạo vai trò"
    : readOnly
      ? `Quyền của vai ${orgRoleDisplayName(role.name)}`
      : `Sửa vai trò ${orgRoleDisplayName(role.name)}`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {readOnly
            ? `${OWNER_ROLE_NOTE}. Vai này do hệ thống quản lý nên không sửa được.`
            : "Chọn các quyền người giữ vai này được dùng trong tổ chức."}
        </DialogDescription>

        <form onSubmit={submit} className="space-y-4" noValidate>
          {canRename ? (
            <Input
              label="Tên vai trò"
              value={name}
              maxLength={ORG_ROLE_NAME_MAX}
              error={nameError ?? undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Vai mặc định của tổ chức: không đổi tên hay xoá được
              {role ? <span className="ml-1 font-mono text-xs">({role.name})</span> : null}.
            </p>
          )}
          {!readOnly && (
            <Textarea
              label="Mô tả"
              rows={2}
              value={description}
              maxLength={ORG_ROLE_DESCRIPTION_MAX}
              onChange={(e) => setDescription(e.target.value)}
            />
          )}

          {/* Danh mục quyền rồi quyền hiện có của vai: lỗi khi chưa có gì thì hộp lỗi + Thử lại; còn dữ liệu cũ thì
              QueryState giữ ô chọn kèm thông báo tải lại. */}
          <QueryState
            isLoading={!catalogReady && !catalog.isError}
            isError={catalog.isError}
            error={catalog.error}
            hasData={catalogReady}
            onRetry={() => catalog.refetch()}
            loadingFallback={loadingSkeleton}
          >
            <QueryState
              isLoading={!permsReady && !current.isError}
              isError={current.isError}
              error={current.error}
              hasData={permsReady}
              onRetry={() => current.refetch()}
              loadingFallback={loadingSkeleton}
            >
              <PermissionMatrix
                permissions={catalog.items}
                selected={selected}
                onToggle={toggle}
                groups={ORG_PERMISSION_GROUPS}
                disabled={readOnly}
              />
            </QueryState>
          </QueryState>

          {formError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {readOnly ? "Đóng" : "Huỷ"}
            </Button>
            {!readOnly && (
              <Button type="submit" disabled={save.isPending || !catalogReady || !permsReady}>
                {isCreate ? "Tạo vai trò" : "Lưu vai trò"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
