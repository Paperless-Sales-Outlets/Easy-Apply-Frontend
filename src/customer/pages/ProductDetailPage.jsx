
import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getProductById, getLoadErrorReason, addToCart } from '../services/productService';
import ProductDetailsPanel from '../components/catalog/ProductDetailsPanel';
import LoadErrorCard from '../components/catalog/LoadErrorCard';
import Toast from '../../shared/components/common/Toast';

/** Full details page for one product. */
export default function ProductDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  // null | { reason: 'offline' | 'unavailable', at: Date, id }
  const [loadError, setLoadError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [toast, setToast] = useState(null);

  // Fetch product details
  useEffect(() => {
    let cancelled = false;

    const fetchProduct = async () => {
      setLoading(true);
      setProduct(null);
      // Keep the card up while retrying the same product; drop it for a different one
      setLoadError((prev) => (prev?.id === id ? prev : null));

      try {
        const res = await getProductById(id);

        if (cancelled) return;

        const loadedProduct =
          res.data || res.product || res;

        setProduct(loadedProduct);
        setLoadError(null);
      } catch (err) {
        if (!cancelled) {
          console.error('Error fetching product:', err);
          // A 404 means the product does not exist, so retrying would not help
          setLoadError(
            err.response?.status === 404 ? null : { reason: getLoadErrorReason(err), at: new Date(), id }
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchProduct();

    return () => {
      cancelled = true;
    };
  }, [id, retryCount]);

  const handleRetry = useCallback(() => setRetryCount((count) => count + 1), []);

  // Display notification toast
  const showToast = (message, type = 'success') => {
    setToast({ message, type });

    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  // Add product to shopping cart
  const handleAddToCart = async (prod, qty = 1) => {
    try {
      await addToCart(prod._id || prod.id, qty);

      showToast(
        t('productDetail.addedToCart', { name: prod.name || prod.productName || 'Product', defaultValue: `${prod.name || prod.productName || 'Product'} added to cart!` }),
        'success'
      );
    } catch (err) {
      console.error('Error adding product to cart:', err);

      showToast(
        t('productDetail.addToCartError', 'Could not add the product to your cart. Please try again.'),
        'error'
      );
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--page-bg)',
        minHeight: '100vh',
        padding: '2rem 0',
      }}
    >
      <Toast
        toast={toast}
        onClose={() => setToast(null)}
      />

      <div
        className="page-container"
        style={{
          maxWidth: '900px',
          margin: '0 auto',
        }}
      >
        {/* Breadcrumb Navigation */}
        <nav
          style={{
            fontSize: '0.85rem',
            color: 'var(--grey-600)',
            marginBottom: '1.5rem',
            display: 'flex',
            gap: '0.5rem',
            alignItems: 'center',
          }}
        >
          <Link
            to="/"
            style={{
              color: 'var(--grey-600)',
              textDecoration: 'none',
            }}
          >
            {t('nav.home', 'Home')}
          </Link>

          <span>›</span>

          <Link
            to="/new-connection/products"
            style={{
              color: 'var(--grey-600)',
              textDecoration: 'none',
            }}
          >
            {t('productDetail.catalogueBreadcrumb', 'Product Catalogue')}
          </Link>

          <span>›</span>

          <span
            style={{
              color: 'var(--blue-600)',
              fontWeight: 600,
            }}
          >
            {product?.name ||
              product?.productName ||
              t('productDetail.defaultTitle', 'Product Details')}
          </span>
        </nav>

        {/* Product Content */}
        {loadError ? (
          <LoadErrorCard
            reason={loadError.reason}
            title={loadError.reason === 'unavailable' ? t('productDetail.loadErrorTitle') : undefined}
            message={loadError.reason === 'unavailable' ? t('productDetail.loadErrorMessage') : undefined}
            onRetry={handleRetry}
            retrying={loading}
            lastTriedAt={loadError.at}
          />
        ) : loading ? (
          <div
            style={{
              backgroundColor: 'var(--paper)',
              borderRadius: 'var(--radius-lg)',
              padding: '3rem',
              textAlign: 'center',
              color: 'var(--grey-600)',
            }}
          >
            {t('productDetail.loading', 'Loading product details...')}
          </div>
        ) : !product ? (
          <div
            style={{
              backgroundColor: 'var(--paper)',
              borderRadius: 'var(--radius-lg)',
              padding: '3rem',
              textAlign: 'center',
              color: 'var(--red-700)',
            }}
          >
            {t('productDetail.notFound', 'Product not found.')}{' '}
            <Link to="/new-connection/products">
              {t('productDetail.backToCatalogue', 'Back to catalogue')}
            </Link>
          </div>
        ) : (
          <ProductDetailsPanel
            product={product}
            isFavorite={isFavorite}
            onToggleFavorite={() =>
              setIsFavorite((prev) => !prev)
            }
            onAddToCart={handleAddToCart}
          />
        )}
      </div>
    </div>
  );
}
