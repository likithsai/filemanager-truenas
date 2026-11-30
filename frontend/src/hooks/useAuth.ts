import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import type { ApiErrorResponse, AuthUser } from '../types';

interface SessionResponse {
  user: AuthUser | null;
}

interface LoginResponse {
  user: AuthUser;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data?.error || fallback;
  }
  return fallback;
}

export default function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const clearError = useCallback(() => setError(''), []);

  useEffect(() => {
    let isMounted = true;
    axios
      .get<SessionResponse>('/api/auth/me')
      .then((response) => {
        if (isMounted) setUser(response.data.user);
      })
      .catch((requestError: unknown) => {
        if (!isMounted) return;
        if (
          !axios.isAxiosError(requestError) ||
          requestError.response?.status !== 401
        ) {
          setError(getErrorMessage(requestError, 'Unable to verify your sign-in'));
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setError('');
    setIsSubmitting(true);
    try {
      const response = await axios.post<LoginResponse>('/api/auth/login', { username, password });
      setUser(response.data.user);
      return true;
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to sign in'));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const register = useCallback(async (username: string, password: string) => {
    setError('');
    setIsSubmitting(true);
    try {
      const response = await axios.post<LoginResponse>('/api/auth/register', { username, password });
      setUser(response.data.user);
      return true;
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to create account'));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await axios.post('/api/auth/logout');
      setUser(null);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to sign out'));
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return { user, isLoading, isSubmitting, error, login, register, logout, clearError };
}
