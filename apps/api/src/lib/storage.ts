import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Lưu trữ đối tượng bằng chứng qua khóa nội bộ (không bao giờ lộ ra response).
 * MVP chỉ có driver local; production dùng object storage qua cùng interface (D5-07).
 */
export interface FileStorage {
  save(storageKey: string, data: AsyncIterable<Uint8Array>): Promise<void>;
  createReadStream(storageKey: string): Readable;
  delete(storageKey: string): Promise<void>;
}

export class LocalFileStorage implements FileStorage {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = resolve(baseDir);
  }

  private resolveKey(storageKey: string): string {
    const target = resolve(this.baseDir, storageKey);
    if (target !== this.baseDir && !target.startsWith(this.baseDir + sep)) {
      throw new Error('Khóa lưu trữ không hợp lệ.');
    }
    return target;
  }

  async save(storageKey: string, data: AsyncIterable<Uint8Array>): Promise<void> {
    const target = this.resolveKey(storageKey);
    await mkdir(dirname(target), { recursive: true });
    await pipeline(Readable.from(data), createWriteStream(target));
  }

  createReadStream(storageKey: string): Readable {
    return createReadStream(this.resolveKey(storageKey));
  }

  async delete(storageKey: string): Promise<void> {
    try {
      await unlink(this.resolveKey(storageKey));
    } catch {
      // Best effort: file không tồn tại hoặc lỗi xóa không được che lỗi gốc.
    }
  }
}
