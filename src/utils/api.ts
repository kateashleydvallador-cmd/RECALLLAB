const TOKEN_KEY = 'recalllab_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function tryParseJson(raw: string): unknown | null {
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const rawText = await res.text();
  const parsed = tryParseJson(rawText) as { error?: string } | null;
  const looksLikeHtml = /^\s*<!doctype|^\s*<html/i.test(rawText);

  if (!res.ok) {
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      throw new Error(parsed.error);
    }
    if (res.status === 413) {
      throw new Error('The uploaded file is too large. Please try a smaller PDF (under 8 MB) or compressed photos.');
    }
    if (looksLikeHtml || res.status === 502 || res.status === 504) {
      throw new Error(
        `The server timed out or is temporarily busy (${res.status}). Try a smaller file or paste the key sections as text.`
      );
    }
    throw new Error(`Request failed (${res.status})`);
  }

  if (parsed === null) {
    if (looksLikeHtml) {
      throw new Error(
        'The server returned an HTML page instead of data. Please refresh or try uploading a smaller PDF or pasted notes.'
      );
    }
    throw new Error('Received an invalid response from the server. Please try again.');
  }

  return parsed as T;
}
