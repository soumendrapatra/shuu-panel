/**
 * Admin: Activity Logs page.
 */

import React, { useEffect, useState } from 'react';
import { ScrollText, ChevronLeft, ChevronRight } from 'lucide-react';
import { admin } from '../api/client';
import type { AuditLog, AuditLogsData } from '../api/client';
import { Spinner } from '../components/UI';
import { useToast } from '../components/Toast';
import { format } from 'date-fns';

const ACTION_COLORS: Record<string, string> = {
  USER_LOGIN:        'var(--color-info)',
  USER_LOGOUT:       'var(--color-text-3)',
  USER_CREATED:      'var(--color-success)',
  USER_DELETED:      'var(--color-danger)',
  SERVER_CREATED:    'var(--color-success)',
  SERVER_DELETED:    'var(--color-danger)',
  SERVER_STARTED:    'var(--color-running)',
  SERVER_STOPPED:    'var(--color-stopped)',
  SERVER_RESTARTED:  'var(--color-warning)',
  SERVER_KILLED:     'var(--color-danger)',
  FILE_UPLOADED:     'var(--color-accent-2)',
  FILE_DELETED:      'var(--color-danger)',
  PACKAGE_INSTALLED: 'var(--color-info)',
};

export function AdminLogsPage() {
  const toast = useToast();
  const [data, setData] = useState<AuditLogsData | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await admin.getAuditLogs(page, 50);
        setData(res.data);
      } catch (err: any) {
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [page, toast]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity Logs</h1>
          <p className="page-subtitle">{data?.total ?? 0} log entries</p>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><Spinner size="lg" /></div>
      ) : (
        <>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data?.logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-3)' }}>
                      {format(new Date(log.createdAt), 'MMM d, HH:mm:ss')}
                    </td>
                    <td style={{ color: 'var(--color-text-2)' }}>
                      {log.user?.username ?? <em style={{ color: 'var(--color-text-3)' }}>system</em>}
                    </td>
                    <td>
                      <span style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        color: ACTION_COLORS[log.action] ?? 'var(--color-text-2)',
                        fontWeight: 600,
                      }}>
                        {log.action}
                      </span>
                    </td>
                    <td style={{ color: 'var(--color-text-3)', fontSize: 12 }}>
                      {log.targetType && `${log.targetType}/${log.targetId?.slice(0, 8)}`}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-3)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {log.metadata !== '{}' ? log.metadata : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {data && data.pages > 1 && (
            <div className="flex items-center justify-between mt-4" style={{ color: 'var(--color-text-2)', fontSize: 13 }}>
              <span>Page {data.page} of {data.pages}</span>
              <div className="flex gap-2">
                <button className="btn btn-ghost btn-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                  <ChevronLeft size={13} /> Prev
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setPage((p) => Math.min(data.pages, p + 1))} disabled={page === data.pages}>
                  Next <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Admin settings page — capabilities report.
 */



export function AdminSettingsPage() {
  const toast = useToast();
  const [caps, setCaps] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/capabilities', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => setCaps(data.data))
      .catch(() => toast.error('Failed to load capabilities'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">System capabilities and configuration</p>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h4 className="card-title">Host Capability Report</h4></div>

        {loading ? <Spinner /> : caps ? (
          <div>
            {caps.warnings.map((w: string, i: number) => (
              <div key={i} className="alert alert-warning mt-3">{w}</div>
            ))}
            <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                ['cgroups available',        caps.cgroupsAvailable],
                ['cgroups writable',         caps.cgroupsWritable],
                ['/proc available',          caps.procAvailable],
                ['ulimit available',         caps.ulimitAvailable],
                ['hard limits enforceable',  caps.hardLimitsEnforceable],
              ].map(([label, val]) => (
                <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--color-border)' }}>
                  <span style={{ color: 'var(--color-text-2)', fontSize: 13 }}>{label as string}</span>
                  <span style={{ fontSize: 13, color: val ? 'var(--color-success)' : 'var(--color-danger)', fontWeight: 600 }}>
                    {val ? '✓ Yes' : '✗ No'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
