import React, { useState, useEffect, useCallback } from 'react';
import { api } from './lib/api.js';
import AuthPage from './pages/AuthPage.jsx';
import AppShell from './components/AppShell.jsx';
import ManagerWorkspace from './pages/ManagerWorkspace.jsx';
import EmployeeWorkspace from './pages/EmployeeWorkspace.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.get('/api/notifications');
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await api.get('/api/auth/me');
        if (mounted && res?.user) {
          setUser(res.user);
        }
      } catch {
        // Not signed in -> show AuthPage
      } finally {
        if (mounted) setCheckingAuth(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      loadNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [user, loadNotifications]);

  const handleAuthenticated = (loggedInUser) => {
    setUser(loggedInUser);
    setActiveTab('overview');
  };

  const handleLogout = async () => {
    try {
      await api.post('/api/auth/logout');
    } finally {
      setUser(null);
      setActiveTab('overview');
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] text-[#0B3B36]" role="status">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 mx-auto rounded-[6px] bg-[#0E6B62] text-[#FFCE32] font-heading font-extrabold flex items-center justify-center">
            F
          </div>
          <p className="text-sm font-medium text-[#4F6865]">Verifying secure session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  return (
    <AppShell
      user={user}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={handleLogout}
      notifications={notifications}
      unreadCount={unreadCount}
      onRefreshNotifications={loadNotifications}
    >
      {user.role === 'manager' ? (
        <ManagerWorkspace
          user={user}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onUserUpdated={setUser}
          onRefreshNotifications={loadNotifications}
        />
      ) : (
        <EmployeeWorkspace
          user={user}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onUserUpdated={setUser}
          onRefreshNotifications={loadNotifications}
        />
      )}
    </AppShell>
  );
}
