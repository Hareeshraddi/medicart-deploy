import { spawnSync } from "child_process";

const note = process.argv.slice(2).join(" ") || "CLI backup.bat snapshot";
const code = `import('./src/server/storage/backup.ts').then(m => m.createBackup('cli', ${JSON.stringify(note)})).then(r => console.log('[backup] Created ' + r.backupId + ' (' + r.fileCount + ' files, ' + r.totalBytes + ' bytes)'))`;
const res = spawnSync(process.execPath, ["--import", "tsx", "-e", code], {
  stdio: "inherit",
});
process.exit(res.status ?? 0);
