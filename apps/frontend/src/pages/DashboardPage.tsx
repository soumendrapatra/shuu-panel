/**
 * Dashboard page — overview stats and recent activity.
 */

import React, { useEffect, useState } from 'react';
import { Server, Users, Play, Square, AlertTriangle, Activity } from 'lucide-react';
import { admin, type DashboardData } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Spinner } from '../components/UI';
import { servers } from '../api/client';
import type { Server as ServerType } from '../api/client';
import { StatusBadge } from '../components/UI';
import { useNavigate } from 'react-router-dom';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [myServers, setMyServers] = useState<ServerType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const serversRes = await servers.list();
        setMyServers(serversRes.data);

        if (user?.role === 'ADMIN') {
          const dash = await admin.getDashboard();
          setDashData(dash.data);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [user]);

  if (loading) {
    return (
      <div className="page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
        <Spinner size="lg" />
      </div>
    );
  }

  const runningCount = myServers.filter((s) => s.status === 'RUNNING').length;
  const stoppedCount = myServers.filter((s) => s.status === 'STOPPED' || s.status === 'CRASHED').length;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Welcome back, {user?.username}
          </h1>
          <p className="page-subtitle">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      {/* Stats grid */}
      {user?.role === 'ADMIN' && dashData ? (
        <div className="grid-4 mb-8">
          <div className="stat-card">
            <div className="stat-icon accent"><Server size={22} /></div>
            <div>
              <div className="stat-value">{dashData.totalServers}</div>
              <div className="stat-label">Total Servers</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon success"><Play size={22} /></div>
            <div>
              <div className="stat-value">{dashData.runningServers}</div>
              <div className="stat-label">Running</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon info"><Square size={22} /></div>
            <div>
              <div className="stat-value">{dashData.stoppedServers}</div>
              <div className="stat-label">Stopped</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon warning"><Users size={22} /></div>
            <div>
              <div className="stat-value">{dashData.totalUsers}</div>
              <div className="stat-label">Users</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid-3 mb-8">
          <div className="stat-card">
            <div className="stat-icon accent"><Server size={22} /></div>
            <div>
              <div className="stat-value">{myServers.length}</div>
              <div className="stat-label">My Servers</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon success"><Play size={22} /></div>
            <div>
              <div className="stat-value">{runningCount}</div>
              <div className="stat-label">Running</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon info"><Square size={22} /></div>
            <div>
              <div className="stat-value">{stoppedCount}</div>
              <div className="stat-label">Stopped</div>
            </div>
          </div>
        </div>
      )}

      {/* Capability warning */}
      {user?.role === 'ADMIN' && dashData && !dashData.capabilities.hardLimitsEnforceable && (
        <div className="alert alert-warning mb-6" style={{ alignItems: 'flex-start' }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Hard resource limits unavailable</strong>
            <p style={{ marginTop: 4, fontSize: 12 }}>
              Running in a container environment (CoCalc) where cgroups are not writable.
              CPU/RAM limits shown in the panel are informational only — they are not enforced by the OS.
            </p>
          </div>
        </div>
      )}

      {/* Recent servers */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={16} style={{ color: 'var(--color-accent-2)' }} />
              {user?.role === 'ADMIN' ? 'Recent Servers' : 'My Servers'}
            </span>
          </h3>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/servers')}>View all →</button>
        </div>

        {myServers.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--color-text-3)' }}>
            No servers yet. {user?.role === 'ADMIN' ? 'Create one from the Admin panel.' : 'Ask your admin to create a server for you.'}
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Runtime</th>
                  <th>Port</th>
                  {user?.role === 'ADMIN' && <th>Owner</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {myServers.slice(0, 8).map((srv) => (
                  <tr key={srv.id} onClick={() => navigate(`/servers/${srv.id}`)} style={{ cursor: 'pointer' }}>
                    <td style={{ fontWeight: 500 }}>{srv.name}</td>
                    <td><StatusBadge status={srv.status} /></td>
                    <td>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 4 }}>
                        {srv.runtime}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {srv.allocatedPort ?? '—'}
                    </td>
                    {user?.role === 'ADMIN' && (
                      <td style={{ color: 'var(--color-text-2)' }}>{srv.owner?.username ?? '—'}</td>
                    )}
                    <td>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={(e) => { e.stopPropagation(); navigate(`/servers/${srv.id}`); }}
                      >
                        Manage →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
