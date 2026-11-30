import React, { useState } from 'react';
import BackupModal from './BackupModal';
import { createBackup, backupErrorMessage } from '../../services/backupService';

/** One confirmation: every backup is complete. The backup itself runs in the background. */
export default function CreateBackupModal({ summary, onClose, onStarted }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const limitReached = Boolean(summary?.limitReached);
  const busyElsewhere = Boolean(summary?.activeJob);

  const start = async () => {
    setSaving(true);
    setError('');
    try {
      const response = await createBackup();
      onStarted(response.backup);
    } catch (err) {
      setError(await backupErrorMessage(err, 'The backup could not be started.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BackupModal
      title="Create backup"
      subtitle="A complete copy of the portal's data"
      onClose={onClose}
      busy={saving}
      footer={(
        <>
          <button type="button" className="admin-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="admin-btn primary" onClick={start} disabled={saving || limitReached || busyElsewhere}>
            {saving ? 'Starting…' : 'Start backup'}
          </button>
        </>
      )}
    >
      {error && <div className="admin-error-banner" role="alert">{error}</div>}

      {limitReached && (
        <div className="bk-callout bk-callout-warn" role="alert">
          <strong>The {summary.maxBackups}-backup limit has been reached.</strong>
          <span>Delete old backups you no longer need, then create a new one. Nothing is ever deleted automatically.</span>
        </div>
      )}
      {busyElsewhere && !limitReached && (
        <div className="bk-callout bk-callout-warn" role="status">
          <strong>Another operation is running.</strong>
          <span>Only one backup or restore can run at a time. Try again when it has finished.</span>
        </div>
      )}

      <p>The backup includes:</p>
      <ul className="bk-includes">
        <li>The database: customers, applications, users and other records</li>
        <li>Files in the server’s uploads folder, such as application PDFs</li>
        {summary?.includesDocuments && <li>Customer documents, such as NIC photos and signatures</li>}
      </ul>
      {summary && !summary.includesDocuments && (
        <div className="bk-callout bk-callout-warn" role="alert">
          <strong>Customer documents will NOT be included.</strong>
          <span>Document storage is not set up for backups on this server. Ask the server administrator.</span>
        </div>
      )}
      <p className="bk-muted">
        Audit logs and server settings are not included. The backup is encrypted and runs in the background;
        handle any downloaded copy with care.
      </p>
    </BackupModal>
  );
}
