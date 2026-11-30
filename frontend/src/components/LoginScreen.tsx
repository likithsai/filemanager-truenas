import { useState } from 'react';
import Icons from './Icons';
import type { Theme } from '../hooks/useTheme';

interface LoginScreenProps {
  theme: Theme;
  onToggleTheme: () => void;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onRegister: (username: string, password: string) => Promise<boolean>;
  onClearError: () => void;
  isSubmitting: boolean;
  error: string;
}

const fieldClassName =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100';

export default function LoginScreen({
  theme,
  onToggleTheme,
  onLogin,
  onRegister,
  onClearError,
  isSubmitting,
  error
}: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState('');

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError('');
    if (mode === 'register' && password !== confirmPassword) {
      setValidationError('Passwords do not match');
      return;
    }

    const succeeded =
      mode === 'register'
        ? await onRegister(username, password)
        : await onLogin(username, password);
    if (succeeded) {
      setPassword('');
      setConfirmPassword('');
    }
  }

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setValidationError('');
    onClearError();
  }

  return (
    <main
      data-theme={theme}
      className="flex min-h-screen items-center justify-center bg-[#f8fafd] px-4 py-10 text-slate-900"
    >
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {theme === 'dark' ? <Icons.Sun /> : <Icons.Moon />}
      </button>

      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-8 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Icons.Server />
          </span>
          <div>
            <p className="text-sm font-medium text-slate-500">TrueNAS</p>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {mode === 'login' ? 'Sign in to Files' : 'Create your account'}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {(error || validationError) && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
              {validationError || error}
            </p>
          )}
          <div>
            <label htmlFor="login-username" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(event) => setUsername(event.currentTarget.value)}
              className={fieldClassName}
            />
          </div>
          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              required
              minLength={mode === 'register' ? 12 : undefined}
              maxLength={mode === 'register' ? 128 : undefined}
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              className={fieldClassName}
            />
          </div>
          {mode === 'register' && (
            <div>
              <label htmlFor="login-password-confirm" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Confirm password
              </label>
              <input
                id="login-password-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.currentTarget.value)}
                className={fieldClassName}
              />
              <p className="mt-1.5 text-xs text-slate-500">Use at least 12 characters.</p>
              <p className="mt-1 text-xs text-slate-500">
                On a fresh install, the first account becomes the administrator.
              </p>
            </div>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting && <Icons.Spinner />}
            {isSubmitting
              ? mode === 'register' ? 'Creating account…' : 'Signing in…'
              : mode === 'register' ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          {mode === 'login' ? 'New to TrueNAS Files?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            className="font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-none focus-visible:underline"
          >
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </section>
    </main>
  );
}
