import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  X,
  Tv,
  ShieldCheck,
  FileText,
  Search,
  Info,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Check,
  Layers,
  Tag,
  Zap,
  ShoppingCart,
} from 'lucide-react';
import { getProductDetails } from '../services/productService';
import { normalizeProductDetail } from '../../shared/utils/productHubAdapter';
import ProductDeviceGraphic from './catalog/ProductDeviceGraphic';
import './PackageDetailModal.css';

// Channel metadata lookup for PEO TV lineup visualization
const CHANNEL_METADATA = {
  '0': { name: 'SLTMobitel Group Watch', genre: 'Special', res: 'HD', bg: '#0d2b52', logoText: 'SLT WATCH' },
  '1': { name: 'Rupavahini', genre: 'National', res: 'HD', bg: '#123c73', logoText: 'RUPAVAHINI' },
  '2': { name: 'Nethra TV', genre: 'Tamil', res: 'HD', bg: '#4c1d95', logoText: 'NETHRA' },
  '3': { name: 'ITN', genre: 'Entertainment', res: 'HD', bg: '#0a4b8c', logoText: 'ITN' },
  '4': { name: 'TV Derana', genre: 'Entertainment', res: 'HD', bg: '#b42318', logoText: 'DERANA' },
  '5': { name: 'Charana TV', genre: 'Entertainment', res: 'HD', bg: '#0f766e', logoText: 'CHARANA' },
  '6': { name: 'Swarnavahini', genre: 'Entertainment', res: 'HD', bg: '#93560a', logoText: 'SWARNA' },
  '7': { name: 'Vasanthm TV', genre: 'Tamil', res: 'HD', bg: '#c2410c', logoText: 'VASANTHAM' },
  '8': { name: 'Siyatha TV', genre: 'News & Ent.', res: 'HD', bg: '#1e3a8a', logoText: 'SIYATHA' },
  '9': { name: 'Haritha TV', genre: 'Nature & Edu.', res: 'HD', bg: '#0f7a4d', logoText: 'HARITHA' },
  '10': { name: 'Sirasa TV', genre: 'Entertainment', res: 'HD', bg: '#b42318', logoText: 'SIRASA' },
  '11': { name: 'Shakthi TV', genre: 'Tamil', res: 'HD', bg: '#93560a', logoText: 'SHAKTHI' },
  '12': { name: 'TV 1', genre: 'Youth & Music', res: 'HD', bg: '#131f33', logoText: 'TV 1' },
  '13': { name: 'Supreme TV', genre: 'Entertainment', res: 'HD', bg: '#831843', logoText: 'SUPREME' },
  '14': { name: 'A Derana News Channel', genre: 'News', res: 'HD', bg: '#b42318', logoText: 'ADA DERANA' },
  '15': { name: 'Music Plus TV', genre: 'Music', res: 'HD', bg: '#701a75', logoText: 'MUSIC+' },
  '17': { name: 'Art TV', genre: 'Movies & Art', res: 'HD', bg: '#312e81', logoText: 'ART TV' },
  '23': { name: 'CNN', genre: 'News', res: 'HD', bg: '#cc0000', logoText: 'CNN' },
  '24': { name: 'BBC', genre: 'News', res: 'HD', bg: '#131f33', logoText: 'BBC' },
  '28': { name: 'Star Movies', genre: 'Movies', res: 'HD', bg: '#1e1b4b', logoText: 'STAR MOVIES' },
};

const isChannelLineupTable = (table) => {
  if (!table || !Array.isArray(table.rows) || table.rows.length === 0) return false;
  const title = String(table.title || '').toLowerCase();
  if (title.includes('channel')) return true;
  const cols = Array.isArray(table.columns) ? table.columns.join(' ').toLowerCase() : '';
  return cols.includes('channel');
};

