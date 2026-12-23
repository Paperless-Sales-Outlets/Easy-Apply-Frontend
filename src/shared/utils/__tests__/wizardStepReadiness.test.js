import test from 'node:test';
import assert from 'node:assert/strict';
import { isWizardStepReady } from '../wizardStepReadiness.js';
import { makeAddressCheckKey } from '../cityAddressCheck.js';

const MOCK_CITIES = [
  { city: 'Colombo 05', district: 'Colombo', lat: 6.8906, lng: 79.8732, postalCode: '00500' },
  { city: 'Kandy', district: 'Kandy', lat: 7.2906, lng: 80.6337, postalCode: '20000' },
];

const MOCK_PRODUCT = { id: 'pkg-1', productName: 'Fibre 300 Mbps' };

test('location step readiness', () => {
  assert.equal(
    isWizardStepReady({ step: 'location', formData: { city: 'Colombo 05', locationType: 'registered' }, selectedProduct: null, cityCatalog: MOCK_CITIES }),
    false
  );
  assert.equal(
    isWizardStepReady({ step: 'location', formData: { locationType: 'registered' }, selectedProduct: MOCK_PRODUCT, cityCatalog: MOCK_CITIES }),
    false
  );
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: { locationType: 'registered', installAddress: '12 Main St, Colombo 05' },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    true
  );

  // New location without pin or matched check -> false
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: { locationType: 'new', city: 'Colombo 05', addressLine1: '10 Havelock Rd' },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    false
  );

  // New location with pin outside city -> false
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: {
        locationType: 'new',
        city: 'Colombo 05',
        addressLine1: '10 Havelock Rd',
        gpsCoordinates: { lat: 7.2906, lng: 80.6337 },
      },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    false
  );

  // New location with checking status -> false
  const addrKey = makeAddressCheckKey('10 Havelock Rd', '', 'Colombo 05');
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: {
        locationType: 'new',
        city: 'Colombo 05',
        addressLine1: '10 Havelock Rd',
        gpsCoordinates: { lat: 6.8906, lng: 79.8732 },
        addressCityCheck: { key: addrKey, status: 'checking' },
      },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    false
  );

  // New location with mismatch status -> false
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: {
        locationType: 'new',
        city: 'Colombo 05',
        addressLine1: '10 Main St, Kandy',
        gpsCoordinates: { lat: 6.8906, lng: 79.8732 },
        addressCityCheck: { key: makeAddressCheckKey('10 Main St, Kandy', '', 'Colombo 05'), status: 'mismatch' },
      },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    false
  );

  // New location with matched check and in-city pin -> true
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: {
        locationType: 'new',
        city: 'Colombo 05',
        addressLine1: '10 Havelock Rd',
        gpsCoordinates: { lat: 6.8906, lng: 79.8732 },
        addressCityCheck: { key: addrKey, status: 'match', point: { lat: 6.8908, lng: 79.8735 } },
      },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    true
  );

  // New location with pin inside city and no address check mismatch -> true
  assert.equal(
    isWizardStepReady({
      step: 'location',
      formData: {
        locationType: 'new',
        city: 'Colombo 05',
        addressLine1: '10 Havelock Rd',
        gpsCoordinates: { lat: 6.8906, lng: 79.8732 },
      },
      selectedProduct: MOCK_PRODUCT,
      cityCatalog: MOCK_CITIES,
    }),
    true
  );
});

test('loop step readiness', () => {
  assert.equal(isWizardStepReady({ step: 'loop', loopFeasibility: { canProceed: false, phase: 'checking' } }), false);
  assert.equal(isWizardStepReady({ step: 'loop', loopFeasibility: { canProceed: false, phase: 'completed' } }), false);
  assert.equal(isWizardStepReady({ step: 'loop', loopFeasibility: { canProceed: true, phase: 'completed' } }), true);
});

test('identity step readiness', () => {
  const baseNew = {
    nic: '200210104449',
    nicVerified: true,
    nameFull: 'Kamal Perera',
    facePhoto: 'data:image/jpeg;base64,selfie',
    nicFront: 'data:image/jpeg;base64,front',
    nicBack: 'data:image/jpeg;base64,back',
    isExistingCustomer: false,
  };

  assert.equal(isWizardStepReady({ step: 'identity', formData: baseNew }), true);
  assert.equal(isWizardStepReady({ step: 'identity', formData: { ...baseNew, nic: '123' } }), false);
  assert.equal(isWizardStepReady({ step: 'identity', formData: { ...baseNew, nicVerified: false } }), false);
  assert.equal(isWizardStepReady({ step: 'identity', formData: { ...baseNew, nameFull: '  ' } }), false);
  assert.equal(isWizardStepReady({ step: 'identity', formData: { ...baseNew, facePhoto: '' } }), false);
  assert.equal(isWizardStepReady({ step: 'identity', formData: { ...baseNew, nicFront: '' } }), false);
  assert.equal(isWizardStepReady({ step: 'identity', formData: { ...baseNew, nicBack: baseNew.nicFront } }), false);

  // Existing customer with waived NIC front/back
  assert.equal(
    isWizardStepReady({
      step: 'identity',
      formData: {
        ...baseNew,
        isExistingCustomer: true,
        nicFront: '',
        nicBack: '',
      },
    }),
    true
  );
  assert.equal(
    isWizardStepReady({
      step: 'identity',
      formData: {
        ...baseNew,
        isExistingCustomer: true,
        facePhoto: '',
      },
    }),
    false
  );
});

test('signature, payment, and review step readiness', () => {
  assert.equal(isWizardStepReady({ step: 'signature', formData: { declarationAccepted: false, signature: 'sig' } }), false);
  assert.equal(isWizardStepReady({ step: 'signature', formData: { declarationAccepted: true, signature: '' } }), false);
  assert.equal(isWizardStepReady({ step: 'signature', formData: { declarationAccepted: true, signature: 'data:image/png;base64,abc' } }), true);

  assert.equal(isWizardStepReady({ step: 'payment', formData: {} }), false);
  assert.equal(isWizardStepReady({ step: 'payment', formData: { paymentReference: 'PAY-1' } }), true);
  assert.equal(isWizardStepReady({ step: 'payment', formData: { paymentCompleted: true } }), true);

  assert.equal(isWizardStepReady({ step: 'review', formData: { paymentReference: 'PAY-1' } }), false);
  assert.equal(isWizardStepReady({ step: 'review', formData: { paymentCompleted: true } }), false);
  assert.equal(isWizardStepReady({ step: 'review', formData: { paymentReference: 'PAY-1', paymentCompleted: true } }), true);
});
