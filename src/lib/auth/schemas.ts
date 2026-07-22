import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('请输入有效的邮箱地址')
  .max(320, '邮箱地址过长');

export const passwordSchema = z
  .string()
  .min(8, '密码至少需要 8 位')
  .max(128, '密码不能超过 128 位');

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, '昵称至少需要 2 个字')
    .max(40, '昵称不能超过 40 个字')
    .transform((value) => value.normalize('NFKC').replace(/\s+/g, ' ')),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, '请输入密码').max(128, '密码不能超过 128 位'),
});
