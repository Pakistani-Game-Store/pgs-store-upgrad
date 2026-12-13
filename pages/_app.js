import '../styles.css'
import { CartProvider } from '../contexts/CartContext'
import StorefrontGuard from '../components/StorefrontGuard'

export default function MyApp({ Component, pageProps }) {
  return (
    <CartProvider>
      <StorefrontGuard>
        <Component {...pageProps} />
      </StorefrontGuard>
    </CartProvider>
  )
}
