/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false, // Disable for LiveKit compatibility
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "localhost",
      },
    ],
    formats: ["image/webp"],
  },
  output: "standalone",
  productionBrowserSourceMaps: true,
  webpack: (config, { buildId, dev, isServer, defaultLoaders, nextRuntime, webpack }) => {
    // PptxGenJS guards its Node-only dynamic imports at runtime. Next 14's
    // client compiler still resolves node: URLs before its browser aliases.
    if (!isServer) {
      config.plugins.push(new webpack.IgnorePlugin({
        resourceRegExp: /^node:(?:fs|https)$/,
        contextRegExp: /[\\/]pptxgenjs[\\/]/,
      }));
    }
    // Handle source maps for LiveKit. Chỉ áp cho gói LiveKit: chạy trên mọi .mjs trong node_modules
    // (monaco, excalidraw, tiptap...) làm dev biên dịch mỗi trang rất lâu.
    config.module.rules.push({
      test: /\.mjs$/,
      include: /node_modules[\\/](livekit-client|@livekit)[\\/]/,
      enforce: "pre",
      use: ["source-map-loader"],
    });
    return config;
  },
  headers: async () => {
    return [
      {
        // Trang đồng ý OAuth cho ứng dụng AI (MCP): cấm nhúng vào khung của site khác (chống clickjacking lừa bấm "Cho phép").
        source: "/oauth/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      {
        source: "/rooms/:path*",
        headers: [
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "Cross-Origin-Embedder-Policy",
            value: "credentialless",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
