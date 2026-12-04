import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiUser,
  FiEdit3,
  FiSave,
  FiX,
  FiCreditCard,
  FiFileText,
  FiClock,
  FiCheckCircle,
  FiAlertCircle,
  FiChevronRight,
  FiChevronDown,
  FiEye,
  FiMessageSquare,
  FiDownload,
  FiBox,
  FiStar,
} from 'react-icons/fi';
import { useVerifiedContext } from '../components/verification';
import { getAuthUser, notifyAuthUpdated } from '../../shared/utils/authSession';
import api from '../../shared/utils/api';
import toast from 'react-hot-toast';
import InstallationReviewModal from '../components/InstallationReviewModal';
import sltlogoOnly from '../../assets/sltlogoOnly.png';


const SERVICE_TYPE_LABELS = {
  'new-connection': 'New Connection',
};

/**
 * Builds the profile from two sources:
 *   - `account`  the SLT connection, when the customer has one
 *   - `user`     the registered EasyApply account, captured at sign-up
 *
 * A customer who has just registered has no SLT connection yet, so their
 * details come entirely from `user` — without this they'd see an empty page
 * despite having typed everything in during sign-up. Connection data wins
 * where both exist, since SLT's records are authoritative.
 */
function accountToProfile(account, mobileNumber, user) {
  const pick = (...values) => values.find((v) => v !== undefined && v !== null && String(v).trim() !== '') || '';

  const street = pick(
    account?.address,
    account?.addressLine1,
    [user?.addressLine1, user?.addressLine2].filter(Boolean).join(', ')
  );

  return {
    // Identity — verified, not editable here
    fullName: pick(account?.fullName, account?.customerName, account?.nameFull, user?.name, user?.fullName, user?.nameFull),
    nic: pick(account?.nic, user?.NIC, user?.nic),
    dob: pick(account?.dob, user?.dob),
    gender: pick(account?.gender, user?.gender),
    nationality: pick(account?.nationality, user?.nationality, 'Sri Lankan'),
    phone: pick(account?.mobileNumber, account?.phoneNumber, user?.phone, mobileNumber),

    // Contact & address — editable
    email: pick(user?.email, account?.email),
    // Fall back to the verified mobile rather than showing NA — it is a
    // contact number we definitely hold.
    contactNumber: pick(user?.contactNumber, account?.telephone, account?.mobileNumber, user?.phone, mobileNumber),
    address: street,
    addressLine1: pick(account?.addressLine1, user?.addressLine1, account?.address),
    addressLine2: pick(account?.addressLine2, user?.addressLine2),
    city: pick(account?.city, user?.city),
    district: pick(account?.district, user?.district),
    postalCode: pick(account?.postalCode, user?.postalCode),
    preferredContact: pick(user?.preferredContact, 'SMS'),

    // SLT connection — only exists for customers who hold a product
    accountNumber: pick(account?.accountNumber),
    connectionType: pick(account?.serviceType, account?.package),
    packageName: pick(account?.packageName, account?.package),
    registeredDate: account?.registeredDate
      ? new Date(account.registeredDate).toISOString().split('T')[0]
      : '',
  };
}

// Fields the customer may change themselves. Name, NIC, date of birth and the
// OTP-verified mobile number are deliberately excluded: they're identity data,
// and the mobile number is the sign-in credential.
const EDITABLE_FIELDS = [
  'email',
  'contactNumber',
  'addressLine1',
  'addressLine2',
  'city',
  'district',
  'postalCode',
  'preferredContact',
];

/* ── Helpers ──────────────────────────────────────────────────────────────── */
function formatKey(key) {
  const result = key.replace(/([A-Z])/g, " $1");
  return result.charAt(0).toUpperCase() + result.slice(1);
}

const statusConfig = {
  approved: { label: 'Approved', color: '#047857', bg: '#ecfdf5', icon: <FiCheckCircle size={14} /> },
  pending: { label: 'Pending', color: '#b45309', bg: '#fffbeb', icon: <FiClock size={14} /> },
  rejected: { label: 'Rejected', color: '#b91c1c', bg: '#fef2f2', icon: <FiAlertCircle size={14} /> },
};

function InfoField({ label, value }) {
  return (
    <div style={{ marginBottom: '1.15rem' }}>
      <label
        style={{
          display: 'block',
          fontFamily: 'var(--font-body)',
          fontSize: '0.72rem',
          fontWeight: 600,
          color: 'var(--grey-500)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          marginBottom: '0.3rem',
        }}
      >
        {label}
      </label>
      <div
        style={{
          fontFamily: 'var(--font-body)',
          fontSize: '0.94rem',
          fontWeight: 600,
          color: 'var(--grey-900)',
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.4,
        }}
      >
        {value || <span style={{ color: 'var(--grey-400)', fontWeight: 500 }}>NA</span>}
      </div>
    </div>
  );
}

