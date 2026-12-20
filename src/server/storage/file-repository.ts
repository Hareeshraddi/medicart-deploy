import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import type { z } from "zod";
import type { BaseEntity } from "@/types/domain";
import { ensureDirectories, getDataRoot } from "./paths";
import { atomicWriteFile } from "./transaction";

export interface QueryOptions<T extends BaseEntity> {
  filter?: (item: T) => boolean;
  search?: string;
  searchFields?: Array<keyof T>;
  sortBy?: keyof T;
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FileRepositoryOptions<T extends BaseEntity> {
  collection: string;
  schema?: z.ZodType<T>;
  uniqueFields?: Array<keyof T>;
  validateRelations?: (record: T) => Promise<void> | void;
}

interface CollectionEnvelope<T extends BaseEntity> {
  collection: string;
  schemaVersion: number;
  updatedAt: string;
  records: T[];
}

export class RepositoryError extends Error {
  constructor(
    public code:
      | "NOT_FOUND"
      | "UNIQUE_VIOLATION"
      | "VERSION_CONFLICT"
      | "VALIDATION_ERROR"
      | "RELATION_ERROR"
      | "CORRUPT_FILE",
    message: string
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}

export class FileRepository<T extends BaseEntity> {
  public readonly collection: string;
  private readonly schema?: z.ZodType<T>;
  private readonly uniqueFields: Array<keyof T>;
  private readonly validateRelations?: (record: T) => Promise<void> | void;

  private cache: T[] | null = null;
  private cacheMtimeMs = 0;
  private cacheFilePath = "";
  private idIndex = new Map<string, number>();
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(options: FileRepositoryOptions<T>) {
    this.collection = options.collection;
    this.schema = options.schema;
    this.uniqueFields = options.uniqueFields ?? [];
    this.validateRelations = options.validateRelations;
  }

  public getFilePath(): string {
    return path.join(getDataRoot(), `${this.collection}.json`);
  }

  private enqueue<R>(task: () => Promise<R>): Promise<R> {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.catch(() => {});
    return run;
  }

  private rebuildIndex(records: T[]): void {
    this.idIndex.clear();
    records.forEach((rec, idx) => {
      this.idIndex.set(rec.id, idx);
    });
  }

  private async readAllInternal(): Promise<T[]> {
    ensureDirectories();
    const filePath = this.getFilePath();
    if (!fs.existsSync(filePath)) {
      this.cache = [];
      this.cacheMtimeMs = 0;
      this.cacheFilePath = filePath;
      this.idIndex.clear();
      return [];
    }

    const stat = await fsp.stat(filePath);
    if (
      this.cache &&
      this.cacheFilePath === filePath &&
      this.cacheMtimeMs === stat.mtimeMs
    ) {
      return this.cache;
    }

    const raw = await fsp.readFile(filePath, "utf8");
    let parsed: CollectionEnvelope<T> | T[];
    try {
      parsed = JSON.parse(raw) as CollectionEnvelope<T> | T[];
    } catch (err) {
      throw new RepositoryError(
        "CORRUPT_FILE",
        `Corrupt JSON in collection "${this.collection}": ${(err as Error).message}`
      );
    }

    const records = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.records)
        ? parsed.records
        : [];

    this.cache = records;
    this.cacheMtimeMs = stat.mtimeMs;
    this.cacheFilePath = filePath;
    this.rebuildIndex(records);
    return records;
  }

  private async writeAllInternal(records: T[]): Promise<void> {
    ensureDirectories();
    const filePath = this.getFilePath();
    const envelope: CollectionEnvelope<T> = {
      collection: this.collection,
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      records,
    };
    await atomicWriteFile(filePath, JSON.stringify(envelope, null, 2));
    const stat = await fsp.stat(filePath);
    this.cache = records;
    this.cacheMtimeMs = stat.mtimeMs;
    this.cacheFilePath = filePath;
    this.rebuildIndex(records);
  }

