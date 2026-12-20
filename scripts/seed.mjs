import { spawnSync } from "child_process";

const res = spawnSync(
  process.execPath,
  ["--import", "tsx", "-e", "import('./src/server/services/bootstrap.ts').then(m => m.runBootstrap(true)).then(() => console.log('[seed] MEDICART local JSON repositories initialized (existing records preserved).'))"],
  { stdio: "inherit" }
);
process.exit(res.status ?? 0);
