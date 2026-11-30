import useAuth from './hooks/useAuth';
import ApplicationShell from './components/ApplicationShell';
import LoginScreen from './components/LoginScreen';
import useFileBrowser from './hooks/useFileBrowser';
import useTheme from './hooks/useTheme';
import type { AuthUser } from './types';

export default function App() {
  const auth = useAuth();
  const { theme, toggleTheme } = useTheme();

  if (auth.isLoading) {
    return (
      <main
        data-theme={theme}
        className="flex min-h-screen items-center justify-center bg-[#f8fafd] text-slate-500"
      >
        <span role="status">Checking sign-in…</span>
      </main>
    );
  }

  if (!auth.user) {
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogin={auth.login}
        onRegister={auth.register}
        onClearError={auth.clearError}
        isSubmitting={auth.isSubmitting}
        error={auth.error}
      />
    );
  }

  return (
    <AuthenticatedFileBrowser
      user={auth.user}
      authError={auth.error}
      onLogout={auth.logout}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
}

interface AuthenticatedFileBrowserProps {
  user: AuthUser;
  authError: string;
  onLogout: () => Promise<void>;
  theme: ReturnType<typeof useTheme>['theme'];
  onToggleTheme: () => void;
}

function AuthenticatedFileBrowser({
  user,
  authError,
  onLogout,
  theme,
  onToggleTheme
}: AuthenticatedFileBrowserProps) {
  const { state, actions, refs } = useFileBrowser();

  return (
    <ApplicationShell
      state={state}
      actions={actions}
      refs={refs}
      theme={theme}
      user={user}
      authError={authError}
      onLogout={onLogout}
      onToggleTheme={onToggleTheme}
    />
  );
}
