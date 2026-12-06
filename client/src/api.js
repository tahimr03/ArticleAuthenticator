// Same-origin requests (Vite proxies /api in dev), so the session cookie is sent automatically.
const base = import.meta.env.VITE_API_URL || "";

async function request(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Something went wrong. Please try again.");
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  me: () => request("/api/auth/me"),
  register: (email, password) => request("/api/auth/register", { method: "POST", body: { email, password } }),
  login: (email, password) => request("/api/auth/login", { method: "POST", body: { email, password } }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  discover: (query) => request("/api/discover", { method: "POST", body: { query } }),
  history: (q = "") => request(`/api/history${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  deleteHistory: (id) => request(`/api/history/${id}`, { method: "DELETE" }),
};
