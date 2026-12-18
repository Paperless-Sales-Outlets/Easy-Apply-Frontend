import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FiZap,
  FiArrowRight,
  FiCheckCircle,
  FiCreditCard,
  FiCamera,
  FiHome,
  FiPackage,
  FiChevronRight,
  FiPhoneCall,
  FiShield,
  FiGlobe,
  FiWifi,
  FiUserCheck,
  FiTv,
  FiMapPin,
  FiHeadphones,
} from 'react-icons/fi';
import sltLogo from '../../assets/slt-logo.png';
import './LandingPage.css';
import { isAuthenticated } from '../../shared/utils/authSession';

const heroContainerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
    },
  },
};

const heroItemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: [0.16, 1, 0.3, 1] },
  },
};

/** Public landing page shown to signed-out visitors. */
export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isUserAuthenticated = isAuthenticated();
  const [phraseIndex, setPhraseIndex] = useState(0);

  const heroPhrases = [
    t('landing.heroPhrase1', 'Your connection,'),
    t('landing.heroPhrase2', 'just a few taps away.'),
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setPhraseIndex((prev) => (prev === 0 ? 1 : 0));
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  const handleStartApplication = () => {
    // If already signed in, go straight to product catalog / new connection
    if (isUserAuthenticated) {
      navigate('/new-connection/products');
    } else {
      // Direct user to entry verification gateway, targeting the new connection flow
      navigate('/login', { state: { from: '/new-connection/products' } });
    }
  };

  const handleTrackApplication = () => {
    // Signed-out visitors sign in first, then land on the status page.
    if (isUserAuthenticated) {
      navigate('/check-status');
    } else {
      navigate('/login', { state: { from: '/check-status' } });
    }
  };

  const globeNodes = [
    { id: 'tl', Icon: FiWifi, label: t('landing.nodeFibre', 'Fibre'), tone: 'cyan' },
    { id: 'ml', Icon: FiUserCheck, label: t('landing.nodeKyc', 'AI eKYC'), tone: 'emerald' },
    { id: 'bl', Icon: FiCreditCard, label: t('landing.nodePay', 'Secure Pay'), tone: 'sky' },
    { id: 'tr', Icon: FiTv, label: t('landing.nodeTv', 'PEO TV'), tone: 'emerald' },
    { id: 'mr', Icon: FiMapPin, label: t('landing.nodeTrack', 'Live Track'), tone: 'cyan' },
    { id: 'br', Icon: FiHeadphones, label: t('landing.nodeSupport', '24/7 Help'), tone: 'teal' },
  ];

  return (
    <div className="landing-root">
      {/* ── LEFT HERO BRAND PANEL ───────────────────────────────── */}
      <section className="landing-hero">
        {/* Clean Ambient Aurora & Edge-Faded Dot Grid Backdrop */}
        <div className="landing-ambient-bg" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
          <div className="ambient-dot-grid" />
        </div>

        {/* Background Connected Digital Globe + Floating Glass Service Cards */}
        <div className="landing-globe-stage" aria-hidden="true">
          <svg
            className="globe-connectors-svg"
            viewBox="0 0 800 800"
            preserveAspectRatio="xMidYMid slice"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="globeBeamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0.85" />
              </linearGradient>
            </defs>

            {/* Base subtle dashed connectors radiating from background globe center (480, 392) */}
            <path d="M 480,392 Q 490,210 530,90" className="globe-connector-base" />
            <path d="M 480,392 Q 610,240 695,140" className="globe-connector-base" />
            <path d="M 480,392 Q 290,340 110,368" className="globe-connector-base" />
            <path d="M 480,392 Q 615,390 715,396" className="globe-connector-base" />
            <path d="M 480,392 Q 320,560 165,675" className="globe-connector-base" />
            <path d="M 480,392 Q 600,565 685,685" className="globe-connector-base" />

            {/* Animated optical data pulses flowing from center hub */}
            <path d="M 480,392 Q 490,210 530,90" className="globe-beam-pulse globe-beam-1" stroke="url(#globeBeamGrad)" />
            <path d="M 480,392 Q 610,240 695,140" className="globe-beam-pulse globe-beam-2" stroke="url(#globeBeamGrad)" />
            <path d="M 480,392 Q 290,340 110,368" className="globe-beam-pulse globe-beam-3" stroke="url(#globeBeamGrad)" />
            <path d="M 480,392 Q 615,390 715,396" className="globe-beam-pulse globe-beam-4" stroke="url(#globeBeamGrad)" />
            <path d="M 480,392 Q 320,560 165,675" className="globe-beam-pulse globe-beam-5" stroke="url(#globeBeamGrad)" />
            <path d="M 480,392 Q 600,565 685,685" className="globe-beam-pulse globe-beam-6" stroke="url(#globeBeamGrad)" />
          </svg>

          {/* Center Luminous Digital Globe */}
          <div className="globe-core-wrap">
            <div className="globe-aura" />
            <div className="globe-orbit-ring globe-orbit-ring-1" />
            <div className="globe-orbit-ring globe-orbit-ring-2" />

            <svg
              className="globe-sphere-svg"
              viewBox="0 0 160 160"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <radialGradient id="globeSphereFill" cx="38%" cy="32%" r="70%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
                  <stop offset="45%" stopColor="#04567a" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#021b3a" stopOpacity="0.95" />
                </radialGradient>
                <clipPath id="globeClip">
                  <circle cx="80" cy="80" r="68" />
                </clipPath>
              </defs>

              {/* Outer sphere shell */}
              <circle
                cx="80"
                cy="80"
                r="68"
                fill="url(#globeSphereFill)"
                stroke="rgba(56, 189, 248, 0.45)"
                strokeWidth="1.25"
              />

              {/* Latitude & rotating meridian wireframe clipped to sphere */}
              <g clipPath="url(#globeClip)">
                <ellipse cx="80" cy="80" rx="68" ry="18" stroke="rgba(148, 224, 255, 0.28)" strokeWidth="1" />
                <ellipse cx="80" cy="54" rx="58" ry="13" stroke="rgba(148, 224, 255, 0.2)" strokeWidth="0.9" />
                <ellipse cx="80" cy="106" rx="58" ry="13" stroke="rgba(74, 222, 128, 0.22)" strokeWidth="0.9" />

                <g className="globe-meridian-spin">
                  <ellipse cx="80" cy="80" rx="46" ry="68" stroke="rgba(56, 189, 248, 0.28)" strokeWidth="1" />
                  <ellipse cx="80" cy="80" rx="22" ry="68" stroke="rgba(74, 222, 128, 0.28)" strokeWidth="1" />
                  <line x1="80" y1="12" x2="80" y2="148" stroke="rgba(186, 230, 253, 0.22)" strokeWidth="0.9" />
                  {/* Glowing constellation nodes on globe surface */}
                  <circle cx="52" cy="56" r="2.2" fill="#38bdf8" />
                  <circle cx="110" cy="60" r="2.4" fill="#4ade80" />
                  <circle cx="62" cy="104" r="2" fill="#4ade80" />
                  <circle cx="104" cy="108" r="2.2" fill="#38bdf8" />
                  <circle cx="42" cy="82" r="1.8" fill="#bae6fd" />
                  <circle cx="118" cy="84" r="1.8" fill="#86efac" />
                </g>
              </g>
            </svg>
          </div>

          {/* 6 Floating Glass Service Cards */}
          {globeNodes.map((node) => {
            const NodeIcon = node.Icon;
            return (
              <div key={node.id} className={`globe-float-card node-${node.id} tone-${node.tone}`}>
                <span className="globe-card-icon">
                  <NodeIcon size={14} />
                </span>
                <span className="globe-card-label">{node.label}</span>
              </div>
            );
          })}
        </div>

        <motion.div
          className="landing-hero-content"
          variants={heroContainerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Brand Logo Badge */}
          <motion.div className="landing-brand-badge" variants={heroItemVariants}>
            <img src={sltLogo} alt="SLTMobitel - The Connection" className="landing-brand-logo" />
          </motion.div>

          {/* 100% Online Live Pill */}
          <motion.div className="landing-live-pill" variants={heroItemVariants}>
            <span className="landing-live-dot" aria-hidden="true" />
            <span>{t('landing.livePill', 'New connections · 100% online')}</span>
          </motion.div>

          {/* Main Hero Headline - Alternating Two-Phase Cycle (Guaranteed No-Overlap) */}
          <motion.h1 className="landing-hero-title landing-cycle-title" variants={heroItemVariants}>
            <AnimatePresence mode="wait">
              <motion.span
                key={phraseIndex}
                initial={{ opacity: 0, y: 16, filter: 'blur(5px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -16, filter: 'blur(5px)' }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className={`landing-phrase ${phraseIndex === 1 ? 'landing-gradient-text' : 'phrase-lead'}`}
              >
                {heroPhrases[phraseIndex]}
              </motion.span>
            </AnimatePresence>
          </motion.h1>

          {/* Subtitle */}
          <motion.p className="landing-hero-desc" variants={heroItemVariants}>
            {t('landing.heroSubtitle', 'Apply for a new connection, manage your services and track requests - all in one secure place.')}
          </motion.p>

          {/* 2 KPI Feature Metric Cards */}
          <motion.div className="landing-kpi-grid" variants={heroItemVariants}>
            <div className="landing-kpi-card">
              <span className="landing-kpi-val">{t('landing.kpiZeroVal', 'Zero')}</span>
              <span className="landing-kpi-label">{t('landing.kpiZeroLabel', 'paper forms or queues')}</span>
            </div>
            <div className="landing-kpi-card">
              <span className="landing-kpi-val">{t('landing.kpiAlwaysVal', '24/7')}</span>
              <span className="landing-kpi-label">{t('landing.kpiAlwaysLabel', 'apply & track anytime')}</span>
            </div>
          </motion.div>

          {/* Consolidated 2x2 Trust Features Grid */}
          <motion.div className="landing-trust-grid" variants={heroItemVariants}>
            <div className="landing-trust-item">
              <FiCheckCircle size={17} className="landing-trust-check" aria-hidden="true" />
              <span>{t('landing.trust1', 'No password needed')}</span>
            </div>
            <div className="landing-trust-item">
              <FiCheckCircle size={17} className="landing-trust-check" aria-hidden="true" />
              <span>{t('landing.trust2', 'No Teleshop visit required')}</span>
            </div>
            <div className="landing-trust-item">
              <FiCheckCircle size={17} className="landing-trust-check" aria-hidden="true" />
              <span>{t('landing.trust3', 'Save & continue anytime')}</span>
            </div>
            <div className="landing-trust-item">
              <FiCheckCircle size={17} className="landing-trust-check" aria-hidden="true" />
              <span>{t('landing.trust4', 'SLT secure payment gateway')}</span>
            </div>
          </motion.div>

          {/* Copyright Footer */}
          <footer className="landing-hero-footer">
            {t('landing.heroFooter', '© 2026 SLT-Mobitel · The National ICT Solutions Provider')}
          </footer>
        </motion.div>
      </section>

      {/* ── RIGHT INTERACTIVE ACTION HUB ───────────────────────── */}
      <main className="landing-hub" style={{ position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            top: '1rem',
            right: '1.25rem',
            zIndex: 20,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            backgroundColor: '#f8fafc',
            padding: '0.35rem 0.65rem',
            borderRadius: '9999px',
            border: '1px solid #cbd5e1',
          }}
        >
          <FiGlobe style={{ color: '#0056a2' }} size={14} />
          <select
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            aria-label={t('nav.language', 'Language')}
            style={{
              border: 'none',
              backgroundColor: 'transparent',
              outline: 'none',
              fontSize: '0.82rem',
              fontWeight: 600,
              color: '#0f172a',
              cursor: 'pointer',
            }}
          >
            <option value="en">English</option>
            <option value="si">සිංහල</option>
            <option value="ta">தமிழ்</option>
          </select>
        </div>

        <motion.div
          className="landing-action-card"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="landing-card-category">{t('landing.cardCategory', 'New Connection')}</span>
          <h2 className="landing-card-title">{t('landing.cardTitle', "Let's get you connected")}</h2>
          <p className="landing-card-subtitle">
            {t('landing.cardSubtitle', 'Start a new application or pick up right where you left off.')}
          </p>

          {/* Primary CTA Button */}
          <motion.button
            type="button"
            className="landing-start-btn"
            onClick={handleStartApplication}
            id="btn-start-application"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
          >
            <div className="start-btn-icon" aria-hidden="true">
              <FiZap size={22} />
            </div>
            <div className="start-btn-text">
              <span className="start-btn-title">
                {isUserAuthenticated ? t('landing.continueApp', 'Continue application') : t('landing.startApp', 'Start new application')}
              </span>
            </div>
            <div className="start-btn-arrow" aria-hidden="true">
              <FiArrowRight size={18} />
            </div>
          </motion.button>

          {/* Clear Continuity Notice with High Contrast */}
          <p className="landing-continuity-notice">
            {t('landing.continuityNotice', 'Already started? Enter your mobile number to pick up right where you left off — your progress is automatically saved.')}
          </p>

          {/* "HAVE THESE READY" Checklist Box */}
          <div className="landing-checklist-box">
            <span className="checklist-heading">{t('landing.checklistHeading', 'Have these ready')}</span>
            <div className="checklist-grid">
              <div className="checklist-item">
                <div className="checklist-icon-wrap" aria-hidden="true">
                  <FiCreditCard size={16} />
                </div>
                <span>{t('landing.checklistNic', 'Your NIC (front & back)')}</span>
              </div>
              <div className="checklist-item">
                <div className="checklist-icon-wrap" aria-hidden="true">
                  <FiCamera size={16} />
                </div>
                <span>{t('landing.checklistCamera', 'Phone or laptop with a camera')}</span>
              </div>
              <div className="checklist-item">
                <div className="checklist-icon-wrap" aria-hidden="true">
                  <FiHome size={16} />
                </div>
                <span>{t('landing.checklistAddress', 'Installation address')}</span>
              </div>
              <div className="checklist-item">
                <div className="checklist-icon-wrap" aria-hidden="true">
                  <FiCreditCard size={16} />
                </div>
                <span>{t('landing.checklistCard', 'Card for the connection fee')}</span>
              </div>
            </div>
          </div>

          {/* "Track my application" Quick Card */}
          <div
            className="landing-track-card"
            onClick={handleTrackApplication}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleTrackApplication(); }}
            id="card-track-application"
          >
            <div className="track-icon-badge" aria-hidden="true">
              <FiPackage size={20} />
            </div>
            <div className="track-card-text">
              <span className="track-card-title">{t('landing.trackTitle', 'Track my application')}</span>
              <p className="track-card-sub">{t('landing.trackSub', 'Check the status of a submitted application')}</p>
            </div>
            <FiChevronRight size={18} color="#94a3b8" aria-hidden="true" />
          </div>

          {/* Support and Protected Connection Footer */}
          <div className="landing-support-footer">
            <a href="tel:1212" className="support-item">
              <FiPhoneCall size={14} aria-hidden="true" />
              <span>{t('landing.needHelpCall', 'Need help? Call 1212')}</span>
            </a>
            <div className="support-item">
              <FiShield size={14} aria-hidden="true" />
              <span>{t('landing.protectedConnection', 'Protected connection')}</span>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
