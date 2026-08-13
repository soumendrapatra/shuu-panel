/**
 * Server detail page — tabs: Console, Files, Startup, Variables, Statistics, Settings
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Terminal, FolderOpen, Settings, Activity, Code2,
  KeyRound, Play, Square, RefreshCw, Zap, ChevronLeft
} from 'lucide-react';
import { servers, files as filesApi } from '../api/client';
import type { Server, ServerStats, FileEntry } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge, Spinner, Modal, ConfirmModal } from '../components/UI';
import { useToast } from '../components/Toast';
import { FileManager } from '../components/FileManager';
import { ConsolePanel } from '../components/ConsolePanel';
import { format } from 'date-fns';

type Tab = 'console' | 'files' | 'startup' | 'variables' | 'statistics' | 'settings';

export function ServerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [server, setServer] = useState<Server | null>(null);
  const [tab, setTab] = useState<Tab>('console');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [killConfirm, setKillConfirm] = useState(false);

  const loadServer = useCallback(async () => {
    if (!id) return;
    try {
      const res = await servers.get(id);
      setServer(res.data);
    } catch {
      toast.error('Server not found or access denied');
      navigate('/servers');
    } finally {
      setLoading(false);
    }
  }, [id, toast, navigate]);

  useEffect(() => { loadServer(); }, [loadServer]);

  // Poll status periodically
  useEffect(() => {
    const interval = setInterval(loadServer, 5000);
    return () => clearInterval(interval);
  }, [loadServer]);

  // Load stats when on statistics tab
  useEffect(() => {
    if (tab !== 'statistics' || !id) return;
    const load = async () => {
      try {
        const res = await servers.stats(id);
        setStats(res.data);
      } catch {}
    };
    load();
    const interval = setInterval(load, 3000);
    return () => clearInterval(interval);
  }, [tab, id]);

  const doAction = async (action: 'start' | 'stop' | 'restart' | 'kill') => {
    if (!id) return;
    setActionLoading(action);
    try {
      await servers[action](id);
      toast.success(`Server ${action}ed`);
      await loadServer();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
        <Spinner size="lg" />
      </div>
    );
  }

  if (!server) return null;

  const args = JSON.parse(server.startupArguments || '[]') as string[];
  const env = JSON.parse(server.environmentJson || '{}') as Record<string, string>;
  const secretKeys = JSON.parse((server as any).secretKeys || '[]') as string[];

  return (
    <div className="page">
      {/* Back */}
      <button className="btn btn-ghost btn-sm mb-4" onClick={() => navigate('/servers')}>
        <ChevronLeft size={14} /> Back to Servers
      </button>

      {/* Header */}
      <div style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px 24px',
        marginBottom: 20,
      }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: 'linear-gradient(135deg, var(--color-accent), #818cf8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 20px rgba(99,102,241,0.3)',
            }}>
              <Terminal size={20} color="white" />
            </div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>{server.name}</h2>
              <div style={{ color: 'var(--color-text-2)', fontSize: 12, marginTop: 2 }}>
                <span style={{ fontFamily: 'var(--font-mono)' }}>{server.runtime}</span>
                {server.allocatedPort && ` · Port ${server.allocatedPort}`}
                {user?.role === 'ADMIN' && server.owner && ` · Owner: ${server.owner.username}`}
                {server.pid && ` · PID: ${server.pid}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusBadge status={server.status} />

            <button
              id="btn-server-start"
              className="btn btn-success btn-sm"
              disabled={server.status === 'RUNNING' || server.status === 'STARTING' || !!actionLoading}
              onClick={() => doAction('start')}
            >
              {actionLoading === 'start' ? <Spinner size="sm" /> : <Play size={13} />}
              Start
            </button>

            <button
              id="btn-server-stop"
              className="btn btn-warning btn-sm"
              disabled={server.status === 'STOPPED' || server.status === 'STOPPING' || !!actionLoading}
              onClick={() => doAction('stop')}
            >
              {actionLoading === 'stop' ? <Spinner size="sm" /> : <Square size={13} />}
              Stop
            </button>

            <button
              id="btn-server-restart"
              className="btn btn-secondary btn-sm"
              disabled={!!actionLoading}
              onClick={() => doAction('restart')}
            >
              {actionLoading === 'restart' ? <Spinner size="sm" /> : <RefreshCw size={13} />}
              Restart
            </button>

            <button
              id="btn-server-kill"
              className="btn btn-danger btn-sm"
              disabled={!!actionLoading}
              onClick={() => setKillConfirm(true)}
            >
              <Zap size={13} /> Kill
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" style={{ marginBottom: 20 }}>
        {([
          ['console',    <Terminal size={14} />,   'Console'],
          ['files',      <FolderOpen size={14} />, 'Files'],
          ['startup',    <Code2 size={14} />,      'Startup'],
          ['variables',  <KeyRound size={14} />,   'Variables'],
          ['statistics', <Activity size={14} />,   'Statistics'],
          ['settings',   <Settings size={14} />,   'Settings'],
        ] as const).map(([key, icon, label]) => (
          <button
            key={key}
            className={`tab${tab === key ? ' active' : ''}`}
            onClick={() => setTab(key as Tab)}
            id={`tab-${key}`}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'console' && id && (
        <ConsolePanel serverId={id} serverStatus={server.status} />
      )}

      {tab === 'files' && id && (
        <FileManager serverId={id} />
      )}

      {tab === 'startup' && (
        <div className="card">
          <div className="card-header"><h4 className="card-title">Startup Configuration</h4></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-group">
              <div className="form-label">Runtime</div>
              <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-accent-2)', fontSize: 14 }}>{server.runtime}</div>
            </div>
            <div className="form-group">
              <div className="form-label">Executable</div>
              <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text)', background: 'var(--color-bg-3)', padding: '8px 12px', borderRadius: 6, fontSize: 13 }}>
                {server.startupExecutable}
              </div>
            </div>
            <div className="form-group">
              <div className="form-label">Arguments</div>
              <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text)', background: 'var(--color-bg-3)', padding: '8px 12px', borderRadius: 6, fontSize: 13 }}>
                {args.length > 0 ? args.join(' ') : <em style={{ color: 'var(--color-text-3)' }}>None</em>}
              </div>
            </div>
            <div className="form-group">
              <div className="form-label">Working Directory</div>
              <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-2)', fontSize: 12 }}>{server.workingDirectory}</div>
            </div>
            <div className="form-group">
              <div className="form-label">Full Command</div>
              <div style={{ fontFamily: 'var(--font-mono)', background: 'var(--color-console-bg)', padding: '10px 14px', borderRadius: 8, fontSize: 13, color: '#86efac' }}>
                $ {server.startupExecutable} {args.join(' ')}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'variables' && (
        <div className="card">
          <div className="card-header"><h4 className="card-title">Environment Variables</h4></div>
          {Object.entries(env).length === 0 ? (
            <p style={{ color: 'var(--color-text-3)', fontSize: 13 }}>No environment variables configured.</p>
          ) : (
            <div>
              {Object.entries(env).map(([key, value]) => (
                <div key={key} className="env-row">
                  <div className="env-key">{key}</div>
                  <div className={`env-value${secretKeys.includes(key) ? ' secret' : ''}`}>
                    {secretKeys.includes(key) ? '••••••••' : value}
                  </div>
                  {secretKeys.includes(key) && (
                    <span style={{ fontSize: 11, color: 'var(--color-text-3)' }}>Secret</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'statistics' && (
        <div className="grid-3">
          <div className="card">
            <div className="card-header"><h4 className="card-title">Process</h4></div>
            <StatRow label="PID"     value={stats?.pid?.toString() ?? '—'} mono />
            <StatRow label="Status"  value={stats?.status ?? server.status} />
            <StatRow label="Restarts" value={stats?.restartCount?.toString() ?? '0'} />
          </div>
          <div className="card">
            <div className="card-header"><h4 className="card-title">Resources</h4></div>
            <StatRow label="CPU"    value={stats?.cpuPercent != null ? `${stats.cpuPercent}%` : '—'} />
            <StatRow label="RAM"    value={stats?.memoryMb != null ? `${stats.memoryMb} MB` : '—'} />
            <StatRow label="Disk"   value={stats?.diskMb != null ? `${stats.diskMb} MB` : '—'} />
          </div>
          <div className="card">
            <div className="card-header"><h4 className="card-title">Limits</h4></div>
            <StatRow label="Memory limit" value={`${server.memoryLimitMb} MB`} />
            <StatRow label="CPU limit"    value={`${server.cpuLimitPct}%`} />
            <StatRow label="Disk limit"   value={`${server.diskLimitMb} MB`} />
          </div>
          <div className="card" style={{ gridColumn: '1/-1' }}>
            <div className="alert alert-warning">
              ⚠️ Resource limits shown are informational only. Hard enforcement requires writable cgroups (not available in CoCalc/container environments).
            </div>
          </div>
        </div>
      )}

      {tab === 'settings' && user?.role === 'ADMIN' && (
        <div className="card">
          <div className="card-header"><h4 className="card-title">Server Settings</h4></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <StatRow label="Server ID"  value={server.id} mono />
            <StatRow label="Created"    value={format(new Date(server.createdAt), 'PPpp')} />
            <StatRow label="Updated"    value={format(new Date(server.updatedAt), 'PPpp')} />
            <StatRow label="Port"       value={server.allocatedPort?.toString() ?? '—'} mono />
          </div>
        </div>
      )}

      {tab === 'settings' && user?.role !== 'ADMIN' && (
        <div className="card">
          <p style={{ color: 'var(--color-text-2)', fontSize: 14 }}>
            Server settings are managed by your administrator.
          </p>
        </div>
      )}

      {/* Kill confirm */}
      <ConfirmModal
        open={killConfirm}
        onClose={() => setKillConfirm(false)}
        onConfirm={async () => { setKillConfirm(false); await doAction('kill'); }}
        title="Kill Server"
        message={`Immediately send SIGKILL to "${server.name}"? The process will be terminated without any cleanup.`}
        confirmLabel="Kill"
        danger
      />
    </div>
  );
}

function StatRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--color-border)' }}>
      <span style={{ color: 'var(--color-text-2)', fontSize: 13 }}>{label}</span>
      <span style={{ fontFamily: mono ? 'var(--font-mono)' : undefined, fontSize: 13, color: 'var(--color-text)' }}>{value}</span>
    </div>
  );
}
