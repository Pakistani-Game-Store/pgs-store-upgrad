import { createContext, useContext, useEffect, useState } from "react";
const CartContext = createContext();

export function CartProvider({ children }) {
  const [cart, setCart] = useState([]);
  const [directPurchase, setDirectPurchase] = useState(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("pgs_cart") || "[]");
      if (Array.isArray(saved)) setCart(saved.filter(p => p && p.id && Number.isFinite(Number(p.price)) && Number(p.qty) > 0));
    } catch { setCart([]); }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("pgs_cart", JSON.stringify(cart)); } catch {}
  }, [cart]);
  function addToCart(product, qty = 1) {
    setCart(prev => {
      const idx = prev.findIndex(p => p.id === product.id);
      if (idx > -1) return prev.map((p, i) => i === idx ? { ...p, qty: Math.min(99, p.qty + qty) } : p);
      return [...prev, { ...product, qty: Math.max(1, Math.min(99, qty)) }];
    });
  }
  function buyNow(product) {
    const item = { ...product, qty: 1 };
    setDirectPurchase(item);
    try { sessionStorage.setItem("pgs_direct_purchase", JSON.stringify(item)); } catch {}
  }
  function clearDirectPurchase() {
    setDirectPurchase(null);
    try { sessionStorage.removeItem("pgs_direct_purchase"); } catch {}
  }
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("pgs_direct_purchase") || "null");
      if (saved && saved.id && Number.isFinite(Number(saved.price))) setDirectPurchase(saved);
    } catch {}
  }, []);
  function updateQty(id, qty) {
    const safeQty = Math.max(1, Math.min(99, Math.floor(Number(qty) || 1)));
    setCart(prev => prev.map(p => p.id === id ? { ...p, qty: safeQty } : p));
  }
  function removeFromCart(id) { setCart(prev => prev.filter(p => p.id !== id)); }
  function clearCart() { setCart([]); }
  const subtotal = cart.reduce((sum, p) => sum + Number(p.price || 0) * Number(p.qty || 1), 0);
  return <CartContext.Provider value={{ cart, addToCart, buyNow, directPurchase, clearDirectPurchase, updateQty, removeFromCart, clearCart, subtotal }}>{children}</CartContext.Provider>;
}
export const useCart = () => useContext(CartContext);
