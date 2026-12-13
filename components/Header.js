import Link from "next/link";
import { useState } from "react";
import { useCart } from "../contexts/CartContext";

export default function Header() {
  const [q, setQ] = useState("");
  const { cart } = useCart();
  function submitSearch(e) {
    e.preventDefault();
    window.location.href = `/shop${q.trim() ? `?search=${encodeURIComponent(q.trim())}` : ""}`;
  }
  return (
    <header className="header">
      <div className="inner">
        <div className="brand-wrap">
          <img src="/logo.png" className="logo" alt="PGS logo" />
          <div className="brand-title">Pakistan Game Store</div>
          <div className="tagline">Play • Wear • Own</div>
        </div>
        <nav className="nav">
          <Link href="/"><a>Home</a></Link>
          <Link href="/shop"><a>Shop</a></Link>
          <Link href="/about"><a>About</a></Link>
          <Link href="/contact"><a>Contact</a></Link>
          <Link href="/track-order"><a>Track Order</a></Link>
          <Link href="/account"><a>Account</a></Link>
          <Link href="/admin/login"><a>Staff Login</a></Link>
        </nav>
        <div style={{display:"flex",alignItems:"center",gap:10,marginLeft:12}}>
          <form className="search" onSubmit={submitSearch}>
            <input aria-label="Search products" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search products..." />
          </form>
          <Link href="/cart"><a className="cart-btn">Cart ({cart.reduce((n, item) => n + Number(item.qty || 1), 0)})</a></Link>
        </div>
      </div>
    </header>
  );
}