import type { BackupStatus } from '../data/backupShare';
import { S } from '../i18n';

export default function BackupStatusText({ status }: { status: BackupStatus }) {
  switch (status.kind) {
    case 'done':
      return (
        <p className="bk-ok" role="status">
          {status.result === 'shared' ? S.data.backup.saved : S.data.backup.downloaded}
        </p>
      );
    case 'ready':
      return <p className="bk-hint" role="status">{S.data.backup.fileReady}</p>;
    case 'cancelled':
      return <p className="bk-hint" role="status">{S.data.backup.cancelled}</p>;
    case 'error':
      return <p className="imp-error" role="alert">{status.message}</p>;
    default:
      return null;
  }
}
