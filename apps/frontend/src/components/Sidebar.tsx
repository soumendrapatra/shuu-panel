/**
 * Sidebar navigation component.
 */

import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Server,
  Users,
  Settings,
  ScrollText,
  LogOut,
  Zap,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useToast } from './Toast';

const navItems = [
  { to: '/dashboard', icon: <LayoutDashboard size={18} />, label: 'Dashboard' },
  { to: '/servers', icon: <Server size={18} />, label: 'Servers' },
];

const adminItems = [
  { to: '/admin/users', icon: <Users size={18} />, label: 'Users' },
  { to: '/admin/servers', icon: <Server size={18} />, label: 'All Servers' },
  { to: '/admin/logs', icon: <ScrollText size={18} />, label: 'Activity Logs' },
  { to: '/admin/settings', icon: <Settings size={18} />, label: 'Settings' },
];

export function Sidebar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out');
    navigate('/login');
  };

  const initials = user?.username.slice(0, 2).toUpperCase() || '??';

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <Zap size={18} color="white" />
        </div>
        <div>
          <div className="sidebar-logo-text">HostPanel</div>
          <div className="sidebar-logo-subtitle">No-Docker Hosting</div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        <div className="nav-section-label">Main</div>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}

        {user?.role === 'ADMIN' && (
          <>
            <div className="nav-section-label" style={{ marginTop: 16 }}>Admin</div>
            {adminItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                {item.icon}
                {item.label}
              </NavLink>
            ))}
          </>
        )}
      </nav>

      {/* Footer / user info */}
      <div className="sidebar-footer">
        <div className="user-info" onClick={handleLogout} title="Click to log out">
          <div className="user-avatar">{initials}</div>
          <div className="user-details">
            <div className="user-name">{user?.username}</div>
            <div className="user-role">{user?.role}</div>
          </div>
          <LogOut size={15} style={{ color: 'var(--color-text-3)', flexShrink: 0 }} />
        </div>
      </div>
    </aside>
  );
}
