import React, { useState } from 'react';
import {
  ShieldCheck,
  Sparkles,
  Scale,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Briefcase,
  Building2,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { AlertBanner, Card } from '../components/ui.jsx';

const DEMO_ACCOUNTS = [
  {
    label: 'Manager Demo (Elena Vance)',
    email: 'manager@flowops.io',
    password: 'Manager@123',
    roleNote: 'Team analytics, AI rebalancing & task assignment',
  },
  {
    label: 'Employee Demo (Priya Nair — Overloaded)',
    email: 'priya@flowops.io',
    password: 'Employee@123',
    roleNote: '115% workload, urgent priority & difficulty report',
  },
  {
    label: 'Employee Demo (Daniel Park — Available)',
    email: 'daniel@flowops.io',
    password: 'Employee@123',
    roleNote: '35% workload, ready to receive redistributed tasks',
  },
];

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    job_title: '',
    department: 'Product Engineering',
    skills: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (serverError) setServerError('');
  };

  const validate = () => {
    const errors = {};
    if (mode === 'register' && form.name.trim().length < 2) {
      errors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Please enter a valid work email address.';
    }
    if (mode === 'login' && form.password.length === 0) {
      errors.password = 'Please enter your password.';
    }
    if (mode === 'register' && form.password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    }
    if (mode === 'register' && form.job_title.trim().length < 2) {
      errors.job_title = 'Please enter your job title.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email: form.email.trim(), password: form.password }
          : {
              name: form.name.trim(),
              email: form.email.trim(),
              password: form.password,
              role: form.role,
              job_title: form.job_title.trim(),
              department: form.department.trim(),
              skills: form.skills.trim(),
            };

      const data = await api.post(endpoint, payload);
      onAuthenticated(data.user);
    } catch (err) {
      setServerError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (account) => {
    setMode('login');
    setFieldErrors({});
    setServerError('');
    setForm((prev) => ({ ...prev, email: account.email, password: account.password }));
    setSubmitting(true);
    try {
      const data = await api.post('/api/auth/login', {
        email: account.email,
        password: account.password,
      });
      onAuthenticated(data.user);
    } catch (err) {
      setServerError(err.message || 'Could not sign in to demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  const passwordStrength =
    form.password.length >= 12 && /[A-Z]/.test(form.password) && /[0-9]/.test(form.password)
      ? 'Strong'
      : form.password.length >= 8
      ? 'Good'
      : form.password.length > 0
      ? 'Too short'
      : '';

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col lg:flex-row">
      <a href="#auth-main" className="skip-link">
        Skip to sign in form
      </a>

      {/* Left Brand Editorial Panel — Deep Pine Teal */}
      <aside
        aria-label="FLOWOPS overview"
        className="lg:w-[44%] bg-[#0E6B62] text-[#FFFFFF] dark-surface p-8 sm:p-12 lg:p-14 flex flex-col justify-between border-b-2 lg:border-b-0 lg:border-r-2 border-[#0B3B36]"
      >
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[6px] bg-[#FFCE32] text-[#0B3B36] border-2 border-[#0B3B36] flex items-center justify-center font-heading font-extrabold text-lg">
              F
            </div>
            <div>
              <span className="font-heading text-xl font-extrabold tracking-tight text-[#FFFFFF] block">
                FLOWOPS
              </span>
              <span className="text-xs uppercase tracking-[0.12em] text-[#E9F7F5]">
                Productivity &amp; Capacity OS
              </span>
            </div>
          </div>

          <div className="mt-10 lg:mt-14">
            <p className="font-handwritten text-2xl text-[#FFCE32] mb-2">
              Work smarter, never stretched thin
            </p>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#FFFFFF] leading-[1.15]">
              Fair workloads. Clear priorities. Real-time AI guidance.
            </h1>
            <p className="mt-4 text-[#E9F7F5] text-base leading-relaxed max-w-md">
              FLOWOPS connects employees and managers around transparent task capacity, early blocker reporting, and data-backed workload balancing.
            </p>
          </div>

          <ul className="mt-10 space-y-5" aria-label="Key capabilities">
            <li className="flex items-start gap-3.5">
              <span className="p-2 rounded-[5px] bg-[#0B3B36] text-[#FFCE32] shrink-0 mt-0.5" aria-hidden="true">
                <Scale size={18} strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="font-heading text-sm font-bold text-[#FFFFFF]">
                  Protect Employee Bandwidth
                </h2>
                <p className="text-sm text-[#E9F7F5] mt-0.5">
                  Spot overloaded team members early and surface workload difficulties without friction.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3.5">
              <span className="p-2 rounded-[5px] bg-[#0B3B36] text-[#FFCE32] shrink-0 mt-0.5" aria-hidden="true">
                <Sparkles size={18} strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="font-heading text-sm font-bold text-[#FFFFFF]">
                  Transparent AI Recommendations
                </h2>
                <p className="text-sm text-[#E9F7F5] mt-0.5">
                  Every rebalancing suggestion cites real capacity hours, skills, and deadline risks for one-click manager approval.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3.5">
              <span className="p-2 rounded-[5px] bg-[#0B3B36] text-[#FFCE32] shrink-0 mt-0.5" aria-hidden="true">
                <ShieldCheck size={18} strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="font-heading text-sm font-bold text-[#FFFFFF]">
                  Role-Based Security &amp; Privacy
                </h2>
                <p className="text-sm text-[#E9F7F5] mt-0.5">
                  Scrypt-hashed credentials, signed HttpOnly sessions, and strict employee/manager permission boundaries.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <div className="mt-10 pt-6 border-t border-[#26C2B3]/30 flex flex-wrap items-center justify-between gap-2 text-xs text-[#E9F7F5]">
          <span>WCAG AA Accessible Interface</span>
          <span>Encrypted Session Protection</span>
        </div>
      </aside>

      {/* Right Authentication Workspace */}
      <main id="auth-main" className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#FFFFFF]">
        <div className="w-full max-w-md space-y-6">
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-[6px] bg-[#E9F7F5] border border-[#D9E4E2]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setFieldErrors({});
                setServerError('');
              }}
              className={`py-2.5 px-4 text-sm font-bold rounded-[4px] transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#0E6B62] text-[#FFFFFF]'
                  : 'text-[#0B3B36] hover:bg-[#FFFFFF]/60'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setFieldErrors({});
                setServerError('');
              }}
              className={`py-2.5 px-4 text-sm font-bold rounded-[4px] transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#0E6B62] text-[#FFFFFF]'
                  : 'text-[#0B3B36] hover:bg-[#FFFFFF]/60'
              }`}
            >
              Create Account
            </button>
          </div>

          <Card surface="white" shadow="teal" className="p-6 sm:p-7">
            <div className="mb-5">
              <span className="section-label">
                {mode === 'login' ? 'Secure Workspace Access' : 'New Team Member Onboarding'}
              </span>
              <h2 className="font-heading text-2xl font-bold text-[#0B3B36] mt-1">
                {mode === 'login' ? 'Sign in to FLOWOPS' : 'Create your account'}
              </h2>
              <p className="text-sm text-[#4F6865] mt-1">
                {mode === 'login'
                  ? 'Enter your credentials to open your role-specific dashboard.'
                  : 'Register as an employee or manager with role-isolated permissions.'}
              </p>
            </div>

            {serverError && (
              <div className="mb-4">
                <AlertBanner type="error" message={serverError} onDismiss={() => setServerError('')} />
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === 'register' && (
                <>
                  <fieldset>
                    <legend className="block text-sm font-semibold text-[#0B3B36] mb-1.5">
                      Account Role
                    </legend>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { value: 'employee', label: 'Employee', desc: 'Tasks & workload' },
                        { value: 'manager', label: 'Manager', desc: 'Team & AI balance' },
                      ].map((opt) => (
                        <label
                          key={opt.value}
                          className={`flex flex-col p-3 rounded-[5px] border cursor-pointer transition-colors ${
                            form.role === opt.value
                              ? 'bg-[#FDF7E2] border-[#0B3B36]'
                              : 'bg-[#FFFFFF] border-[#D9E4E2] hover:bg-[#E9F7F5]/50'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="role"
                              value={opt.value}
                              checked={form.role === opt.value}
                              onChange={(e) => updateField('role', e.target.value)}
                              className="accent-[#0E6B62]"
                            />
                            <span className="text-sm font-bold text-[#0B3B36]">{opt.label}</span>
                          </div>
                          <span className="text-xs text-[#4F6865] mt-0.5 pl-5">{opt.desc}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor="auth-name" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                      Full Name <span aria-hidden="true" className="text-[#9E2A22]">*</span>
                    </label>
                    <div className="relative">
                      <User
                        size={16}
                        strokeWidth={1.5}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        required
                        value={form.name}
                        onChange={(e) => updateField('name', e.target.value)}
                        aria-invalid={Boolean(fieldErrors.name)}
                        aria-describedby={fieldErrors.name ? 'err-name' : undefined}
                        placeholder="Alex Rivera"
                        className="w-full pl-9 pr-3 py-2.5 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] text-[#0B3B36] focus:border-[#0E6B62]"
                      />
                    </div>
                    {fieldErrors.name && (
                      <p id="err-name" className="text-xs text-[#9E2A22] mt-1 font-medium">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                  Work Email <span aria-hidden="true" className="text-[#9E2A22]">*</span>
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    strokeWidth={1.5}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'err-email' : undefined}
                    placeholder="you@flowops.io"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] text-[#0B3B36] focus:border-[#0E6B62]"
                  />
                </div>
                {fieldErrors.email && (
                  <p id="err-email" className="text-xs text-[#9E2A22] mt-1 font-medium">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="block text-sm font-semibold text-[#0B3B36]">
                    Password <span aria-hidden="true" className="text-[#9E2A22]">*</span>
                  </label>
                  {mode === 'register' && passwordStrength && (
                    <span
                      className={`text-xs font-semibold ${
                        passwordStrength === 'Too short' ? 'text-[#9E2A22]' : 'text-[#0E6B62]'
                      }`}
                    >
                      {passwordStrength}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    size={16}
                    strokeWidth={1.5}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    value={form.password}
                    onChange={(e) => updateField('password', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'err-password' : 'hint-password'}
                    placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'}
                    className="w-full pl-9 pr-10 py-2.5 text-sm rounded-[5px] border border-[#D9E4E2] bg-[#FFFFFF] text-[#0B3B36] focus:border-[#0E6B62]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#4F6865] hover:text-[#0B3B36] rounded cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p id="err-password" className="text-xs text-[#9E2A22] mt-1 font-medium">
                    {fieldErrors.password}
                  </p>
                ) : (
                  mode === 'register' && (
                    <p id="hint-password" className="text-xs text-[#4F6865] mt-1">
                      Use at least 8 characters. Passwords are salted and scrypt-hashed.
                    </p>
                  )
                )}
              </div>

              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-title" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                      Job Title <span aria-hidden="true" className="text-[#9E2A22]">*</span>
                    </label>
                    <div className="relative">
                      <Briefcase
                        size={15}
                        strokeWidth={1.5}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-title"
                        type="text"
                        value={form.job_title}
                        onChange={(e) => updateField('job_title', e.target.value)}
                        aria-invalid={Boolean(fieldErrors.job_title)}
                        placeholder="Product Specialist"
                        className="w-full pl-9 pr-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] text-[#0B3B36]"
                      />
                    </div>
                    {fieldErrors.job_title && (
                      <p className="text-xs text-[#9E2A22] mt-1 font-medium">{fieldErrors.job_title}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="auth-dept" className="block text-sm font-semibold text-[#0B3B36] mb-1">
                      Department
                    </label>
                    <div className="relative">
                      <Building2
                        size={15}
                        strokeWidth={1.5}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0E6B62]"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-dept"
                        type="text"
                        value={form.department}
                        onChange={(e) => updateField('department', e.target.value)}
                        placeholder="Engineering"
                        className="w-full pl-9 pr-3 py-2 text-sm rounded-[5px] border border-[#D9E4E2] text-[#0B3B36]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : mode === 'login'
                    ? 'Sign In to Workspace'
                    : 'Create Account & Sign In'}
                </span>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </Card>

          {/* Demo Access Card — Warm Cream */}
          <Card surface="cream" shadow="mint" className="p-5">
            <div className="flex items-center gap-2 mb-2.5">
              <KeyRound size={16} strokeWidth={1.5} className="text-[#0E6B62]" aria-hidden="true" />
              <span className="section-label">Quick Demo Access (Real DB Accounts)</span>
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <div
                  key={acct.email}
                  className="flex items-center justify-between gap-3 bg-[#FFFFFF] border border-[#D9E4E2] rounded-[5px] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B3B36] truncate">{acct.label}</p>
                    <p className="text-[11px] text-[#4F6865] truncate">{acct.roleNote}</p>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoLogin(acct)}
                    className="btn-secondary text-xs shrink-0"
                  >
                    Enter <span aria-hidden="true">→</span>
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
