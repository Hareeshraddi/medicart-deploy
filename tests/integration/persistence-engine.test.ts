import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import type { BaseEntity } from "@/types/domain";
import { FileRepository } from "@/server/storage/file-repository";
import { runInTransaction } from "@/server/storage/transaction";
import { createBackup, restoreBackup } from "@/server/storage/backup";

interface TestItem extends BaseEntity {
  code: string;
  qty: number;
}

describe("Local JSON Persistence Engine", () => {
  let tmpRoot = "";

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "medicart-test-"));
    process.env.MEDICART_DATA_DIR = path.join(tmpRoot, "data");
    process.env.MEDICART_STORAGE_DIR = path.join(tmpRoot, "storage");
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    delete process.env.MEDICART_DATA_DIR;
    delete process.env.MEDICART_STORAGE_DIR;
  });

  it("supports CRUD, unique constraints, versioning, and archive", async () => {
    const repo = new FileRepository<TestItem>({
      collection: "test_items",
      uniqueFields: ["code"],
    });

    const created = await repo.create({ code: "MED-01", qty: 10 });
    expect(created._version).toBe(1);

    await expect(repo.create({ code: "med-01", qty: 5 })).rejects.toThrow(/Duplicate/);

    const updated = await repo.update(created.id, { qty: 25 }, 1);
    expect(updated._version).toBe(2);
    expect(updated.qty).toBe(25);

    await expect(repo.update(created.id, { qty: 99 }, 1)).rejects.toThrow(/Version mismatch/);

    await repo.archive(created.id);
    expect(await repo.findById(created.id)).toBeNull();
    expect((await repo.findById(created.id, true))?.qty).toBe(25);
  });

  it("prevents concurrent write corruption using serialized queues", async () => {
    const repo = new FileRepository<TestItem>({ collection: "concurrent_items" });
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => repo.create({ code: `C-${i}`, qty: i }))
    );
    const all = await repo.findAll();
    expect(all.length).toBe(20);
    const integrity = await repo.validateIntegrity();
    expect(integrity.valid).toBe(true);
  });

  it("rolls back multi-collection transaction on failure", async () => {
    const repo = new FileRepository<TestItem>({ collection: "tx_items" });
    const rec = await repo.create({ code: "TX-1", qty: 100 });

    await expect(
      runInTransaction(["tx_items"], async () => {
        await repo.update(rec.id, { qty: 0 });
        throw new Error("Simulated mid-transaction crash");
      })
    ).rejects.toThrow(/Simulated/);

    repo.invalidateCache();
    const after = await repo.findById(rec.id);
    expect(after?.qty).toBe(100);
  });

  it("creates and restores SHA-256 verified backup snapshots", async () => {
    const repo = new FileRepository<TestItem>({ collection: "backup_items" });
    const rec = await repo.create({ code: "BK-1", qty: 42 });

    const manifest = await createBackup("vitest", "Unit snapshot");
    expect(manifest.fileCount).toBe(1);

    await repo.update(rec.id, { qty: 999 });
    expect((await repo.findById(rec.id))?.qty).toBe(999);

    const restored = await restoreBackup(manifest.backupId);
    expect(restored.verifiedChecksums).toBe(true);
    repo.invalidateCache();
    expect((await repo.findById(rec.id))?.qty).toBe(42);
  });
});
