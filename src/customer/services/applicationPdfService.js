import api from '../../shared/utils/api';
import { openPdf } from '../../shared/utils/openPdf';
import { DRAFT_TOKEN_KEY } from './draftService';

/** Opens the signed-in customer's own application PDF. */
export const openMyApplicationPdf = (referenceNumber) =>
  openPdf(
    () =>
      api.get(`/applications/by-ref/${encodeURIComponent(referenceNumber)}/pdf`, {
        responseType: 'blob',
        headers: { 'x-draft-token': localStorage.getItem(DRAFT_TOKEN_KEY) || '' },
      }),
    `Application_${referenceNumber}.pdf`
  );

/** What to tell the customer when the PDF can't be opened. */
export const applicationPdfError = (err) =>
  err?.response?.status === 401
    ? 'Please sign in again to download your application PDF.'
    : 'Could not open your application PDF. Please try again.';
