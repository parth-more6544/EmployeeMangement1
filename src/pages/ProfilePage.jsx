import React, { useState } from 'react';
import { UserCircle, Shield, Check, ArrowRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { AlertBanner, Card, StatusBadge } from '../components/ui.jsx';

const AVATAR_PRESETS = [
  { label: 'Elena', url: '/avatars/elena.svg' },
  { label: 'Priya', url: '/avatars/priya.svg' },
  { label: 'Marcus', url: '/avatars/marcus.svg' },
  { label: 'Sofia', url: '/avatars/sofia.svg' },
  { label: 'Daniel', url: '/avatars/daniel.svg' },
  { label: 'Hannah', url: '/avatars/hannah.svg' },
  { label: 'Classic', url: '/avatars/default.svg' },
];

export default function ProfilePage({ user, onUserUpdated }) {
  const [form, setForm] = useState({
    name: user.name || '',
    job_title: user.job_title || '',
    department: user.department || '',
    bio: user.bio || '',
    skills: user.skills || '',
    phone: user.phone || '',
    location: user.location || '',
    avatar_url: user.avatar_url || '/avatars/default.svg',
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });
    if (form.name.trim().length < 2) {
      setFeedback({ type: 'error', message: 'Name must be at least 2 characters.' });
      return;
    }
    setSavingProfile(true);
    try {
      const data = await api.patch('/api/profile', form);
      onUserUpdated(data.user);
      setFeedback({ type: 'success', message: 'Your profile has been updated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });
    if (passwordForm.newPassword.length < 8) {
      setFeedback({ type: 'error', message: 'New password must be at least 8 characters.' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFeedback({ type: 'error', message: 'New password and confirmation do not match.' });
      return;
    }
    setSavingPassword(true);
    try {
      const data = await api.patch('/api/profile', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      onUserUpdated(data.user);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setFeedback({ type: 'success', message: 'Password updated securely.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback.message && (
        <AlertBanner
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback({ type: '', message: '' })}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Summary Card */}
        <Card surface="cream" shadow="coral" className="p-6 flex flex-col gap-4 h-fit">
          <div className="flex items-center gap-4">
            <img
              src={form.avatar_url || '/avatars/default.svg'}
              alt={`${user.name} avatar`}
              className="w-16 h-16 rounded-[6px] border-2 border-[#0B3B36] bg-[#FFFFFF] object-cover"
            />
            <div>
              <h2 className="font-heading text-xl text-[#0B3B36]">{user.name}</h2>
              <p className="text-sm text-[#4F6865]">{user.job_title}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <StatusBadge value={user.role === 'manager' ? 'Manager' : 'Employee'} />
                <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] bg-[#FFFFFF] border border-[#D9E4E2] text-xs font-medium text-[#0B3B36]">
                  {user.weekly_capacity_hours}h / wk capacity
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#D9E4E2] space-y-2 text-sm">
            <p>
              <span className="text-[#4F6865]">Email:</span>{' '}
              <span className="font-medium text-[#0B3B36]">{user.email}</span>
            </p>
            <p>
              <span className="text-[#4F6865]">Department:</span>{' '}
              <span className="font-medium text-[#0B3B36]">{user.department}</span>
            </p>
            {user.location && (
              <p>
                <span className="text-[#4F6865]">Location:</span>{' '}
                <span className="font-medium text-[#0B3B36]">{user.location}</span>
              </p>
            )}
          </div>

          <div>
            <span className="section-label block mb-2">Choose Profile Portrait</span>
            <div className="flex flex-wrap gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const selected = form.avatar_url === preset.url;
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, avatar_url: preset.url }))}
                    aria-label={`Select ${preset.label} avatar`}
                    aria-pressed={selected}
                    className={`relative rounded-[5px] p-0.5 border-2 cursor-pointer ${
                      selected ? 'border-[#0E6B62]' : 'border-transparent hover:border-[#D9E4E2]'
                    }`}
                  >
                    <img src={preset.url} alt="" className="w-10 h-10 rounded-[4px]" />
                    {selected && (
                      <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#FFCE32] border border-[#0B3B36] flex items-center justify-center">
                        <Check size={10} strokeWidth={2.5} className="text-[#0B3B36]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Edit Profile Form */}
        <div className="lg:col-span-2 space-y-6">
          <Card surface="white" className="p-6">
            <div className="flex items-center gap-2 mb-4">
              <UserCircle size={20} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
              <h2 className="font-heading text-lg text-[#0B3B36]">Personal &amp; Role Information</h2>
            </div>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-name" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Full Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-title" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Job Title
                  </label>
                  <input
                    id="prof-title"
                    type="text"
                    value={form.job_title}
                    onChange={(e) => setForm((p) => ({ ...p, job_title: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-dept" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Department
                  </label>
                  <input
                    id="prof-dept"
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-location" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Location
                  </label>
                  <input
                    id="prof-location"
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-phone" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Phone
                  </label>
                  <input
                    id="prof-phone"
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-skills" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                    Core Skills (comma-separated)
                  </label>
                  <input
                    id="prof-skills"
                    type="text"
                    value={form.skills}
                    onChange={(e) => setForm((p) => ({ ...p, skills: e.target.value }))}
                    placeholder="React, SQL, UX Research"
                    className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prof-bio" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Bio &amp; Focus Areas
                </label>
                <textarea
                  id="prof-bio"
                  rows={3}
                  value={form.bio}
                  onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2]"
                />
              </div>

              <div className="flex justify-end">
                <button type="submit" disabled={savingProfile} className="btn-primary">
                  <span>{savingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
                  <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </form>
          </Card>

          {/* Change Password */}
          <Card surface="blush" className="p-6">
            <div className="flex items-center gap-2 mb-4">
              <Shield size={20} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
              <h2 className="font-heading text-lg text-[#0B3B36]">Security &amp; Password</h2>
            </div>
            <form onSubmit={handlePasswordSave} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pw-curr" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Current Password
                </label>
                <input
                  id="pw-curr"
                  type="password"
                  required
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label htmlFor="pw-new" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  New Password
                </label>
                <input
                  id="pw-new"
                  type="password"
                  required
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label htmlFor="pw-conf" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Confirm Password
                </label>
                <input
                  id="pw-conf"
                  type="password"
                  required
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button type="submit" disabled={savingPassword} className="btn-outline">
                  {savingPassword ? 'Updating...' : 'Update Password →'}
                </button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
