import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import Icons from './Icons';
import type { ApiErrorResponse, AuthUser } from '../types';

interface ManagedUser extends AuthUser {
  active: boolean;
  createdAt: string;
}

interface UserManagementDialogProps {
  currentUser: AuthUser;
  onClose: () => void;
}

interface UsersResponse {
  users: ManagedUser[];
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data?.error || fallback;
  }
  return fallback;
}

const fieldClassName =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100';

export default function UserManagementDialog({ currentUser, onClose }: UserManagementDialogProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [busyUserId, setBusyUserId] = useState('');
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    setError('');
    try {
      const response = await axios.get<UsersResponse>('/api/auth/users');
      setUsers(response.data.users);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to load user accounts'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsCreating(true);
    try {
      await axios.post('/api/auth/users', { username, password });
      setUsername('');
      setPassword('');
      await loadUsers();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to create user account'));
    } finally {
      setIsCreating(false);
    }
  }

  async function handleToggleActive(user: ManagedUser) {
    setError('');
    setBusyUserId(user.id);
    try {
      const response = await axios.patch<{ user: ManagedUser }>(`/api/auth/users/${user.id}`, {
        active: !user.active
      });
      setUsers((previous) =>
        previous.map((entry) => (entry.id === user.id ? response.data.user : entry))
      );
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to update user account'));
    } finally {
      setBusyUserId('');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="users-dialog-title"
        className="my-auto max-h-[92vh] w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 id="users-dialog-title" className="text-base font-bold tracking-tight text-slate-900">
              Manage users
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Each account has a private home.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user management"
            className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <Icons.Close />
          </button>
        </div>

        <div className="max-h-[calc(92vh-80px)] space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {error && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
              {error}
            </p>
          )}

          <form onSubmit={handleCreateUser} className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-800">Create a user account</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Username
                <input
                  type="text"
                  autoComplete="off"
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(event) => setUsername(event.currentTarget.value)}
                  className={`${fieldClassName} mt-1.5 font-normal`}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Password
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.currentTarget.value)}
                  className={`${fieldClassName} mt-1.5 font-normal`}
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              Use 12 or more characters and share the initial password securely with the user.
            </p>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isCreating && <Icons.Spinner />}
              Create account
            </button>
          </form>

          <section aria-labelledby="user-list-title">
            <h3 id="user-list-title" className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Accounts
            </h3>
            {isLoading ? (
              <div role="status" className="flex items-center gap-2 py-4 text-sm text-slate-500">
                <Icons.Spinner />
                Loading accounts…
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {users.map((user) => (
                  <li key={user.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{user.username}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {user.role === 'admin' ? 'Administrator' : 'User'} · {user.active ? 'Active' : 'Deactivated'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(user)}
                      disabled={user.id === currentUser.id || busyUserId === user.id}
                      className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {busyUserId === user.id ? 'Saving…' : user.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
