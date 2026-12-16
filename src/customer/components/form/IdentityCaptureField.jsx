import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FiCamera, FiRefreshCw, FiCheckCircle, FiCheck, FiAlertTriangle,
  FiUpload, FiX, FiCreditCard, FiRepeat,
} from 'react-icons/fi';

/**
 * Capture an identity image either from the device camera or from a file.
 *
 * Two variants:
 *   'document' — NIC front/back. Rear camera by default, card-shaped guide.
 *   'face'     — headshot. Front camera by default, oval guide, plus live
 *                framing checks where the browser supports face detection.
 *
 * On phones and tablets with more than one camera a swap control is shown, so a
 * customer can use the rear camera for their NIC and the front one for their
 * photo without leaving the step.
 */

const ANALYSIS_INTERVAL = 350;

// Uploaded images already this small are kept exactly as chosen.
const KEEP_AS_IS_BYTES = 700 * 1024;

/**
 * Scale an uploaded image down to at most `maxWidth` pixels wide and re-encode
 * it as JPEG, the same as a camera capture. Falls back to the original if the
 * browser can't decode it.
 */
const resizeImage = (dataUrl, maxWidth) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      if (scale === 1 && dataUrl.length <= KEEP_AS_IS_BYTES) {
        resolve(dataUrl);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      // JPEG has no transparency; give transparent PNGs a white background.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

/** Upload or capture an identity document image, with validation feedback. */
export default function IdentityCaptureField({
  label,
  variant = 'document',
  value = '',
  onChange,
  error = '',
  helpText = '',
  instructions = [],
  cameraOnly = false, // hide the file-upload fallback — live camera capture only
  disabled = false,
  disabledMessage = 'Please verify your NIC before uploading documents.',
  footerContent = null,
  style: customStyle = {},
  className: customClassName = '',
}) {
  const isFace = variant === 'face';

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const analysisCanvasRef = useRef(null);
  const uploadInputRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const timerRef = useRef(null);

  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState(isFace ? 'user' : 'environment');
  const [canSwapCamera, setCanSwapCamera] = useState(false);
  const [guidance, setGuidance] = useState('');
  const [ready, setReady] = useState(!isFace);

  const stopCamera = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
    setVideoReady(false);
    setReady(!isFace);
  }, [isFace]);

  useEffect(() => stopCamera, [stopCamera]);

  useEffect(() => {
    if (disabled && cameraOn) {
      stopCamera();
    }
  }, [disabled, cameraOn, stopCamera]);

  // Only offer the swap control when the device actually has more than one camera.
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    let alive = true;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (!alive) return;
        setCanSwapCamera(devices.filter((d) => d.kind === 'videoinput').length > 1);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [cameraOn]);

  const measureBrightness = (ctx, w, h) => {
    const { data } = ctx.getImageData(0, 0, w, h);
    let total = 0;
    for (let i = 0; i < data.length; i += 64) {
      total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return total / (data.length / 64);
  };

  const analyseFrame = useCallback(async () => {
    const video = videoRef.current;
    const canvas = analysisCanvasRef.current;
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;

    const w = 160;
    const h = Math.round((video.videoHeight / video.videoWidth) * w) || 120;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, w, h);

    const brightness = measureBrightness(ctx, w, h);
    if (brightness < 55) { setGuidance('Too dark — move somewhere brighter'); setReady(false); return; }
    if (brightness > 215) { setGuidance('Too bright — reduce glare on the card'); setReady(false); return; }

    if (isFace && detectorRef.current) {
      try {
        const faces = await detectorRef.current.detect(video);
        if (!faces.length) { setGuidance('No face detected — look at the camera'); setReady(false); return; }
        if (faces.length > 1) { setGuidance('Only you should be in frame'); setReady(false); return; }
        const box = faces[0].boundingBox;
        const cx = (box.x + box.width / 2) / video.videoWidth;
        const cy = (box.y + box.height / 2) / video.videoHeight;
        const fh = box.height / video.videoHeight;
        if (Math.abs(cx - 0.5) > 0.13 || Math.abs(cy - 0.5) > 0.15) { setGuidance('Centre your face in the oval'); setReady(false); return; }
        if (fh < 0.35) { setGuidance('Move a little closer'); setReady(false); return; }
        if (fh > 0.85) { setGuidance('Move back slightly'); setReady(false); return; }
      } catch { /* detector hiccup — don't block */ }
    }

    setGuidance(isFace ? 'Looking good — hold still and capture' : 'Fill the frame with your NIC, then capture');
    setReady(true);
  }, [isFace]);

  // Attach the stream only once the <video> is mounted — assigning it during
  // the same tick leaves the element with no source and a black frame.
  useEffect(() => {
    if (!cameraOn) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    let cancelled = false;
    video.srcObject = stream;

    const onReady = () => {
      if (cancelled || !video.videoWidth) return;
      setVideoReady(true);
      if (!timerRef.current) timerRef.current = setInterval(analyseFrame, ANALYSIS_INTERVAL);
    };

    video.addEventListener('loadedmetadata', onReady);
    video.addEventListener('playing', onReady);
    video.play().catch(() => {});
    if (video.readyState >= 2) onReady();

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('playing', onReady);
    };
  }, [cameraOn, analyseFrame]);

  const openCamera = async (mode = facingMode) => {
    if (disabled) return;
    setCameraError('');
    setStarting(true);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;

      if (isFace && !detectorRef.current && typeof window !== 'undefined' && 'FaceDetector' in window) {
        try {
          detectorRef.current = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
        } catch { detectorRef.current = null; }
      }

      setFacingMode(mode);
      setVideoReady(false);
      setCameraOn(true);
    } catch (err) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
      setCameraError(
        denied
          ? (cameraOnly
              ? 'Camera access was blocked. Please allow camera permissions in your browser.'
              : 'Camera access was blocked. Allow camera permission, or upload a photo instead.')
          : (cameraOnly
              ? 'No camera available on this device. A camera is required for live selfie capture.'
              : 'No camera available on this device. Please upload a photo instead.')
      );
      stopCamera();
    } finally {
      setStarting(false);
    }
  };

  const swapCamera = () => openCamera(facingMode === 'user' ? 'environment' : 'user');

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;

    // A headshot is squared off; a document keeps the frame's own proportions
    // so the whole card is retained.
    let sx = 0, sy = 0, sw = video.videoWidth, sh = video.videoHeight;
    if (isFace) {
      const side = Math.min(video.videoWidth, video.videoHeight);
      sx = (video.videoWidth - side) / 2;
      sy = (video.videoHeight - side) / 2;
      sw = side; sh = side;
    }

    const maxW = isFace ? 640 : 1280;
    const scale = Math.min(1, maxW / sw);
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);

    const ctx = canvas.getContext('2d');
    // The preview is mirrored for the front camera so it feels like a mirror;
    // the saved image must not be.
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    if (onChange) onChange(dataUrl);
  };

  const handleUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (disabled) return;
    if (!file) return;
    if (!file.type.startsWith('image/')) { setCameraError('Please choose an image file (JPG or PNG).'); return; }
    if (file.size > 5 * 1024 * 1024) { setCameraError('Image is larger than 5MB. Please choose a smaller file.'); return; }
    setCameraError('');
    const reader = new FileReader();
    // Shrink uploads to the same size as a camera capture, so a 5MB photo
    // becomes a few hundred KB and saves/submits quickly.
    reader.onload = () => {
      resizeImage(reader.result, isFace ? 640 : 1280).then((image) => onChange && onChange(image));
    };
    reader.onerror = () => setCameraError('Could not read that file. Please try again.');
    reader.readAsDataURL(file);
  };

  const labelId = `${variant}-${(label || '').replace(/\W+/g, '-').toLowerCase()}`;
  const guidanceId = `${labelId}-guidance`;
  const mirrored = facingMode === 'user';

  const preventDisabledDrop = (e) => {
    if (!disabled) return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      className={`kyc-capture-card ${customClassName}`.trim()}
      role="group"
      aria-labelledby={labelId}
      aria-disabled={disabled || undefined}
      onDragOver={preventDisabledDrop}
      onDrop={preventDisabledDrop}
      style={{
        background: 'var(--paper)',
        border: '1.5px solid var(--grey-200)',
        borderRadius: 'var(--radius-card, 16px)',
        padding: '1.25rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        minHeight: '220px',
        height: '100%',
        opacity: disabled ? 0.78 : 1,
        ...customStyle,
      }}
    >
      <div>
        {/* Card Header matching Details card */}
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
              {isFace ? <FiCamera size={16} /> : <FiCreditCard size={16} />}
            </div>
            <h4 id={labelId} style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#131f33' }}>
              {label}
            </h4>
          </div>
          {value ? (
            error ? (
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: 'var(--amber-700)',
                  background: 'var(--amber-100)',
                  border: '1px solid var(--amber-200)',
                  padding: '0.2rem 0.55rem',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <FiAlertTriangle size={12} /> Needs Review
              </span>
            ) : (
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: 'var(--green-800)',
                  background: 'var(--green-100)',
                  border: '1px solid var(--green-300)',
                  padding: '0.2rem 0.55rem',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <FiCheck size={12} /> Ready
              </span>
            )
          ) : cameraOnly ? (
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#1e40af',
                background: 'var(--blue-50)',
                border: '1px solid var(--blue-200)',
                padding: '0.2rem 0.55rem',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              Live Camera
            </span>
          ) : (
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'var(--grey-600)',
                background: 'var(--grey-50)',
                border: '1px solid var(--grey-200)',
                padding: '0.2rem 0.55rem',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              Required
            </span>
          )}
        </div>

        {/* Inner Dropzone / Viewfinder */}
        <div
          onDragOver={preventDisabledDrop}
          onDrop={preventDisabledDrop}
          style={{
            border: `1.5px dashed ${disabled ? '#d0d7e2' : error ? '#f59e0b' : value ? '#9bd89a' : '#c3ccd9'}`,
            borderRadius: 'var(--radius-lg)',
            padding: '1.2rem 1rem',
            backgroundColor: disabled ? '#f1f5f9' : error ? '#fff8e8' : value ? '#f1faf1' : '#f6f8fb',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            boxSizing: 'border-box',
            minHeight: '190px',
            transition: 'all 0.2s ease',
          }}
        >
          {value ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.85rem', width: '100%', textAlign: 'center' }}>
              <div style={{ position: 'relative' }}>
                <img
                  src={value}
                  alt={`${label} preview`}
                  style={{
                    width: isFace ? '130px' : '200px',
                    height: isFace ? '130px' : '125px',
                    objectFit: 'cover',
                    borderRadius: isFace ? '50%' : '10px',
                    border: `2.5px solid ${error ? '#f59e0b' : '#22c55e'}`,
                    boxShadow: error
                      ? '0 4px 12px rgba(245, 158, 11, 0.2)'
                      : '0 4px 12px rgba(34, 197, 94, 0.18)',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    bottom: isFace ? '4px' : '-8px',
                    right: isFace ? '4px' : '-8px',
                    background: error ? '#f59e0b' : '#22c55e',
                    color: 'var(--paper)',
                    borderRadius: '50%',
                    width: '26px',
                    height: '26px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid var(--paper)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  {error ? <FiAlertTriangle size={13} /> : <FiCheck size={14} />}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => { if (!disabled) { onChange(''); openCamera(); } }}
                  disabled={disabled}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.45rem 0.85rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: 'var(--blue-700)',
                    backgroundColor: 'var(--blue-50)',
                    border: '1px solid var(--blue-200)',
                    borderRadius: 'var(--radius)',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.55 : 1,
                  }}
                >
                  <FiRefreshCw size={13} /> Retake
                </button>
                {!cameraOnly && (
                  <button
                    type="button"
                    onClick={() => { if (!disabled) uploadInputRef.current?.click(); }}
                    disabled={disabled}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      color: 'var(--grey-800)',
                      backgroundColor: 'var(--paper)',
                      border: '1px solid var(--grey-300)',
                      borderRadius: 'var(--radius)',
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      opacity: disabled ? 0.55 : 1,
                    }}
                  >
                    <FiUpload size={13} /> Replace
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { if (!disabled) onChange(''); }}
                  disabled={disabled}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.45rem 0.85rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: 'var(--red-700)',
                    backgroundColor: '#fff5f5',
                    border: '1px solid var(--red-200)',
                    borderRadius: 'var(--radius)',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.55 : 1,
                  }}
                >
                  <FiX size={13} /> Remove
                </button>
              </div>
            </div>
          ) : cameraOn ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.85rem', width: '100%' }}>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: isFace ? '300px' : '400px',
                  aspectRatio: isFace ? '1 / 1' : '4 / 3',
                  borderRadius: 'var(--radius-card, 16px)',
                  overflow: 'hidden',
                  backgroundColor: 'var(--grey-900)',
                }}
              >
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  aria-label={`Live camera preview for ${label}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', transform: mirrored ? 'scaleX(-1)' : 'none' }}
                />

                {!videoReady && (
                  <div role="status" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.85rem', backgroundColor: '#131f33', color: '#ffffff', fontSize: '0.85rem', fontWeight: 600, zIndex: 2 }}>
                    <span className="face-capture-spinner" aria-hidden="true" />
                    Starting camera…
                  </div>
                )}

                {/* Framing guide */}
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: isFace ? '58%' : '86%',
                    height: isFace ? '74%' : '76%',
                    border: `3px solid ${ready ? '#22c55e' : '#f6f8fb'}`,
                    borderRadius: isFace ? '50%' : 'var(--radius-control, 12px)',
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.45)',
                    transition: 'border-color 0.2s ease',
                    opacity: videoReady ? 1 : 0,
                  }}
                />

                <div
                  id={guidanceId}
                  role="status"
                  aria-live="polite"
                  style={{
                    position: 'absolute', bottom: '0.6rem', left: '0.6rem', right: '0.6rem',
                    textAlign: 'center', fontSize: '0.8rem', fontWeight: 700, color: 'var(--paper)',
                    backgroundColor: ready ? 'rgba(13, 110, 52, 0.95)' : 'rgba(15, 23, 42, 0.85)',
                    borderRadius: '9999px', padding: '0.35rem 0.75rem',
                    opacity: videoReady ? 1 : 0,
                  }}
                >
                  {guidance}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={capturePhoto}
                  disabled={!ready || !videoReady}
                  aria-describedby={guidanceId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    backgroundColor: 'var(--blue-600)',
                    opacity: ready && videoReady ? 1 : 0.6,
                    borderRadius: 'var(--radius)',
                    padding: '0.5rem 1rem',
                  }}
                >
                  <FiCamera size={16} aria-hidden="true" /> Capture
                </button>

                {canSwapCamera && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={swapCamera}
                    disabled={starting}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: 'var(--radius)', padding: '0.5rem 1rem' }}
                  >
                    <FiRepeat size={16} aria-hidden="true" />
                    {facingMode === 'user' ? 'Use back camera' : 'Use front camera'}
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={stopCamera}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: 'var(--radius)', padding: '0.5rem 1rem' }}
                >
                  <FiX size={16} aria-hidden="true" /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', width: '100%' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: 'var(--radius-lg)',
                  backgroundColor: 'var(--blue-50)',
                  color: 'var(--blue-700)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 0.65rem auto',
                }}
              >
                {isFace ? <FiCamera size={22} /> : <FiCreditCard size={22} />}
              </div>

              {instructions.length > 0 && (
                <div style={{ margin: '0 auto 1rem auto', maxWidth: '340px', textAlign: 'left' }}>
                  {instructions.map((line) => (
                    <div key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', marginBottom: '0.25rem', fontSize: '0.78rem', color: '#52627a', lineHeight: 1.4 }}>
                      <FiCheckCircle size={13} color="#0f7a4d" style={{ flexShrink: 0, marginTop: '0.15rem' }} />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => openCamera()}
                  disabled={disabled || starting}
                  aria-busy={starting}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    backgroundColor: disabled ? 'var(--grey-400, #94a3b8)' : 'var(--blue-600)',
                    color: 'var(--paper)',
                    border: 'none',
                    borderRadius: 'var(--radius)',
                    padding: '0.52rem 1.15rem',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.65 : 1,
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  {starting ? (
                    <>
                      <span className="face-capture-spinner face-capture-spinner--sm" aria-hidden="true" />
                      Opening camera…
                    </>
                  ) : (
                    <>
                      <FiCamera size={16} /> Take Photo
                    </>
                  )}
                </button>

                {!cameraOnly && (
                  <button
                    type="button"
                    onClick={() => { if (!disabled) uploadInputRef.current?.click(); }}
                    disabled={disabled}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      backgroundColor: disabled ? 'var(--grey-100, #f1f5f9)' : 'var(--paper)',
                      color: disabled ? 'var(--grey-500, #64748b)' : 'var(--grey-800)',
                      border: '1.5px solid var(--grey-300)',
                      borderRadius: 'var(--radius)',
                      padding: '0.52rem 1.15rem',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      opacity: disabled ? 0.65 : 1,
                    }}
                  >
                    <FiUpload size={16} /> Upload Photo
                  </button>
                )}
              </div>
            </div>
          )}

          {disabled && disabledMessage && (
            <p
              role="status"
              style={{
                marginTop: '0.85rem',
                marginBottom: 0,
                padding: '0.45rem 0.75rem',
                borderRadius: 'var(--radius)',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#92400e',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                justifyContent: 'center',
                textAlign: 'center',
              }}
            >
              <FiAlertTriangle size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{disabledMessage}</span>
            </p>
          )}

          {!cameraOnly && (
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              disabled={disabled}
              onChange={handleUpload}
              tabIndex={-1}
              aria-hidden="true"
              style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
            />
          )}

          {cameraError && (
            <p role="alert" style={{ marginTop: '0.85rem', marginBottom: 0, fontSize: '0.82rem', color: 'var(--danger, #dc3545)', display: 'flex', alignItems: 'center', gap: '0.35rem', justifyContent: 'center' }}>
              <FiAlertTriangle size={14} aria-hidden="true" /> {cameraError}
            </p>
          )}

          <canvas ref={canvasRef} style={{ display: 'none' }} />
          <canvas ref={analysisCanvasRef} style={{ display: 'none' }} />
        </div>

        {helpText && !error && (
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>{helpText}</div>
        )}
        <div role="alert" aria-live="assertive">
          {error && <div style={{ fontSize: '0.8rem', color: 'var(--danger, #dc3545)', marginTop: '0.35rem', fontWeight: 600 }}>{error}</div>}
        </div>
      </div>

      {footerContent && (
        <div style={{ marginTop: '0.85rem' }}>
          {footerContent}
        </div>
      )}
    </div>
  );
}
