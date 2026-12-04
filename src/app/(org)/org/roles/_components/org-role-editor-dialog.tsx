"use client";

import { useEffect, useState } from "react";
import { PermissionMatrix, type PermissionMatrixItem } from "@/components/roles/permission-matrix";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  OrgRolePartialSaveError,
  useOrgRolePermissions,
  useSaveOrgRole,
} from "@/hooks/queries/use-org-roles";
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
  /** Danh mục quyền tổ chức, đã lọc theo ORG_PERMISSION_GROUPS. */
  items: readonly PermissionMatrixItem[];
  isLoading: boolean;
  isError: boolean;
  /** Lỗi truy vấn, hoặc câu tiếng Việt khi danh mục rỗng/thiếu vai Chủ tổ chức. */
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
  /** Quyền (tên) đã chọn mang sang từ bước trước; có thì không nạp lại quyền từ server đè lên. */
  initialSelected?: readonly string[];
  onClose: () => void;
  /** Tạo vai xong nhưng lưu quyền lỗi: trang chuyển sang sửa vai vừa tạo, giữ các ô đã tick. */
  onCreatedWithError: (role: EditableOrgRole, message: string, selected: string[]) => void;
}

const NAME_LENGTH_ERROR = `Tên vai trò cần từ ${ORG_ROLE_NAME_MIN} đến ${ORG_ROLE_NAME_MAX} ký tự (không tính khoảng trắng đầu cuối).`;
const DESCRIPTION_LENGTH_ERROR = `Mô tả tối đa ${ORG_ROLE_DESCRIPTION_MAX} ký tự.`;

const loadingSkeleton = (
  <div className="space-y-2" role="status">
    <span className="sr-only">Đang tải danh sách quyền</span>
    {[1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-6 w-full" />
    ))}
  </div>
);

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Hộp thoại tạo/sửa vai trò tổ chức: tên, mô tả, quyền. Vai Chủ tổ chức chỉ xem. Vai mặc định không đổi tên được. */
export function OrgRoleEditorDialog({
  orgId,
  role,
  catalog,
  initialError,
  initialSelected,
  onClose,
  onCreatedWithError,
}: OrgRoleEditorDialogProps) {
  const isCreate = !role;
  const readOnly = !!role && isOrgOwnerRole(role.name);
  const canRename = isCreate || (!readOnly && !isDefaultOrgRole(role.name));

  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState<string[]>(() => [...(initialSelected ?? [])]);
  // Đã có lựa chọn ban đầu (tạo mới, hoặc mang sang): không nạp quyền server đè lên những gì người dùng đã tick.
  const [seeded, setSeeded] = useState(isCreate || !!initialSelected);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(initialError ?? null);

  const current = useOrgRolePermissions(role?.id ?? null);
  const currentPerms = current.data;
  useEffect(() => {
    if (currentPerms && !seeded) {
      setSelected(currentPerms.map((p) => p.name));
      setSeeded(true);
    }
  }, [currentPerms, seeded]);

  const save = useSaveOrgRole();
  const permsReady = isCreate || !!currentPerms;
  const catalogReady = catalog.items.length > 0;
  const catalogNames = new Set(catalog.items.map((p) => p.name));
  // Quyền vai đang giữ mà ô chọn không có (ngoài danh mục): không hiện thành ô; đổi quyền rồi lưu thì sẽ bị gỡ.
  const legacy =
    catalogReady && currentPerms ? currentPerms.filter((p) => !catalogNames.has(p.name)) : [];

  const toggle = (permName: string) =>
    setSelected((prev) =>
      prev.includes(permName) ? prev.filter((n) => n !== permName) : [...prev, permName]
    );

  const close = () => {
    if (!save.isPending) onClose();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (
      canRename &&
      (trimmedName.length < ORG_ROLE_NAME_MIN || trimmedName.length > ORG_ROLE_NAME_MAX)
    ) {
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
    const infoChanged = isCreate || renamed || descriptionChanged;
    const selectedIds = catalog.items.filter((p) => selected.includes(p.name)).map((p) => p.id);
    const currentCatalogIds = (currentPerms ?? [])
      .filter((p) => catalogNames.has(p.name))
      .map((p) => p.id);
    const permsChanged = isCreate
      ? selectedIds.length > 0
      : !sameIds(selectedIds, currentCatalogIds);
    if (!infoChanged && !permsChanged) {
      onClose();
      return;
    }

    try {
      await save.mutateAsync({
        orgId,
        roleId: role?.id,
        name: renamed ? trimmedName : undefined,
        description: trimmedDescription,
        infoChanged,
        permissionIds: permsChanged ? selectedIds : undefined,
        currentPermissionIds: (currentPerms ?? []).map((p) => p.id),
      });
      onClose();
    } catch (error) {
      if (error instanceof OrgRolePartialSaveError) {
        const reason = describeOrgRoleError(error.cause).message;
        if (error.created) {
          onCreatedWithError(
            { id: error.roleId, name: trimmedName, description: trimmedDescription },
            `Đã tạo vai trò nhưng chưa lưu được quyền: ${reason}`,
            selected
          );
        } else {
          setFormError(`Đã lưu tên và mô tả nhưng chưa lưu được quyền: ${reason}`);
        }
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
    <Dialog open onOpenChange={(open) => !open && close()}>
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
            isLoading={catalog.isLoading}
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
              {!readOnly && legacy.length > 0 && (
                <p className="mb-3 text-sm text-amber-700 dark:text-amber-300">
                  Vai này đang có quyền không còn trong danh mục:{" "}
                  <span className="font-mono text-xs">{legacy.map((p) => p.name).join(", ")}</span>.
                  Nếu bạn đổi quyền rồi lưu, các quyền này sẽ bị gỡ; chỉ đổi tên hoặc mô tả thì giữ
                  nguyên.
                </p>
              )}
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
            <Button type="button" variant="outline" disabled={save.isPending} onClick={close}>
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
