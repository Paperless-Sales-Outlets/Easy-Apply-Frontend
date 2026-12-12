import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiPhone,
  FiMail,
  FiMessageCircle,
  FiClock,
  FiChevronDown,
  FiChevronUp,
  FiExternalLink,
  FiMapPin,
  FiHelpCircle,
  FiShield,
  FiWifi,
  FiTv,
  FiFileText,
  FiDollarSign,
} from 'react-icons/fi';

/* ── FAQ Data ─────────────────────────────────────────────────────────────── */
const FAQ_CATEGORIES = [
  {
    category: 'New Connections',
    icon: <FiWifi size={18} />,
    items: [
      {
        q: 'How do I apply for a new connection?',
        a: 'Navigate to the Home page, select "New Connection" from Our Services, and follow the step-by-step wizard. You will need your NIC, address details, and a contact number.',
      },
      {
        q: 'What documents are required for a new connection?',
        a: 'You will need a valid NIC or Passport, proof of address (utility bill or Grama Niladhari certificate), and a recent passport-size photograph.',
      },
      {
        q: 'How long does installation take?',
        a: 'Standard FTTH installations are typically completed within 3–5 working days from application approval. LTE connections may be activated within 24 hours.',
      },
    ],
  },
  {
    category: 'Billing & Payments',
    icon: <FiDollarSign size={18} />,
    items: [
      {
        q: 'How can I pay my bill online?',
        a: 'You can pay your bill through the SLTMobitel self-care portal, or via banking apps that support SLT bill payments. Visit myslt.slt.lk for online payments.',
      },
      {
        q: 'How do I request a refund?',
        a: 'Go to Our Services → Refund Request and fill out the application form. Refunds are typically processed within 14 working days.',
      },
      {
        q: 'What are the installation fees?',
        a: 'Installation fees vary by package and connection type. You can view the exact fee for each product on the Products page before adding to cart.',
      },
    ],
  },
  {
    category: 'Broadband & Internet',
    icon: <FiShield size={18} />,
    items: [
      {
        q: 'My internet speed is slow. What should I do?',
        a: 'Try restarting your router first. If the issue persists, check for any service outages in your area via our status page, or contact our support team at 1212.',
      },
      {
        q: 'Can I upgrade my broadband package?',
        a: 'Yes! Use the Package Migration service from Our Services to upgrade or change your current package. The change is typically applied within 24 hours.',
      },
      {
        q: 'What is the Fair Usage Policy (FUP)?',
        a: 'After exceeding your monthly data allowance, speeds may be reduced for the remainder of the billing cycle. Unlimited packages are not subject to FUP.',
      },
    ],
  },
  {
    category: 'PEO TV',
    icon: <FiTv size={18} />,
    items: [
      {
        q: 'How do I subscribe to PEO TV?',
        a: 'You can add PEO TV to your existing SLT connection by selecting a PEO TV package from our Products page and completing the application.',
      },
      {
        q: 'Can I watch PEO TV on my mobile device?',
        a: 'Yes, PEO TV Go allows you to stream content on your mobile phone or tablet. Download the PEO TV Go app from your app store.',
      },
    ],
  },
  {
    category: 'Account & Services',
    icon: <FiFileText size={18} />,
    items: [
      {
        q: 'How do I check my application status?',
        a: 'Navigate to "Application Status" from the top menu bar and enter your reference number to track your application in real-time.',
      },
      {
        q: 'Can I transfer my connection to someone else?',
        a: 'Yes, use the Transfer (Change of Ownership) service from Our Services. Both parties will need to provide valid identification documents.',
      },
      {
        q: 'How do I temporarily suspend my service?',
        a: 'Use the Service Vacation option from Our Services. You can suspend your service for up to 6 months with reduced monthly charges.',
      },
    ],
  },
];

/* ── Contact Cards ────────────────────────────────────────────────────────── */
const CONTACT_CHANNELS = [
  {
    title: 'Call Us',
    description: 'Speak with our support team',
    detail: '1212 (Toll-free)',
    detailSecondary: '+94 11 230 0300',
    icon: <FiPhone size={24} />,
    color: 'var(--blue-600)',
    bgColor: 'var(--blue-50)',
  },
  {
    title: 'Email Us',
    description: 'Get a response within 24 hours',
    detail: 'support@slt.lk',
    detailSecondary: 'info@slt.lk',
    icon: <FiMail size={24} />,
    color: 'var(--blue-600)',
    bgColor: 'var(--blue-50)',
  },
  {
    title: 'Live Chat',
    description: 'Chat with our virtual assistant',
    detail: 'Available 24/7',
    detailSecondary: 'via SLTMobitel App',
    icon: <FiMessageCircle size={24} />,
    color: 'var(--blue-600)',
    bgColor: 'var(--blue-50)',
  },
  {
    title: 'Visit Us',
    description: 'Walk into any SLT branch',
    detail: 'Find nearest branch',
    detailSecondary: 'Mon–Fri: 8:30 AM – 4:30 PM',
    icon: <FiMapPin size={24} />,
    color: 'var(--blue-600)',
    bgColor: 'var(--blue-50)',
  },
];

