import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiShoppingCart } from 'react-icons/fi';
import { getLocalCart } from '../../services/productService';
import { CART_DROP_LANDED_EVENT } from '../../../shared/utils/cartDropAnimation';
import './FloatingCartButton.css';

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
  const [isReceiving, setIsReceiving] = useState(false);
  const receiveTimerRef = useRef(null);

  useEffect(() => {
    const sync = () => setCartCount(countCartItems());
    const handleDropLanded = () => {
      if (receiveTimerRef.current) {
        window.clearTimeout(receiveTimerRef.current);
      }
      setIsReceiving(true);
      receiveTimerRef.current = window.setTimeout(() => {
        setIsReceiving(false);
        receiveTimerRef.current = null;
      }, 380);
    };

    sync();
    window.addEventListener('easyapply:cart-updated', sync);
    window.addEventListener('storage', sync);
    window.addEventListener(CART_DROP_LANDED_EVENT, handleDropLanded);
    return () => {
      window.removeEventListener('easyapply:cart-updated', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener(CART_DROP_LANDED_EVENT, handleDropLanded);
      if (receiveTimerRef.current) {
        window.clearTimeout(receiveTimerRef.current);
        receiveTimerRef.current = null;
      }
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
      data-floating-cart="true"
      className={`floating-cart-btn${isReceiving ? ' is-receiving' : ''}`}
      onClick={() => navigate('/cart')}
      aria-label={t('cart.viewCartAria', { count: cartCount, defaultValue: `View cart, ${cartCount} item${cartCount === 1 ? '' : 's'}` })}
    >
      <FiShoppingCart size={22} />
      <span>{t('cart.viewCart', { count: cartCount, defaultValue: `View cart • ${cartCount}` })}</span>
    </button>
  );
}
