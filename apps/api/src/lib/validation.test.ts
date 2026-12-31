import { describe, expect, it } from 'vitest';
import { isEmailAllowed, isValidEmail, normalizeEmail, sanitizeReturnTo } from './validation.js';

describe('email validation', () => {
  it('trims and lowercases an email', () => {
    expect(normalizeEmail('  Nguoi.Dung@Garena.VN  ')).toBe('nguoi.dung@garena.vn');
  });

  it('accepts only emails in the allowed domain', () => {
    expect(isEmailAllowed('Nguoi.Dung@garena.vn', 'garena.vn')).toBe(true);
    expect(isEmailAllowed('nguoi.dung@gmail.com', 'garena.vn')).toBe(false);
    expect(isEmailAllowed('nguoi.dung@sub.garena.vn', 'garena.vn')).toBe(false);
  });

  it('validates email shape after normalization', () => {
    expect(isValidEmail('  Nguoi.Dung@Garena.VN ')).toBe(true);
    expect(isValidEmail('khong-phai-email')).toBe(false);
    expect(isValidEmail('a@')).toBe(false);
  });
});

describe('sanitizeReturnTo', () => {
  it('keeps a safe internal path with query', () => {
    expect(sanitizeReturnTo('/requests?status=open')).toBe('/requests?status=open');
  });

  it('falls back to root for external or protocol-relative URLs', () => {
    expect(sanitizeReturnTo('https://evil.example/')).toBe('/');
    expect(sanitizeReturnTo('//evil.example/path')).toBe('/');
    expect(sanitizeReturnTo('/\\evil.example/path')).toBe('/');
    expect(sanitizeReturnTo('javascript:alert(1)')).toBe('/');
  });

  it('falls back to root for empty, too long, or control-character input', () => {
    expect(sanitizeReturnTo(undefined)).toBe('/');
    expect(sanitizeReturnTo('')).toBe('/');
    expect(sanitizeReturnTo(`/${'a'.repeat(512)}`)).toBe('/');
    expect(sanitizeReturnTo('/ok\nnext')).toBe('/');
  });
});
