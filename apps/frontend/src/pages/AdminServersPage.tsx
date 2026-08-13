/**
 * Admin: Server management page — create and manage all servers.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { Server, Plus, Trash2, Edit2, Play, Square, RefreshCw } from 'lucide-react';
import { admin, servers as serverApi } from '../api/client';
import type { Server as ServerType, User } from '../api/client';
import { Modal, ConfirmModal, EmptyState, Spinner, StatusBadge } from '../components/UI';
import { useToast } from '../components/Toast';
import { useNavigate } from 'react-router-dom';

const RUNTIMES = [
  { value: 'nodejs',  label: 'Node.js', executable: 'node', argsPlaceholder: 'index.js' },
  { value: 'python',  label: 'Python',  executable: 'python3', argsPlaceholder: 'main.py' },
  { value: 'custom',  label: 'Custom',  executable: '', argsPlaceholder: '' },
];

export function AdminServersPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [allServers, setAllServers] = useState<ServerType[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ServerType | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    ownerId: '',
    runtime: 'nodejs',
    startupExecutable: 'node',
    startupArgs: 'index.js',
    allocatedPort: '',
    memoryLimitMb: '512',
    cpuLimitPct: '100',
    diskLimitMb: '2048',
    envVars: '',
  });

  const load = useCallback(async () => {
    try {
      const [serversRes, usersRes] = await Promise.all([
        admin.getServers(),
        admin.getUsers(),
      ]);
      setAllServers(serversRes.data);
      setAllUsers(usersRes.data);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const handleRuntimeChange = (runtime: string) => {
    const rt = RUNTIMES.find((r) => r.value === runtime);
    setForm((f) => ({
      ...f,
      runtime,
      startupExecutable: rt?.executable || '',
      startupArgs: rt?.argsPlaceholder || '',
    }));
  };

  const handleCreate = async () => {
    if (!form.name || !form.ownerId || !form.startupExecutable) {
      toast.error('Please fill all required fields');
      return;
    }

    setActionLoading('create');
    try {
      // Parse env vars (KEY=VALUE format, one per line)
      const envJson: Record<string, string> = {};
      for (const line of form.envVars.split('\n')) {
        const eqIdx = line.indexOf('=');
        if (eqIdx > 0) {
          const k = line.slice(0, eqIdx).trim();
          const v = line.slice(eqIdx + 1).trim();
          if (k) envJson[k] = v;
        }
      }

      await admin.createServer({
        name: form.name,
        ownerId: form.ownerId,
        runtime: form.runtime,
        startupExecutable: form.startupExecutable,
        startupArguments: form.startupArgs.trim().split(/\s+/).filter(Boolean),
        environmentJson: envJson,
        allocatedPort: form.allocatedPort ? parseInt(form.allocatedPort, 10) : undefined,
        memoryLimitMb: parseInt(form.memoryLimitMb, 10) || 512,
        cpuLimitPct: parseInt(form.cpuLimitPct, 10) || 100,
        diskLimitMb: parseInt(form.diskLimitMb, 10) || 2048,
      });

      toast.success(`Server "${form.name}" created`);
      setCreateModal(false);
      setForm({ name: '', ownerId: '', runtime: 'nodejs', startupExecutable: 'node', startupArgs: 'index.js', allocatedPort: '', memoryLimitMb: '512', cpuLimitPct: '100', diskLimitMb: '2048', envVars: '' });
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setActionLoading('delete');
    try {
      await admin.deleteServer(deleteTarget.id);
      toast.success(`Server "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const doAction = async (srv: ServerType, action: 'start' | 'stop' | 'restart') => {
    setActionLoading(srv.id + action);
    try {
      await serverApi[action](srv.id);
      toast.success(`Server ${action}ed`);
      await load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Server Management</h1>
          <p className="page-subtitle">{allServers.length} server{allServers.length !== 1 ? 's' : ''} total</p>
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
          <button id="btn-create-server" className="btn btn-primary" onClick={() => setCreateModal(true)}>
            <Plus size={14} /> Create Server
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><Spinner size="lg" /></div>
      ) : allServers.length === 0 ? (
        <EmptyState
          icon={<Server size={28} />}
          title="No servers yet"
          description="Create the first server to assign to a client."
          action={<button className="btn btn-primary" onClick={() => setCreateModal(true)}><Plus size={14} /> Create Server</button>}
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Runtime</th>
                <th>Port</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {allServers.map((srv) => (
                <tr key={srv.id}>
                  <td style={{ fontWeight: 600, cursor: 'pointer' }} onClick={() => navigate(`/servers/${srv.id}`)}>
                    {srv.name}
                  </td>
                  <td style={{ color: 'var(--color-text-2)' }}>{srv.owner?.username ?? '—'}</td>
                  <td><StatusBadge status={srv.status} /></td>
                  <td>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 4 }}>
                      {srv.runtime}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{srv.allocatedPort ?? '—'}</td>
                  <td>
                    <div className="flex gap-2">
                      <button
                        className="btn btn-success btn-sm"
                        disabled={srv.status === 'RUNNING' || !!actionLoading}
                        onClick={() => doAction(srv, 'start')}
                      >
                        {actionLoading === srv.id + 'start' ? <Spinner size="sm" /> : <Play size={12} />}
                      </button>
                      <button
                        className="btn btn-warning btn-sm"
                        disabled={srv.status === 'STOPPED' || !!actionLoading}
                        onClick={() => doAction(srv, 'stop')}
                      >
                        <Square size={12} />
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/servers/${srv.id}`)}>
                        Open
                      </button>
                      <button
                        className="btn btn-ghost btn-sm btn-icon"
                        onClick={() => setDeleteTarget(srv)}
                        style={{ color: 'var(--color-danger)' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create server modal */}
      <Modal open={createModal} onClose={() => setCreateModal(false)} title="Create Server" size="lg" footer={
        <>
          <button className="btn btn-ghost" onClick={() => setCreateModal(false)}>Cancel</button>
          <button id="btn-create-server-submit" className="btn btn-primary" onClick={handleCreate} disabled={!!actionLoading}>
            {actionLoading === 'create' ? <Spinner size="sm" /> : <Plus size={13} />} Create Server
          </button>
        </>
      }>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label className="form-label">Server Name *</label>
            <input id="new-server-name" className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. My Node Bot" />
          </div>

          <div className="form-group">
            <label className="form-label">Owner *</label>
            <select id="new-server-owner" className="form-select" value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
              <option value="">Select user...</option>
              {allUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.username} ({u.role})</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Runtime *</label>
            <select id="new-server-runtime" className="form-select" value={form.runtime} onChange={(e) => handleRuntimeChange(e.target.value)}>
              {RUNTIMES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Executable *</label>
            <input id="new-server-executable" className="form-input" value={form.startupExecutable} onChange={(e) => setForm({ ...form, startupExecutable: e.target.value })} placeholder="e.g. node" />
          </div>

          <div className="form-group">
            <label className="form-label">Arguments</label>
            <input id="new-server-args" className="form-input" value={form.startupArgs} onChange={(e) => setForm({ ...form, startupArgs: e.target.value })} placeholder="e.g. index.js" />
          </div>

          <div className="form-group">
            <label className="form-label">Port (blank = auto-assign)</label>
            <input id="new-server-port" className="form-input" type="number" value={form.allocatedPort} onChange={(e) => setForm({ ...form, allocatedPort: e.target.value })} placeholder="Auto-assign" />
          </div>

          <div className="form-group">
            <label className="form-label">Memory Limit (MB)</label>
            <input className="form-input" type="number" value={form.memoryLimitMb} onChange={(e) => setForm({ ...form, memoryLimitMb: e.target.value })} />
          </div>

          <div className="form-group">
            <label className="form-label">CPU Limit (%)</label>
            <input className="form-input" type="number" value={form.cpuLimitPct} onChange={(e) => setForm({ ...form, cpuLimitPct: e.target.value })} />
          </div>

          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label className="form-label">Environment Variables (KEY=VALUE, one per line)</label>
            <textarea
              className="form-textarea"
              value={form.envVars}
              onChange={(e) => setForm({ ...form, envVars: e.target.value })}
              placeholder={"NODE_ENV=production\nTOKEN=your-secret-here"}
              rows={4}
            />
          </div>

          <div className="alert alert-warning" style={{ gridColumn: '1/-1' }}>
            ⚠️ Resource limits (Memory, CPU) are informational only in container environments without writable cgroups.
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Server"
        message={`Delete "${deleteTarget?.name}"? The server files will remain on disk but the server record will be removed.`}
        confirmLabel="Delete Server"
        danger
        loading={actionLoading === 'delete'}
      />
    </div>
  );
}
