"use client";

import { Suspense } from "react";
import { McpOAuthConsent } from "@/components/settings/ai-connect/mcp-oauth-consent";

/**
 * Trang đồng ý OAuth cho ứng dụng AI kết nối qua MCP (authorization_endpoint trong metadata của backend).
 * `/oauth` là route công khai trong middleware nên trang tự đưa khách đi đăng nhập rồi quay lại đúng URL này.
 */
export default function OAuthAuthorizePage() {
  return (
    <Suspense fallback={null}>
      <McpOAuthConsent />
    </Suspense>
  );
}
