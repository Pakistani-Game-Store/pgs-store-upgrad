import { useRouter } from "next/router";
import { useState } from "react";
import Header from "../components/Header";
import ProductGrid from "../components/ProductGrid";
import Footer from "../components/Footer";

export default function Shop() {
  const router = useRouter();
  const [category, setCategory] = useState('All');
  const search = typeof router.query.search === 'string' ? router.query.search : '';
  return (
    <>
      <Header />
      <main className="container" style={{paddingTop:28}}>
        <h1>Shop</h1>
        {search && <p className="muted">Search results for: <strong>{search}</strong></p>}
        <div style={{marginTop:8, marginBottom:12}} className="categories">
          {['All', 'Clothing', 'Accessories', 'Digital'].map(item => (
            <button type="button" key={item} className={`category ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>
          ))}
        </div>
        <ProductGrid filterCategory={category} search={search} />
      </main>
      <Footer />
    </>
  );
}
