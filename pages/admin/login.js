import { useState } from "react";
import { useRouter } from "next/router";

export default function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Login failed.");
      router.replace("/admin");
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-shell">
      <form className="admin-login-card" onSubmit={submit}>
        <p className="admin-eyebrow">PGS SPEEDY STORE</p>
        <h1>Staff Login</h1>
        <p className="muted">Sign in with your staff username and password.</p>
        <label htmlFor="admin-username">Username</label>
        <input id="admin-username" type="text" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {error && <p className="admin-error" role="alert">{error}</p>}
        <button className="btn-primary" type="submit" disabled={busy || !username.trim() || !password}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <a className="admin-back-link" href="/">Back to store</a>
      </form>
    </main>
  );
}
