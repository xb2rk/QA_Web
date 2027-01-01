import { z } from 'zod';

export const systemRoleSchema = z.enum(['admin', 'qa', 'member']);
export type SystemRole = z.infer<typeof systemRoleSchema>;

export const userStatusSchema = z.enum(['active', 'locked']);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const projectRoleSchema = z.enum(['manager', 'member', 'viewer']);
export type ProjectRole = z.infer<typeof projectRoleSchema>;

export const projectStatusSchema = z.enum(['active', 'archived']);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const projectQaPositionSchema = z.enum(['primary', 'secondary']);
export type ProjectQaPosition = z.infer<typeof projectQaPositionSchema>;

export const grantCapabilitySchema = z.enum(['schedule:read']);
export type GrantCapability = z.infer<typeof grantCapabilitySchema>;

export const capabilitySchema = z.enum([
  'project:read',
  'project:create',
  'project:update',
  'project:link:manage',
  'project:member:manage',
  'project:archive',
  'request:read',
  'request:create',
  'request:update',
  'request:cancel',
  'request:accept',
  'schedule:read',
  'schedule:manage',
  'server_queue:read',
  'server_queue:manage',
  'member:read',
  'user:manage',
  'audit:read',
  'settings:manage',
]);
export type Capability = z.infer<typeof capabilitySchema>;

export const userSchema = z.object({
  id: z.string().min(1),
  email: z.email(),
  displayName: z.string().min(1),
  systemRole: systemRoleSchema,
  status: userStatusSchema,
});
export type UserDto = z.infer<typeof userSchema>;

export const projectAccessSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  status: projectStatusSchema,
  title: z.string().nullable(),
  role: projectRoleSchema,
  grants: z.array(grantCapabilitySchema),
  isPic: z.boolean(),
  qaPosition: projectQaPositionSchema.nullable(),
  permissions: z.array(capabilitySchema),
});
export type ProjectAccess = z.infer<typeof projectAccessSchema>;

export const meResponseSchema = z.object({
  user: userSchema,
  permissions: z.array(capabilitySchema),
  projects: z.array(projectAccessSchema),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const authConfigResponseSchema = z.object({
  googleLoginEnabled: z.boolean(),
  devLoginEnabled: z.boolean(),
});
export type AuthConfigResponse = z.infer<typeof authConfigResponseSchema>;

export const googleStartQuerySchema = z.object({
  returnTo: z.string().optional(),
});

export const googleCallbackQuerySchema = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
});

export const devLoginRequestSchema = z
  .object({
    email: z.string().trim().min(1),
  })
  .strict();
export type DevLoginRequest = z.infer<typeof devLoginRequestSchema>;

export const devLoginResponseSchema = z.object({
  user: userSchema,
});
export type DevLoginResponse = z.infer<typeof devLoginResponseSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'unavailable']),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
