import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Header from "../components/Header";
import Footer from "../components/Footer";

export default function Account() {
  const router = useRouter();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [customer, setCustomer] = useState(null);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const googleStatus = typeof router.query.google === "string" ? router.query.google : "";
  const googleMessages = { success: "Google sign-in successful.", not_configured: "Google sign-in is not configured yet. Add the Google settings in Vercel.", cancelled: "Google sign-in was cancelled.", invalid_state: "Google sign-in expired or failed security validation. Please try again.", token_failed: "Google could not verify the sign-in. Please try again.", profile_failed: "Google did not return a verified email address.", account_conflict: "This Google account is already linked to another customer account.", temporarily_unavailable: "Google sign-in is temporarily unavailable." };

  async function loadAccount() {
    const sessionResponse = await fetch("/api/customer/session");
    const session = await sessionResponse.json();
    if (!session.authenticated) {
      setCustomer(null);
      setChecking(false);
      return;
    }
    setCustomer(session.customer);
    setName(session.customer.name || "");
    setEmail(session.customer.email || "");
    setPhone(session.customer.phone || "");
    setAddress(session.customer.address || "");
    const ordersResponse = await fetch("/api/customer/orders");
    const orderData = await ordersResponse.json();
    if (!ordersResponse.ok || !orderData.ok) throw new Error(orderData.error || "Orders could not be loaded.");
    setOrders(orderData.orders || []);
    setChecking(false);
  }

  useEffect(() => {
    loadAccount().catch((err) => { setError(err.message || "Account could not be loaded."); setChecking(false); });
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(mode === "register" ? "/api/customer/register" : "/api/customer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "register" ? { name, email, phone, address, password } : { email, password }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Account request failed.");
      await loadAccount();
    } catch (err) {
      setError(err.message || "Account request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/customer/logout", { method: "POST" });
      setCustomer(null);
      setOrders([]);
      setPassword("");
      router.replace("/account");
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <><Header /><main className="container"><p>Loading account...</p></main><Footer /></>;

  return (
    <>
      <Header />
      <main className="container" style={{ maxWidth: 850, minHeight: "55vh" }}>
        {customer ? (
          <>
            <section className="admin-panel">
              <div className="admin-list-heading"><div><p className="admin-eyebrow">CUSTOMER ACCOUNT</p><h1>Welcome, {customer.name}</h1><p className="muted">{customer.email} · {customer.phone}</p></div><button className="btn-ghost" onClick={logout} disabled={busy}>Sign out</button></div>
              <h2 style={{ marginTop: 24 }}>Your orders</h2>
              {orders.length === 0 ? <p className="muted">No account orders yet. Orders you place while signed in will appear here.</p> : orders.map((order) => (
                <article className="admin-order-card detailed" key={order.orderNumber}>
                  <div className="admin-order-main">
                    <div><strong>{order.orderNumber}</strong><p>{new Date(order.createdAt).toLocaleString()}</p></div>
                    <div className="admin-order-status"><strong>PKR {Number(order.total).toLocaleString("en-PK")}</strong><small>{order.status}</small></div>
                  </div>
                  <ul>{order.items.map((item, index) => <li key={item.name + index}>{item.name} × {item.quantity}</li>)}</ul>
                </article>
              ))}
            </section>
          </>
        ) : (
          <section className="admin-panel" style={{ maxWidth: 560, margin: "28px auto" }}>
            <p className="admin-eyebrow">PAKISTAN GAME STORE</p>
            <h1>{mode === "register" ? "Create your account" : "Customer sign in"}</h1>
            <p className="muted">You can browse and shop without an account. Sign in to keep your order history in one place.</p>
            {googleStatus && <p className={googleStatus === "success" ? "admin-success" : "admin-error"} role="status">{googleMessages[googleStatus] || "Google sign-in could not be completed."}</p>}
            <a className="btn-primary" href="/api/customer/google" style={{ display: "block", textAlign: "center", textDecoration: "none", marginTop: 18 }}>Continue with Google</a>
            <div style={{ textAlign: "center", margin: "14px 0" }} className="muted">or use your email</div>
            <form onSubmit={submit} style={{ display: "grid", gap: 10, marginTop: 18 }}>
              {mode === "register" && <>
                <label htmlFor="account-name">Full name</label><input id="account-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
                <label htmlFor="account-phone">Phone number</label><input id="account-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required />
                <label htmlFor="account-address">Delivery address (optional)</label><textarea id="account-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={500} />
              </>}
              <label htmlFor="account-email">Email</label><input id="account-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required />
              <label htmlFor="account-password">Password</label><input id="account-password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} minLength={mode === "register" ? 10 : undefined} maxLength={128} required />
              {mode === "register" && <small className="muted">Use at least 10 characters. Keep your password private.</small>}
              {error && <p className="admin-error" role="alert">{error}</p>}
              <button className="btn-primary" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "register" ? "Create account" : "Sign in"}</button>
            </form>
            <p style={{ marginTop: 18 }}>{mode === "register" ? "Already have an account?" : "New to Pakistan Game Store?"} <button className="btn-ghost" type="button" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>{mode === "register" ? "Sign in" : "Create account"}</button></p>
            <a className="admin-back-link" href="/">Continue browsing without an account</a>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
