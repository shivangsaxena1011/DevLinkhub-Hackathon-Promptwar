const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401 && token && unauthorizedHandler) {
    unauthorizedHandler();
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    let msg = `API Error ${res.status}`;
    if (typeof err?.detail === "string") {
      msg = err.detail;
    } else if (Array.isArray(err?.detail)) {
      msg = err.detail
        .map((d: { msg?: string; loc?: (string | number)[] }) =>
          d?.msg ? (d.loc?.length ? `${d.loc[d.loc.length - 1]}: ${d.msg}` : d.msg) : JSON.stringify(d)
        )
        .join("; ");
    } else if (err?.detail) {
      msg = JSON.stringify(err.detail);
    }
    throw new Error(msg);
  }
  return res.json();
}
