import React, { forwardRef, useImperativeHandle, useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  FiRefreshCw,
  FiCheck,
  FiAlertCircle,
  FiShield,
  FiCheckCircle,
  FiUserPlus,
  FiInfo,
  FiSearch,
  FiX,
  FiUploadCloud,
  FiClock,
  FiUser,
  FiCreditCard,
  FiCalendar,
  FiUsers,
  FiMapPin,
} from 'react-icons/fi';
import IdentityCaptureField from '../../components/form/IdentityCaptureField';
import WizardStepHeader from '../../components/wizard/WizardStepHeader';
import {
  validateNIC,
  cleanNIC,
  parseSriLankanNIC,
  parseSriLankanAddress,
  isValidAddressText,
  deriveGenderAndDOBFromNIC,
} from '../../../shared/utils/nicParser';
import { scanNIC } from '../../services/nicScanService';
import { getCustomerProfileByNic, syncCustomerOcr } from '../../services/draftService';
import { getAuthUser, notifyAuthUpdated } from '../../../shared/utils/authSession';

const inputStyle = {
  width: '100%',
  padding: '0.75rem 0.9rem',
  fontSize: '0.92rem',
  borderRadius: 'var(--radius)',
  border: '1.5px solid var(--grey-300)',
  backgroundColor: 'var(--paper)',
  color: 'var(--grey-900)',
};

/**
 * Identity & KYC: look up customer NIC status and check whether NIC scans
 * are already on file. New/missing-document customers capture front/back
 * NIC images; all customers take a live camera selfie. On-device OCR
 * extracts NIC, name, date of birth, gender and service-address details.
 */
