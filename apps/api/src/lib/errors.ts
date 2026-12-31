export type ErrorDetails = Record<string, unknown>;

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: ErrorDetails;
  };
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: ErrorDetails | undefined;

  constructor(code: string, message: string, statusCode: number, details?: ErrorDetails) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export const authErrorMessages: Record<string, string> = {
  AUTH_REQUIRED: 'Bạn cần đăng nhập để tiếp tục.',
  AUTH_ACCOUNT_LOCKED: 'Tài khoản đã bị khóa. Vui lòng liên hệ Admin.',
  AUTH_ACCOUNT_NOT_PROVISIONED: 'Email này chưa được Admin cấp tài khoản.',
  AUTH_EMAIL_NOT_VERIFIED: 'Google chưa xác minh email của tài khoản.',
  AUTH_EMAIL_DOMAIN_NOT_ALLOWED: 'Email không thuộc tên miền công ty được phép.',
  AUTH_IDENTITY_MISMATCH: 'Tài khoản đã liên kết với một Google identity khác.',
  AUTH_STATE_INVALID: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.',
  AUTH_CALLBACK_FAILED: 'Không thể hoàn tất đăng nhập Google. Vui lòng thử lại.',
  AUTH_NOT_CONFIGURED: 'Đăng nhập Google chưa được cấu hình.',
  AUTH_ORIGIN_INVALID: 'Yêu cầu không đến từ ứng dụng hợp lệ.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  VALIDATION_ERROR: 'Dữ liệu gửi lên không hợp lệ.',
  NOT_FOUND: 'Không tìm thấy tài nguyên yêu cầu.',
  INTERNAL_ERROR: 'Có lỗi hệ thống. Vui lòng thử lại sau.',
};

export function authError(code: string, statusCode: number, message?: string): AppError {
  return new AppError(code, message ?? authErrorMessages[code] ?? 'Có lỗi xác thực.', statusCode);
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