/* ── Accordion Item ───────────────────────────────────────────────────────── */
function AccordionItem({ question, answer, isOpen, onToggle }) {
  return (
    <div
      style={{
        backgroundColor: 'var(--paper)',
        borderRadius: 'var(--radius-lg)',
        border: `1px solid ${isOpen ? '#c3dcf5' : '#dfe5ee'}`,
        overflow: 'hidden',
        transition: 'border-color 0.2s',
      }}
    >
      <button
        onClick={onToggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          padding: '1rem 1.25rem',
          border: 'none',
          background: isOpen ? '#f6f8fb' : 'transparent',
          cursor: 'pointer',
          textAlign: 'left',
          fontSize: '0.92rem',
          fontWeight: 600,
          color: isOpen ? '#0056a2' : '#26344b',
          transition: 'all 0.2s',
          gap: '1rem',
        }}
      >
        <span>{question}</span>
        {isOpen ? <FiChevronUp size={18} /> : <FiChevronDown size={18} />}
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ overflow: 'hidden' }}
          >
            <div
              style={{
                padding: '0 1.25rem 1rem',
                fontSize: '0.87rem',
                color: 'var(--grey-700)',
                lineHeight: 1.7,
              }}
            >
              {answer}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Main Page ────────────────────────────────────────────────────────────── */