const IdentityStep = forwardRef(({ formData, setFields, stepNumber = 3, totalSteps = 7 }, ref) => {
  const { t } = useTranslation();
  const sanitize = (val) => (!val || typeof val !== 'string' || val.startsWith('NIC-') ? '' : val);
  const hasVerifiedFormNic = Boolean(
    formData.nicVerified && validateNIC(cleanNIC(sanitize(formData.nic))).valid
  );

  const [nicInput, setNicInput] = useState(() => sanitize(formData.nic));
  const [isExistingCustomer, setIsExistingCustomer] = useState(
    () => Boolean(formData.isExistingCustomer === true && hasVerifiedFormNic)
  );
  const [nicVerified, setNicVerified] = useState(() => hasVerifiedFormNic);
  const [isVerifyingNic, setIsVerifyingNic] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState(null);
  const [missingDocsModal, setMissingDocsModal] = useState({
    isOpen: false,
    customerName: '',
    nic: '',
    missingFront: true,
    missingBack: true,
  });

  const [status, setStatus] = useState(null);
  const [errors, setErrors] = useState({});
  const [ocrState, setOcrState] = useState({ verified: false, error: null });
  const [isScanning, setIsScanning] = useState(false);
  const seq = useRef(0);
  const front = useRef(formData.nicFront);
  const back = useRef(formData.nicBack);

  // Sync internal state if parent formData.nic is passed initially
  useEffect(() => {
    const cleanInitial = sanitize(formData.nic);
    if (cleanInitial && !nicInput) {
      setNicInput(cleanInitial);
    }
  }, [formData.nic, nicInput]);

  // Keep local verification flags synced if restored from a verified server draft
  useEffect(() => {
    const clean = cleanNIC(sanitize(formData.nic));
    if (formData.nicVerified && validateNIC(clean).valid && clean === cleanNIC(sanitize(nicInput))) {
      setNicVerified(true);
      if (formData.isExistingCustomer === true) {
        setIsExistingCustomer(true);
      }
    }
  }, [formData.nicVerified, formData.isExistingCustomer, formData.nic, nicInput]);

  // Close modal on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && missingDocsModal.isOpen) {
        setMissingDocsModal((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [missingDocsModal.isOpen]);

  const handleVerifyNic = async (manualNic) => {
    const rawNic = manualNic !== undefined ? manualNic : (nicInput || formData.nic || '');
    const clean = cleanNIC(sanitize(rawNic));

    if (!clean) {
      setErrors((prev) => ({ ...prev, nicInput: 'Please enter your NIC number' }));
      return;
    }

    const check = validateNIC(clean);
    if (!check.valid) {
      setErrors((prev) => ({ ...prev, nicInput: check.message || 'Invalid NIC format. Use 9 digits + V/X or 12 digits.' }));
      return;
    }

    setErrors((prev) => ({ ...prev, nicInput: undefined, nic: undefined }));
    setIsVerifyingNic(true);
    setVerifyMessage(null);

    try {
      const res = await getCustomerProfileByNic(clean);
      const cust = res.data?.customer;
      const custNic = cust?.NIC || cust?.nic || '';
      const isGenuine = cust && !custNic.startsWith('NIC-') && (cust.name !== 'Customer' || cust.addressLine1 || cust.phone);

      if (res.data?.success && cust && isGenuine) {
        // Customer record found in DB
        const hasFront = Boolean(cust.hasNicFront || (cust.identityDocuments?.nicFront && String(cust.identityDocuments.nicFront).trim()));
        const hasBack = Boolean(cust.hasNicBack || (cust.identityDocuments?.nicBack && String(cust.identityDocuments.nicBack).trim()));
        const hasBothDocs = hasFront && hasBack;

        const customerName = cust.name || cust.fullName || cust.nameFull || formData.nameFull || '';

        const updates = {
          nic: clean,
          nameFull: customerName,
          dob: cust.dob || formData.dob || '',
          gender: cust.gender || formData.gender || '',
          title: cust.title || formData.title || '',
          nicAddress: cust.address || cust.addressLine1 || formData.nicAddress || '',
          addressLine1: cust.addressLine1 || cust.address || formData.addressLine1 || '',
          addressLine2: cust.addressLine2 || formData.addressLine2 || '',
          city: cust.city || formData.city || '',
          district: cust.district || formData.district || '',
          postalCode: cust.postalCode || formData.postalCode || '',
          nicVerified: true,
        };

        // If DOB/Gender missing in DB record, parse from NIC mathematically
        const parsed = parseSriLankanNIC(clean);
        if (parsed?.isValid) {
          if (!updates.dob && parsed.dob) updates.dob = parsed.dob;
          if (!updates.gender && parsed.gender) updates.gender = parsed.gender === 'FEMALE' ? 'Female' : 'Male';
        }

        if (hasBothDocs) {
          // Existing customer AND has both NIC front & back copies in DB
          setIsExistingCustomer(true);
          setNicVerified(true);
          updates.isExistingCustomer = true;
          if (cust.identityDocuments?.nicFront && !formData.nicFront) {
            updates.nicFront = cust.identityDocuments.nicFront;
          }
          if (cust.identityDocuments?.nicBack && !formData.nicBack) {
            updates.nicBack = cust.identityDocuments.nicBack;
          }

          setFields(updates);
          setErrors((prev) => ({ ...prev, nicFront: undefined, nicBack: undefined, nic: undefined, nicInput: undefined }));
          setVerifyMessage({
            type: 'existing_verified',
            title: 'Existing SLT Customer Verified — NIC Copies on File',
            description: 'Your customer record was found in the SLT database and your NIC copies are on file. Physical NIC document uploads have been waived. Please capture a Live Selfie to complete verification.',
          });
          toast.success('Existing customer verified! NIC documents on file.');
        } else {
          // Existing customer record in DB, BUT NIC front and/or back copies are missing!
          setIsExistingCustomer(false);
          setNicVerified(true);
          updates.isExistingCustomer = false;
          setFields(updates);

          setVerifyMessage({
            type: 'missing_docs',
            title: 'Customer Record Found — NIC Images Required',
            description: 'Your SLT account was found, but scanned copies of your NIC (front and/or back) are missing from our database. Please upload or capture both sides of your NIC below.',
          });

          // Show prominent error message popup modal
          setMissingDocsModal({
            isOpen: true,
            customerName: customerName || 'Valued Customer',
            nic: clean,
            missingFront: !hasFront,
            missingBack: !hasBack,
          });

          toast.error('NIC document copies are missing on file. Please upload your NIC images.');
        }

        // Update auth session
        try {
          localStorage.setItem('authCustomer', JSON.stringify(cust));
          localStorage.setItem('authUser', JSON.stringify(cust));
          notifyAuthUpdated();
        } catch (sessionErr) {
          console.warn('Session update warning:', sessionErr);
        }
      } else {
        handleNewCustomerRecord(clean);
      }
    } catch (err) {
      if (err.response?.status === 404) {
        handleNewCustomerRecord(clean);
      } else {
        console.warn('NIC profile lookup failed:', err.message);
        setErrors((prev) => ({ ...prev, nicInput: 'Unable to check your NIC right now. Please try again.' }));
        setNicVerified(false);
        setIsExistingCustomer(false);
        setVerifyMessage(null);
      }
    } finally {
      setIsVerifyingNic(false);
    }
  };

  const handleNewCustomerRecord = (clean) => {
    setIsExistingCustomer(false);
    setNicVerified(true);

    const updates = {
      nic: clean,
      isExistingCustomer: false,
      nicVerified: true,
    };

    const parsed = parseSriLankanNIC(clean);
    if (parsed?.isValid) {
      if (!formData.dob && parsed.dob) updates.dob = parsed.dob;
      if (!formData.gender && parsed.gender) updates.gender = parsed.gender === 'FEMALE' ? 'Female' : 'Male';
    }

    setFields(updates);
    setVerifyMessage({
      type: 'new',
      title: 'New Customer Application',
      description: 'No prior SLT connection was found for this NIC. All fields are mandatory: please upload your NIC Front, NIC Back, and capture a Live Selfie.',
    });
    toast.success('NIC format validated. Please upload the required documents.');
  };

  useImperativeHandle(ref, () => ({
    validate: () => {
      const e = {};
      const activeNic = cleanNIC(formData.nic || nicInput || '');
      const nicCheck = validateNIC(activeNic);

      if (!nicCheck.valid) {
        e.nic = nicCheck.message || 'Enter a valid NIC number';
        e.nicInput = nicCheck.message || 'Enter a valid NIC number';
      } else if (!nicVerified) {
        e.nic = 'Please verify your NIC before uploading documents.';
        e.nicInput = 'Please verify your NIC before uploading documents.';
      }
      if (!formData.nameFull?.trim()) {
        e.nameFull = 'Full name is required';
      }
      if (!formData.facePhoto) {
        e.facePhoto = 'Take a live selfie to verify your identity';
      }
      // If NOT an existing customer with waived documents, NIC Front and Back are mandatory
      if (!isExistingCustomer) {
        if (!formData.nicFront) {
          e.nicFront = 'Upload or take a photo of the front of your NIC';
        }
        if (!formData.nicBack) {
          e.nicBack = 'Upload or take a photo of the back of your NIC';
        }
        if (formData.nicFront && formData.nicBack && formData.nicFront === formData.nicBack) {
          e.nicBack = 'Front and back images cannot be identical. Please upload the reverse side of your NIC.';
        }
      }
      setErrors(e);
      if (Object.keys(e).length) {
        const firstError = Object.values(e)[0];
        toast.error(firstError || 'Please complete all mandatory identity requirements.');
        return false;
      }

      // Persist verified identity details directly to backend DB & session
      const phone = formData.mobileNumber || getAuthUser()?.phone || localStorage.getItem('verifiedPhone') || '';
      const manualEntryUsed = !ocrState.verified;
      const exceptionFlags = [...(formData.ocrExtraction?.exceptionFlags || [])];
      if (manualEntryUsed && !exceptionFlags.includes('MANUAL_ENTRY_ADMIN_REVIEW')) {
        exceptionFlags.push('MANUAL_ENTRY_ADMIN_REVIEW');
      }

      syncCustomerOcr({
        phone,
        name: formData.nameFull,
        nic: activeNic,
        dob: formData.dob,
        gender: formData.gender,
        title: formData.title,
        address: formData.nicAddress || formData.address || '',
        addressLine1: formData.addressLine1 || formData.installAddress || '',
        addressLine2: formData.addressLine2,
        city: formData.city,
        district: formData.district,
        postalCode: formData.postalCode,
        nicFront: formData.nicFront || '',
        nicBack: formData.nicBack || '',
        facePhoto: formData.facePhoto,
        ocrExtraction: {
          ...(formData.ocrExtraction || {}),
          manualReviewRequired: true,
          manualEntry: manualEntryUsed,
          exceptionFlags,
        },
      }).then((res) => {
        if (res.data?.customer) {
          localStorage.setItem('authCustomer', JSON.stringify(res.data.customer));
          localStorage.setItem('authUser', JSON.stringify(res.data.customer));
          notifyAuthUpdated();
        }
      }).catch((err) => {
        console.warn('Identity verification DB sync notice:', err?.message);
      });

      return true;
    },
  }));

  const scan = async (overrideFront, overrideBack) => {
    const activeFront = overrideFront || front.current || formData.nicFront;
    const activeBack = overrideBack || back.current || formData.nicBack;

    if (!activeFront && !activeBack) {
      toast.error('Please upload or capture your NIC front or back side first.');
      return;
    }

    const mySeq = ++seq.current;
    setIsScanning(true);
    setStatus({ type: 'loading', message: 'Analyzing NIC with AI Deep-Learning OCR...' });

    try {
      const r = await scanNIC({
        nicFront: activeFront,
        nicBack: activeBack,
        expectedNIC: cleanNIC(nicInput || formData.nic || ''),
        onStatusChange: (st) => {
          if (seq.current !== mySeq) return;
          setStatus({
            type: st?.status === 'ERROR' ? 'error' : st?.status === 'SUCCESS' ? 'success' : 'loading',
            message: st?.message || 'Scanning NIC & fetching details...',
          });
        },
      });
      if (seq.current !== mySeq) return;

      const extractedNic = r?.nicNumber ? cleanNIC(r.nicNumber) : '';
      const currentEnteredNic = cleanNIC(nicInput || formData.nic || '');
      const validEnteredNic = validateNIC(currentEnteredNic).valid ? currentEnteredNic : '';
      const activeApplicantNic = extractedNic || validEnteredNic || cleanNIC(formData.nic || '');

      // Derive DOB and Gender whenever a valid NIC exists
      const derivedFromNic = activeApplicantNic ? deriveGenderAndDOBFromNIC(activeApplicantNic) : null;
      const resolvedDob = r?.dob || derivedFromNic?.dob || formData.dob || '';
      const resolvedGender = r?.gender || (derivedFromNic?.gender === 'FEMALE' ? 'Female' : derivedFromNic?.gender === 'MALE' ? 'Male' : derivedFromNic?.gender) || formData.gender || '';

      // Evaluate the 5 Core Identity Fields:
      // 1. NIC Number (extracted from document OR validated from input)
      // 2. Full Name
      // 3. Date of Birth
      // 4. Gender
      // 5. Address
      // Name extraction
      const rawExtractedName = (r?.fullName || r?.nameFull || r?.name || '').trim();
      const hasName = Boolean(rawExtractedName && rawExtractedName.length > 2 && rawExtractedName.toLowerCase() !== 'customer');
      const currentName = (formData.nameFull && formData.nameFull.toLowerCase() !== 'customer') ? formData.nameFull : '';
      const resolvedName = hasName ? rawExtractedName : currentName;

      // Address extraction
      const rawExtractedAddress = (r?.address || r?.nicAddress || '').trim();
      const hasAddress = Boolean(rawExtractedAddress && (isValidAddressText(rawExtractedAddress) || r?.city || r?.district));

      const hasNic = Boolean(extractedNic || (validEnteredNic && (r?.success || activeFront)));
      const hasDob = Boolean(resolvedDob);
      const hasGender = Boolean(resolvedGender);

      const coreFields = {
        'NIC Number': hasNic,
        'Full Name': hasName,
        'Date of Birth': hasDob,
        'Gender': hasGender,
        'Address': hasAddress,
      };

      const fetchedCount = Object.values(coreFields).filter(Boolean).length;
      const missingCount = 5 - fetchedCount;

      // Prepare autofill details with whatever was extracted (never discard extracted data!)
      const parsedAddress = parseSriLankanAddress(rawExtractedAddress || r?.address, r?.city, r?.district);
      const isMismatch = Boolean(currentEnteredNic && extractedNic && currentEnteredNic !== extractedNic);
      const validAddress = Boolean(hasAddress || isValidAddressText(parsedAddress?.addressLine1));
      const hasExistingInstallAddress = Boolean(
        formData.addressLine1 ||
        formData.addressLine2 ||
        formData.installAddress ||
        formData.city
      );

      const found = {
        nameFull: resolvedName || formData.nameFull || '',
        nic: activeApplicantNic,
        dob: resolvedDob || formData.dob || '',
        gender: resolvedGender || formData.gender || '',
        title: r?.suggestedTitle || formData.title || (resolvedGender === 'Female' ? 'Ms.' : resolvedGender === 'Male' ? 'Mr.' : ''),
        nicAddress: (validAddress && rawExtractedAddress) ? rawExtractedAddress : (formData.nicAddress || ''),
        addressLine1: hasExistingInstallAddress
          ? (formData.addressLine1 || '')
          : (validAddress ? (parsedAddress?.addressLine1 || rawExtractedAddress || formData.addressLine1 || '') : (formData.addressLine1 || '')),
        addressLine2: hasExistingInstallAddress
          ? (formData.addressLine2 || '')
          : (validAddress ? (parsedAddress?.addressLine2 || formData.addressLine2 || '') : (formData.addressLine2 || '')),
        city: hasExistingInstallAddress
          ? (formData.city || '')
          : (parsedAddress?.city || r?.city || formData.city || ''),
        district: hasExistingInstallAddress
          ? (formData.district || '')
          : (parsedAddress?.district || r?.district || formData.district || ''),
        postalCode: hasExistingInstallAddress
          ? (formData.postalCode || '')
          : (parsedAddress?.postalCode || formData.postalCode || ''),
      };

      const exceptionFlags = [];
      if (isMismatch) {
        exceptionFlags.push('NIC_MISMATCH_ADMIN_REVIEW');
      }
      if (missingCount > 0) {
        exceptionFlags.push('PARTIAL_DATA_FETCHED');
      }

      const ocrMetadata = {
        extractionStatus: missingCount === 0 && !isMismatch ? 'COMPLETE' : 'PARTIAL',
        isPartial: missingCount > 0 || isMismatch,
        mismatch: isMismatch,
        scannedNic: extractedNic,
        enteredNic: currentEnteredNic,
        fetchedCount,
        missingFields: r?.missingFields || [],
        exceptionFlags,
        engine: r?.engine || 'TESSERACT_CLIENT_PRIVATE',
        manualReviewRequired: isMismatch || missingCount > 0,
        reviewReason: isMismatch
          ? `Minor NIC number variation (Entered: ${currentEnteredNic}, Scanned: ${extractedNic})`
          : (missingCount > 0 ? `Partial OCR data fetched (${fetchedCount}/5 fields)` : null),
        fetchedFields: {
          nic: hasNic,
          nameFull: hasName,
          dob: hasDob,
          gender: hasGender,
          nicAddress: hasAddress,
        },
      };

      // Always populate the extracted details into form fields so user sees them!
      setFields({ ...found, ocrExtraction: ocrMetadata });

      // Scenario A: Only FRONT side was scanned (Back side not yet uploaded)
      if (activeFront && !activeBack) {
        if (hasNic || hasName) {
          setErrors((prev) => ({ ...prev, nicFront: undefined }));
          setOcrState({ verified: true, error: null, mismatch: isMismatch });
          setStatus({
            type: 'success',
            message: 'Front side details extracted! Please upload the Back side of your NIC to capture your address.',
          });
        } else {
          setErrors((prev) => ({ ...prev, nicFront: undefined }));
          setOcrState({ verified: false, error: null, manualReview: true });
          setStatus({
            type: 'warning',
            message: 'Front side uploaded. Auto-read was inconclusive, but you can enter your details manually below.',
          });
        }
        return;
      }

      // Scenario B: Only BACK side was scanned (Front side not yet uploaded)
      if (!activeFront && activeBack) {
        if (hasAddress) {
          setErrors((prev) => ({ ...prev, nicBack: undefined }));
          setOcrState({ verified: true, error: null });
          setStatus({
            type: 'success',
            message: 'Back side address extracted! Please upload the Front side of your NIC to capture your identity details.',
          });
        } else {
          setErrors((prev) => ({ ...prev, nicBack: undefined }));
          setOcrState({ verified: false, error: null, manualReview: true });
          setStatus({
            type: 'warning',
            message: 'Back side uploaded. Address could not be auto-read, but you can enter it manually below.',
          });
        }
        return;
      }

      // Scenario C: BOTH sides have been uploaded
      // Rule: If at least 3 of 5 fields are present (fetchedCount >= 3) -> Accept!
      if (fetchedCount >= 3) {
        setErrors((prev) => ({ ...prev, nicFront: undefined, nicBack: undefined }));
        setOcrState({ verified: true, error: null, mismatch: isMismatch });

        if (isMismatch) {
          setStatus({
            type: 'warning',
            message: `Notice: Minor NIC number variation detected (Entered: ${currentEnteredNic}, Card OCR: ${extractedNic}). Details have been autofilled; application will proceed and is flagged for Admin KYC review.`,
          });
          toast('NIC variation noted. Flagged for Admin KYC review.', { icon: 'ℹ️' });
        } else if (missingCount > 0) {
          setStatus({
            type: 'warning',
            message: `Details auto-filled (${fetchedCount}/5 fields verified). Please review and complete any remaining details below.`,
          });
        } else {
          setStatus({
            type: 'success',
            message: 'All details extracted successfully! Please review them below.',
          });
        }
        return;
      }

      // Scenario D: Both sides uploaded but fewer than 3 fields detected
      // Non-blocking: clear card errors, allow manual entry and proceed with admin review
      setErrors((prev) => ({ ...prev, nicFront: undefined, nicBack: undefined }));
      setOcrState({ verified: false, error: null, manualReview: true });
      setStatus({
        type: 'warning',
        message: 'Could not auto-detect card details clearly. No problem — please enter or review your details manually below. Your application will be accepted and reviewed by an SLT admin.',
      });
      toast('Could not auto-read card. Please enter your details manually below.', { icon: 'ℹ️' });

      // Persist to backend DB sync
      const phone = formData.mobileNumber || getAuthUser()?.phone || localStorage.getItem('verifiedPhone') || '';
      if (phone || found.nic) {
        syncCustomerOcr({
          phone,
          name: found.nameFull || formData.nameFull,
          nic: found.nic || formData.nic,
          dob: found.dob || formData.dob,
          gender: found.gender || formData.gender,
          title: found.title || formData.title,
          address: found.nicAddress || formData.nicAddress,
          addressLine1: found.addressLine1 || formData.addressLine1,
          addressLine2: found.addressLine2 || formData.addressLine2,
          city: found.city || formData.city,
          district: found.district || formData.district,
          postalCode: found.postalCode || formData.postalCode,
          nicFront: activeFront || formData.nicFront,
          nicBack: activeBack || formData.nicBack,
          facePhoto: formData.facePhoto,
          ocrExtraction: ocrMetadata,
        }).then((res) => {
          if (res.data?.customer) {
            localStorage.setItem('authCustomer', JSON.stringify(res.data.customer));
            localStorage.setItem('authUser', JSON.stringify(res.data.customer));
            notifyAuthUpdated();
          }
        }).catch((err) => {
          console.warn('Silent OCR DB sync notice:', err?.message);
        });
      }
    } catch (scanErr) {
      console.error('[IdentityStep] OCR Scan exception:', scanErr);
      if (seq.current !== mySeq) return;
      setErrors((prev) => ({ ...prev, nicFront: undefined, nicBack: undefined }));
      setOcrState({ verified: false, error: null, manualReview: true });
      setStatus({
        type: 'warning',
        message: 'Could not auto-read card details. No problem — please enter your details manually below. An SLT admin will review and accept.',
      });
    } finally {
      if (seq.current === mySeq) setIsScanning(false);
    }
  };

  const capture = (field, ref_, scanAfter) => (v) => {
    if (v && !nicVerified) {
      toast.error('Please verify your NIC before uploading documents.');
      return;
    }
    ref_.current = v;
    setFields({ [field]: v });
    setErrors((e) => {
      const next = { ...e, [field]: undefined };
      if (field === 'nicBack' && v && front.current && v === front.current) {
        next.nicBack = 'Front and back images cannot be identical. Please upload the reverse side of your NIC.';
      } else if (field === 'nicFront' && v && back.current && v === back.current) {
        next.nicBack = 'Front and back images cannot be identical. Please upload the reverse side of your NIC.';
      }
      return next;
    });
    if (field === 'nicFront') {
      setOcrState({ verified: false, error: null });
    }
    if (v && scanAfter) {
      if (field === 'nicFront') scan(v, back.current);
      else if (field === 'nicBack') scan(front.current, v);
      else scan();
    }
  };

  const fieldIcons = {
    nameFull: <FiUser size={14} color="#0056a2" />,
    nic: <FiCreditCard size={14} color="#0056a2" />,
    gender: <FiUsers size={14} color="#0056a2" />,
    dob: <FiCalendar size={14} color="#0056a2" />,
    nicAddress: <FiMapPin size={14} color="#0056a2" />,
  };

  const text = (name, label, type = 'text') => {
    const isFilled = Boolean(formData[name] && String(formData[name]).trim());
    const isActuallyVerified = Boolean(
      (ocrState.verified && formData.ocrExtraction?.fetchedFields?.[name]) ||
      (isExistingCustomer && nicVerified) ||
      (name === 'nic' && validateNIC(formData.nic).valid && ocrState.verified) ||
      (name === 'dob' && formData.dob && (ocrState.verified || nicVerified)) ||
      (name === 'gender' && formData.gender && (ocrState.verified || nicVerified)) ||
      (name === 'nameFull' && formData.nameFull && formData.nameFull.toLowerCase() !== 'customer' && ocrState.verified) ||
      (name === 'nicAddress' && formData.nicAddress && isValidAddressText(formData.nicAddress) && ocrState.verified)
    );

    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
          <label htmlFor={`id-${name}`} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', fontWeight: 700, color: '#26344b' }}>
            {fieldIcons[name] || null}
            <span>{label}</span>
          </label>
          {isActuallyVerified ? (
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#0f7a4d', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
              <FiCheck size={12} /> Verified
            </span>
          ) : isFilled ? (
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#1a6cbd', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
              ✓ Manual Entry
            </span>
          ) : null}
        </div>
        {name === 'gender' ? (
          <select
            id={`id-${name}`}
            style={{
              ...inputStyle,
              borderColor: errors[name] ? '#b42318' : isActuallyVerified ? '#9bd89a' : isFilled ? '#8ebde8' : '#c3ccd9',
              backgroundColor: isActuallyVerified ? '#f6f8fb' : '#ffffff',
              transition: 'border-color 0.2s, background-color 0.2s',
            }}
            value={formData[name] || ''}
            onChange={(e) => {
              const val = e.target.value;
              setFields({
                gender: val,
                title: val === 'Female' ? 'Ms.' : val === 'Male' ? 'Mr.' : (formData.title || ''),
              });
              setErrors((er) => ({ ...er, [name]: undefined }));
            }}
          >
            <option value="">Select Gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
        ) : (
          <input
            id={`id-${name}`}
            type={type}
            style={{
              ...inputStyle,
              borderColor: errors[name] ? '#b42318' : isActuallyVerified ? '#9bd89a' : isFilled ? '#8ebde8' : '#c3ccd9',
              backgroundColor: isActuallyVerified ? '#f6f8fb' : '#ffffff',
              transition: 'border-color 0.2s, background-color 0.2s',
            }}
            value={formData[name] || ''}
            onChange={(e) => {
              const val = name === 'nic' ? e.target.value.toUpperCase() : e.target.value;
              const updates = { [name]: val };
              if (name === 'nic') {
                setNicInput(val);
                setIsExistingCustomer(false);
                setNicVerified(false);
                setVerifyMessage(null);
                updates.nicVerified = false;
                updates.isExistingCustomer = false;
                const parsed = parseSriLankanNIC(cleanNIC(val));
                if (parsed?.isValid) {
                  if (parsed.dob && !formData.dob) updates.dob = parsed.dob;
                  if (parsed.gender && !formData.gender) {
                    updates.gender = /^female$/i.test(parsed.gender) ? 'Female' : 'Male';
                  }
                  if (!formData.title && parsed.gender) {
                    updates.title = /^female$/i.test(parsed.gender) ? 'Ms.' : 'Mr.';
                  }
                }
              }
              if (name === 'nicAddress' && val) {
                const area = parseSriLankanAddress(val, formData.city, formData.district) || {};
                if (area.city) updates.city = area.city;
                if (area.district) updates.district = area.district;
                if (area.postalCode) updates.postalCode = area.postalCode;
                if (area.city && area.district) updates.serviceArea = `${area.city}, ${area.district}`;
                if (!formData.installAddress) updates.installAddress = val;
              }
              setFields(updates);
              setErrors((er) => ({ ...er, [name]: undefined }));
            }}
          />
        )}
        {errors[name] && <span style={{ color: '#b42318', fontSize: '0.78rem', marginTop: '0.2rem', display: 'block' }}>{errors[name]}</span>}
      </div>
    );
  };

  return (
    <div>
      <WizardStepHeader
        stepNumber={stepNumber}
        totalSteps={totalSteps}
        title={t('wizards.newConnection.identity.title', 'NIC & Photo Verification')}
        description={t('wizards.newConnection.identity.description', 'Verify your National Identity Card number to check your status with SLT and complete identity verification.')}
      />

      {/* ── Top NIC Verification Gateway ─────────────────────────── */}
      <div
        style={{
          background: 'var(--paper)',
          border: '1.5px solid var(--grey-200)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          marginBottom: '1.5rem',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: 'var(--radius)',
              backgroundColor: 'var(--blue-50)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--blue-600)',
            }}
          >
            <FiShield size={18} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#131f33' }}>
              NIC Verification & Customer Check
            </h4>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#52627a' }}>
              Enter your NIC to verify your customer status. Existing customers with verified documents skip NIC uploads!
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 240px' }}>
            <input
              id="nic-lookup-input"
              type="text"
              placeholder="e.g. 199012345678 or 901234567V"
              value={nicInput}
              onChange={(e) => {
                const val = e.target.value.toUpperCase();
                setNicInput(val);
                setFields({ nic: val, nicVerified: false, isExistingCustomer: false });
                setIsExistingCustomer(false);
                setNicVerified(false);
                setVerifyMessage(null);
                setErrors((prev) => ({ ...prev, nicInput: undefined, nic: undefined }));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleVerifyNic();
                }
              }}
              style={{
                ...inputStyle,
                borderColor: errors.nicInput ? '#b42318' : '#c3ccd9',
                textTransform: 'uppercase',
                fontWeight: 600,
                letterSpacing: '0.5px',
              }}
            />
            {errors.nicInput && (
              <span style={{ color: '#b42318', fontSize: '0.78rem', display: 'block', marginTop: '0.25rem' }}>
                {errors.nicInput}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleVerifyNic()}
            disabled={isVerifyingNic}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0 1.4rem',
              minHeight: '45px',
              borderRadius: 'var(--radius)',
              border: 'none',
              backgroundColor: isExistingCustomer
                ? '#0f7a4d'
                : verifyMessage?.type === 'missing_docs'
                  ? '#93560a'
                  : '#0056a2',
              color: 'var(--paper)',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: isVerifyingNic ? 'wait' : 'pointer',
              transition: 'background-color 0.2s ease',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {isVerifyingNic ? (
              <>
                <FiRefreshCw size={16} className="animate-spin" />
                <span>Verifying...</span>
              </>
            ) : isExistingCustomer ? (
              <>
                <FiCheck size={16} />
                <span>Verified Existing</span>
              </>
            ) : verifyMessage?.type === 'missing_docs' ? (
              <>
                <FiAlertCircle size={16} />
                <span>NIC Images Needed</span>
              </>
            ) : nicVerified ? (
              <>
                <FiSearch size={16} />
                <span>Re-verify NIC</span>
              </>
            ) : (
              <>
                <FiSearch size={16} />
                <span>Verify Status</span>
              </>
            )}
          </button>
        </div>

        {/* ── Verification Result Status Banner ──────────────────── */}
        {verifyMessage && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.85rem 1rem',
              borderRadius: 'var(--radius)',
              border: `1px solid ${verifyMessage.type === 'existing_verified'
                ? '#c9ebc8'
                : verifyMessage.type === 'missing_docs'
                  ? '#f4d58f'
                  : '#c3dcf5'
                }`,
              backgroundColor:
                verifyMessage.type === 'existing_verified'
                  ? '#f1faf1'
                  : verifyMessage.type === 'missing_docs'
                    ? '#fff8e8'
                    : '#f1f7fd',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem',
            }}
          >
            <div style={{ marginTop: '0.1rem', flexShrink: 0 }}>
              {verifyMessage.type === 'existing_verified' ? (
                <FiCheckCircle size={20} color="#0f7a4d" />
              ) : verifyMessage.type === 'missing_docs' ? (
                <FiAlertCircle size={20} color="#93560a" />
              ) : (
                <FiUserPlus size={20} color="#0056a2" />
              )}
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  color:
                    verifyMessage.type === 'existing_verified'
                      ? '#0b5f3c'
                      : verifyMessage.type === 'missing_docs'
                        ? '#93560a'
                        : '#1e40af',
                  marginBottom: '0.2rem',
                }}
              >
                {verifyMessage.title}
              </div>
              <div
                style={{
                  fontSize: '0.82rem',
                  lineHeight: '1.4',
                  color:
                    verifyMessage.type === 'existing_verified'
                      ? '#0f7a4d'
                      : verifyMessage.type === 'missing_docs'
                        ? '#c2410c'
                        : '#0056a2',
                }}
              >
                {verifyMessage.description}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── OCR Scanner Status (For New Customer NIC Uploads) ────── */}
      {status && (
        <div className={`nic-scan-banner ${status.type}`} style={{ marginBottom: '1.25rem' }}>
          {status.type === 'loading' && <span className="nic-scan-icon-spin"><FiRefreshCw size={18} /></span>}
          {status.type === 'success' && <FiCheck size={18} />}
          {status.type === 'error' && <FiAlertCircle size={18} />}
          {status.type === 'warning' && <FiAlertCircle size={18} />}
          <span>{status.message}</span>
        </div>
      )}

      {/* ── Manual Re-Scan Button (Available when NIC documents are present) ── */}
      {!isExistingCustomer && (formData.nicFront || formData.nicBack) && (
        <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={() => scan()}
            disabled={isScanning || !nicVerified}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: 'var(--blue-600)',
              color: 'var(--paper)',
              border: 'none',
              borderRadius: '9999px',
              padding: '0.65rem 1.25rem',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: isScanning ? 'wait' : !nicVerified ? 'not-allowed' : 'pointer',
              opacity: !nicVerified ? 0.6 : 1,
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {isScanning ? t('wizards.newConnection.identity.extracting', 'Extracting Details...') : t('wizards.newConnection.identity.rescanBtn', 'Re-Scan NIC & Auto-Fill Details')}
          </button>
        </div>
      )}

      {/* ── Responsive 2x2 Identity & Verification Grid ──────────── */}
      <div className="kyc-grid-2x2" id="nic-upload-section">
        {!nicVerified && (
          <div
            role="alert"
            className="kyc-grid-full"
            style={{
              padding: '0.9rem 1.1rem',
              backgroundColor: '#fffbeb',
              border: '1.5px solid #fcd34d',
              borderRadius: 'var(--radius-lg)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.7rem',
              color: '#92400e',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            <FiAlertCircle size={19} color="#b45309" style={{ flexShrink: 0 }} />
            <span>Please verify your NIC before uploading documents.</span>
          </div>
        )}
        {isExistingCustomer ? (
          /* If Existing Customer with documents verified: Hide NIC uploads and display waived notice */
          <div
            className="kyc-grid-full"
            style={{
              padding: '1rem 1.25rem',
              backgroundColor: 'var(--green-50)',
              border: '1.5px solid var(--green-300)',
              borderRadius: 'var(--radius-lg)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <FiCheckCircle size={22} color="#0f7a4d" />
            <div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#131f33' }}>
                {t('wizards.newConnection.identity.waivedTitle', 'NIC Documents Waived')}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#0b5f3c' }}>
                {t('wizards.newConnection.identity.waivedDesc', 'Your National Identity Card copies are already verified and on file with SLT. Only a Live Selfie is required.')}
              </div>
            </div>
          </div>
        ) : (
          /* If New Customer OR Existing Customer with missing documents: Show NIC Front and Back */
          <>
            {verifyMessage?.type === 'missing_docs' && (
              <div
                className="kyc-grid-full"
                style={{
                  padding: '0.85rem 1rem',
                  backgroundColor: 'var(--amber-50)',
                  border: '1px solid var(--amber-200)',
                  borderRadius: 'var(--radius)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  color: 'var(--amber-700)',
                  fontSize: '0.83rem',
                  fontWeight: 600,
                }}
              >
                <FiAlertCircle size={18} color="#93560a" style={{ flexShrink: 0 }} />
                <span>
                  Customer record was found in the database, but physical NIC copies are missing. Please upload both front and back images below.
                </span>
              </div>
            )}
            <IdentityCaptureField
              label={t('wizards.newConnection.identity.nicFront', 'NIC - Front Side')}
              variant="document"
              required
              disabled={!nicVerified}
              disabledMessage="Please verify your NIC before uploading documents."
              value={formData.nicFront}
              error={errors.nicFront}
              onChange={capture('nicFront', front, true)}
              style={{ marginBottom: 0 }}
              instructions={[
                t('wizards.newConnection.identity.nicFrontInst1', 'Place the front of your NIC on a flat, dark surface or upload a clear photo'),
                t('wizards.newConnection.identity.nicFrontInst2', 'Keep all four corners inside the frame'),
                t('wizards.newConnection.identity.nicFrontInst3', 'Avoid glare so the number is readable'),
              ]}
            />
            <IdentityCaptureField
              label={t('wizards.newConnection.identity.nicBack', 'NIC - Back Side')}
              variant="document"
              required
              disabled={!nicVerified}
              disabledMessage="Please verify your NIC before uploading documents."
              value={formData.nicBack}
              error={errors.nicBack}
              onChange={capture('nicBack', back, true)}
              style={{ marginBottom: 0 }}
              instructions={[
                t('wizards.newConnection.identity.nicBackInst1', 'Turn the card over and capture or upload the reverse side'),
                t('wizards.newConnection.identity.nicBackInst2', 'Keep the whole card inside the frame'),
              ]}
            />
          </>
        )}

        {/* Live Selfie (Col 1 of Row 2) */}
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <IdentityCaptureField
            label={t('wizards.newConnection.identity.liveSelfie', 'Live Selfie')}
            variant="face"
            cameraOnly={false}
            required
            disabled={!nicVerified}
            disabledMessage="Please verify your NIC before uploading documents."
            value={formData.facePhoto}
            error={errors.facePhoto}
            onChange={capture('facePhoto', { current: null }, false)}
            style={{ marginBottom: 0, flex: 1 }}
            instructions={[
              t('wizards.newConnection.identity.selfieInst1', 'Look straight at the camera to capture a live selfie'),
              t('wizards.newConnection.identity.selfieInst2', 'Centre your face in the oval guide'),
              t('wizards.newConnection.identity.selfieInst3', 'Ensure good lighting and avoid hats or sunglasses'),
            ]}
            footerContent={formData.facePhoto ? (
              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: 'var(--radius)',
                  backgroundColor: 'var(--blue-50)',
                  border: '1px solid var(--blue-200)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.65rem',
                }}
              >
                <FiClock size={16} color="#0056a2" style={{ flexShrink: 0, marginTop: '0.15rem' }} />
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e40af', marginBottom: '0.15rem' }}>
                    {t('wizards.newConnection.identity.selfieCapturedTitle', 'Live Photo Captured — Queued for Manual Review')}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#1a6cbd', lineHeight: 1.4 }}>
                    {t('wizards.newConnection.identity.selfieCapturedDesc', 'Your selfie has been recorded. To safeguard your identity, an authorized SLT officer will cross-verify your live photo with your NIC image prior to service activation.')}
                  </div>
                </div>
              </div>
            ) : null}
          />
        </div>

        {/* Details from your NIC (Col 2 of Row 2) */}
        <div className="kyc-details-card">
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1rem',
                borderBottom: '1px solid var(--grey-100)',
                paddingBottom: '0.65rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: 'var(--radius)',
                    background: 'var(--blue-50)',
                    color: 'var(--blue-700)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FiUser size={16} />
                </div>
                <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#131f33' }}>
                  {t('wizards.newConnection.identity.detailsHeading', 'Details from your NIC')}
                </h4>
              </div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--grey-600)',
                  background: 'var(--grey-50)',
                  padding: '0.2rem 0.55rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--grey-200)',
                }}
              >
                {t('wizards.newConnection.identity.autoExtracted', 'Auto-extracted')}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
              <div style={{ gridColumn: 'span 2' }}>
                {text('nameFull', t('wizard.review.fullName', 'Full Name'))}
              </div>
              <div>
                {text('nic', t('wizard.review.nicNumber', 'NIC Number'))}
              </div>
              <div>
                {text('gender', t('wizard.review.gender', 'Gender'))}
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                {text('dob', t('wizard.review.dob', 'Date of Birth'), 'date')}
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                {text('nicAddress', t('wizards.newConnection.identity.addressOnNic', 'Address (as on NIC)'))}
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: '0.85rem',
              fontSize: '0.75rem',
              color: 'var(--grey-600)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <FiInfo size={14} color="#1a6cbd" style={{ flexShrink: 0 }} />
            <span>{t('wizards.newConnection.identity.ocrHint', 'Details auto-populated from NIC OCR. Review and edit if needed.')}</span>
          </div>
        </div>
      </div>

      {/* ── Missing NIC Documents Error Popup Modal ──────────────── */}
      {missingDocsModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="missing-docs-modal-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMissingDocsModal((prev) => ({ ...prev, isOpen: false }));
            }
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--paper)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: '520px',
              width: '100%',
              boxShadow: 'var(--shadow-xl)',
              border: '1px solid var(--red-100)',
              overflow: 'hidden',
              animation: 'fadeIn 0.2s ease-out',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid var(--grey-100)',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: 'var(--radius)',
                    backgroundColor: 'var(--red-50)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--red-700)',
                    flexShrink: 0,
                  }}
                >
                  <FiAlertCircle size={24} />
                </div>
                <div>
                  <h3
                    id="missing-docs-modal-title"
                    style={{
                      margin: 0,
                      fontSize: '1.05rem',
                      fontWeight: 700,
                      color: 'var(--grey-900)',
                    }}
                  >
                    NIC Document Images Required
                  </h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: '#52627a' }}>
                    Record exists but digital copies are not on file
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMissingDocsModal((prev) => ({ ...prev, isOpen: false }))}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--grey-400)',
                  cursor: 'pointer',
                  padding: '0.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 'var(--radius-sm)',
                }}
                aria-label="Close modal"
              >
                <FiX size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem 1.5rem' }}>
              <p style={{ margin: '0 0 1rem 0', fontSize: '0.88rem', color: '#26344b', lineHeight: '1.5' }}>
                Your customer profile was found in our system for NIC{' '}
                <strong style={{ color: '#131f33' }}>{missingDocsModal.nic}</strong>
                {missingDocsModal.customerName && (
                  <span>
                    {' '}
                    registered to <strong style={{ color: '#131f33' }}>{missingDocsModal.customerName}</strong>
                  </span>
                )}
                . However, scanned copies of your National Identity Card are missing from our database.
              </p>

              {/* Status details checklist */}
              <div
                style={{
                  backgroundColor: 'var(--grey-50)',
                  border: '1px solid var(--grey-200)',
                  borderRadius: 'var(--radius)',
                  padding: '0.85rem 1rem',
                  marginBottom: '1rem',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#52627a', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.5px' }}>
                  Document Status Check
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                    <span style={{ color: '#26344b', fontWeight: 600 }}>NIC Front Copy:</span>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: missingDocsModal.missingFront ? '#fef3f2' : '#f1faf1',
                        color: missingDocsModal.missingFront ? '#b42318' : '#0f7a4d',
                      }}
                    >
                      {missingDocsModal.missingFront ? 'Missing — Upload Required' : 'Available on File'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                    <span style={{ color: '#26344b', fontWeight: 600 }}>NIC Back Copy:</span>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: missingDocsModal.missingBack ? '#fef3f2' : '#f1faf1',
                        color: missingDocsModal.missingBack ? '#b42318' : '#0f7a4d',
                      }}
                    >
                      {missingDocsModal.missingBack ? 'Missing — Upload Required' : 'Available on File'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                    <span style={{ color: '#26344b', fontWeight: 600 }}>Live Selfie:</span>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--blue-50)',
                        color: 'var(--blue-600)',
                      }}
                    >
                      Live Camera Capture Required
                    </span>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.5rem',
                  fontSize: '0.8rem',
                  color: 'var(--grey-600)',
                  lineHeight: '1.45',
                }}
              >
                <FiInfo size={16} color="#0056a2" style={{ flexShrink: 0, marginTop: '0.15rem' }} />
                <span>
                  Please upload clear images of your NIC (or take photos) in the fields below, then take a live selfie with your camera to proceed with your application.
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '1rem 1.5rem',
                backgroundColor: 'var(--grey-50)',
                borderTop: '1px solid var(--grey-100)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.75rem',
              }}
            >
              <button
                type="button"
                onClick={() => setMissingDocsModal((prev) => ({ ...prev, isOpen: false }))}
                style={{
                  padding: '0.65rem 1.1rem',
                  borderRadius: 'var(--radius)',
                  border: '1.5px solid var(--grey-300)',
                  backgroundColor: 'var(--paper)',
                  color: 'var(--grey-800)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  setMissingDocsModal((prev) => ({ ...prev, isOpen: false }));
                  setTimeout(() => {
                    const el = document.getElementById('nic-upload-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 100);
                }}
                style={{
                  padding: '0.65rem 1.25rem',
                  borderRadius: 'var(--radius)',
                  border: 'none',
                  backgroundColor: 'var(--blue-600)',
                  color: 'var(--paper)',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <FiUploadCloud size={16} />
                <span>Upload NIC Documents</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default IdentityStep;