/** Modal with verified package details, specifications, and channel lineup when applicable. */
export default function PackageDetailModal({
  isOpen,
  onClose,
  product,
  onSelectPackage,
  onRemovePackage,
  isInCart = false,
  disabled = false,
  disabledReason = 'Category limit reached',
}) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState('overview');
  const [activeGenre, setActiveGenre] = useState('All');
  const [channelSearch, setChannelSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [detailsData, setDetailsData] = useState(null);
  const [notice, setNotice] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const productId = product?._id || product?.productId || product?.id || null;

  // Fetch deep details for the active product, resetting any previous product's state immediately.
  useEffect(() => {
    if (!isOpen || !productId) return;

    const controller = new AbortController();
    let mounted = true;

    setLoading(true);
    setDetailsData(normalizeProductDetail({ product }, product));
    setNotice(null);
    setFetchError(null);
    setImgFailed(false);
    setActiveTab('overview');
    setActiveGenre('All');
    setChannelSearch('');

    getProductDetails(productId, { signal: controller.signal })
      .then((res) => {
        if (!mounted || res?.aborted) return;
        setLoading(false);

        if (res?.success && res?.product) {
          const normalized = normalizeProductDetail(res, product);
          setDetailsData(normalized);
          const hasChannels = (normalized?.tables || []).some((tbl) => isChannelLineupTable(tbl));
          if (hasChannels) {
            setActiveTab('lineup');
          }
          return;
        }

        if (res?.error) {
          setFetchError(
            res.message ||
              t(
                'packageModal.fetchError',
                'Unable to reach the product details service right now. Showing package summary.'
              )
          );
        } else if (res?.message) {
          setNotice(res.message);
        }
      })
      .catch(() => {
        if (!mounted || controller.signal.aborted) return;
        setLoading(false);
        setFetchError(
          t(
            'packageModal.fetchError',
            'Unable to load detailed specifications right now. Showing package summary.'
          )
        );
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [isOpen, productId, retryTick]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const currentTables = detailsData?.tables || [];
  const channelTable = useMemo(
    () => currentTables.find((tbl) => isChannelLineupTable(tbl)) || null,
    [currentTables]
  );
  const specTables = useMemo(
    () => currentTables.filter((tbl) => tbl !== channelTable),
    [currentTables, channelTable]
  );

  const channels = useMemo(() => {
    if (!channelTable || !Array.isArray(channelTable.rows)) return [];
    return channelTable.rows.map((row) => {
      const cells = Array.isArray(row) ? row : Object.values(row || {});
      const channelId = String(cells[0] ?? '');
      const channelName = String(cells[1] ?? `Channel ${channelId}`);
      const channelPrice = cells[2];
      const meta = CHANNEL_METADATA[channelId] || {
        name: channelName,
        genre: 'Entertainment',
        res: 'HD',
        bg: 'var(--blue-800)',
        logoText: channelName.toUpperCase().slice(0, 10),
      };
      const isAddOn =
        channelPrice !== undefined &&
        channelPrice !== null &&
        !String(channelPrice).toLowerCase().includes('n/a') &&
        String(channelPrice).trim() !== '0' &&
        String(channelPrice).trim() !== '';

      return {
        id: channelId || channelName,
        name: meta.name || channelName,
        genre: isAddOn ? 'Add-on' : meta.genre,
        res: meta.res,
        bg: meta.bg,
        logoText: meta.logoText,
        price: channelPrice,
        isAddOn,
      };
    });
  }, [channelTable]);

  const filteredChannels = useMemo(() => {
    return channels.filter((ch) => {
      if (activeGenre !== 'All') {
        if (activeGenre === 'Add-on' && !ch.isAddOn) return false;
        if (activeGenre === 'News' && !ch.genre.toLowerCase().includes('news')) return false;
        if (activeGenre === 'Tamil' && !ch.genre.toLowerCase().includes('tamil')) return false;
        if (
          activeGenre === 'Entertainment' &&
          !ch.genre.toLowerCase().includes('entertainment') &&
          !ch.genre.toLowerCase().includes('national')
        ) {
          return false;
        }
      }
      if (!channelSearch.trim()) return true;
      const q = channelSearch.toLowerCase().trim();
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.genre.toLowerCase().includes(q) ||
        ch.id.toLowerCase().includes(q)
      );
    });
  }, [channels, activeGenre, channelSearch]);

  if (!isOpen || !product) return null;

  const displayName = detailsData?.productName || product?.name || product?.productName || 'SLTMobitel Package';
  const displayCategory = detailsData?.category || product?.category || 'SLTMobitel';
  const displayPrice = Number(detailsData?.monthlyPrice ?? product?.monthlyPrice ?? product?.price ?? 0) || 0;
  const displayInstallFee = Number(detailsData?.installationFee ?? product?.installationFee ?? 0) || 0;
  const displayDescription = detailsData?.description || product?.description || '';
  const displaySpeed = detailsData?.speed || product?.speed || '';
  const displayCode = detailsData?.productCode || product?.productCode || '';
  const displayImage = detailsData?.image || detailsData?.bannerUrl || product?.bannerUrl || product?.image || '';
  const featureHighlights = detailsData?.featureHighlights?.length
    ? detailsData.featureHighlights
    : Array.isArray(product?.features)
      ? product.features
      : [];
  const fixedFields = detailsData?.fixedFields || [];
  const featureMapEntries = Object.entries(detailsData?.features || {}).filter(
    ([, val]) => val !== undefined && val !== null && String(val).trim() !== ''
  );

  const hasChannelLineup = channels.length > 0;
  const totalChannelsCount =
    detailsData?.features?.['No of Channels'] ||
    detailsData?.features?.['Channels'] ||
    channels.length;

  const quickFacts = [
    {
      icon: Layers,
      label: t('productDetails.serviceType', 'Category'),
      value: displayCategory,
    },
    ...(displaySpeed
      ? [{ icon: Zap, label: t('productDetails.speedTier', 'Speed / Tier'), value: displaySpeed }]
      : []),
    ...(displayCode
      ? [{ icon: Tag, label: t('productDetails.productCode', 'Package Code'), value: displayCode }]
      : []),
    ...(detailsData?.productStatus
      ? [{ icon: ShieldCheck, label: t('productDetails.status', 'Status'), value: detailsData.productStatus }]
      : []),
  ];

  const modalNode = (
    <div
      className="pdm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="pdm-dialog" onClick={(e) => e.stopPropagation()}>
        {/* ── 1. Hero Header ── */}
        <header className="pdm-hero">
          <div className="pdm-hero-top">
            <div className="pdm-badges">
              <span className="pdm-badge-cat">{displayCategory}</span>
              {Boolean(detailsData?.popular || product?.popular) && (
                <span className="pdm-badge-popular">{t('catalog.card.popular', 'Popular')}</span>
              )}
              <span className="pdm-badge-meta">
                {t('packageModal.officialHubLabel', 'SLTMobitel Package Details')}
              </span>
            </div>

            <button
              type="button"
              className="pdm-close-icon-btn"
              onClick={onClose}
              aria-label={t('common.close', 'Close')}
            >
              <X size={18} />
            </button>
          </div>

          <div className="pdm-hero-main">
            <div className="pdm-hero-identity">
              <div className={`pdm-thumb${!displayImage || imgFailed ? ' pdm-thumb-graphic' : ''}`}>
                {displayImage && !imgFailed ? (
                  <img
                    src={displayImage}
                    alt={displayName}
                    onError={() => setImgFailed(true)}
                  />
                ) : (
                  <ProductDeviceGraphic name={displayName} category={displayCategory} />
                )}
              </div>

              <div className="pdm-title-wrap">
                <h2 id="pdm-modal-title" className="pdm-title">
                  {displayName}
                </h2>
                {displayDescription && (
                  <p className="pdm-subtitle">{displayDescription}</p>
                )}
                {(displaySpeed || displayCode) && (
                  <div className="pdm-meta-pills">
                    {displaySpeed && <span className="pdm-meta-pill">{displaySpeed}</span>}
                    {displayCode && <span className="pdm-meta-pill">{displayCode}</span>}
                  </div>
                )}
              </div>
            </div>

            <div className="pdm-price-card">
              <div className="pdm-price-amount">
                {displayPrice > 0
                  ? `Rs. ${displayPrice.toLocaleString()}`
                  : t('packageModal.standardTariff', 'Standard Tariff')}
                {displayPrice > 0 && (
                  <span className="pdm-price-unit">{t('catalog.card.perMo', '/mo')}</span>
                )}
              </div>
              <div className="pdm-install-fee">
                {t('packageModal.oneTimeSetup', 'Installation:')}{' '}
                {displayInstallFee === 0
                  ? t('productDetails.free', 'Free')
                  : `Rs. ${displayInstallFee.toLocaleString()}`}
              </div>
            </div>
          </div>
        </header>

        {/* ── 2. Tabs ── */}
        <nav className="pdm-tabs" role="tablist" aria-label="Package detail sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`pdm-tab${activeTab === 'overview' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <Layers size={15} aria-hidden="true" />
            <span>{t('packageModal.overviewTab', 'Overview & Highlights')}</span>
          </button>

          {hasChannelLineup && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lineup'}
              className={`pdm-tab${activeTab === 'lineup' ? ' is-active' : ''}`}
              onClick={() => setActiveTab('lineup')}
            >
              <Tv size={15} aria-hidden="true" />
              <span>
                {t('packageModal.channelLineupTab', {
                  count: totalChannelsCount,
                  defaultValue: `Channel Lineup (${totalChannelsCount})`,
                })}
              </span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'specs'}
            className={`pdm-tab${activeTab === 'specs' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('specs')}
          >
            <FileText size={15} aria-hidden="true" />
            <span>{t('packageModal.specsTab', 'Specifications & Terms')}</span>
          </button>
        </nav>

        {/* ── 3. Body Content ── */}
        <div className="pdm-body">
          {loading ? (
            <div className="pdm-loading" role="status" aria-live="polite">
              <div className="pdm-spinner" />
              <span>{t('packageModal.loadingDetails', 'Loading package specifications...')}</span>
            </div>
          ) : (
            <>
              {fetchError && (
                <div className="pdm-alert pdm-alert-error" role="alert">
                  <div className="pdm-alert-left">
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
                    <span>{fetchError}</span>
                  </div>
                  <button
                    type="button"
                    className="pdm-retry-btn"
                    onClick={() => setRetryTick((prev) => prev + 1)}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>{t('common.retry', 'Retry')}</span>
                  </button>
                </div>
              )}

              {!fetchError && notice && (
                <div className="pdm-alert pdm-alert-info">
                  <div className="pdm-alert-left">
                    <Info size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
                    <span>{notice}</span>
                  </div>
                </div>
              )}

              {activeTab === 'overview' && (
                <>
                  <div>
                    <h3 className="pdm-section-heading">
                      {t('packageModal.summaryHeading', 'Package Summary')}
                    </h3>
                    <div className="pdm-facts-grid">
                      {quickFacts.map((fact) => {
                        const Icon = fact.icon;
                        return (
                          <div key={fact.label} className="pdm-fact-card">
                            <Icon size={17} className="pdm-fact-icon" aria-hidden="true" />
                            <div>
                              <div className="pdm-fact-label">{fact.label}</div>
                              <div className="pdm-fact-value">{fact.value}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {featureHighlights.length > 0 && (
                    <div>
                      <h3 className="pdm-section-heading">
                        {t('packageModal.highlightsHeading', 'Included Features & Benefits')}
                      </h3>
                      <div className="pdm-features-grid">
                        {featureHighlights.map((feat, idx) => (
                          <div key={idx} className="pdm-feature-item">
                            <span className="pdm-feature-check" aria-hidden="true">
                              <Check size={12} />
                            </span>
                            <span>{String(feat).replace(/^[✓✔]\s*/, '')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'lineup' && hasChannelLineup && (
                <>
                  <div className="pdm-channel-toolbar">
                    <div className="pdm-search-wrap">
                      <Search size={15} className="pdm-search-icon" aria-hidden="true" />
                      <input
                        type="text"
                        className="pdm-search-input"
                        placeholder={t('packageModal.searchChannelsPlaceholder', 'Search channels by name or genre...')}
                        value={channelSearch}
                        onChange={(e) => setChannelSearch(e.target.value)}
                      />
                    </div>

                    <div className="pdm-genre-pills">
                      {['All', 'Entertainment', 'News', 'Tamil', 'Add-on'].map((genre) => (
                        <button
                          key={genre}
                          type="button"
                          className={`pdm-genre-pill${activeGenre === genre ? ' is-active' : ''}`}
                          onClick={() => setActiveGenre(genre)}
                        >
                          {genre === 'All' ? `All (${channels.length})` : genre}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ fontSize: '0.78rem', color: 'var(--grey-600)', fontWeight: 600 }}>
                    {t('packageModal.showingChannels', {
                      count: filteredChannels.length,
                      defaultValue: `Showing ${filteredChannels.length} of ${channels.length} channels`,
                    })}
                  </div>

                  {filteredChannels.length === 0 ? (
                    <div
                      style={{
                        background: 'var(--grey-50)',
                        borderRadius: 'var(--radius)',
                        padding: '1.75rem',
                        textAlign: 'center',
                        border: '1px solid var(--grey-200)',
                        color: 'var(--grey-600)',
                        fontWeight: 600,
                      }}
                    >
                      {t('packageModal.noChannelsFound', {
                        query: channelSearch,
                        defaultValue: `No channels match "${channelSearch}".`,
                      })}
                    </div>
                  ) : (
                    <div className="pdm-channel-grid">
                      {filteredChannels.map((ch) => (
                        <div key={ch.id} className="pdm-channel-card">
                          <div className="pdm-channel-logo" style={{ backgroundColor: ch.bg }}>
                            {ch.logoText}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="pdm-channel-name" title={ch.name}>
                              {ch.name}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem' }}>
                              <span style={{ fontSize: '0.73rem', color: 'var(--grey-600)', fontWeight: 600 }}>
                                {ch.genre}
                              </span>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  color: ch.isAddOn ? 'var(--amber-700)' : 'var(--green-700)',
                                  backgroundColor: ch.isAddOn ? 'var(--amber-100)' : 'var(--green-100)',
                                  padding: '0.06rem 0.4rem',
                                  borderRadius: 'var(--radius-sm)',
                                }}
                              >
                                {ch.isAddOn ? ch.price : ch.res}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'specs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                  {(fixedFields.length > 0 || featureMapEntries.length > 0) && (
                    <div>
                      <h3 className="pdm-section-heading">
                        {t('packageModal.tariffsHeading', 'Specifications & Service Terms')}
                      </h3>
                      <div className="pdm-facts-grid">
                        {featureMapEntries.map(([key, value]) => (
                          <div key={`feat-${key}`} className="pdm-fact-card">
                            <div>
                              <div className="pdm-fact-label">{key}</div>
                              <div className="pdm-fact-value">{String(value)}</div>
                            </div>
                          </div>
                        ))}
                        {fixedFields.map((ff, idx) => (
                          <div key={`ff-${idx}`} className="pdm-fact-card">
                            <div>
                              <div className="pdm-fact-label">{ff.name}</div>
                              <div className="pdm-fact-value">{String(ff.value)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {specTables.length > 0 &&
                    specTables.map((tbl, idx) => (
                      <div key={idx} className="pdm-table-wrap">
                        {tbl.title && <div className="pdm-table-title">{tbl.title}</div>}
                        {Array.isArray(tbl.rows) && tbl.rows.length > 0 && (
                          <table className="pdm-table">
                            {Array.isArray(tbl.columns) && tbl.columns.length > 0 && (
                              <thead>
                                <tr>
                                  {tbl.columns.map((col, cIdx) => (
                                    <th key={cIdx}>{col}</th>
                                  ))}
                                </tr>
                              </thead>
                            )}
                            <tbody>
                              {tbl.rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {(Array.isArray(row) ? row : Object.values(row || {})).map((cell, cellIdx) => (
                                    <td key={cellIdx}>{String(cell ?? '')}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ))}

                  {fixedFields.length === 0 && featureMapEntries.length === 0 && specTables.length === 0 && (
                    <div
                      style={{
                        background: 'var(--grey-50)',
                        border: '1px solid var(--grey-200)',
                        borderRadius: 'var(--radius)',
                        padding: '1rem 1.15rem',
                        color: 'var(--grey-700)',
                        fontSize: '0.88rem',
                        lineHeight: 1.55,
                      }}
                    >
                      {t(
                        'packageModal.noAdditionalSpecs',
                        'Additional specification tables were not published for this package. Pricing and installation charges follow official SLTMobitel terms at checkout.'
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ── 4. Sticky Footer ── */}
        <footer className="pdm-footer">
          <div className="pdm-footer-summary">
            <span className="pdm-footer-price">
              {displayPrice > 0
                ? `Rs. ${displayPrice.toLocaleString()}${t('catalog.card.perMo', '/mo')}`
                : displayName}
            </span>
            <span className="pdm-footer-note">
              {t('packageModal.oneTimeSetup', 'Installation:')}{' '}
              {displayInstallFee === 0
                ? t('productDetails.free', 'Free')
                : `Rs. ${displayInstallFee.toLocaleString()}`}
            </span>
          </div>

          <div className="pdm-footer-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {t('common.close', 'Close')}
            </button>

            {(onSelectPackage || onRemovePackage) && (
              <button
                type="button"
                className={`btn ${isInCart ? 'btn-secondary' : 'btn-primary'}`}
                disabled={disabled}
                onClick={() => {
                  if (disabled) return;
                  if (isInCart && onRemovePackage) {
                    onRemovePackage(detailsData || product);
                  } else if (onSelectPackage) {
                    onSelectPackage(detailsData || product);
                  }
                  onClose?.();
                }}
              >
                {disabled ? (
                  <span>{disabledReason}</span>
                ) : isInCart ? (
                  <>
                    <Check size={16} aria-hidden="true" />
                    <span>{t('packageModal.removeFromCart', 'Remove from Cart')}</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart size={16} aria-hidden="true" />
                    <span>{t('catalog.card.addToCart', 'Add to Cart')}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
}
