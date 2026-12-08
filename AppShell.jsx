import React, { useState, useEffect } from 'react';
import {
  Bell,
  Menu,
  X,
  LogOut,
  CheckCheck,
  LayoutDashboard,
  CheckSquare,
  Users,
  Sparkles,
  MessageSquareText,
  AlertTriangle,
  Award,
  UserCircle,
  BarChart3,
} from 'lucide-react';
import { api, formatDateTime } from './api.js';
import { resolveAvatar } from './avatars.js';

export const NAV_ITEMS_BY_ROLE = {
  manager: [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'ai', label: 'AI Assistant', icon: Sparkles },
    { id: 'tasks', label: 'Tasks & Redistribution', icon: CheckSquare },
    { id: 'team', label: 'Team & Workload', icon: Users },
    { id: 'updates', label: 'Daily Updates', icon: MessageSquareText },
    { id: 'reports', label: 'Difficulty Reports', icon: AlertTriangle },
    { id: 'analytics', label: 'Team Analytics', icon: BarChart3 },
    { id: 'profile', label: 'My Profile', icon: UserCircle },
  ],
  employee: [
    { id: 'overview', label: 'My Dashboard', icon: LayoutDashboard },
    { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
    { id: 'updates', label: 'Daily Updates', icon: MessageSquareText },
    { id: 'report', label: 'Report Difficulty', icon: AlertTriangle },
    { id: 'feedback', label: 'Feedback & Badges', icon: Award },
    { id: 'profile', label: 'My Profile', icon: UserCircle },
  ],
};

export default function AppShell({
  user,
  activeTab,
  onTabChange,
  onLogout,
  notifications = [],
  unreadCount = 0,
  onRefreshNotifications,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = NAV_ITEMS_BY_ROLE[user.role] || NAV_ITEMS_BY_ROLE.employee;
  const currentNav = navItems.find((n) => n.id === activeTab) || navItems[0];

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleMarkRead = async (id) => {
    await api.patch(`/api/notifications/${id}/read`);
    onRefreshNotifications?.();
  };

  const handleMarkAllRead = async () => {
    await api.post('/api/notifications/read-all');
    onRefreshNotifications?.();
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0E6B62] text-[#FFFFFF] dark-surface">
      <div className="px-5 py-5 border-b border-[#26C2B3]/25 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[5px] bg-[#FFCE32] text-[#0B3B36] border border-[#0B3B36] flex items-center justify-center font-heading font-extrabold">
            F
          </div>
          <div>
            <span className="font-heading text-lg font-extrabold tracking-tight text-[#FFFFFF] block leading-none">
              FLOWOPS
            </span>
            <span className="text-[11px] uppercase tracking-[0.1em] text-[#E9F7F5]">
              {user.role === 'manager' ? 'Manager Suite' : 'Employee Hub'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded text-[#FFFFFF] hover:bg-[#0B3B36]"
        >
          <X size={20} strokeWidth={1.5} />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                setMobileOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[5px] text-sm font-semibold transition-colors cursor-pointer text-left ${
                isActive
                  ? 'bg-[#0B3B36] text-[#FFCE32] border border-[#FFCE32]/40'
                  : 'text-[#E9F7F5] hover:bg-[#0B3B36]/55 hover:text-[#FFFFFF]'
              }`}
            >
              <Icon
                size={18}
                strokeWidth={1.5}
                className={isActive ? 'text-[#FFCE32]' : 'text-[#FFCE32]/85'}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#26C2B3]/25 bg-[#0B3B36]/40">
        <div className="flex items-center gap-3 mb-3">
          <img
            src={resolveAvatar(user.avatar_url)}
            alt=""
            className="w-10 h-10 rounded-[5px] border border-[#26C2B3]/40 bg-[#FFFFFF] object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#FFFFFF] truncate">{user.name}</p>
            <p className="text-xs text-[#E9F7F5] truncate">{user.job_title}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-[5px] bg-[#0B3B36] hover:bg-[#0B3B36]/80 text-[#FFCE32] text-xs font-bold border border-[#26C2B3]/30 cursor-pointer"
        >
          <LogOut size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 border-r border-[#0B3B36]">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0B3B36]/60"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside aria-label="Mobile navigation" className="w-72 max-w-[85vw] h-full shadow-xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#D9E4E2] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-[5px] border border-[#D9E4E2] text-[#0B3B36] hover:bg-[#E9F7F5]"
            >
              <Menu size={20} strokeWidth={1.5} />
            </button>
            <div className="min-w-0">
              <span className="section-label block">
                {user.role === 'manager' ? 'Manager Workspace' : 'Employee Workspace'}
              </span>
              <h1 className="font-heading text-lg sm:text-xl font-bold text-[#0B3B36] truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 relative">
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-[4px] bg-[#E9F7F5] border border-[#D9E4E2] text-xs font-semibold text-[#0E6B62]">
              {user.department}
            </span>

            {/* Notifications Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
                className="relative p-2 rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] hover:bg-[#E9F7F5] text-[#0E6B62] cursor-pointer"
              >
                <Bell size={18} strokeWidth={1.5} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFCE32] text-[#0B3B36] border border-[#0B3B36] text-[10px] font-extrabold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Notifications panel"
                  className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[75vh] overflow-y-auto bg-[#FFFFFF] border-2 border-[#0B3B36] rounded-[6px] shadow-offset-teal z-50"
                >
                  <div className="px-4 py-3 bg-[#E9F7F5] border-b border-[#D9E4E2] flex items-center justify-between">
                    <span className="font-heading text-sm font-bold text-[#0B3B36]">
                      Notifications ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E6B62] hover:underline cursor-pointer"
                      >
                        <CheckCheck size={14} strokeWidth={1.5} aria-hidden="true" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="p-5 text-sm text-[#4F6865] text-center">No notifications yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#D9E4E2]">
                      {notifications.map((n) => (
                        <li
                          key={n.id}
                          className={`p-3.5 text-sm ${n.is_read ? 'bg-[#FFFFFF]' : 'bg-[#FDF7E2]'}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-[#0B3B36] text-xs">{n.title}</p>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => handleMarkRead(n.id)}
                                className="text-[11px] font-bold text-[#0E6B62] hover:underline shrink-0 cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-[#4F6865] mt-1">{n.message}</p>
                          <p className="text-[10px] text-[#4F6865] mt-1.5">{formatDateTime(n.created_at)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
