"use client";

import { useState, useEffect, useRef } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { RoleCard, roleNameToRoleType as toRoleType } from "@/components/auth/role-card";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores";
import { useSelectRole } from "@/hooks/queries/use-auth";
import { authService } from "@/services/auth.service";
import { getSystemRoleLabel } from "@/lib/role-labels";
import { filterAddableSystemRoles, isSelectableRole, sortSystemRolesForPicker } from "@/lib/role-resolution";
import type { UnifiedRole, SystemRoleOption } from "@/services/auth.service";

export default function LoginRolePage() {
  const { roles, sessionToken, isAuthenticated } = useAuthStore();
  const selectRole = useSelectRole();
  const [selectedRole, setSelectedRole] = useState<UnifiedRole | null>(null);
  const [showAddRole, setShowAddRole] = useState(false);
  const [allSystemRoles, setAllSystemRoles] = useState<SystemRoleOption[]>([]);
  const [selectedSystemRole, setSelectedSystemRole] = useState<SystemRoleOption | null>(null);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [hasLoadedSystemRoles, setHasLoadedSystemRoles] = useState(false);
  const [roleLoadError, setRoleLoadError] = useState<string | null>(null);

  // Q3-05: chỉ có 3 giao diện (học viên, giảng viên, quản trị) — vai tuỳ biến của tổ chức (vd QA3_TEACHER) không
  // phải đích riêng nên không đưa ra ở đây. Người chỉ có vai tuỳ biến được coi như chưa có vai để chọn vai hệ thống.
  const selectableRoles = roles.filter(isSelectableRole);
  const hasRoles = selectableRoles.length > 0;

  // Q4-T15: chỉ có MỘT vai hiển thị được (vai tuỳ biến của tổ chức vẫn đếm ở backend nên đăng nhập không tự vào) thì
  // vào luôn bằng vai đó thay vì bắt bấm thêm một lần mỗi lần đăng nhập. Thêm vai mới vẫn làm được trong ứng dụng.
  const onlyRole = selectableRoles.length === 1 ? selectableRoles[0] : null;
  const autoSelectedRef = useRef(false);
  useEffect(() => {
    if (!onlyRole || !sessionToken || autoSelectedRef.current) return;
    autoSelectedRef.current = true;
    setSelectedRole(onlyRole);
    selectRole.mutate({ roleId: onlyRole.id, roleType: onlyRole.type, organizationId: onlyRole.organization_id });
  }, [onlyRole, sessionToken, selectRole]);

  // Tự fetch system roles khi user chưa có role
  useEffect(() => {
    if (!hasRoles) {
      fetchAllSystemRoles();
    }
  }, [hasRoles]);

  const fetchAllSystemRoles = async () => {
    setLoadingRoles(true);
    setRoleLoadError(null);
    try {
      const data = await authService.getAllSystemRoles();
      setAllSystemRoles(data.system_roles || []);
    } catch (error) {
      console.error("Không tải được danh sách vai trò:", error);
      setRoleLoadError(
        "Không tải được danh sách vai trò. Hãy kiểm tra kết nối hoặc tắt extension đang chặn localhost rồi thử lại."
      );
    } finally {
      setLoadingRoles(false);
      setHasLoadedSystemRoles(true);
    }
  };

  const handleAddRole = () => {
    setShowAddRole(true);
    setSelectedRole(null);
    setSelectedSystemRole(null);
    if (allSystemRoles.length === 0) fetchAllSystemRoles();
  };

  // Roles chưa có (để hiện trong add mode); Q3-14: đã là giảng viên thì không mời đăng ký làm giảng viên nữa.
  const availableNewRoles = sortSystemRolesForPicker(filterAddableSystemRoles(allSystemRoles, roles));

  const handleContinue = async () => {
    if (!selectedRole && !selectedSystemRole) return;

    if (selectedRole) {
      // Chọn từ unified roles đã có
      selectRole.mutate({
        roleId: selectedRole.id,
        roleType: selectedRole.type,
        organizationId: selectedRole.organization_id,
      });
    } else if (selectedSystemRole) {
      // User chưa có role hoặc thêm role mới → gửi system role ID
      selectRole.mutate({
        roleId: selectedSystemRole.id,
        roleType: "system",
      });
    }
  };

  // Danh sách hiển thị
  const isNewRoleMode = !hasRoles || showAddRole;

  const title = !hasRoles
    ? "Chọn vai trò của bạn"
    : showAddRole
      ? "Thêm vai trò mới"
      : "Đăng nhập với tư cách:";
  const subtitle = !hasRoles
    ? "Chọn vai trò để bắt đầu"
    : showAddRole
      ? "Chọn vai trò bạn muốn thêm"
      : "Chọn vai trò của bạn để tiếp tục";

  return (
    <AuthCard>
      <h1 className="mb-1 text-center text-xl font-semibold text-foreground">{title}</h1>
      <p className="mb-6 text-center text-sm text-muted-foreground">{subtitle}</p>

      <div className="space-y-3" role="radiogroup" aria-label="Chọn vai trò">
        {isNewRoleMode ? (
          // Mode chọn system role mới
          loadingRoles || !hasLoadedSystemRoles ? (
            <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-4">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary/25 border-t-primary" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Đang tải danh sách vai trò…</p>
            </div>
          ) : availableNewRoles.length > 0 ? (
            availableNewRoles.map((role) => (
              <RoleCard
                key={role.id}
                role={toRoleType(role.name)}
                selected={selectedSystemRole?.id === role.id}
                onClick={() => {
                  setSelectedSystemRole(role);
                  setSelectedRole(null);
                }}
              />
            ))
          ) : roleLoadError ? (
            <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-center dark:border-red-500/30 dark:bg-red-500/10" role="alert">
              <p className="text-sm text-red-700 dark:text-red-300">{roleLoadError}</p>
              <Button variant="outline" onClick={fetchAllSystemRoles} className="h-10">
                Thử lại
              </Button>
            </div>
          ) : (
            <p className="text-center text-sm text-muted-foreground">
              {showAddRole ? "Bạn đã có tất cả vai trò." : "Không tìm thấy vai trò nào."}
            </p>
          )
        ) : (
          // Mode chọn unified role đã có
          selectableRoles.map((role) => (
            <RoleCard
              key={role.id}
              role={toRoleType(role.role_name)}
              selected={selectedRole?.id === role.id}
              onClick={() => {
                setSelectedRole(role);
                setSelectedSystemRole(null);
              }}
              // QA vòng 2 (G6, N-04/A-P3-2): backend trả display_name là mã thô ("TEACHER") hoặc
              // "ORG_OWNER - <tên tổ chức>". Nhãn hiển thị lấy từ SSOT tiếng Việt theo role_name;
              // tên tổ chức (nếu có, không toàn khoảng trắng) nằm ở dòng phụ.
              label={getSystemRoleLabel(role.role_name)}
              subtitle={
                role.type === "organization" && role.organization_name?.trim()
                  ? role.organization_name.trim()
                  : undefined
              }
            />
          ))
        )}
      </div>

      <div className="mt-6 space-y-3">
        <Button
          onClick={handleContinue}
          disabled={(!selectedRole && !selectedSystemRole) || selectRole.isPending}
          className="h-12 w-full"
        >
          {selectRole.isPending ? "Đang xử lý..." : "Tiếp tục"}
        </Button>

        {hasRoles && !showAddRole && (
          <Button variant="outline" onClick={handleAddRole} className="h-12 w-full">
            + Thêm vai trò mới
          </Button>
        )}
        {showAddRole && (
          <Button
            variant="outline"
            onClick={() => {
              setShowAddRole(false);
              setSelectedSystemRole(null);
              setSelectedRole(selectableRoles[0] || null);
            }}
            className="h-12 w-full"
          >
            Quay lại chọn vai trò
          </Button>
        )}
      </div>
    </AuthCard>
  );
}
