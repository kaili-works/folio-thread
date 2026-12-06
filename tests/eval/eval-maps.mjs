import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// 评测入口：把 eval-maps-main.ts 与主线的提示词一起打包，再用 Node 运行。
// 这样评测用的就是页面同一份提示词，不会出现「评测与线上两套逻辑」。
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const requireFromRoot = createRequire(path.join(root, "package.json"));
const esbuild = requireFromRoot("esbuild");

const outfile = path.join(os.tmpdir(), `ft-eval-maps-${Date.now()}.mjs`);

await esbuild.build({
  entryPoints: [path.join(root, "tests", "eval", "eval-maps-main.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile,
  logLevel: "warning",
  plugins: [
    {
      name: "alias-at",
      setup(build) {
        // 评测脚本通过 "@" 复用主线 src/，这里手动解析，带扩展名探测
        build.onResolve({ filter: /^@\// }, (args) => {
          const base = path.join(root, "src", args.path.slice(2));
          const candidates = [
            base,
            `${base}.ts`,
            `${base}.tsx`,
            path.join(base, "index.ts"),
          ];
          return { path: candidates.find((file) => fs.existsSync(file)) ?? base };
        });
      },
    },
  ],
});

process.env.EVAL_ROOT = root;
try {
  await import(pathToFileURL(outfile).href);
} finally {
  fs.rmSync(outfile, { force: true });
}
