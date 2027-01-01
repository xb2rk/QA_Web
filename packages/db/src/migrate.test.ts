import { describe, expect, it } from 'vitest';
import { isTransientConnectionError } from './migrate.js';

function errorWithCode(code: string): Error {
  return Object.assign(new Error(`connect ${code}`), { code });
}

describe('isTransientConnectionError', () => {
  it('nhận diện lỗi kết nối trực tiếp', () => {
    expect(isTransientConnectionError(errorWithCode('ECONNREFUSED'))).toBe(true);
    expect(isTransientConnectionError(errorWithCode('ENOTFOUND'))).toBe(true);
    expect(isTransientConnectionError(errorWithCode('ETIMEDOUT'))).toBe(true);
  });

  it('nhận diện lỗi nằm trong cause lồng nhau (dạng DrizzleQueryError của CI)', () => {
    const wrapped = Object.assign(new Error('Failed query'), {
      cause: errorWithCode('ECONNREFUSED'),
    });
    expect(isTransientConnectionError(wrapped)).toBe(true);

    const nested = Object.assign(new Error('outer'), {
      cause: Object.assign(new Error('mid'), { cause: errorWithCode('ECONNRESET') }),
    });
    expect(isTransientConnectionError(nested)).toBe(true);
  });

  it('không retry lỗi auth hoặc lỗi SQL', () => {
    expect(isTransientConnectionError(errorWithCode('ER_ACCESS_DENIED_ERROR'))).toBe(false);
    expect(isTransientConnectionError(errorWithCode('ER_BAD_DB_ERROR'))).toBe(false);
    expect(
      isTransientConnectionError(
        new Error('Server requested authentication using caching_sha2_password'),
      ),
    ).toBe(false);
  });

  it('trả false với giá trị không phải error object', () => {
    expect(isTransientConnectionError(null)).toBe(false);
    expect(isTransientConnectionError(undefined)).toBe(false);
    expect(isTransientConnectionError('ECONNREFUSED')).toBe(false);
  });
});
