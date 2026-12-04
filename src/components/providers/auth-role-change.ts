import { toast } from "sonner";
import { getRoleHomeRoute, normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import { bootstrapAuthSession } from "./auth-session";

/** Chờ đủ lâu để người dùng đọc được toast trước khi tải lại trang ở khu vực mới. */
const ROLE_CHANGE_REDIRECT_DELAY_MS = 1500;

/**
 * Vai trò đổi phía server giữa phiên (Phase 3: admin duyệt hồ sơ giảng viên — event
 * AUTH_ROLE_CHANGED_EVENT từ api-client). Cập nhật store sang vai trò mới rồi đưa người dùng
 * về trang chủ của vai trò đó, KHÔNG bắt đăng xuất/đăng nhập lại.
 */
const ORG_ADMIN_ROLE = "ORG_ADMIN";

/**
 * TẠM THỜI (GD0 W0d): ROLE_HOME_ROUTES chưa có ORG_ADMIN nên đặt đích /org ở đây. Khi nhánh W0a (layout (org) theo quyền
 * + ROLE_HOME_ROUTES.ORG_ADMIN = "/org") vào main: xoá hàm này và gọi thẳng getRoleHomeRoute(role).
 */
function homeAfterRoleChange(role: string | null): string {
  return role === ORG_ADMIN_ROLE ? "/org" : getRoleHomeRoute(role);
}

export async function applyServerRoleChange(newRole: string | null): Promise<void> {
  const store = useAuthStore.getState();
  const previousRole = normalizeRole(store.activeUnifiedRole?.role_name ?? store.activeRole);
  const previousOrgId =
    store.activeUnifiedRole?.type === "organization"
      ? store.activeUnifiedRole.organization_id
      : undefined;
  const normalizedNewRole = normalizeRole(newRole);
  if (normalizedNewRole) {
    // activeUnifiedRole cũ trỏ tới vai đã bị gỡ phía server (TEACHER_APPLICANT, hoặc ORG_OWNER sau khi chuyển quyền sở
    // hữu). Xoá nó để resolveActiveRole() rơi xuống nhánh khớp THEO TÊN vai trò mới; giữ lại thì bootstrap không tìm
    // thấy role nào khớp và activeRole thành null (bị đẩy về màn chọn vai trò).
    store.setActiveRole(normalizedNewRole);
    store.setActiveUnifiedRole(null);
  }

  await bootstrapAuthSession(true);

  // Khớp theo tên không chọn được khi người dùng giữ cùng vai ở nhiều tổ chức (vd Quản trị tổ chức ở A và B): refresh
  // giữ nguyên tổ chức đang chọn (active_org), nên chọn đúng vai đó ở tổ chức cũ.
  const after = useAuthStore.getState();
  if (!after.activeUnifiedRole && normalizedNewRole && previousOrgId) {
    const sameOrgRole = after.roles.find(
      (r) => r.organization_id === previousOrgId && normalizeRole(r.role_name) === normalizedNewRole
    );
    if (sameOrgRole) {
      after.setActiveRole(normalizedNewRole);
      after.setActiveUnifiedRole(sameOrgRole);
    }
  }

  const finalRole = useAuthStore.getState().activeRole ?? normalizedNewRole;
  // Kiểm chuyển quyền sở hữu TRƯỚC: chủ cũ (keep_as = none) có vai vào cửa là Giảng viên không được nhận toast "hồ sơ
  // giáo viên đã được duyệt".
  if (previousRole === "ORG_OWNER" && finalRole !== "ORG_OWNER") {
    // Chủ tổ chức vừa chuyển quyền sở hữu và người nhận đã xác nhận (GD0 B0d): refresh trả vai Quản trị tổ chức cùng
    // tổ chức (keep_as = ORG_ADMIN) hoặc vai vào cửa mặc định (keep_as = none).
    toast.info("Quyền sở hữu tổ chức đã được chuyển", {
      description:
        finalRole === ORG_ADMIN_ROLE
          ? "Bạn tiếp tục quản lý tổ chức với vai Quản trị tổ chức."
          : "Bạn không còn vai quản trị trong tổ chức này.",
    });
  } else if (finalRole === "TEACHER") {
    toast.success("Hồ sơ giáo viên của bạn đã được duyệt", {
      description: "Đang chuyển sang khu vực giảng viên…",
    });
  } else {
    toast.info("Vai trò của bạn vừa được cập nhật");
  }

  // Tải lại trang (không router.push): layout/guard/menu của khu vực mới phải dựng lại từ đầu
  // với quyền mới, giống cách useSwitchRole đang làm.
  window.setTimeout(() => {
    window.location.href = homeAfterRoleChange(finalRole);
  }, ROLE_CHANGE_REDIRECT_DELAY_MS);
}
