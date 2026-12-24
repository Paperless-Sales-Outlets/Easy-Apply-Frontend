import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FiCheck, FiShoppingCart, FiArrowRight } from 'react-icons/fi';
import ProductDeviceGraphic from './ProductDeviceGraphic';
import { prefersReducedMotion, triggerCartDropAnimation } from '../../../shared/utils/cartDropAnimation';
import './catalog.css';

const DROP_DURATION_MS = 500;
const JUST_ADDED_DURATION_MS = 450;

/** Add / remove button with a drop-into-cart micro-animation and confirmed tick state. */
function AddToCartButton({ product, isInCart, disabled, disabledReason, onAddToCart, onRemoveFromCart, t }) {
  const [animPhase, setAnimPhase] = useState('idle');
  const timersRef = useRef([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  useEffect(() => {
    if (!isInCart && animPhase === 'justAdded') {
      setAnimPhase('idle');
    }
  }, [isInCart, animPhase]);

  const handleClick = (e) => {
    e.stopPropagation();
    if (disabled || animPhase === 'dropping') return;

    if (isInCart) {
      clearTimers();
      setAnimPhase('idle');
      onRemoveFromCart?.(product);
      return;
    }

    if (prefersReducedMotion()) {
      onAddToCart?.(product);
      return;
    }

    const sourceRect = e.currentTarget.getBoundingClientRect();
    clearTimers();
    setAnimPhase('dropping');
    onAddToCart?.(product);
    triggerCartDropAnimation(sourceRect);

    const addedTimer = window.setTimeout(() => {
      setAnimPhase('justAdded');
    }, DROP_DURATION_MS);
    const idleTimer = window.setTimeout(() => {
      setAnimPhase('idle');
    }, DROP_DURATION_MS + JUST_ADDED_DURATION_MS);
    timersRef.current = [addedTimer, idleTimer];
  };

  const showDropping = animPhase === 'dropping';
  const showAdded = !showDropping && isInCart;

  const cls = `btn pcard-cart ${
    showDropping
      ? 'btn-primary is-dropping'
      : showAdded
        ? `is-in-cart${animPhase === 'justAdded' ? ' is-just-added' : ''}`
        : 'btn-primary'
  }`;

  return (
    <button
      type="button"
      className={cls}
      onClick={handleClick}
      disabled={disabled}
      aria-busy={showDropping || undefined}
      title={showAdded ? t('catalog.card.removeFromCart', 'Remove from cart') : undefined}
    >
      {disabled ? (
        disabledReason
      ) : showDropping ? (
        <>
          <span className="pcard-cart-drop-stage" aria-hidden="true">
            <span className="pcard-cart-parcel" />
            <FiShoppingCart size={18} className="pcard-cart-drop-icon" />
          </span>
          <span>{t('catalog.card.addingToCart', 'Adding...')}</span>
        </>
      ) : showAdded ? (
        <>
          <FiCheck size={18} className="pcard-cart-check" aria-hidden="true" />
          <span>{t('catalog.card.addedToCart', 'Added to cart')}</span>
        </>
      ) : (
        <>
          <FiShoppingCart size={18} aria-hidden="true" />
          <span>{t('catalog.card.addToCart', 'Add to cart')}</span>
        </>
      )}
    </button>
  );
}

/** Catalogue card for one product in grid or list view, with select and cart actions. */
function ProductCard({
  product,
  isSelected,
  isInCart = false,
  onSelect,
  onAddToCart,
  onRemoveFromCart,
  disabled = false,
  disabledReason = 'Category limit reached',
  viewMode = 'grid',
}) {
  const { t } = useTranslation();
  const {
    name: rawName,
    productName,
    monthlyPrice: rawMonthlyPrice,
    price,
    installationFee = 0,
    features: rawFeatures = [],
    category = 'Broadband',
    popular = false,
    bannerUrl,
    image,
    imageUrl,
    description,
  } = product;

  const resolvedImage = bannerUrl || image || imageUrl || '';

  const name = rawName || productName || 'SLTMobitel Connection';
  const monthlyPrice = rawMonthlyPrice !== undefined ? rawMonthlyPrice : price !== undefined ? price : 0;
  const features =
    Array.isArray(rawFeatures) && rawFeatures.length > 0
      ? rawFeatures
      : description
        ? [description]
        : ['High-speed connectivity', '24/7 SLT Customer Support'];

  const visual = resolvedImage ? (
    <img src={resolvedImage} alt="" className="pcard-img" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
  ) : (
    <div className="pcard-graphic">
      <ProductDeviceGraphic name={name} category={category} />
    </div>
  );

  const featureList = (
    <ul className="pcard-features">
      {features.slice(0, 3).map((feat, idx) => (
        <li key={idx}>
          <FiCheck size={16} aria-hidden="true" />
          <span>{String(feat).replace(/^[✓✔]\s*/, '')}</span>
        </li>
      ))}
    </ul>
  );

  const price_ = (
    <div className="pcard-price">
      <p className="pcard-amount">
        Rs. {monthlyPrice ? monthlyPrice.toLocaleString() : '0'}
        <span>{t('catalog.card.perMonth', '/month')}</span>
      </p>
      <p className="pcard-fee">
        {t('catalog.card.installation', 'Installation:')}{' '}
        {Number(installationFee) === 0 ? (
          <span style={{ color: 'var(--green-600, #16a34a)', fontWeight: 700 }}>
            {t('catalog.card.freeInstallation', 'Free')}
          </span>
        ) : (
          `Rs. ${Number(installationFee).toLocaleString()}`
        )}
      </p>
    </div>
  );

  const cart = (
    <AddToCartButton
      product={product}
      isInCart={isInCart}
      disabled={disabled}
      disabledReason={disabledReason}
      onAddToCart={onAddToCart}
      onRemoveFromCart={onRemoveFromCart}
      t={t}
    />
  );

  const details = (
    <button type="button" className="btn btn-tertiary pcard-details" onClick={() => onSelect(product)}>
      {t('catalog.card.viewDetails', 'View details')}
      <FiArrowRight size={16} aria-hidden="true" />
    </button>
  );

  if (viewMode === 'list') {
    return (
      <article className={`pcard pcard--row${isSelected ? ' is-selected' : ''} catalog-product-list-row`}>
        <div className="pcard-media">{visual}</div>
        <div className="pcard-body">
          <h3 className="pcard-title">
            {name}
            {popular && <span className="pcard-tag">{t('catalog.card.popular', 'Popular')}</span>}
          </h3>
          {featureList}
        </div>
        <div className="pcard-side catalog-product-list-actions">
          {price_}
          <div className="pcard-actions">
            {cart}
            {details}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className={`pcard${isSelected ? ' is-selected' : ''}`}>
      <div className="pcard-media">{visual}</div>
      <div className="pcard-body">
        <h3 className="pcard-title">
          {name}
          {popular && <span className="pcard-tag">{t('catalog.card.popular', 'Popular')}</span>}
        </h3>
        {featureList}
      </div>
      <div className="pcard-foot">
        {price_}
        <div className="pcard-actions">
          {cart}
          {details}
        </div>
      </div>
    </article>
  );
}

export default React.memo(ProductCard);