function ActionIconButton({ icon, label, onClick, color, hoverBg, borderColor, bgColor = '#ffffff' }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }}>
      {hovered && (
        <span
          role="tooltip"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 7px)',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#131f33',
            color: '#ffffff',
            fontFamily: 'var(--font-body)',
            fontSize: '0.72rem',
            fontWeight: 600,
            padding: '0.28rem 0.55rem',
            borderRadius: '6px',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            boxShadow: 'var(--shadow-md)',
            zIndex: 30,
          }}
        >
          {label}
        </span>
      )}
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '34px',
          height: '34px',
          borderRadius: 'var(--radius)',
          border: `1px solid ${hovered ? color : borderColor}`,
          backgroundColor: hovered ? hoverBg : bgColor,
          color,
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          boxShadow: 'var(--shadow-xs)',
        }}
      >
        {icon}
      </button>
    </div>
  );
}

function EditableField({ label, name, value, onChange, type = 'text' }) {
  return (
    <div style={{ marginBottom: '1.15rem' }}>
      <label
        htmlFor={name}
        style={{
          display: 'block',
          fontFamily: 'var(--font-body)',
          fontSize: '0.72rem',
          fontWeight: 600,
          color: 'var(--grey-500)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          marginBottom: '0.35rem',
        }}
      >
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        className="form-control"
        style={{
          width: '100%',
          padding: '0.65rem 0.85rem',
          border: '1px solid var(--grey-300)',
          borderRadius: 'var(--radius)',
          fontFamily: 'var(--font-body)',
          fontSize: '0.94rem',
          color: 'var(--grey-900)',
          fontWeight: 500,
          outline: 'none',
          transition: 'all 0.15s ease',
          boxSizing: 'border-box',
          backgroundColor: 'var(--paper)',
        }}
        onFocus={(e) => {
          e.target.style.borderColor = 'var(--blue-600)';
          e.target.style.boxShadow = '0 0 0 3px rgba(0, 86, 162, 0.12)';
        }}
        onBlur={(e) => {
          e.target.style.borderColor = 'var(--grey-300)';
          e.target.style.boxShadow = 'none';
        }}
      />
    </div>
  );
}

