import { apiErrorMessages, type ApiErrorCode } from '@aether/contracts';

export type ErrorDetails = Record<string, unknown>;

export interface ErrorEnvelope {
  error: {
    code: ApiErrorCode;
    message: string;
    requestId: string;
    details?: ErrorDetails;
  };
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly details: ErrorDetails | undefined;

  constructor(code: ApiErrorCode, message: string, statusCode: number, details?: ErrorDetails) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function authError(code: ApiErrorCode, statusCode: number, message?: string): AppError {
  return new AppError(code, message ?? apiErrorMessages[code], statusCode);
}

/** Tạo lỗi nghiệp vụ với thông điệp mặc định theo mã trong contracts. */
export function apiError(code: ApiErrorCode, statusCode: number, details?: ErrorDetails): AppError {
  return new AppError(code, apiErrorMessages[code], statusCode, details);
}

/** Nhận diện lỗi trùng khóa duy nhất của MySQL kể cả khi bị Drizzle bọc trong cause. */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && current instanceof Error; depth += 1) {
    if ((current as { code?: unknown }).code === 'ER_DUP_ENTRY') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function toErrorEnvelope(error: AppError, requestId: string): ErrorEnvelope {
  return {
    error: {
      code: error.code,
      message: error.message,
      requestId,
      ...(error.details ? { details: error.details } : {}),
    },
  };
}
