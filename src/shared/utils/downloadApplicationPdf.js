import api from './api';
import toast from 'react-hot-toast';

export async function downloadApplicationPdf(referenceNumber) {
  if (!referenceNumber) return;
  try {
    const res = await api.get(
      `/applications/by-ref/${encodeURIComponent(referenceNumber)}/pdf`,
      { responseType: 'blob' }
    );
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(blob);
    const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `Application_${referenceNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  } catch (err) {
    console.error('Failed to download application PDF:', err);
    toast.error('Could not open application PDF. Please ensure you are signed in.');
  }
}
