import axios from 'axios';
import Cookies from 'js-cookie';

// The API's address has one definition (lib/site-urls.ts): NEXT_PUBLIC_API_URL when set, else https://api.<NEXT_PUBLIC_DOMAIN_NAME>, else localhost in development.
import { API_URL } from './site-urls';
// The session cookies (their expiry, Secure, SameSite, and the shared domain when NEXT_PUBLIC_SESSION_COOKIE_DOMAIN is set) are written and cleared in one place.
import { clearSessionCookies, setSessionCookies } from './session-cookies';

export { API_URL };

// ---------------------------------------------------------------------------
// Refresh mutex – prevents the race condition where multiple concurrent 401s
// all try to refresh the token simultaneously.
// ---------------------------------------------------------------------------
let refreshPromise: Promise<string> | null = null;

/** Trades the refresh token for a new pair, once at a time for every caller (the axios client below and the fetch helper in lib/api/http.ts share it). */
export async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = Cookies.get('refreshToken');
      if (!refreshToken) throw new Error('No refresh token');

      // Use a plain axios call (not the apiClient instance) to avoid the
      // response interceptor interfering with the refresh request itself.
      const response = await axios.post(`${API_URL}/auth/refresh`, {
        refresh_token: refreshToken,
      });

      const { access_token, refresh_token } = response.data;

      setSessionCookies(access_token, refresh_token);

      return access_token;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

// ---------------------------------------------------------------------------
// Shared Axios instance
// ---------------------------------------------------------------------------
const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor – attach access token from cookies
apiClient.interceptors.request.use(
  (config) => {
    const token = Cookies.get('accessToken');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor – 401 → refresh → retry
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Skip token refresh for auth-related endpoints to avoid infinite loops
    if (originalRequest?.url?.includes('/auth/')) {
      return Promise.reject(error);
    }

    // If error is 401 and we haven't already retried this request
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const accessToken = await refreshAccessToken();
        originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        // Refresh failed – clear tokens and redirect to login
        clearSessionCookies();

        if (typeof window !== 'undefined') {
          window.location.href = signInAddress();
        }

        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

/** The sign-in page, remembering the page the visitor was on so sign-in returns them there. */
export function signInAddress(): string {
  if (typeof window === 'undefined') return '/login';
  const here = window.location.pathname + window.location.search;
  return here === '/' || here.startsWith('/login') || here.startsWith('/signup') ? '/login' : `/login?next=${encodeURIComponent(here)}`;
}

export { apiClient };
export default apiClient;
