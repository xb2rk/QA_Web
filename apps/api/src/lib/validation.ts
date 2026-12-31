import { z } from 'zod';

const emailSchema = z.email();
const MAX_RETURN_TO_LENGTH = 512;

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidEmail(input: string): boolean {
  return emailSchema.safeParse(normalizeEmail(input)).success;
}

export function normalizeDomain(input: string): string {
  return input.trim().toLowerCase().replace(/^@/, '');
}

export function isEmailAllowed(email: string, allowedDomain: string): boolean {
  const normalizedEmail = normalizeEmail(email);
  const atIndex = normalizedEmail.lastIndexOf('@');
  if (atIndex <= 0) {
    return false;
  }

  return normalizedEmail.slice(atIndex + 1) === normalizeDomain(allowedDomain);
}

export function sanitizeReturnTo(input: string | null | undefined): string {
  const value = input?.trim() ?? '';

  if (
    value.length === 0 ||
    value.length > MAX_RETURN_TO_LENGTH ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    hasControlCharacter(value)
  ) {
    return '/';
  }

  return value;
}
