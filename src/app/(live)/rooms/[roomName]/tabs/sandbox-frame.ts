export interface SandboxFrame {
  position: { x: number; y: number };
  size: { width: number; height: number };
}

/** Chiều cao thanh tiêu đề phòng học (room-layout.css `--rl-header-h`) — cửa sổ code không được đè lên nó. */
const ROOM_HEADER_PX = 48;
/** Bề rộng thanh công cụ bên phải trên desktop, để cửa sổ code không che nó. */
const TOOL_RAIL_PX = 76;
const MOBILE_MAX_WIDTH = 767;

/**
 * Khung mặc định của cửa sổ code trong phòng học: vừa với viewport thay vì cỡ cố định 1000x700 (tràn màn 1280x720 và
 * màn điện thoại). Mobile phủ kín vùng dưới tiêu đề; desktop chừa tiêu đề, thanh công cụ và lề.
 */
export function computeSandboxFrame(viewportWidth: number, viewportHeight: number): SandboxFrame {
  if (viewportWidth <= MOBILE_MAX_WIDTH) {
    return {
      position: { x: 0, y: ROOM_HEADER_PX },
      size: { width: viewportWidth, height: Math.max(320, viewportHeight - ROOM_HEADER_PX) },
    };
  }
  const x = 24;
  const y = ROOM_HEADER_PX + 12;
  return {
    position: { x, y },
    size: {
      width: Math.max(560, Math.min(1000, viewportWidth - x - TOOL_RAIL_PX - 16)),
      height: Math.max(360, Math.min(700, viewportHeight - y - 16)),
    },
  };
}

export function initialSandboxFrame(): SandboxFrame {
  if (typeof window === 'undefined') return computeSandboxFrame(1280, 800);
  return computeSandboxFrame(window.innerWidth, window.innerHeight);
}
