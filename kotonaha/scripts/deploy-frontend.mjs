import { spawnSync } from "node:child_process";

// 使用启动此命令的 pnpm，兼容 Corepack、独立可执行文件和 JS 入口。
const cli = process.env.npm_execpath;
if (!cli) throw new Error("请在应用目录运行 pnpm run deploy:frontend");
function run(...args) {
  const js = /\.[cm]?js$/i.test(cli);
  const result = spawnSync(
    js ? process.execPath : cli,
    js ? [cli, ...args] : args,
    {
      stdio: "inherit",
      env: { ...process.env, KOTONAHA_DEPLOY: "1" },
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("install", "--frozen-lockfile");
run("prisma:generate");
run("build");