  public invalidateCache(): void {
    this.cache = null;
    this.cacheMtimeMs = 0;
    this.idIndex.clear();
  }

  private checkUniqueConstraints(records: T[], candidate: T, ignoreId?: string): void {
    for (const field of this.uniqueFields) {
      const value = candidate[field];
      if (value === undefined || value === null || value === "") continue;
      const normalized =
        typeof value === "string" ? value.trim().toLowerCase() : value;
      const duplicate = records.find((existing) => {
        if (existing.id === ignoreId || existing.archivedAt) return false;
        const exVal = existing[field];
        const exNorm =
          typeof exVal === "string" ? exVal.trim().toLowerCase() : exVal;
        return exNorm === normalized;
      });
      if (duplicate) {
        throw new RepositoryError(
          "UNIQUE_VIOLATION",
          `Duplicate value for unique field "${String(field)}" in ${this.collection}`
        );
      }
    }
  }

  private validateSchema(record: T): T {
    if (!this.schema) return record;
    const result = this.schema.safeParse(record);
    if (!result.success) {
      throw new RepositoryError(
        "VALIDATION_ERROR",
        `Schema validation failed in ${this.collection}: ${result.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}`
      );
    }
    return result.data;
  }

  public async findAll(options?: QueryOptions<T>): Promise<T[]> {
    const records = await this.readAllInternal();
    let list = options?.includeArchived
      ? [...records]
      : records.filter((r) => !r.archivedAt);

    if (options?.filter) {
      list = list.filter(options.filter);
    }

    if (options?.search && options.search.trim().length > 0) {
      const needle = options.search.trim().toLowerCase();
      const fields = options.searchFields;
      list = list.filter((item) => {
        if (fields && fields.length > 0) {
          return fields.some((f) => {
            const val = item[f];
            return val !== undefined && val !== null && String(val).toLowerCase().includes(needle);
          });
        }
        return JSON.stringify(item).toLowerCase().includes(needle);
      });
    }

    if (options?.sortBy) {
      const key = options.sortBy;
      const dir = options.sortOrder === "desc" ? -1 : 1;
      list.sort((a, b) => {
        const av = a[key];
        const bv = b[key];
        if (av === bv) return 0;
        if (av === undefined || av === null) return 1;
        if (bv === undefined || bv === null) return -1;
        if (typeof av === "number" && typeof bv === "number") {
          return (av - bv) * dir;
        }
        return String(av).localeCompare(String(bv)) * dir;
      });
    }

    return list;
  }

