import { z } from 'zod';

export const API_ERROR_CODES = [
  'AUTH_REQUIRED',
  'AUTH_ACCOUNT_LOCKED',
  'AUTH_ACCOUNT_NOT_PROVISIONED',
  'AUTH_EMAIL_NOT_VERIFIED',
  'AUTH_EMAIL_DOMAIN_NOT_ALLOWED',
  'AUTH_IDENTITY_MISMATCH',
  'AUTH_STATE_INVALID',
  'AUTH_CALLBACK_FAILED',
  'AUTH_NOT_CONFIGURED',
  'AUTH_ORIGIN_INVALID',
  'RATE_LIMITED',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'INTERNAL_ERROR',
  'USER_EMAIL_EXISTS',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorCodeSchema = z.enum(API_ERROR_CODES);

export const apiErrorMessages: Record<ApiErrorCode, string> = {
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
  USER_EMAIL_EXISTS: 'Email này đã có tài khoản.',
};

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string().min(1),
    requestId: z.string().min(1),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
