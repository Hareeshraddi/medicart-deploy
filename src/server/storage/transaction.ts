import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { ensureDirectories, getDataRoot, getStorageSubdir } from "./paths";

export interface JournalEntry {
  txId: string;
  phase: "begin" | "stage" | "commit" | "rollback";
  timestamp: string;
  collection?: string;
  backupPath?: string;
  targetPath?: string;
}

export function getJournalPath(): string {
  return path.join(getStorageSubdir("transactions"), "journal.jsonl");
}

async function appendJournal(entry: JournalEntry): Promise<void> {
  ensureDirectories();
  const line = JSON.stringify(entry) + "\n";
  await fsp.appendFile(getJournalPath(), line, "utf8");
}

export async function atomicWriteFile(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await fsp.mkdir(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${uuidv4()}.tmp`
  );
  const handle = await fsp.open(tempPath, "w");
  try {
    await handle.writeFile(content, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  await fsp.rename(tempPath, filePath);
}

/**
 * Global single-writer async mutex so multi-repository transactions serialize cleanly.
 */
let txLockChain: Promise<unknown> = Promise.resolve();

export async function runInTransaction<T>(
  collections: string[],
  fn: () => Promise<T>
): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((res) => {
    release = res;
  });
  const previous = txLockChain;
  txLockChain = previous.then(() => next, () => next);
  await previous;

  const txId = uuidv4();
  const stagedBackups = new Map<string, { targetPath: string; backupPath: string; existed: boolean }>();
  const txDir = path.join(getStorageSubdir("transactions"), txId);

  try {
    ensureDirectories();
    await fsp.mkdir(txDir, { recursive: true });
    await appendJournal({ txId, phase: "begin", timestamp: new Date().toISOString() });

    for (const col of collections) {
      const targetPath = path.join(getDataRoot(), `${col}.json`);
      const backupPath = path.join(txDir, `${col}.bak`);
      const existed = fs.existsSync(targetPath);
      if (existed) {
        await fsp.copyFile(targetPath, backupPath);
      }
      stagedBackups.set(col, { targetPath, backupPath, existed });
      await appendJournal({
        txId,
        phase: "stage",
        collection: col,
        targetPath,
        backupPath,
        timestamp: new Date().toISOString(),
      });
    }

    const result = await fn();
    await appendJournal({ txId, phase: "commit", timestamp: new Date().toISOString() });

    // Clean up transaction snapshot dir after commit
    await fsp.rm(txDir, { recursive: true, force: true }).catch(() => {});
    return result;
  } catch (err) {
    // Rollback all staged collection files
    for (const { targetPath, backupPath, existed } of stagedBackups.values()) {
      try {
        if (existed && fs.existsSync(backupPath)) {
          const content = await fsp.readFile(backupPath, "utf8");
          await atomicWriteFile(targetPath, content);
        } else if (!existed && fs.existsSync(targetPath)) {
          await fsp.rm(targetPath, { force: true });
        }
      } catch {
        // Best-effort rollback logged in journal
      }
    }
    await appendJournal({
      txId,
      phase: "rollback",
      timestamp: new Date().toISOString(),
    }).catch(() => {});
    await fsp.rm(txDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  } finally {
    release();
  }
}

/**
 * Inspects transaction journal on startup and restores any uncommitted transaction backups.
 */
export async function recoverIncompleteTransactions(): Promise<{
  recoveredCount: number;
  txIds: string[];
}> {
  ensureDirectories();
  const journalPath = getJournalPath();
  if (!fs.existsSync(journalPath)) {
    return { recoveredCount: 0, txIds: [] };
  }

  const raw = await fsp.readFile(journalPath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  const transactions = new Map<
    string,
    { completed: boolean; staged: JournalEntry[] }
  >();

  for (const line of lines) {
    try {
      const entry = JSON.parse(line) as JournalEntry;
      const state = transactions.get(entry.txId) ?? { completed: false, staged: [] };
      if (entry.phase === "commit" || entry.phase === "rollback") {
        state.completed = true;
      } else if (entry.phase === "stage") {
        state.staged.push(entry);
      }
      transactions.set(entry.txId, state);
    } catch {
      // Ignore malformed trailing line from abrupt power loss
    }
  }

  const recovered: string[] = [];
  for (const [txId, state] of transactions.entries()) {
    if (!state.completed && state.staged.length > 0) {
      for (const stage of state.staged) {
        if (stage.backupPath && stage.targetPath && fs.existsSync(stage.backupPath)) {
          const content = await fsp.readFile(stage.backupPath, "utf8");
          await atomicWriteFile(stage.targetPath, content);
        }
      }
      await appendJournal({
        txId,
        phase: "rollback",
        timestamp: new Date().toISOString(),
      });
      const txDir = path.join(getStorageSubdir("transactions"), txId);
      await fsp.rm(txDir, { recursive: true, force: true }).catch(() => {});
      recovered.push(txId);
    }
  }

  return { recoveredCount: recovered.length, txIds: recovered };
}
