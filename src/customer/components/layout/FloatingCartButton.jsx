import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiShoppingCart } from 'react-icons/fi';
import { getLocalCart } from '../../services/productService';

const countCartItems = () => {
  try {
    return getLocalCart().reduce((acc, item) => acc + (item.quantity || 1), 0);
  } catch {
    return 0;
  }
};

// Uber-Eats-style floating "View cart" pill, pinned bottom-right — replaces
// the old navbar Cart link so it's visible from anywhere without competing
// for space in the top nav.
export default function FloatingCartButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [cartCount, setCartCount] = useState(countCartItems);

  useEffect(() => {
    const sync = () => setCartCount(countCartItems());
    sync();
    window.addEventListener('easyapply:cart-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('easyapply:cart-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Hidden on the cart, the admin portal and the application wizard itself. The catalogue
  // and product pages live under /new-connection/..., so only the exact wizard path is
  // excluded; a prefix match would hide the button right where items are added.
  const path = location.pathname.replace(/\/+$/, '');
  const isExcludedPage = path.startsWith('/cart') ||
    path.includes('/admin') ||
    path === '/new-connection';
  if (cartCount <= 0 || isExcludedPage) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => navigate('/cart')}
      aria-label={t('cart.viewCartAria', { count: cartCount, defaultValue: `View cart, ${cartCount} item${cartCount === 1 ? '' : 's'}` })}
      style={{
        position: 'fixed',
        right: 'clamp(1rem, 4vw, 2rem)',
        bottom: 'clamp(1rem, 4vw, 2rem)',
        zIndex: 90,
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        backgroundColor: 'var(--grey-900)',
        color: 'var(--paper)',
        border: 'none',
        borderRadius: '9999px',
        padding: '1.15rem 2rem',
        fontSize: '1.1rem',
        fontWeight: 700,
        cursor: 'pointer',
        boxShadow: 'var(--shadow-lg)',
      }}
    >
      <FiShoppingCart size={22} />
      <span>{t('cart.viewCart', { count: cartCount, defaultValue: `View cart • ${cartCount}` })}</span>
    </button>
  );
}
