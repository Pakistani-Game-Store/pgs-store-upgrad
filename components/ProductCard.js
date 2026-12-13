import { useRouter } from "next/router";
import { useCart } from "../contexts/CartContext";

export default function ProductCard({ product }) {
  const { addToCart, buyNow } = useCart();
  const router = useRouter();

  return (
    <div className="card">
      <img src={product.image || "https://placehold.co/600x400?text=Product"} alt={product.name} loading="lazy" />
      <h3>{product.name}</h3>
      <div className="meta">{product.category}</div>
      <div className="price">
        PKR {Number(product.price).toLocaleString("en-PK")}
        {Number.isFinite(Number(product.priceUSD)) && Number(product.priceUSD) > 0
          ? ` • $${Number(product.priceUSD).toFixed(2)}`
          : ""}
      </div>
      <div className="actions">
        <button type="button" className="btn-small btn-add" onClick={() => addToCart(product)}>Add to cart</button>
        <button type="button" className="btn-small btn-buy" onClick={() => { buyNow(product); router.push("/checkout"); }}>Buy now</button>
      </div>
    </div>
  );
}
