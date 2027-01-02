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
  'FORBIDDEN',
  'PROJECT_CODE_EXISTS',
  'PROJECT_ARCHIVED',
  'PROJECT_NOT_ARCHIVED',
  'PROJECT_REVISION_CONFLICT',
  'LAST_MANAGER_REQUIRED',
  'LAST_ADMIN_REQUIRED',
  'MEMBER_ALREADY_EXISTS',
  'USER_NOT_ACTIVE',
  'PROJECT_ASSIGNEE_NOT_ELIGIBLE',
  'MEMBER_USER_NOT_FOUND',
  'ACCESS_REQUEST_PENDING',
  'ACCESS_REQUEST_REJECTED',
  'ACCESS_REQUEST_NOT_PENDING',
  'REQUEST_REVISION_CONFLICT',
  'REQUEST_STATE_CONFLICT',
  'REQUEST_COMPLETION_INCOMPLETE',
  'REQUEST_CANCEL_BLOCKED',
  'REQUEST_NOT_ACCEPTED',
  'QA_SESSION_OVERLAP',
  'QA_SESSION_REVISION_CONFLICT',
  'QA_SESSION_STATE_CONFLICT',
  'QA_ASSIGNEE_INVALID',
  'QA_SESSION_INVALID_TIME',
  'IDEMPOTENCY_KEY_REUSED',
  'SERVER_RUN_NOT_FOUND',
  'SERVER_RUN_REVISION_CONFLICT',
  'SERVER_RUN_STATE_CONFLICT',
  'SERVER_RUN_NOT_DUE',
  'SERVER_RUN_NOT_HEAD',
  'SERVER_LANE_BUSY',
  'SERVER_QUEUE_VERSION_CHANGED',
  'QUEUE_ORDER_INVALID',
  'EVIDENCE_TYPE_NOT_ALLOWED',
  'EVIDENCE_TOO_LARGE',
  'EVIDENCE_LIMIT_REACHED',
  'EVIDENCE_UPLOAD_FAILED',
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
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  PROJECT_CODE_EXISTS: 'Mã dự án đã tồn tại.',
  PROJECT_ARCHIVED: 'Dự án đã được lưu trữ nên không thể thay đổi.',
  PROJECT_NOT_ARCHIVED: 'Dự án chưa được lưu trữ.',
  PROJECT_REVISION_CONFLICT:
    'Dự án đã được cập nhật bởi người khác. Vui lòng tải lại thông tin mới nhất.',
  LAST_MANAGER_REQUIRED: 'Không thể gỡ bỏ quản lý cuối cùng của dự án.',
  LAST_ADMIN_REQUIRED: 'Không thể thay đổi tài khoản Admin cuối cùng đang hoạt động.',
  MEMBER_ALREADY_EXISTS: 'Tài khoản đã là thành viên của dự án này.',
  USER_NOT_ACTIVE: 'Tài khoản này đang bị khóa nên chưa thể thêm vào dự án.',
  PROJECT_ASSIGNEE_NOT_ELIGIBLE:
    'Chỉ Quản lý dự án hoặc Thành viên đang hoạt động mới nhận được phân công PIC/QA.',
  MEMBER_USER_NOT_FOUND:
    'Chưa có tài khoản nào với email này. Hãy nhờ Quản trị viên cấp tài khoản trước.',
  ACCESS_REQUEST_PENDING:
    'Đã gửi yêu cầu cấp tài khoản. Vui lòng chờ Quản trị viên duyệt rồi đăng nhập lại.',
  ACCESS_REQUEST_REJECTED:
    'Yêu cầu cấp tài khoản trước đây đã bị từ chối. Liên hệ Quản trị viên nếu cần hỗ trợ.',
  ACCESS_REQUEST_NOT_PENDING: 'Yêu cầu này đã được xử lý trước đó.',
  REQUEST_REVISION_CONFLICT:
    'Yêu cầu đã được cập nhật bởi người khác. Vui lòng tải lại thông tin mới nhất.',
  REQUEST_STATE_CONFLICT: 'Thao tác không hợp lệ với trạng thái hiện tại của yêu cầu.',
  REQUEST_COMPLETION_INCOMPLETE:
    'Chưa thể hoàn tất: cần có phiên đã hoàn tất và không còn phiên đang xếp lịch.',
  REQUEST_CANCEL_BLOCKED: 'Không thể hủy yêu cầu trong trạng thái hiện tại.',
  REQUEST_NOT_ACCEPTED: 'Yêu cầu chưa được tiếp nhận nên chưa xếp được phiên QA.',
  QA_SESSION_OVERLAP: 'Người phụ trách đã có phiên trùng giờ với khoảng thời gian này.',
  QA_SESSION_REVISION_CONFLICT:
    'Phiên QA đã được cập nhật bởi người khác. Vui lòng tải lại thông tin mới nhất.',
  QA_SESSION_STATE_CONFLICT: 'Thao tác không hợp lệ với trạng thái hiện tại của phiên QA.',
  QA_ASSIGNEE_INVALID:
    'Người phụ trách phải là tài khoản đang hoạt động có vai trò QA hoặc Quản trị viên.',
  QA_SESSION_INVALID_TIME:
    'Thời gian phiên không hợp lệ: phải ở tương lai, 15 phút–8 giờ theo bước 15 phút và không vượt nửa đêm.',
  IDEMPOTENCY_KEY_REUSED: 'Khóa chống gửi trùng đã được dùng với dữ liệu khác.',
  SERVER_RUN_NOT_FOUND: 'Không tìm thấy lượt Server yêu cầu.',
  SERVER_RUN_REVISION_CONFLICT:
    'Lượt Server đã được cập nhật bởi người khác. Vui lòng tải lại thông tin mới nhất.',
  SERVER_RUN_STATE_CONFLICT: 'Thao tác không hợp lệ với trạng thái hiện tại của lượt Server.',
  SERVER_RUN_NOT_DUE: 'Chưa đến giờ bắt đầu dự kiến của lượt này.',
  SERVER_RUN_NOT_HEAD: 'Còn lượt khác trong cùng làn phải được xử lý trước lượt này.',
  SERVER_LANE_BUSY: 'Làn này đang có lượt Server khác đang chạy.',
  SERVER_QUEUE_VERSION_CHANGED:
    'Hàng đợi đã thay đổi bởi người khác. Vui lòng tải lại hàng đợi mới nhất.',
  QUEUE_ORDER_INVALID: 'Thứ tự hàng đợi không hợp lệ: cần đúng toàn bộ các lượt đang chờ.',
  EVIDENCE_TYPE_NOT_ALLOWED: 'Loại tệp không được phép hoặc nội dung tệp không khớp định dạng.',
  EVIDENCE_TOO_LARGE: 'Tệp vượt quá dung lượng tối đa cho phép.',
  EVIDENCE_LIMIT_REACHED: 'Lượt này đã đủ số tệp bằng chứng tối đa.',
  EVIDENCE_UPLOAD_FAILED: 'Không lưu được tệp bằng chứng. Vui lòng thử lại sau.',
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
