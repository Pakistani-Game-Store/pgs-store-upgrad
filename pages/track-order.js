import { useEffect, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";

const steps = ["Pending", "Confirmed", "Shipped", "Delivered"];

function OrderProgress({ status }) {
  const currentStep = steps.indexOf(status);
  if (status === "Cancelled") {
    return <p className="admin-error">This order has been cancelled. Please contact the store if you need more information.</p>;
  }
  return (
    <ol className="tracking-steps">
      {steps.map((step, index) => (
        <li key={step} className={index <= currentStep ? "complete" : ""}>
          <span className="tracking-dot" />
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function OrderCard({ order }) {
  return (
    <section className="admin-panel" aria-live="polite">
      <div className="admin-list-heading">
        <div><p className="admin-eyebrow">ORDER TRACKING</p><h2>{order.orderNumber}</h2></div>
        <strong className={order.status === "Cancelled" ? "tracking-cancelled" : "tracking-status"}>{order.status}</strong>
      </div>
      <p className="muted">Placed {new Date(order.createdAt).toLocaleString()}</p>
      <OrderProgress status={order.status} />
      <div className="tracking-items">
        <h3>Items</h3>
        {(order.items || []).map((item, index) => <p key={item.name + index}>{item.name} × {item.quantity}</p>)}
        <p><strong>Total: PKR {Number(order.total).toLocaleString("en-PK")}</strong></p>
        <p className="muted">Payment: {order.paymentMethod === "COD" ? "Cash on Delivery" : order.paymentMethod}</p>
      </div>
    </section>
  );
}

export default function TrackOrder() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState(null);
  const [orders, setOrders] = useState([]);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingAccount, setCheckingAccount] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCustomerOrders() {
      try {
        const sessionResponse = await fetch("/api/customer/session", { cache: "no-store" });
        const session = await sessionResponse.json();
        if (!active) return;
        if (session.authenticated) {
          const ordersResponse = await fetch("/api/customer/orders", { cache: "no-store" });
          const data = await ordersResponse.json();
          if (!ordersResponse.ok || !data.ok) throw new Error(data.error || "Your orders could not be loaded.");
          if (!active) return;
          setAuthenticated(true);
          setOrders(data.orders || []);
        }
      } catch (err) {
        if (active) setError(err.message || "Your account orders could not be loaded.");
      } finally {
        if (active) setCheckingAccount(false);
      }
    }
    loadCustomerOrders();
    return () => { active = false; };
  }, []);

  async function lookup(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setOrder(null);
    try {
      const response = await fetch("/api/order-tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, phone }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Order could not be found.");
      setOrder(data.order);
    } catch (err) {
      setError(err.message || "Order tracking is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="container" style={{ maxWidth: 850, minHeight: "55vh" }}>
        <section className="admin-panel" style={{ margin: "28px auto" }}>
          <p className="admin-eyebrow">PAKISTAN GAME STORE</p>
          <h1>Track your orders</h1>
          {checkingAccount ? (
            <p className="muted">Checking your account...</p>
          ) : authenticated ? (
            <>
              <p className="muted">Your orders are listed below and their latest status is shown automatically. You do not need to enter your order number again.</p>
              {orders.length === 0 ? <p className="muted">No orders are linked to this account yet.</p> : (
                <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
                  {orders.map((customerOrder) => <OrderCard key={customerOrder.orderNumber} order={customerOrder} />)}
                </div>
              )}
              {error && <p role="alert" className="admin-error">{error}</p>}
            </>
          ) : (
            <>
              <p className="muted">Sign in to see all your orders here automatically. If you checked out as a guest, enter the order number and checkout phone number below.</p>
              <p><a className="btn-primary" href="/account" style={{ display: "inline-flex", textDecoration: "none", margin: "8px 0 16px" }}>Sign in to your account</a></p>
              <form onSubmit={lookup} style={{ display: "grid", gap: 12, maxWidth: 560 }}>
                <label htmlFor="tracking-order">Order number</label>
                <input id="tracking-order" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} placeholder="PGS-..." autoComplete="off" required maxLength={50} />
                <label htmlFor="tracking-phone">Checkout phone number</label>
                <input id="tracking-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Phone number used at checkout" autoComplete="tel" required maxLength={30} />
                {error && <p role="alert" className="admin-error">{error}</p>}
                <button className="btn-primary" type="submit" disabled={busy}>{busy ? "Checking..." : "Track order"}</button>
              </form>
            </>
          )}
        </section>
        {order && <OrderCard order={order} />}
      </main>
      <Footer />
    </>
  );
}
