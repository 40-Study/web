import { useEffect, useState } from "react";
import {
  fetchEnabledOAuthProviders,
  KNOWN_OAUTH_PROVIDERS,
  type OAuthProviderName,
} from "@/services/oauth-providers.service";

// Danh sách đổi chỉ khi backend khởi động lại với cấu hình khác: hỏi một lần mỗi lượt tải trang, dùng chung mọi nút.
let cached: OAuthProviderName[] | null = null;
let inflight: Promise<OAuthProviderName[] | null> | null = null;

function loadOnce(): Promise<OAuthProviderName[] | null> {
  if (!inflight) {
    inflight = fetchEnabledOAuthProviders()
      .then((providers) => (cached = providers))
      .catch(() => null); // backend cũ chưa có endpoint, lỗi mạng: giữ hành vi cũ (hiện đủ)
  }
  return inflight;
}

/**
 * Provider OAuth nên hiện nút. Đang tải hoặc backend chưa có endpoint thì hiện đủ như trước, để không giấu mất nút
 * đang dùng được; backend trả danh sách thì chỉ hiện provider trong danh sách. Không cần QueryClientProvider (modal
 * đăng nhập render ở nhiều nơi).
 */
export function useOAuthProviders(): OAuthProviderName[] {
  const [providers, setProviders] = useState<OAuthProviderName[] | null>(cached);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    void loadOnce().then((result) => {
      if (alive && result) setProviders(result);
    });
    return () => {
      alive = false;
    };
  }, []);
  return providers ?? [...KNOWN_OAUTH_PROVIDERS];
}

/** Chỉ cho test: xoá cache giữa các ca. */
export function resetOAuthProvidersCacheForTest() {
  cached = null;
  inflight = null;
}
