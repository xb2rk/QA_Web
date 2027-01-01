import { randomUUID } from 'node:crypto';
import { systemRoles, users, type DatabaseExecutor, type SystemRole, type User } from '@aether/db';
import { AppError } from '../../lib/errors.js';
import { isEmailAllowed, isValidEmail, normalizeEmail } from '../../lib/validation.js';
import { findUserByEmail } from './repository.js';

export interface AdminCreateArgs {
  email: string;
  displayName: string;
  role: SystemRole;
}

export interface CreateProvisionedUserInput {
  email: string;
  displayName: string;
  role: SystemRole;
  allowedDomain: string;
  now?: Date;
}

function isSystemRole(value: string): value is SystemRole {
  return (systemRoles as readonly string[]).includes(value);
}

export function parseAdminCreateArgs(argv: string[]): AdminCreateArgs {
  const values: { email?: string; name?: string; role?: string } = {};

  const args = argv[0] === '--' ? argv.slice(1) : argv;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (!argument) continue;

    const equalsIndex = argument.indexOf('=');
    const flag = equalsIndex >= 0 ? argument.slice(0, equalsIndex) : argument;
    const inlineValue = equalsIndex >= 0 ? argument.slice(equalsIndex + 1) : undefined;

    if (flag !== '--email' && flag !== '--name' && flag !== '--role') {
      throw new Error(`Tham số không hỗ trợ: ${argument}`);
    }

    const value = inlineValue ?? args[index + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`Thiếu giá trị cho ${flag}`);
    }
    if (inlineValue === undefined) {
      index += 1;
    }

    if (flag === '--email') values.email = value;
    if (flag === '--name') values.name = value;
    if (flag === '--role') values.role = value;
  }

  if (!values.email?.trim()) {
    throw new Error('Thiếu --email.');
  }
  if (!values.name?.trim()) {
    throw new Error('Thiếu --name (tên hiển thị).');
  }

  const role = (values.role ?? 'admin').trim();
  if (!isSystemRole(role)) {
    throw new Error(`Vai trò (role) không hợp lệ: ${role}`);
  }

  return {
    email: normalizeEmail(values.email),
    displayName: values.name.trim(),
    role,
  };
}

export async function createProvisionedUser(
  db: DatabaseExecutor,
  input: CreateProvisionedUserInput,
): Promise<User> {
  const email = normalizeEmail(input.email);
  const displayName = input.displayName.trim();

  if (!isValidEmail(email) || !isEmailAllowed(email, input.allowedDomain)) {
    throw new AppError('VALIDATION_ERROR', 'Email không hợp lệ hoặc ngoài domain cho phép.', 400);
  }
  if (!displayName || displayName.length > 120) {
    throw new AppError('VALIDATION_ERROR', 'Tên hiển thị phải từ 1 đến 120 ký tự.', 400);
  }
  if (!isSystemRole(input.role)) {
    throw new AppError('VALIDATION_ERROR', 'Vai trò hệ thống không hợp lệ.', 400);
  }

  const existing = await findUserByEmail(db, email);
  if (existing) {
    throw new AppError('USER_EMAIL_EXISTS', 'Email này đã có tài khoản.', 409);
  }

  const now = input.now ?? new Date();
  const user: User = {
    id: randomUUID(),
    email,
    displayName,
    systemRole: input.role,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
  };

  await db.insert(users).values(user);
  return user;
}