export default function HelpSupportPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [openItems, setOpenItems] = useState({});
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0);

  const toggleItem = (key) => {
    setOpenItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const faqCategories = FAQ_CATEGORIES.map((cat, cIdx) => ({
    ...cat,
    label: t(`help.faq.cat${cIdx}.title`, cat.category),
    items: cat.items.map((item, iIdx) => ({
      q: t(`help.faq.cat${cIdx}.q${iIdx}`, item.q),
      a: t(`help.faq.cat${cIdx}.a${iIdx}`, item.a),
    })),
  }));

  const contactChannels = CONTACT_CHANNELS.map((ch, idx) => ({
    ...ch,
    title: t(`help.contact.c${idx}.title`, ch.title),
    description: t(`help.contact.c${idx}.desc`, ch.description),
    detail: t(`help.contact.c${idx}.detail`, ch.detail),
    detailSecondary: t(`help.contact.c${idx}.detailSecondary`, ch.detailSecondary),
  }));

  const activeFaq = faqCategories[activeCategoryIdx] || faqCategories[0];

  return (
    <div style={{ backgroundColor: 'var(--page-bg)', minHeight: '100vh', paddingBottom: '4rem' }}>
      <div style={{ maxWidth: 'var(--page-max)', margin: '0 auto', padding: '2rem var(--page-gutter)' }}>

        {/* ── Page Header ──────────────────────────────────────────────── */}
        <div style={{ marginBottom: '2.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
            <h1 style={{ margin: 0, fontSize: '1.8rem', fontWeight: 700, color: '#131f33' }}>
              {t('nav.help', 'Help & Support')}
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: '0.95rem', color: '#3b4a61', maxWidth: '600px' }}>
            {t('help.subtitle', 'Find answers to your questions, get in touch with our support team, or browse our knowledge base.')}
          </p>
        </div>

        {/* ── Contact Cards ────────────────────────────────────────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
            gap: '1.25rem',
            marginBottom: '3rem',
          }}
        >
          {contactChannels.map((channel) => (
            <div
              key={channel.title}
              style={{
                backgroundColor: 'var(--paper)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.5rem',
                boxShadow: 'var(--shadow-md)',
                border: '1px solid var(--grey-100)',
                display: 'flex',
                gap: '1rem',
                alignItems: 'flex-start',
                transition: 'transform 0.2s, box-shadow 0.2s',
                cursor: 'default',
                position: 'relative',
                overflow: 'hidden',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-3px)';
                e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.08)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 2px 12px rgba(0,0,0,0.04)';
              }}
            >
              {/* Top accent bar */}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '3px',
                  background: channel.color,
                }}
              />
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: 'var(--radius-lg)',
                  backgroundColor: channel.bgColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: channel.color,
                  flexShrink: 0,
                }}
              >
                {channel.icon}
              </div>
              <div>
                <h3 style={{ margin: '0 0 0.25rem', fontSize: '1rem', fontWeight: 700, color: '#131f33' }}>
                  {channel.title}
                </h3>
                <p style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', color: '#3b4a61' }}>
                  {channel.description}
                </p>
                <p style={{ margin: '0 0 0.15rem', fontSize: '0.9rem', fontWeight: 600, color: channel.color }}>
                  {channel.detail}
                </p>
                <p style={{ margin: 0, fontSize: '0.78rem', color: '#3b4a61' }}>
                  {channel.detailSecondary}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* ── FAQ Section ──────────────────────────────────────────────── */}
        <div style={{ marginBottom: '3rem' }}>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#131f33', marginBottom: '1.5rem' }}>
            <FiHelpCircle size={20} style={{ marginRight: '0.5rem', verticalAlign: 'text-bottom' }} />
            {t('help.faqTitle', 'Frequently Asked Questions')}
          </h2>

          {/* Category Tabs */}
          <div
            style={{
              display: 'flex',
              gap: '0.5rem',
              overflowX: 'auto',
              paddingBottom: '0.75rem',
              marginBottom: '1.25rem',
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {faqCategories.map((cat, idx) => (
              <button
                key={cat.category}
                onClick={() => setActiveCategoryIdx(idx)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.55rem 1rem',
                  borderRadius: '9999px',
                  border: activeCategoryIdx === idx ? '2px solid #0056a2' : '1px solid #dfe5ee',
                  backgroundColor: activeCategoryIdx === idx ? '#f1f7fd' : '#ffffff',
                  color: activeCategoryIdx === idx ? '#0056a2' : '#3b4a61',
                  fontWeight: activeCategoryIdx === idx ? 700 : 500,
                  fontSize: '0.83rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s',
                  flexShrink: 0,
                }}
              >
                {cat.icon}
                {cat.label}
              </button>
            ))}
          </div>

          {/* FAQ Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {activeFaq &&
              activeFaq.items.map((item, idx) => {
                const key = `${activeCategoryIdx}-${idx}`;
                return (
                  <AccordionItem
                    key={key}
                    question={item.q}
                    answer={item.a}
                    isOpen={!!openItems[key]}
                    onToggle={() => toggleItem(key)}
                  />
                );
              })}
          </div>
        </div>

        {/* ── Quick Links ──────────────────────────────────────────────── */}
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#131f33', marginBottom: '1.25rem' }}>
            {t('help.quickLinksTitle', 'Quick Links')}
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
              gap: '1rem',
              maxWidth: '80%',
              margin: '0 auto',
            }}
          >
            {[
              { label: t('help.linkStatus', 'Check Application Status'), desc: t('help.linkStatusDesc', 'Track your service requests in real-time'), path: '/check-status' },
              { label: t('help.linkProducts', 'Browse Products'), desc: t('help.linkProductsDesc', 'Explore our broadband, voice and PEO TV packages'), path: '/new-connection/products' },
            ].map((link) => (
              <div
                key={link.path}
                onClick={() => navigate(link.path)}
                role="button"
                tabIndex={0}
                aria-label={`${link.label}: ${link.desc}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(link.path);
                  }
                }}
                style={{
                  backgroundColor: 'var(--paper)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem 1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  border: '1px solid var(--grey-200)',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.06)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div>
                  <h4 style={{ margin: '0 0 0.25rem', fontSize: '0.95rem', fontWeight: 700, color: '#131f33' }}>
                    {link.label}
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#3b4a61' }}>{link.desc}</p>
                </div>
                <FiExternalLink size={18} style={{ color: '#0056a2', flexShrink: 0 }} />
              </div>
            ))}
          </div>
        </div>

        {/* ── Office Hours Banner ──────────────────────────────────────── */}
        <div
          style={{
            marginTop: '2.5rem',
            background: 'var(--blue-50)',
            border: '1px solid var(--blue-200)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.5rem 2rem',
            color: 'var(--grey-800)',
            display: 'flex',
            alignItems: 'center',
            gap: '1.5rem',
            flexWrap: 'wrap',
          }}
        >
          <FiClock size={28} style={{ flexShrink: 0, color: 'var(--blue-600)' }} />
          <div style={{ flex: 1, minWidth: '200px' }}>
            <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.1rem', fontWeight: 700, color: 'var(--grey-900)' }}>
              {t('help.hoursTitle', 'Customer Support Hours')}
            </h3>
            <p style={{ margin: 0, fontSize: '1rem', lineHeight: 1.7 }}>
              <strong>{t('help.hotlineLabel', 'Hotline (1212):')}</strong> {t('help.hotlineVal', '24 hours / 7 days')}<br />
              <strong>{t('help.branchLabel', 'Branch offices:')}</strong> {t('help.branchVal', 'Mon – Fri, 8:30 AM – 4:30 PM')}<br />
              <strong>{t('help.onlineLabel', 'Online support:')}</strong> {t('help.onlineVal', 'Available 24/7 via chat & email')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