  public async paginate(options?: QueryOptions<T>): Promise<PaginatedResult<T>> {
    const all = await this.findAll(options);
    const pageSize = Math.min(Math.max(options?.pageSize ?? 20, 1), 200);
    const total = all.length;
    const totalPages = Math.max(Math.ceil(total / pageSize), 1);
    const page = Math.min(Math.max(options?.page ?? 1, 1), totalPages);
    const start = (page - 1) * pageSize;
    return {
      items: all.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  public async findById(id: string, includeArchived = false): Promise<T | null> {
    const records = await this.readAllInternal();
    const idx = this.idIndex.get(id);
    if (idx === undefined) return null;
    const found = records[idx];
    if (!found) return null;
    if (!includeArchived && found.archivedAt) return null;
    return structuredClone(found);
  }

  public async findOne(predicate: (item: T) => boolean, includeArchived = false): Promise<T | null> {
    const records = await this.readAllInternal();
    const found = records.find((r) => (includeArchived || !r.archivedAt) && predicate(r));
    return found ? structuredClone(found) : null;
  }

  public async count(predicate?: (item: T) => boolean): Promise<number> {
    const records = await this.readAllInternal();
    const active = records.filter((r) => !r.archivedAt);
    return predicate ? active.filter(predicate).length : active.length;
  }

  public async create(
    input: Omit<T, "id" | "createdAt" | "updatedAt" | "_version"> & {
      id?: string;
      createdAt?: string;
      updatedAt?: string;
    }
  ): Promise<T> {
    return this.enqueue(async () => {
      const records = [...(await this.readAllInternal())];
      const now = new Date().toISOString();
      const candidate = {
        ...input,
        id: input.id ?? uuidv4(),
        createdAt: input.createdAt ?? now,
        updatedAt: input.updatedAt ?? now,
        archivedAt: (input as Partial<BaseEntity>).archivedAt ?? null,
        _version: 1,
      } as T;

      if (this.idIndex.has(candidate.id)) {
        throw new RepositoryError(
          "UNIQUE_VIOLATION",
          `Record with id "${candidate.id}" already exists in ${this.collection}`
        );
      }

      const validated = this.validateSchema(candidate);
      this.checkUniqueConstraints(records, validated);
      if (this.validateRelations) {
        await this.validateRelations(validated);
      }

      records.push(validated);
      await this.writeAllInternal(records);
      return structuredClone(validated);
    });
  }

  public async update(
    id: string,
    patch: Partial<Omit<T, "id" | "createdAt">> | ((current: T) => T),
    expectedVersion?: number
  ): Promise<T> {
    return this.enqueue(async () => {
      const records = [...(await this.readAllInternal())];
      const idx = this.idIndex.get(id);
      if (idx === undefined || !records[idx]) {
        throw new RepositoryError(
          "NOT_FOUND",
          `Record "${id}" not found in ${this.collection}`
        );
      }
      const current = records[idx];
      if (expectedVersion !== undefined && current._version !== expectedVersion) {
        throw new RepositoryError(
          "VERSION_CONFLICT",
          `Version mismatch for "${id}" in ${this.collection}`
        );
      }

      const nextBase =
        typeof patch === "function"
          ? patch(structuredClone(current))
          : { ...current, ...patch };

      const candidate = {
        ...nextBase,
        id: current.id,
        createdAt: current.createdAt,
        updatedAt: new Date().toISOString(),
        _version: current._version + 1,
      } as T;

      const validated = this.validateSchema(candidate);
      this.checkUniqueConstraints(records, validated, id);
      if (this.validateRelations) {
        await this.validateRelations(validated);
      }

      records[idx] = validated;
      await this.writeAllInternal(records);
      return structuredClone(validated);
    });
  }

  public async archive(id: string): Promise<T> {
    return this.update(id, { archivedAt: new Date().toISOString() } as Partial<T>);
  }

  public async delete(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const records = [...(await this.readAllInternal())];
      const idx = this.idIndex.get(id);
      if (idx === undefined) return false;
      records.splice(idx, 1);
      await this.writeAllInternal(records);
      return true;
    });
  }

  public async replaceAll(newRecords: T[]): Promise<void> {
    return this.enqueue(async () => {
      const validated = newRecords.map((r) => this.validateSchema(r));
      await this.writeAllInternal(validated);
    });
  }

  public async validateIntegrity(): Promise<{
    collection: string;
    valid: boolean;
    recordCount: number;
    errors: string[];
  }> {
    const errors: string[] = [];
    try {
      const records = await this.readAllInternal();
      const seenIds = new Set<string>();
      for (const rec of records) {
        if (!rec.id) {
          errors.push("Record missing id");
          continue;
        }
        if (seenIds.has(rec.id)) {
          errors.push(`Duplicate id: ${rec.id}`);
        }
        seenIds.add(rec.id);
        if (this.schema) {
          const parsed = this.schema.safeParse(rec);
          if (!parsed.success) {
            errors.push(`Invalid record ${rec.id}: ${parsed.error.issues[0]?.message ?? "schema error"}`);
          }
        }
      }
      return {
        collection: this.collection,
        valid: errors.length === 0,
        recordCount: records.length,
        errors,
      };
    } catch (err) {
      return {
        collection: this.collection,
        valid: false,
        recordCount: 0,
        errors: [(err as Error).message],
      };
    }
  }
}
