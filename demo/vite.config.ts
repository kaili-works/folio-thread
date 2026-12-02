import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// 仓库根目录：demo/ 的上一级。复用主线模块时通过别名只读引用。
const repoRoot = fileURLToPath(new URL("..", import.meta.url));

// 静态托管只能靠 <meta> 下发 CSP。这里只允许本站脚本、本站/内联/blob 资源，
// 以及两家 AI 端点；没有第三方脚本，降低 key 被第三方窃取的面。
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self' https://api.deepseek.com https://api.openai.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

function cspPlugin(): Plugin {
  return {
    name: "ft-demo-csp",
    // dev 下 Vite 需要内联脚本与 HMR websocket，注入 CSP 会白屏
    apply: "build",
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: "meta",
            attrs: { "http-equiv": "Content-Security-Policy", content: CSP },
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}

// GitHub Pages 项目站点部署时由工作流传入 VITE_BASE=/<repo>/，本地默认根路径。
export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), cspPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../src", import.meta.url)),
    },
  },
  server: {
    // dev 时允许读取 demo/ 之外的复用模块（../src）
    fs: { allow: [repoRoot] },
  },
});
