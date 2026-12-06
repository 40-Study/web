import { api } from "@/lib/api-client";

/** Provider OAuth mà web biết cách bắt đầu (Apple chưa có backend). */
export type OAuthProviderName = "google" | "facebook" | "github";

export const KNOWN_OAUTH_PROVIDERS: readonly OAuthProviderName[] = ["google", "facebook", "github"];

/** GET /auth/oauth/providers: tên các provider backend đã cấu hình đủ, chỉ giữ tên web biết. */
export async function fetchEnabledOAuthProviders(): Promise<OAuthProviderName[]> {
  const res = await api.get<{ data?: { providers?: unknown } }>("/auth/oauth/providers");
  const raw = res.data?.data?.providers;
  if (!Array.isArray(raw)) return [];
  return KNOWN_OAUTH_PROVIDERS.filter((name) => raw.includes(name));
}
