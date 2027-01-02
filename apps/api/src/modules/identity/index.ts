export { registerIdentityRoutes } from './routes.js';
export { setSessionCookie, SESSION_COOKIE } from './cookies.js';
export { IdentityService } from './service.js';
export type { AuthUser, IdentityServiceOptions } from './service.js';
// Module admin dùng các truy vấn này qua index công khai (duyệt yêu cầu truy cập, quản trị tài khoản).
export {
  findAccessRequestById,
  findUserByEmail,
  findUserById,
  listAccessRequests,
  lockAccessRequest,
  revokeAllSessionsForUser,
  updateAccessRequest,
  updateUserFields,
} from './queries.js';
export { createProvisionedUser, parseAdminCreateArgs } from './provisioning.js';
export type { AdminCreateArgs, CreateProvisionedUserInput } from './provisioning.js';
export { GoogleIdentityProvider } from './provider.js';
export type {
  AuthorizationUrlInput,
  ExchangeCodeInput,
  IdentityClaims,
  IdentityProvider,
} from './provider.js';
