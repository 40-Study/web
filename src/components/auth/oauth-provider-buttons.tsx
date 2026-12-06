"use client";

import { SocialLoginButton } from "@/components/auth/social-login-button";
import { useOAuthProviders } from "@/hooks/queries/use-oauth-providers";
import { showComingSoon } from "@/lib/toast-helpers";
import { startOAuthFlow } from "@/services/auth.service";

interface OAuthProviderButtonsProps {
  /** Chỉ icon tròn (modal), mặc định nút đầy đủ có nhãn. */
  iconOnly?: boolean;
}

/**
 * Nút đăng nhập OAuth cho các provider backend đã bật, rồi Apple ("sắp có"). Phần tử trả về là danh sách nút; nơi
 * gọi tự bọc grid/stack/flex theo bố cục của mình.
 */
export function OAuthProviderButtons({ iconOnly }: OAuthProviderButtonsProps) {
  const providers = useOAuthProviders();
  return (
    <>
      {providers.map((provider) => (
        <SocialLoginButton
          key={provider}
          provider={provider}
          onClick={() => startOAuthFlow(provider)}
          iconOnly={iconOnly}
        />
      ))}
      <SocialLoginButton provider="apple" onClick={showComingSoon} iconOnly={iconOnly} />
    </>
  );
}
