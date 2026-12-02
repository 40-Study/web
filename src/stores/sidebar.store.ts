import { create } from "zustand";
import { persist } from "zustand/middleware";

// Một API isCollapsed duy nhất dùng chung cho cả sidebar giáo viên và học sinh
// (trước đây có 2 API song song isCollapsed/isExpanded - mục 14). Sidebar học
// sinh (sidebar.tsx) tự suy ra isExpanded = !isCollapsed tại nơi dùng.
interface SidebarState {
    isCollapsed: boolean;
    toggle: () => void;
    setCollapsed: (collapsed: boolean) => void;
    /**
     * Nhóm menu học viên đang thu lại (key trong `STUDENT_MENU_GROUPS`). Mặc định thu "Giao lưu" và "Khác" để nhóm
     * "Học tập" vừa màn hình đầu ở 1440x900; người dùng mở nhóm nào thì nhớ qua các lần tải trang.
     */
    closedGroups: string[];
    toggleGroup: (key: string) => void;
}

/** Nhóm menu học viên thu lại mặc định ("Giao lưu", "Khác"). */
export const DEFAULT_CLOSED_GROUPS = ["social", "more"];

export const useSidebarStore = create<SidebarState>()(
    persist(
        (set) => ({
            isCollapsed: false,
            toggle: () => set((state) => ({ isCollapsed: !state.isCollapsed })),
            setCollapsed: (isCollapsed) => set({ isCollapsed }),
            closedGroups: DEFAULT_CLOSED_GROUPS,
            toggleGroup: (key) =>
                set((state) => ({
                    closedGroups: state.closedGroups.includes(key)
                        ? state.closedGroups.filter((k) => k !== key)
                        : [...state.closedGroups, key],
                })),
        }),
        {
            name: "sidebar-storage",
        }
    )
);
