import { cleanNIC, validateNIC } from './nicParser.js';
import { getAddressPinStatus, getPinCityStatus, makeAddressCheckKey } from './cityAddressCheck.js';

/**
 * Determines whether all mandatory requirements for the active NewConnectionWizard
 * step are complete, so the footer Next / Submit CTA can transition from
 * soft-disabled gray to active SLT Blue.
 */
export function isWizardStepReady({
  step,
  formData = {},
  selectedProduct = null,
  loopFeasibility = null,
  cityCatalog = [],
}) {
  if (step === 'location') {
    if (!selectedProduct) return false;
    const rawAddr = String(formData.installAddress || formData.address || '').trim();
    const hasAddressOrCity = rawAddr.length > 0 || Boolean(String(formData.city || '').trim());
    if (!hasAddressOrCity) return false;

    if (formData.locationType === 'new') {
      const city = cityCatalog.find((c) => c.city === formData.city);
      if (!city) return false;

      const pin = getPinCityStatus(formData.gpsCoordinates, city, cityCatalog);
      if (pin.status === 'outside') return false;

      const key = makeAddressCheckKey(formData.addressLine1, formData.addressLine2, formData.city);
      const check = formData.addressCityCheck?.key === key ? formData.addressCityCheck : null;
      if (check?.status === 'mismatch' || check?.status === 'checking') return false;

      const apart = getAddressPinStatus(check?.point, formData.gpsCoordinates);
      if (apart.status === 'far') return false;

      return check?.status === 'match' || pin.status === 'inside';
    }

    return true;
  }

  if (step === 'loop') {
    return Boolean(loopFeasibility?.canProceed);
  }

  if (step === 'identity') {
    const activeNic = cleanNIC(formData.nic || '');
    if (!validateNIC(activeNic).valid) return false;
    if (!formData.nicVerified) return false;
    if (!String(formData.nameFull || '').trim()) return false;
    if (!formData.facePhoto) return false;

    if (!formData.isExistingCustomer) {
      if (!formData.nicFront || !formData.nicBack) return false;
      if (formData.nicFront === formData.nicBack) return false;
    }

    return true;
  }

  if (step === 'signature') {
    return Boolean(formData.declarationAccepted) && Boolean(String(formData.signature || '').trim());
  }

  if (step === 'payment') {
    return Boolean(formData.paymentReference || formData.paymentCompleted);
  }

  if (step === 'review') {
    return Boolean(formData.paymentReference && formData.paymentCompleted);
  }

  return true;
}
