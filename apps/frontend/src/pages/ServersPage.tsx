/**
 * Servers list page.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Server, Plus, RefreshCw } from 'lucide-react';
import { servers } from '../api/client';
import type { Server as ServerType } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge, EmptyState, Spinner } from '../components/UI';
import { useToast } from '../components/Toast';

export function ServersPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [serverList, setServerList] = useState<ServerType[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await servers.list();
      setServerList(res.data);
    } catch (err: any) {
      toast.error('Failed to load servers');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const doAction = async (id: string, action: 'start' | 'stop' | 'restart' | 'kill') => {
    setActionId(id);
    try {
      await servers[action](id);
      toast.success(`Server ${action}ed`);
      await load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionId(null);
    }
  };

  if (loading) {
    return (
      <div className="page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Servers</h1>
          <p className="page-subtitle">{serverList.length} server{serverList.length !== 1 ? 's' : ''} total</p>
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost btn-sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </button>
          {user?.role === 'ADMIN' && (
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/admin/servers')}>
              <Plus size={14} /> New Server
            </button>
          )}
        </div>
      </div>

      {serverList.length === 0 ? (
        <EmptyState
          icon={<Server size={28} style={{ color: 'var(--color-text-3)' }} />}
          title="No servers yet"
          description={user?.role === 'ADMIN'
            ? 'Create a server from the Admin panel to get started.'
            : 'Your administrator hasn\'t assigned any servers to you yet.'}
          action={user?.role === 'ADMIN' ? (
            <button className="btn btn-primary" onClick={() => navigate('/admin/servers')}>
              <Plus size={14} /> Create Server
            </button>
          ) : undefined}
        />
      ) : (
        <div className="grid-2">
          {serverList.map((srv) => (
            <div key={srv.id} className="server-card" onClick={() => navigate(`/servers/${srv.id}`)}>
              <div className="server-card-header">
                <div>
                  <div className="server-name">{srv.name}</div>
                  <div className="server-meta">
                    {srv.runtime} · Port {srv.allocatedPort ?? 'unassigned'}
                    {user?.role === 'ADMIN' && ` · Owner: ${srv.owner?.username}`}
                  </div>
                </div>
                <StatusBadge status={srv.status} />
              </div>

              <div style={{ display: 'flex', gap: 8, fontSize: 12, color: 'var(--color-text-3)', marginBottom: 12, fontFamily: 'var(--font-mono)' }}>
                <span>{srv.startupExecutable} {JSON.parse(srv.startupArguments || '[]').join(' ')}</span>
              </div>

              <div className="server-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  id={`btn-start-${srv.id}`}
                  className="btn btn-success btn-sm"
                  disabled={srv.status === 'RUNNING' || srv.status === 'STARTING' || actionId === srv.id}
                  onClick={() => doAction(srv.id, 'start')}
                >
                  {actionId === srv.id ? <Spinner size="sm" /> : 'Start'}
                </button>
                <button
                  id={`btn-stop-${srv.id}`}
                  className="btn btn-warning btn-sm"
                  disabled={srv.status === 'STOPPED' || srv.status === 'STOPPING' || actionId === srv.id}
                  onClick={() => doAction(srv.id, 'stop')}
                >
                  Stop
                </button>
                <button
                  id={`btn-restart-${srv.id}`}
                  className="btn btn-secondary btn-sm"
                  disabled={actionId === srv.id}
                  onClick={() => doAction(srv.id, 'restart')}
                >
                  Restart
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => navigate(`/servers/${srv.id}`)}
                >
                  Manage →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
