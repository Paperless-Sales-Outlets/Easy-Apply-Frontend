import React from 'react';
import { useTranslation } from 'react-i18next';
import WizardStepHeader from '../../components/wizard/WizardStepHeader';
import { FiCheckCircle } from 'react-icons/fi';

const Row = ({ label, value }) => (
  <div>
    <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#52627a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</span>
    <span style={{ fontSize: '0.92rem', fontWeight: 700, color: '#131f33', wordBreak: 'break-word' }}>
      {value || <span style={{ color: '#94a1b5' }}>—</span>}
    </span>
  </div>
);

const Section = ({ title, onEdit, editLabel = 'Edit', children }) => (
  <div style={{ border: '1.5px solid #dfe5ee', borderRadius: 'var(--radius-lg)', padding: '1.1rem 1.25rem', backgroundColor: '#ffffff' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
      <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#131f33' }}>{title}</h4>
      {onEdit && (
        <button type="button" className="auth-link-btn" onClick={onEdit}>{editLabel}</button>
      )}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '0.8rem 1.25rem' }}>
      {children}
    </div>
  </div>
);

const Thumb = ({ src, label }) => src ? (
  <figure style={{ margin: 0 }}>
    <img src={src} alt={label} style={{ width: '100%', maxHeight: '120px', objectFit: 'cover', borderRadius: 'var(--radius)', border: '1px solid #dfe5ee' }} />
    <figcaption style={{ fontSize: '0.75rem', color: '#52627a', marginTop: '0.2rem' }}>{label}</figcaption>
  </figure>
) : null;

/** Read-only summary of everything collected and paid, shown before final submission to tracking. */
export default function ReviewStep({ formData, selectedProduct, goTo, onEditCart }) {
  const { t } = useTranslation();
  const fee = selectedProduct?.installationFee !== undefined ? Number(selectedProduct.installationFee) : 0;
  const editLabel = t('common.edit', 'Edit');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <WizardStepHeader 
        stepNumber={6} 
        totalSteps={7} 
        title={t('wizard.review.title', 'Review & Submit Application')}
        description={t('wizard.review.description', 'Verify all your details and confirmed payment before final submission.')}
      />

      <Section title={t('wizard.review.contactSection', 'Contact')}>
        <Row label={t('wizard.review.mobile', 'Mobile')} value={formData.mobileNumber && `+94 ${formData.mobileNumber}`} />
        <Row label={t('wizard.review.email', 'Email')} value={formData.email} />
      </Section>

      <Section title={t('wizard.review.packageSection', 'Package')} onEdit={onEditCart} editLabel={editLabel}>
        <Row label={t('wizard.review.product', 'Product')} value={selectedProduct?.productName} />
        <Row label={t('wizard.review.monthly', 'Monthly')} value={selectedProduct?.monthlyPrice != null && `Rs. ${Number(selectedProduct.monthlyPrice).toLocaleString()}`} />
        <Row label={t('wizard.review.quantity', 'Quantity')} value={selectedProduct?.quantity || 1} />
        <Row label={t('wizard.review.installationFee', 'Installation Fee')} value={fee === 0 ? t('wizard.review.freePromotion', 'Free (Promotion)') : `Rs. ${fee.toLocaleString()}`} />
      </Section>

      <Section title={t('wizard.review.locationSection', 'Installation address')} onEdit={() => goTo('location')} editLabel={editLabel}>
        <Row label={t('wizard.review.fullAddress', 'Full Address')} value={formData.installAddress || formData.address} />
        {formData.addressLine1 && <Row label={t('wizard.review.addressLine1', 'Address Line 1')} value={formData.addressLine1} />}
        {formData.addressLine2 && <Row label={t('wizard.review.addressLine2', 'Address Line 2')} value={formData.addressLine2} />}
        {(formData.nearestLandmark || formData.landmark) && (
          <Row label={t('wizard.review.nearestLandmark', 'Nearest Landmark')} value={formData.nearestLandmark || formData.landmark} />
        )}
        <Row label={t('wizard.review.city', 'City')} value={formData.city} />
        {formData.gpsCoordinates && formData.latitude && formData.longitude && (
          <Row label={t('wizard.review.gpsCoordinates', 'GPS Coordinates')} value={`${Number(formData.latitude).toFixed(5)}° N, ${Number(formData.longitude).toFixed(5)}° E (${formData.gpsCoordinates.fromAddress ? t('wizard.review.fromTypedAddress', 'From typed address') : t('wizard.review.verifiedByGps', 'Verified by GPS')})`} />
        )}
      </Section>


      <Section title={t('wizard.review.identitySection', 'Identity (from your NIC)')} onEdit={() => goTo('identity')} editLabel={editLabel}>
        <Row label={t('wizard.review.fullName', 'Full Name')} value={formData.nameFull} />
        <Row label={t('wizard.review.nicNumber', 'NIC Number')} value={formData.nic} />
        <Row label={t('wizard.review.dob', 'Date of Birth')} value={formData.dob} />
        <Row label={t('wizard.review.gender', 'Gender')} value={formData.gender} />
        <Row label={t('wizard.review.addressOnNic', 'Address on NIC')} value={formData.nicAddress} />
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.75rem' }}>
          <Thumb src={formData.nicFront} label={t('wizard.review.nicFront', 'NIC front')} />
          <Thumb src={formData.nicBack} label={t('wizard.review.nicBack', 'NIC back')} />
          <Thumb src={formData.facePhoto} label={t('wizard.review.selfie', 'Selfie')} />
        </div>
      </Section>

      <Section title={t('wizard.review.signatureSection', 'Digital Signature')} onEdit={() => goTo('signature')} editLabel={editLabel}>
        <Row label={t('wizard.review.declaration', 'Declaration')} value={formData.declarationAccepted ? t('wizard.review.accepted', 'Accepted') : t('wizard.review.notAccepted', 'Not accepted')} />
        {formData.signature && (
          <img src={formData.signature} alt={t('wizard.review.signatureAlt', 'Your signature')} style={{ maxHeight: '80px', background: '#f6f8fb', borderRadius: 'var(--radius)', border: '1px solid #dfe5ee' }} />
        )}
      </Section>

      <Section title={t('wizard.review.paymentSection', 'Payment Details')} onEdit={() => goTo('payment')} editLabel={editLabel}>
        <div>
          <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#52627a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('wizard.review.paymentStatus', 'Payment Status')}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#0f7a4d', fontWeight: 700, fontSize: '0.92rem' }}>
            <FiCheckCircle size={15} /> {t('wizard.review.paidConfirmed', 'Paid & Confirmed')}
          </span>
        </div>
        <Row label={t('wizard.review.paymentRef', 'Payment Reference')} value={formData.paymentReference || 'PAY-ONLINE-VERIFIED'} />
        <Row label={t('wizard.review.feePaid', 'Installation Fee Paid')} value={`Rs. ${Number(fee).toLocaleString()}`} />
      </Section>
    </div>
  );
}
