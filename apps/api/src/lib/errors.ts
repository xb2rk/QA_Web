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