/* ── Main Page ────────────────────────────────────────────────────────────── */
export default function MyProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { mobileNumber, customerExists, selectedAccount, accountsList, switchAccount } = useVerifiedContext();
  const [authUser, setAuthUser] = useState(getAuthUser);
  const [isEditing, setIsEditing] = useState(false);
  const [profile, setProfile] = useState(() => accountToProfile(selectedAccount, mobileNumber, getAuthUser()));
  const [editDraft, setEditDraft] = useState(() => accountToProfile(selectedAccount, mobileNumber, getAuthUser()));
  const [saveError, setSaveError] = useState('');
  const [applications, setApplications] = useState([]);
  const [loadingApplications, setLoadingApplications] = useState(true);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [selectedAppForView, setSelectedAppForView] = useState(null);
  const [selectedAppForComments, setSelectedAppForComments] = useState(null);
  const [selectedAppForReview, setSelectedAppForReview] = useState(null);

  // Re-sync whenever the SLT account or the registered user changes
  useEffect(() => {
    const mapped = accountToProfile(selectedAccount, mobileNumber, authUser);
    setProfile(mapped);
    setEditDraft(mapped);
  }, [selectedAccount, mobileNumber, authUser]);

  // Pull fresh customer profile from backend on mount so OCR and database updates reflect immediately
  useEffect(() => {
    const phone = mobileNumber || getAuthUser()?.phone || localStorage.getItem('verifiedPhone');
    const authEmail = getAuthUser()?.email || localStorage.getItem('verifiedEmail');
    if (!phone && !authEmail) return;
    let alive = true;
    const query = phone ? `phone=${encodeURIComponent(phone)}` : `email=${encodeURIComponent(authEmail)}`;
    api
      .get(`/customers/profile?${query}`)
      .then((res) => {
        const customerProfile = res.data?.customer;
        if (alive && customerProfile) {
          localStorage.setItem('authCustomer', JSON.stringify(customerProfile));
          localStorage.setItem('authUser', JSON.stringify(customerProfile));
          setAuthUser(customerProfile);
          notifyAuthUpdated();
        }
      })
      .catch(() => {
        // Fallback to /auth/me if token exists
        if (localStorage.getItem('accessToken')) {
          api.get('/auth/me').then((r) => {
            const p = r.data?.customer || r.data?.user;
            if (alive && p) {
              localStorage.setItem('authCustomer', JSON.stringify(p));
              localStorage.setItem('authUser', JSON.stringify(p));
              setAuthUser(p);
              notifyAuthUpdated();
            }
          }).catch(() => {});
        }
      });
    return () => { alive = false; };
  }, [mobileNumber]);

  // Fetch real application history for the verified phone number
  useEffect(() => {
    let isSubscribed = true;
    if (!mobileNumber) {
      setLoadingApplications(false);
      return;
    }
    setLoadingApplications(true);
    api
      .get(`/applications/by-phone?phone=${encodeURIComponent(mobileNumber)}`)
      .then((res) => {
        if (isSubscribed) setApplications(res.data?.applications || []);
      })
      .catch(() => {
        if (isSubscribed) setApplications([]);
      })
      .finally(() => {
        if (isSubscribed) setLoadingApplications(false);
      });
    return () => {
      isSubscribed = false;
    };
  }, [mobileNumber]);

  // Listen for query params e.g. /profile?review=true&ref=REQ-XXXXXX
  useEffect(() => {
    const reviewParam = searchParams.get('review') || searchParams.get('feedback') || searchParams.get('openReview');
    const refParam = searchParams.get('ref');
    if (applications.length > 0) {
      if (refParam) {
        const found = applications.find(a => a.referenceNumber === refParam.trim());
        if (found) {
          if (reviewParam === 'true' || reviewParam === '1') {
            setSelectedAppForReview(found);
          }
        }
      } else if (reviewParam === 'true' || reviewParam === '1') {
        setSelectedAppForReview(applications[0]);
      }
    }
  }, [applications, searchParams]);


  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditDraft((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    setSaveError('');

    if (editDraft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editDraft.email)) {
      setSaveError('Enter a valid email address.');
      return;
    }

    const phone = profile.phone || mobileNumber || getAuthUser()?.phone || localStorage.getItem('verifiedPhone');
    try {
      const res = await api.put('/customers/profile', {
        phone,
        email: editDraft.email,
        contactNumber: editDraft.contactNumber,
        addressLine1: editDraft.addressLine1,
        addressLine2: editDraft.addressLine2,
        city: editDraft.city,
        district: editDraft.district,
        postalCode: editDraft.postalCode,
        preferredContact: editDraft.preferredContact,
      });

      const updatedCustomer = res.data?.customer || {
        ...(authUser || {}),
        email: editDraft.email,
        contactNumber: editDraft.contactNumber,
        addressLine1: editDraft.addressLine1,
        addressLine2: editDraft.addressLine2,
        city: editDraft.city,
        district: editDraft.district,
        postalCode: editDraft.postalCode,
        preferredContact: editDraft.preferredContact,
      };

      localStorage.setItem('authCustomer', JSON.stringify(updatedCustomer));
      localStorage.setItem('authUser', JSON.stringify(updatedCustomer));
      setAuthUser(updatedCustomer);
      notifyAuthUpdated();
      setProfile(editDraft);
      setIsEditing(false);
      toast.success('Profile updated successfully!');
    } catch (err) {
      console.warn('Backend update failed, falling back to local storage:', err);
      const fallback = { ...(authUser || {}) };
      EDITABLE_FIELDS.forEach((f) => {
        fallback[f] = editDraft[f];
      });
      try {
        localStorage.setItem('authCustomer', JSON.stringify(fallback));
        localStorage.setItem('authUser', JSON.stringify(fallback));
        setAuthUser(fallback);
        notifyAuthUpdated();
      } catch {
        setSaveError('Could not save your changes in this browser.');
        return;
      }
      setProfile(editDraft);
      setIsEditing(false);
      toast.success('Profile saved locally.');
    }
  };

  const handleCancel = () => {
    setEditDraft(profile);
    setIsEditing(false);
  };

  // A customer who has registered but has no SLT connection yet still has a
  // profile worth showing — their sign-up details. The connection-specific
  // fields simply read NA until they take out a product.

  // Crisp surface card style aligned with index.css design system
  const cardStyle = {
    backgroundColor: 'var(--paper)',
    borderRadius: 'var(--radius-lg)',
    padding: '1.75rem 2rem',
    boxShadow: 'var(--shadow-sm)',
    border: '1px solid var(--grey-200)',
    position: 'relative',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  };

  return (
    <div style={{ backgroundColor: 'var(--grey-50)', minHeight: '100vh', paddingBottom: '4rem', fontFamily: 'var(--font-body)' }}>
      <div style={{ maxWidth: 'var(--page-max)', margin: '0 auto', padding: '2.25rem var(--page-gutter)' }}>

        {/* ── Page Header ──────────────────────────────────────────────── */}
        <div style={{ marginBottom: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem' }}>
            <img
              src={sltlogoOnly}
              alt="SLTMobitel"
              style={{ height: '28px', width: 'auto', objectFit: 'contain', flexShrink: 0 }}
            />
            <h1 style={{ margin: 0, fontFamily: 'var(--font-head)', fontSize: 'var(--text-3xl)', fontWeight: 800, color: 'var(--grey-900)', letterSpacing: '-0.02em' }}>
              {t('profile.pageTitle', 'My Profile')}
            </h1>
          </div>
          <p style={{ margin: 0, fontFamily: 'var(--font-body)', color: 'var(--grey-600)', fontWeight: 500, fontSize: '0.95rem' }}>
            {t('profile.pageSubtitle', 'Manage your personal information and view your service applications.')}
          </p>
        </div>

        {/* ── Profile Header Card ──────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          style={{
            background: 'var(--brand-gradient)',
            borderRadius: 'var(--radius-lg)',
            padding: '2rem 2.25rem',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: '1.5rem',
            marginBottom: '2rem',
            flexWrap: 'wrap',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {/* Decorative Elements */}
          <div style={{ position: 'absolute', top: -150, right: -100, width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(80,183,72,0.16) 0%, transparent 70%)', filter: 'blur(40px)' }} />
          <div style={{ position: 'absolute', bottom: -100, left: 150, width: 350, height: 350, borderRadius: '50%', background: 'radial-gradient(circle, rgba(26,108,189,0.22) 0%, transparent 70%)', filter: 'blur(30px)' }} />

          {/* Avatar */}
          <div
            style={{
              width: '76px',
              height: '76px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.12)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
              fontFamily: 'var(--font-head)',
              fontSize: '1.75rem',
              fontWeight: 800,
              color: '#ffffff',
            }}
          >
            {profile.fullName ? profile.fullName.trim().charAt(0).toUpperCase() : <FiUser size={32} color="rgba(255,255,255,0.9)" />}
          </div>

          <div style={{ flex: 1, minWidth: '220px', zIndex: 1 }}>
            <h2 style={{ margin: '0 0 0.35rem', fontFamily: 'var(--font-head)', fontSize: 'var(--text-2xl)', fontWeight: 700, letterSpacing: '-0.01em', color: '#ffffff' }}>
              {profile.fullName || 'SLTMobitel Customer'}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', fontFamily: 'var(--font-body)', fontVariantNumeric: 'tabular-nums' }}>
              {customerExists ? (
                <>
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'rgba(255,255,255,0.85)' }}>
                    {t('profile.accountLabel', 'Account:')} <strong style={{ color: '#fff', fontWeight: 700 }}>{profile.accountNumber || 'NA'}</strong>
                  </p>
                  <span style={{ color: 'rgba(255,255,255,0.4)' }} aria-hidden="true">|</span>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'rgba(255,255,255,0.82)' }}>
                    {profile.connectionType || 'SLT Connection'}{profile.registeredDate ? ` • ${t('profile.memberSince', { date: profile.registeredDate, defaultValue: `Member since ${profile.registeredDate}` })}` : ''}
                  </p>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'rgba(255,255,255,0.85)' }}>
                  {t('profile.noSltYet', 'Registered account • No SLT connection yet')}
                </p>
              )}
            </div>
          </div>
        </motion.div>

        {/* ── Content Grid ─────────────────────────────────────────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 480px), 1fr))',
            gap: '2rem',
            marginBottom: '3rem',
          }}
        >
          {/* ── Personal Details Card ──────────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            style={cardStyle}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
              <h3
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  margin: 0,
                  fontFamily: 'var(--font-head)',
                  fontSize: 'var(--text-xl)',
                  fontWeight: 700,
                  color: 'var(--grey-900)',
                }}
              >
                <div style={{ background: 'var(--brand-gradient)', width: '34px', height: '34px', borderRadius: '8px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <FiUser size={18} />
                </div>
                {t('profile.personalDetails', 'Personal Details')}
              </h3>

              {/* Edit Buttons Header */}
              {!isEditing ? (
                <button
                  onClick={() => setIsEditing(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.5rem 1rem',
                    borderRadius: '12px',
                    border: '1px solid rgba(0, 86, 179, 0.2)',
                    background: 'rgba(0, 86, 179, 0.05)',
                    color: '#0056b3',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <FiEdit3 size={16} /> {t('common.edit', 'Edit')}
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    onClick={handleSave}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#0f7a4d',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    <FiSave size={15} /> {t('common.save', 'Save')}
                  </button>
                  <button
                    onClick={handleCancel}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      color: '#475569',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    <FiX size={15} /> {t('common.cancel', 'Cancel')}
                  </button>
                </div>
              )}
            </div>

            {saveError && (
              <div role="alert" style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.85rem', fontWeight: 600 }}>
                {saveError}
              </div>
            )}

            {isEditing ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {/* Verified identity — shown for context, not editable here */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '0.5rem 1.5rem' }}>
                  <InfoField label={t('wizard.review.fullName', 'Full Name')} value={profile.fullName} />
                  <InfoField label={t('profile.nicPassport', 'NIC / Passport')} value={profile.nic} />
                  <InfoField label={t('wizard.review.dob', 'Date of Birth')} value={profile.dob} />
                  <InfoField label={t('wizard.review.mobile', 'Mobile Number')} value={profile.phone} />
                </div>
                <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.78rem', color: '#5b6472', fontWeight: 600 }}>
                  {t('profile.lockedIdentityHint', "Your name, NIC, date of birth and verified mobile number can't be changed here — contact SLT support if any of these are wrong.")}
                </p>

                <EditableField label={t('wizard.review.email', 'Email')} name="email" value={editDraft.email} onChange={handleEditChange} type="email" />
                <EditableField label={t('profile.contactNumber', 'Contact Number')} name="contactNumber" value={editDraft.contactNumber} onChange={handleEditChange} type="tel" />
                <EditableField label={t('wizard.review.addressLine1', 'Address Line 1')} name="addressLine1" value={editDraft.addressLine1} onChange={handleEditChange} />
                <EditableField label={t('wizard.review.addressLine2', 'Address Line 2')} name="addressLine2" value={editDraft.addressLine2} onChange={handleEditChange} />
                <EditableField label={t('wizard.review.city', 'City')} name="city" value={editDraft.city} onChange={handleEditChange} />
                <EditableField label={t('profile.district', 'District')} name="district" value={editDraft.district} onChange={handleEditChange} />
                <EditableField label={t('profile.postalCode', 'Postal Code')} name="postalCode" value={editDraft.postalCode} onChange={handleEditChange} />
                <EditableField label={t('profile.preferredContact', 'Preferred Contact Method')} name="preferredContact" value={editDraft.preferredContact} onChange={handleEditChange} />
              </motion.div>
            ) : (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '0.5rem 1.5rem' }}>
                  <InfoField label={t('wizard.review.fullName', 'Full Name')} value={profile.fullName} />
                  <InfoField label={t('profile.nicPassport', 'NIC / Passport')} value={profile.nic} />
                  <InfoField label={t('wizard.review.dob', 'Date of Birth')} value={profile.dob} />
                  <InfoField label={t('wizard.review.gender', 'Gender')} value={profile.gender} />
                  <InfoField label={t('profile.nationality', 'Nationality')} value={profile.nationality} />
                  <InfoField label={t('wizard.review.mobile', 'Mobile Number')} value={profile.phone} />
                  <InfoField label={t('wizard.review.email', 'Email')} value={profile.email} />
                  <InfoField label={t('profile.contactNumber', 'Contact Number')} value={profile.contactNumber} />
                  <InfoField label={t('wizard.review.addressLine1', 'Address Line 1')} value={profile.addressLine1} />
                  <InfoField label={t('wizard.review.addressLine2', 'Address Line 2')} value={profile.addressLine2} />
                  <InfoField label={t('wizard.review.city', 'City')} value={profile.city} />
                  <InfoField label={t('profile.district', 'District')} value={profile.district} />
                  <InfoField label={t('profile.postalCode', 'Postal Code')} value={profile.postalCode} />
                  <InfoField label={t('profile.preferredContact', 'Preferred Contact Method')} value={profile.preferredContact} />
                </div>
              </motion.div>
            )}
          </motion.div>

          {/* ── Account Information Card ───────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            style={cardStyle}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', position: 'relative' }}>
              <h3
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  margin: 0,
                  fontFamily: 'var(--font-head)',
                  fontSize: 'var(--text-xl)',
                  fontWeight: 700,
                  color: 'var(--grey-900)',
                }}
              >
                <div style={{ background: 'var(--brand-gradient)', width: '34px', height: '34px', borderRadius: '8px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <FiCreditCard size={18} />
                </div>
                {t('profile.accountDetails', 'Account Details')}
              </h3>

              {/* Account Switcher */}
              {accountsList && accountsList.length > 1 && (
                <div>
                  <button
                    onClick={() => setShowAccountMenu(!showAccountMenu)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.5rem 0.85rem',
                      borderRadius: '12px',
                      border: '1px solid rgba(0, 86, 179, 0.3)',
                      background: 'rgba(0, 86, 179, 0.05)',
                      color: '#0056b3',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {t('profile.switchAccount', 'Switch Account')} <FiChevronDown size={14} style={{ transform: showAccountMenu ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
                  </button>

                  <AnimatePresence>
                    {showAccountMenu && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 10 }}
                        style={{
                          position: 'absolute',
                          top: '100%',
                          right: 0,
                          marginTop: '0.5rem',
                          background: '#fff',
                          borderRadius: '12px',
                          boxShadow: '0 10px 40px rgba(0,0,0,0.1)',
                          border: '1px solid #e2e8f0',
                          zIndex: 50,
                          width: '280px',
                          overflow: 'hidden',
                        }}
                      >
                        <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontSize: '0.75rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                          {t('profile.selectAccount', 'Select an Account')}
                        </div>
                        <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                          {accountsList.map(acc => (
                            <div
                              key={acc.accountNumber || acc.telephone}
                              onClick={() => {
                                switchAccount(acc);
                                setShowAccountMenu(false);
                              }}
                              style={{
                                padding: '0.75rem 1rem',
                                borderBottom: '1px solid #f1f5f9',
                                cursor: 'pointer',
                                background: acc.accountNumber === profile.accountNumber ? '#f1f5f9' : '#fff',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.25rem',
                              }}
                              onMouseEnter={(e) => {
                                if (acc.accountNumber !== profile.accountNumber) e.currentTarget.style.backgroundColor = '#f8fafc';
                              }}
                              onMouseLeave={(e) => {
                                if (acc.accountNumber !== profile.accountNumber) e.currentTarget.style.backgroundColor = '#fff';
                              }}
                            >
                              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>{acc.accountNumber}</span>
                              <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>{acc.package || acc.packageName || 'SLT Connection'}</span>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {!customerExists && (
              <div
                style={{
                  marginBottom: '1.25rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  color: '#1e40af',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                }}
              >
                {t('profile.noConnectionNotice', "You don't have an SLT connection on this number yet, so these details are not available. Browse the packages below to apply for one.")}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '0.5rem 1.5rem', marginBottom: '1.5rem' }}>
              <InfoField label={t('profile.accountNumber', 'Account Number')} value={profile.accountNumber} />
              <InfoField label={t('profile.connectionType', 'Connection Type')} value={profile.connectionType} />
              <InfoField label={t('profile.currentPackage', 'Current Package')} value={profile.packageName} />
              <InfoField label={t('profile.registeredDate', 'Registered Date')} value={profile.registeredDate} />
            </div>

            {/* Quick Action Buttons */}
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: 'auto' }}>
              <button
                onClick={() => navigate('/')}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  border: '1px solid rgba(0, 86, 179, 0.2)',
                  background: '#ffffff',
                  color: '#0056b3',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  boxShadow: '0 2px 5px rgba(0,0,0,0.02)',
                }}
              >
                <FiBox size={16} /> {t('profile.viewPackages', 'View Packages')}
              </button>
            </div>
          </motion.div>
        </div>

        {/* ── Application History ──────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          style={cardStyle}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '2rem',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                margin: 0,
                fontFamily: 'var(--font-head)',
                fontSize: 'var(--text-xl)',
                fontWeight: 700,
                color: 'var(--grey-900)',
              }}
            >
              <div style={{ background: 'var(--brand-gradient)', width: '34px', height: '34px', borderRadius: '8px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <FiFileText size={18} />
              </div>
              {t('profile.applicationHistory', 'Application History')}
            </h3>
            <button
              onClick={() => navigate('/check-status')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.5rem 1rem',
                borderRadius: '12px',
                border: '1px solid rgba(0, 0, 0, 0.05)',
                background: '#ffffff',
                color: '#0f172a',
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f5f9'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#f8fafc'; }}
            >
              {t('profile.trackStatus', 'Track Status')} <FiChevronRight size={14} />
            </button>
          </div>

          {/* Table inside crisp white card */}
          <div style={{ overflowX: 'auto', borderRadius: 'var(--radius)', border: '1px solid var(--grey-200)' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontFamily: 'var(--font-body)',
                fontSize: '0.9rem',
              }}
            >
              <thead>
                <tr style={{ background: 'var(--blue-50)' }}>
                  {[
                    { id: 'Reference', label: t('profile.colReference', 'Reference') },
                    { id: 'Application Type', label: t('checkStatusPage.appType', 'Application Type') },
                    { id: 'Date', label: t('profile.colDate', 'Date') },
                    { id: 'Status', label: t('profile.colStatus', 'Status') },
                    { id: 'Actions', label: t('profile.colActions', 'Actions') },
                  ].map((h) => (
                    <th
                      key={h.id}
                      style={{
                        textAlign: h.id === 'Actions' ? 'center' : 'left',
                        padding: '0.85rem 1rem',
                        fontFamily: 'var(--font-body)',
                        fontWeight: 700,
                        fontSize: '0.72rem',
                        color: 'var(--blue-700)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        borderBottom: '1px solid var(--blue-200)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => {
                  const s = statusConfig[app.status] || statusConfig.pending;
                  return (
                    <tr
                      key={app.referenceNumber}
                      style={{
                        backgroundColor: 'var(--paper)',
                        borderBottom: '1px solid var(--grey-100)',
                        transition: 'background-color 0.15s ease',
                        cursor: 'default',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--grey-50)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--paper)';
                      }}
                    >
                      <td style={{ padding: '0.95rem 1rem', fontWeight: 700, color: 'var(--blue-600)', fontVariantNumeric: 'tabular-nums' }}>
                        {app.referenceNumber}
                      </td>
                      <td style={{ padding: '0.95rem 1rem', color: 'var(--grey-900)', fontWeight: 500 }}>
                        {SERVICE_TYPE_LABELS[app.serviceType] || app.serviceType}
                      </td>
                      <td style={{ padding: '0.95rem 1rem', color: 'var(--grey-600)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                        {app.createdAt ? new Date(app.createdAt).toISOString().split('T')[0] : ''}
                      </td>
                      <td style={{ padding: '0.95rem 1rem' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.3rem 0.7rem',
                            borderRadius: '9999px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: s.color,
                            backgroundColor: s.bg,
                            border: `1px solid ${s.color}20`,
                          }}
                        >
                          {s.icon}
                          {s.label}
                        </span>
                      </td>
                      <td style={{ padding: '0.95rem 1rem', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                          <ActionIconButton
                            icon={<FiEye size={16} />}
                            label={t('profile.actionView', 'View Application')}
                            onClick={() => setSelectedAppForView(app)}
                            color="var(--blue-600)"
                            hoverBg="var(--blue-50)"
                            borderColor="var(--blue-200)"
                          />
                          <ActionIconButton
                            icon={<FiMessageSquare size={16} />}
                            label={t('profile.actionMessages', 'Admin Messages')}
                            onClick={() => setSelectedAppForComments(app)}
                            color="var(--green-700)"
                            hoverBg="var(--green-50)"
                            borderColor="var(--green-200)"
                          />
                          <ActionIconButton
                            icon={
                              <FiStar
                                size={16}
                                fill={app.formData?.installationReview ? '#f59e0b' : 'none'}
                              />
                            }
                            label={
                              app.formData?.installationReview
                                ? t('profile.actionRated', { rating: app.formData.installationReview.rating || 5, defaultValue: `Rated ${app.formData.installationReview.rating || 5}★` })
                                : t('profile.actionRate', 'Rate Technician')
                            }
                            onClick={() => setSelectedAppForReview(app)}
                            color="#b45309"
                            hoverBg="#fef3c7"
                            borderColor="var(--amber-200)"
                            bgColor={app.formData?.installationReview ? '#fffbeb' : '#ffffff'}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loadingApplications && applications.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--grey-500)', fontWeight: 500 }}>
                      {t('profile.noAppsYet', 'No applications submitted yet.')}
                    </td>
                  </tr>
                )}
                {loadingApplications && (
                  <tr>
                    <td colSpan={5} style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--grey-500)', fontWeight: 500 }}>
                      {t('profile.loadingHistory', 'Loading your application history...')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>

      {/* ── View Application Modal (PDF Style) ───────────────────────── */}
      <AnimatePresence>
        {selectedAppForView && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.6)',
              backdropFilter: 'blur(4px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
            }}
            onClick={() => setSelectedAppForView(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '700px',
                height: '85vh',
                backgroundColor: '#f8fafc',
                borderRadius: '8px',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                border: '1px solid #cbd5e1',
              }}
            >
              {/* PDF Header */}
              <div style={{ background: '#334155', padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fff' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <FiFileText size={20} />
                  <span style={{ fontWeight: 600, fontSize: '1.05rem' }}>Application_{selectedAppForView.referenceNumber}.pdf</span>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button
                    onClick={() => {
                      const ref = selectedAppForView.referenceNumber;
                      const apiBase = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || 'http://localhost:5050/api';
                      window.open(`${apiBase}/applications/by-ref/${encodeURIComponent(ref)}/pdf`, '_blank');
                    }}
                    style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
                    title="Download Official Digitally Signed PDF"
                  >
                    <FiDownload size={20} />
                  </button>
                  <button onClick={() => setSelectedAppForView(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }} title="Close">
                    <FiX size={20} />
                  </button>
                </div>
              </div>

              {/* PDF Body (The Document) */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '1rem', display: 'block', backgroundColor: '#e2e8f0', minWidth: 0, boxSizing: 'border-box' }}>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '650px',
                    margin: '0 auto',
                    background: '#fff',
                    padding: '2rem',
                    boxSizing: 'border-box',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ textAlign: 'center', marginBottom: '2.5rem', borderBottom: '2px solid #0056b3', paddingBottom: '1.5rem', boxSizing: 'border-box' }}>
                    <h2 style={{ margin: '0 0 0.5rem', color: '#0056b3', fontSize: '1.5rem', fontWeight: 800 }}>SLTMobitel</h2>
                    <h3 style={{ margin: 0, color: '#334155', fontSize: '1.1rem' }}>Official Service Application</h3>
                  </div>

                  <div style={{ marginBottom: '2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <strong style={{ color: '#64748b', fontSize: '0.9rem' }}>Reference No:</strong>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedAppForView.referenceNumber}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <strong style={{ color: '#64748b', fontSize: '0.9rem' }}>Service Type:</strong>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{SERVICE_TYPE_LABELS[selectedAppForView.serviceType] || selectedAppForView.serviceType}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <strong style={{ color: '#64748b', fontSize: '0.9rem' }}>Date Submitted:</strong>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{new Date(selectedAppForView.createdAt).toLocaleString()}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <strong style={{ color: '#64748b', fontSize: '0.9rem' }}>Current Status:</strong>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{statusConfig[selectedAppForView.status]?.label || selectedAppForView.status}</span>
                    </div>
                  </div>

                  {/* Dynamic Fields payload */}
                  <div style={{ marginTop: '2.5rem' }}>
                    <h4 style={{ color: '#0056b3', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem', marginBottom: '1rem' }}>Application Data</h4>
                    <div style={{ background: '#f8fafc', padding: '1rem 1.5rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      {Object.entries(selectedAppForView.formData || selectedAppForView)
                        .filter(([k]) => {
                          const excludeKeys = ['_id', '__v', 'createdAt', 'updatedAt', 'adminComments', 'referenceNumber', 'status', 'serviceType', 'formData', 'documents', 'signature', 'declarationAccepted'];
                          if (excludeKeys.includes(k)) return false;
                          if (k.toLowerCase().includes('vas_')) return false;
                          return true;
                        })
                        .map(([key, val]) => {
                          if (val === null || val === undefined || val === '') return null;
                          return (
                            <div key={key} style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', padding: '0.85rem 0' }}>
                              <strong style={{ width: '40%', color: '#64748b', fontSize: '0.9rem' }}>{formatKey(key)}:</strong>
                              <span style={{ width: '60%', color: '#0f172a', fontWeight: 600, wordBreak: 'break-word', fontSize: '0.9rem' }}>
                                {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Admin Comments Modal (Claymorphism Popup) ──────────────── */}
      <AnimatePresence>
        {selectedAppForComments && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.4)',
              backdropFilter: 'blur(6px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
            }}
            onClick={() => setSelectedAppForComments(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '450px',
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '2rem',
                boxShadow: '0 20px 40px rgba(0,0,0,0.1)',
                border: '1px solid #e2e8f0',
                position: 'relative',
              }}
            >
              <button
                onClick={() => setSelectedAppForComments(null)}
                style={{
                  position: 'absolute',
                  top: '1.25rem',
                  right: '1.25rem',
                  background: 'rgba(0,0,0,0.05)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#64748b',
                }}
              >
                <FiX size={18} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                <div style={{ background: 'var(--brand-gradient)', padding: '0.6rem', borderRadius: '12px', color: '#fff' }}>
                  <FiMessageSquare size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>Admin Messages</h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>Ref: {selectedAppForComments.referenceNumber}</p>
                </div>
              </div>

              <div style={{ background: '#ffffff', borderRadius: '16px', padding: '1.5rem', border: '1px solid #e2e8f0', minHeight: '120px' }}>
                {selectedAppForComments.adminComments && selectedAppForComments.adminComments.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {selectedAppForComments.adminComments.map((comment, i) => (
                      <div key={i} style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', borderLeft: '4px solid #10b981' }}>
                        <p style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', color: '#1e293b' }}>{comment.text || comment.message || comment}</p>
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>From Administrator</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#94a3b8', gap: '0.5rem' }}>
                    <FiCheckCircle size={32} style={{ opacity: 0.5 }} />
                    <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>No messages from admin yet.</span>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Installation & Technician Verification Modal ─────────────── */}
      <InstallationReviewModal
        isOpen={!!selectedAppForReview}
        onClose={() => setSelectedAppForReview(null)}
        application={selectedAppForReview}
        onSuccess={(feedbackData) => {
          setApplications((prev) =>
            prev.map((a) => {
              if (a.referenceNumber === feedbackData.referenceNumber) {
                return {
                  ...a,
                  status: 'confirmed',
                  formData: {
                    ...(a.formData || {}),
                    installationReview: {
                      rating: feedbackData.rating,
                      feedbackText: feedbackData.feedbackText,
                      submittedAt: new Date().toISOString(),
                    },
                  },
                };
              }
              return a;
            })
          );
        }}
      />
    </div>
  );
}
