import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { authApi } from '../api/authApi.js';
import { api, clearSession, loadStoredSession, normalizeError, onSessionExpired, persistSession, persistUser, refreshAccessToken } from '../api/client.js';
import { unregisterPushTokenAsync } from '../utils/pushNotifications.js';
import { runPostLoginPermissions } from '../utils/postLoginPermissions.js';

const AuthContext = createContext(null);

/**
 * Session state for the whole app. On launch: restore the cached access token + user from SecureStore
 * immediately (so the UI doesn't flash a login screen for a session that's probably still valid), then
 * confirm/refresh it with a direct call to POST /auth/refresh -- the SAME call the website's own
 * AuthContext.jsx makes on startup, and for the same reason: the shared response interceptor (client.js)
 * deliberately never auto-refreshes a 401 from ANY /auth/* endpoint (including /auth/me), to avoid
 * retrying a bad login attempt or looping on /auth/refresh's own 401. Calling /auth/me here instead would
 * silently sign out a user with a perfectly valid refresh cookie just because the cached 15-minute access
 * token had expired -- a real bug this exact rewrite caught by comparing against the website's own
 * startup flow and the live backend's actual 401 response. If this refresh genuinely fails (expired/
 * missing refresh cookie, or -- see client.js's note -- React Native's documented cookie-handling
 * limitations), the user is simply signed out and shown Login, never left in a broken half-authed state.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'authenticated' | 'guest'

  const signOutLocally = useCallback(async () => {
    await clearSession();
    setUser(null);
    setStatus('guest');
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await loadStoredSession();
      if (cancelled) return;
      if (cached.token && cached.user) {
        setUser(cached.user);
        setStatus('authenticated');
      } else {
        setStatus('guest');
      }
      try {
        const session = await refreshAccessToken();
        if (!cancelled) {
          await persistSession(session.accessToken, session.user);
          setUser(session.user);
          setStatus('authenticated');
        }
      } catch {
        if (!cancelled && cached.token) {
          await signOutLocally();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [signOutLocally]);

  useEffect(() => onSessionExpired(() => signOutLocally()), [signOutLocally]);

  const pushTokenRef = useRef(null);

  useEffect(() => {
    if (status !== 'authenticated') return undefined;
    let cancelled = false;
    runPostLoginPermissions()
      .then(({ pushToken }) => {
        if (!cancelled && pushToken) pushTokenRef.current = pushToken;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status]);

  const login = useCallback(async (email, password) => {
    try {
      const { accessToken, user: loggedInUser } = await authApi.login({ email, password });
      await persistSession(accessToken, loggedInUser);
      setUser(loggedInUser);
      setStatus('authenticated');
      return { ok: true };
    } catch (err) {
      // `err` here is ALREADY the normalized { status, code, message, fieldErrors } object -- the
      // shared response interceptor in client.js normalizes every rejection from the `api` instance
      // before it ever reaches this catch. Calling normalizeError(err) again used to discard the real
      // server message (e.g. "Invalid email or password") in favour of a generic fallback -- a confirmed
      // bug (verified live against production: a wrong-password login correctly returns a specific
      // message from the server, but it never reached the screen because of this double-normalization).
      return { ok: false, error: err };
    }
  }, []);

  const loginWithGoogle = useCallback(async (body) => {
    try {
      const payload = typeof body === 'string' ? { credential: body } : body;
      const { accessToken, user: loggedInUser } = await authApi.googleLogin(payload);
      await persistSession(accessToken, loggedInUser);
      setUser(loggedInUser);
      setStatus('authenticated');
      return { ok: true, user: loggedInUser };
    } catch (err) {
      return { ok: false, error: err };
    }
  }, []);

  const register = useCallback(async (body) => {
    try {
      const { accessToken, user: newUser } = await authApi.register(body);
      await persistSession(accessToken, newUser);
      setUser(newUser);
      setStatus('authenticated');
      return { ok: true };
    } catch (err) {
      // See the identical note in login() above -- `err` is already normalized.
      return { ok: false, error: err };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await unregisterPushTokenAsync(pushTokenRef.current);
      pushTokenRef.current = null;
      await authApi.logout();
    } catch {
      // Logging out locally still succeeds even if the network call fails.
    }
    await signOutLocally();
  }, [signOutLocally]);

  const refreshProfile = useCallback(async () => {
    try {
      const freshUser = await authApi.me();
      setUser(freshUser);
      return freshUser;
    } catch (err) {
      // The shared interceptor (client.js) already normalized this to { status, code, message,
      // fieldErrors } -- and /auth/me's own 401s are never auto-refreshed by that interceptor (see the
      // startup effect's comment above), so a call made just as the access token happened to expire gets
      // one explicit refresh-and-retry here, rather than failing a perfectly recoverable case.
      if (err?.status === 401) {
        try {
          const session = await refreshAccessToken();
          await persistSession(session.accessToken, session.user);
          setUser(session.user);
          return session.user;
        } catch (refreshErr) {
          await signOutLocally();
          throw normalizeError(refreshErr);
        }
      }
      throw err;
    }
  }, [signOutLocally]);

  const updateProfile = useCallback(async (details) => {
    const updated = await authApi.updateProfile(details);
    setUser(updated);
    await persistUser(updated);
    return updated;
  }, []);

  const uploadAvatar = useCallback(async (formData) => {
    const updated = await authApi.uploadAvatar(formData);
    setUser(updated);
    await persistUser(updated);
    return updated;
  }, []);

  const removeAvatar = useCallback(async () => {
    const updated = await authApi.removeAvatar();
    setUser(updated);
    await persistUser(updated);
    return updated;
  }, []);

  const deleteAccount = useCallback(async (body) => {
    await unregisterPushTokenAsync(pushTokenRef.current);
    pushTokenRef.current = null;
    const res = await authApi.deleteAccount(body);
    await signOutLocally();
    return res;
  }, [signOutLocally]);

  const value = useMemo(
    () => ({ user, status, isAuthenticated: status === 'authenticated', isLoading: status === 'loading', login, loginWithGoogle, register, logout, refreshProfile, updateProfile, uploadAvatar, removeAvatar, deleteAccount }),
    [user, status, login, loginWithGoogle, register, logout, refreshProfile, updateProfile, uploadAvatar, removeAvatar, deleteAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}

// Exported so screens can reach the shared axios instance without re-importing the client module's path.
export { api };
