'use client';

import { FormEvent, useState } from 'react';
import { ArrowRight, BookOpen, Loader2, LockKeyhole, Mail, Sparkles, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AuthUser } from '@/lib/auth/types';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  serviceError?: string;
}

export function AuthScreen({ onAuthenticated, serviceError }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(serviceError || '');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '请求失败，请稍后重试');
      onAuthenticated(data.user as AuthUser);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '请求失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError('');
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(320px,0.9fr)_minmax(420px,1.1fr)]">
      <section className="flex min-h-[34vh] flex-col justify-between bg-[#40394d] px-6 py-7 text-white sm:px-10 lg:min-h-screen lg:px-14 lg:py-12">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e8a6a2] text-[#40394d]">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="text-xl font-semibold">以渔</span>
        </div>

        <div className="max-w-xl py-10 lg:py-0">
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">
            视频与绘本素材工作台
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-7 text-[#ddd7e4] sm:text-base">
            你的主题配置、生成文案、提示词和配图记录将在账号中统一保存。
          </p>
        </div>

        <div className="hidden items-center gap-2 text-sm text-[#bcb4c7] lg:flex">
          <BookOpen className="h-4 w-4" />
          英语启蒙内容工作流
        </div>
      </section>

      <section className="flex items-center justify-center bg-[#fffdfd] px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-8">
            <h2 className="text-2xl font-semibold text-[#40394d]">
              {mode === 'login' ? '登录工作台' : '创建账号'}
            </h2>
            <p className="mt-2 text-sm text-[#756d82]">
              {mode === 'login' ? '继续管理你的生成任务' : '开始保存你的创作记录'}
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 border-b border-[#eadff1]">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                mode === 'login'
                  ? 'border-[#8166bf] text-[#6447a7]'
                  : 'border-transparent text-[#756d82] hover:text-[#40394d]'
              }`}
            >
              登录
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                mode === 'register'
                  ? 'border-[#8166bf] text-[#6447a7]'
                  : 'border-transparent text-[#756d82] hover:text-[#40394d]'
              }`}
            >
              注册
            </button>
          </div>

          <form onSubmit={submit} className="space-y-5">
            {mode === 'register' && (
              <div className="space-y-2">
                <Label htmlFor="auth-name">昵称</Label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9a91a6]" />
                  <Input
                    id="auth-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    maxLength={40}
                    className="h-11 pl-10"
                    placeholder="怎么称呼你"
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="auth-email">邮箱</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9a91a6]" />
                <Input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="h-11 pl-10"
                  placeholder="name@example.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="auth-password">密码</Label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9a91a6]" />
                <Input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'register' ? 8 : undefined}
                  maxLength={128}
                  className="h-11 pl-10"
                  placeholder={mode === 'register' ? '至少 8 位' : '输入密码'}
                  required
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-md border border-[#efc3c0] bg-[#fff4f3] px-3 py-2.5 text-sm text-[#a34242]">
                {error}
              </p>
            )}

            <Button type="submit" disabled={submitting} className="h-11 w-full bg-[#8166bf] hover:bg-[#7055ad]">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {mode === 'login' ? '登录' : '创建账号'}
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
