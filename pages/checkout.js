import Header from "../components/Header";
import Footer from "../components/Footer";
import { useCart } from "../contexts/CartContext";
import { useState, useEffect } from "react";

export default function Checkout() {
  const { cart, subtotal, clearCart, directPurchase, clearDirectPurchase } = useCart();
  const checkoutItems = directPurchase ? [directPurchase] : cart;
  const checkoutSubtotal = checkoutItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 1), 0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [payment, setPayment] = useState("COD");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState(null);

  useEffect(() => {
    fetch("/api/customer/session").then((response) => response.json()).then((data) => {
      if (data.authenticated && data.customer) {
        setName(data.customer.name || "");
        setPhone(data.customer.phone || "");
        setAddress(data.customer.address || "");
      }
    }).catch(() => {});
  }, []);

  async function placeOrder(event) {
    event.preventDefault();
    setError("");
    if (!checkoutItems.length) {
      setError("Your cart is empty. Add a product before checkout.");
      return;
    }
    if (!name.trim() || !phone.trim() || !address.trim() || !payment) {
      setError("Fill in your name, phone, delivery address and payment method.");
      return;
    }
    if (payment !== "COD") {
      setError("Easypaisa and JazzCash are not connected yet. Please choose Cash on Delivery.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          address,
          paymentMethod: payment,
          items: checkoutItems.map((item) => ({ id: item.id, qty: item.qty })),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Your order could not be placed.");
      }
      setOrder(data);
      if (directPurchase) clearDirectPurchase();
      else clearCart();
    } catch (err) {
      setError(err.message || "Your order could not be placed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="container" style={{ paddingTop: 20, paddingBottom: 40 }}>
        {order ? (
          <section className="admin-panel" style={{ maxWidth: 640, margin: "30px auto" }}>
            <h1>Order received</h1>
            <p>Thank you. Your Cash on Delivery order has been saved.</p>
            <p><strong>Order number:</strong> {order.orderNumber}</p>
            <p><strong>Total:</strong> PKR {Number(order.total).toLocaleString("en-PK")}</p>
            <p>Our team will contact you to confirm delivery details. No online payment has been taken.</p>
            <p><a className="btn-ghost" href="/account">View your account and order history</a></p>
            <p><a className="btn-ghost" href="/track-order">Track this order</a></p>
            <a href="/" className="btn-primary">Continue shopping</a>
          </section>
        ) : (
          <>
            <h1>Checkout</h1>
            <div className="checkout-layout">
              <form className="checkout-form" onSubmit={placeOrder}>
                <label htmlFor="checkout-name">Name</label>
                <input id="checkout-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
                <label htmlFor="checkout-phone">Phone</label>
                <input id="checkout-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required />
                <label htmlFor="checkout-address">Delivery address</label>
                <textarea id="checkout-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={500} required />
                <label htmlFor="checkout-payment">Payment method</label>
                <select id="checkout-payment" value={payment} onChange={(e) => setPayment(e.target.value)} required>
                  <option value="COD">Cash on Delivery</option>
                  <option value="Easypaisa">Easypaisa (not connected yet)</option>
                  <option value="JazzCash">JazzCash (not connected yet)</option>
                </select>
                <p className="small muted">Cash on Delivery is currently the only active payment method. Do not send money before receiving an official order confirmation.</p>
                {error && <p role="alert" style={{ color: "#ff8b8b", marginTop: 12 }}>{error}</p>}
                <div style={{ marginTop: 12 }}>
                  <button type="submit" className="btn-primary" disabled={busy || checkoutItems.length === 0}>
                    {busy ? "Placing order..." : "Place COD order"}
                  </button>
                </div>
              </form>

              <aside className="checkout-summary">
                <h3>Order summary</h3>
                {checkoutItems.map((item) => (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0" }}>
                    <span>{item.name} × {item.qty}</span>
                    <span>PKR {(Number(item.price) * Number(item.qty)).toLocaleString("en-PK")}</span>
                  </div>
                ))}
                <hr style={{ borderColor: "rgba(255,255,255,0.12)" }} />
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
                  Total <span>PKR {Number(checkoutSubtotal).toLocaleString("en-PK")}</span>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
