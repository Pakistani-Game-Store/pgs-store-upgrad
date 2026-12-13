import { useEffect, useMemo, useState } from "react";
import ProductCard from "./ProductCard";

export default function ProductGrid({ filterCategory = "", search = "" }) {
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      try {
        const response = await fetch("/api/products");
        const data = await response.json();

        if (!response.ok || !data.ok || !Array.isArray(data.products)) {
          throw new Error(data.error || "Could not load products");
        }

        if (!cancelled) {
          setProducts(data.products);
          setStatus("ready");
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    loadProducts();
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) =>
      (!filterCategory || filterCategory === "All" ||
        product.category.toLowerCase() === filterCategory.toLowerCase()) &&
      (!term || `${product.name} ${product.category} ${product.description}`
        .toLowerCase()
        .includes(term))
    );
  }, [products, filterCategory, search]);

  if (status === "loading") return <p className="muted">Loading products...</p>;
  if (status === "error") {
    return <p className="muted">Products could not be loaded. Please refresh the page.</p>;
  }
  if (!visibleProducts.length) {
    return <p className="muted">No products are available yet.</p>;
  }

  return (
    <div className="grid">
      {visibleProducts.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
