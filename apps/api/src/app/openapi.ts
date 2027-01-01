import type { ApiEnv } from '@aether/config';
import fastifySwagger from '@fastify/swagger';
import type { FastifyInstance } from 'fastify';
import { createJsonSchemaTransform } from 'fastify-type-provider-zod';

export async function registerOpenApi(app: FastifyInstance, env: ApiEnv): Promise<void> {
  const openApiEnabled = env.APP_ENV !== 'production' && env.OPENAPI_ENABLED;
  if (!openApiEnabled) return;

  const transform = createJsonSchemaTransform({ skipList: ['/health/ready'] });
  await app.register(fastifySwagger, {
    openapi: {
      info: {
        title: 'Aether API',
        version: '0.1.0',
        description: 'API nội bộ Aether theo hợp đồng Zod dùng chung FE/BE.',
      },
      servers: [{ url: '/api/v1' }],
      tags: [
        { name: 'auth', description: 'Đăng nhập, đăng xuất và phiên' },
        { name: 'identity', description: 'Người dùng hiện tại và quyền hiệu lực' },
        { name: 'projects', description: 'Dự án, link, thành viên và quyền theo dự án' },
        { name: 'users', description: 'Quản trị tài khoản và danh bạ thành viên' },
        { name: 'audit', description: 'Nhật ký kiểm toán' },
        { name: 'debug', description: 'Công cụ phát triển ngoài production' },
      ],
    },
    transform: (data) => {
      const result = transform(data);
      if (result.url.startsWith('/api/v1/')) {
        return { ...result, url: result.url.slice('/api/v1'.length) };
      }
      return result;
    },
  });

  app.get('/api/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());
}
