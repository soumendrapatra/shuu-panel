/**
 * Admin: User management page.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { Users, Plus, Trash2, Edit2, UserCheck, UserX } from 'lucide-react';
import { admin } from '../api/client';
import type { User } from '../api/client';
import { Modal, ConfirmModal, EmptyState, Spinner } from '../components/UI';
import { useToast } from '../components/Toast';

export function AdminUsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [deleteUser, setDeleteUser] = useState<User | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [form, setForm] = useState({
    username: '', email: '', password: '', role: 'CLIENT' as 'ADMIN' | 'CLIENT',
  });
  const [editForm, setEditForm] = useState({
    email: '', password: '', role: 'CLIENT' as 'ADMIN' | 'CLIENT', active: true,
  });

  const load = useCallback(async () => {
    try {
      const res = await admin.getUsers();
      setUsers(res.data);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    setActionLoading(true);
    try {
      await admin.createUser(form);
      toast.success(`User "${form.username}" created`);
      setCreateModal(false);
      setForm({ username: '', email: '', password: '', role: 'CLIENT' });
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdate = async () => {
    if (!editUser) return;
    setActionLoading(true);
    try {
      const updates: Record<string, unknown> = { email: editForm.email, role: editForm.role, active: editForm.active };
      if (editForm.password) updates.password = editForm.password;
      await admin.updateUser(editUser.id, updates as any);
      toast.success('User updated');
      setEditUser(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteUser) return;
    setActionLoading(true);
    try {
      await admin.deleteUser(deleteUser.id);
      toast.success(`User "${deleteUser.username}" deleted`);
      setDeleteUser(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const openEdit = (u: User) => {
    setEditUser(u);
    setEditForm({ email: u.email, password: '', role: u.role, active: u.active });
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">{users.length} user{users.length !== 1 ? 's' : ''}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreateModal(true)}>
          <Plus size={14} /> Create User
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
          <Spinner size="lg" />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users size={28} />}
          title="No users"
          description="Create the first user to get started."
          action={<button className="btn btn-primary" onClick={() => setCreateModal(true)}><Plus size={14} /> Create User</button>}
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Servers</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 600 }}>{u.username}</td>
                  <td style={{ color: 'var(--color-text-2)' }}>{u.email}</td>
                  <td>
                    <span style={{
                      fontFamily: 'var(--font-mono)', fontSize: 11,
                      background: u.role === 'ADMIN' ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.06)',
                      color: u.role === 'ADMIN' ? 'var(--color-accent-2)' : 'var(--color-text-2)',
                      padding: '2px 8px', borderRadius: 4,
                    }}>
                      {u.role}
                    </span>
                  </td>
                  <td>
                    {u.active
                      ? <span style={{ color: 'var(--color-success)', fontSize: 12 }}>Active</span>
                      : <span style={{ color: 'var(--color-danger)', fontSize: 12 }}>Disabled</span>
                    }
                  </td>
                  <td style={{ color: 'var(--color-text-2)' }}>{(u as any)._count?.servers ?? 0}</td>
                  <td style={{ color: 'var(--color-text-3)', fontSize: 12 }}>
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button className="btn btn-ghost btn-sm btn-icon" onClick={() => openEdit(u)} title="Edit">
                        <Edit2 size={13} />
                      </button>
                      <button
                        className="btn btn-ghost btn-sm btn-icon"
                        onClick={() => setDeleteUser(u)}
                        title="Delete"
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

      {/* Create modal */}
      <Modal open={createModal} onClose={() => setCreateModal(false)} title="Create User" footer={
        <>
          <button className="btn btn-ghost" onClick={() => setCreateModal(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={handleCreate} disabled={actionLoading || !form.username || !form.email || !form.password}>
            {actionLoading ? <Spinner size="sm" /> : <Plus size={13} />} Create
          </button>
        </>
      }>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input id="new-user-username" className="form-input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="e.g. john_doe" />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input id="new-user-email" className="form-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="john@example.com" />
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input id="new-user-password" className="form-input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Minimum 8 characters" />
          </div>
          <div className="form-group">
            <label className="form-label">Role</label>
            <select id="new-user-role" className="form-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as any })}>
              <option value="CLIENT">Client</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>
      </Modal>

      {/* Edit modal */}
      <Modal open={!!editUser} onClose={() => setEditUser(null)} title={`Edit: ${editUser?.username}`} footer={
        <>
          <button className="btn btn-ghost" onClick={() => setEditUser(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={handleUpdate} disabled={actionLoading}>
            {actionLoading ? <Spinner size="sm" /> : 'Save Changes'}
          </button>
        </>
      }>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input className="form-input" type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">New Password (leave blank to keep current)</label>
            <input className="form-input" type="password" value={editForm.password} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })} placeholder="Leave blank to keep current" />
          </div>
          <div className="form-group">
            <label className="form-label">Role</label>
            <select className="form-select" value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value as any })}>
              <option value="CLIENT">Client</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="form-select" value={editForm.active ? 'active' : 'disabled'} onChange={(e) => setEditForm({ ...editForm, active: e.target.value === 'active' })}>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!deleteUser}
        onClose={() => setDeleteUser(null)}
        onConfirm={handleDelete}
        title="Delete User"
        message={`Permanently delete "${deleteUser?.username}"? All their servers will also be deleted.`}
        confirmLabel="Delete User"
        danger
        loading={actionLoading}
      />
    </div>
  );
}
