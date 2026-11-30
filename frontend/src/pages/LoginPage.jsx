import React, { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Shield, Lock, User, AlertCircle, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage, API_BASE_URL } from '../services/api';
import { getHomeRouteForRole } from '../utils/formatters';

const DEV_ACCOUNTS = [
  { label: 'Personnel (Soldier)', username: 'soldier1', password: 'Soldier@1234' },
  { label: 'Unit Admin Staff', username: 'staff1', password: 'Staff@1234' },
  { label: 'Approving Officer 1', username: 'officer1', password: 'Officer@1234' },
  { label: 'Approving Officer 2', username: 'officer2', password: 'Officer@1234' },
  { label: 'Administrator', username: 'admin', password: 'Admin@1234' },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Please enter both username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(username.trim(), password);
      navigate(getHomeRouteForRole(loggedUser.role), { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in. Check credentials and server connection.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F4]">
      <div className="bg-army-dark text-white/90 text-xs py-2 px-4 text-center border-b border-army-mossDark">
        Internal Administrative Prototype Using Fictional Development Data — Not an Officially Approved System
      </div>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 rounded-2xl overflow-hidden shadow-xl border border-army-gray/60 bg-white">
          {/* Left Panel */}
          <div className="lg:col-span-2 bg-army-dark text-white p-8 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-army-mossDark border border-army-moss/40 flex items-center justify-center mb-5">
                <Shield className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Unit Leave Management System</h1>
              <p className="text-sm text-army-gray mt-2 leading-relaxed">
                LAN-based internal administrative portal for leave applications, verification, sequential officer approvals, and central records.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-white/15 space-y-2 text-xs text-army-gray">
              <p className="font-semibold text-white">LAN Server Connection</p>
              <p className="break-all font-mono text-[11px] bg-black/25 px-2.5 py-1.5 rounded-lg">
                {API_BASE_URL.startsWith('/') ? `${window.location.origin}${API_BASE_URL}` : API_BASE_URL}
              </p>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-3 p-6 sm:p-10">
            <h2 className="text-xl font-bold text-army-dark">Sign In to Portal</h2>
            <p className="text-xs text-army-dark/65 mt-1">
              Enter your assigned username and password. Accounts are provisioned by the Administrator.
            </p>

            {error && (
              <div className="mt-4 rounded-xl bg-army-dark/5 border border-army-dark/30 px-4 py-3 flex items-start gap-2.5 text-sm text-army-dark">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-army-dark" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-army-dark/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username"
                    autoComplete="username"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-army-gray focus:outline-none focus:ring-2 focus:ring-army-mossDark focus:border-army-mossDark text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-army-dark/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-army-gray focus:outline-none focus:ring-2 focus:ring-army-mossDark focus:border-army-mossDark text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-army-mossDark hover:bg-army-dark text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>

            {/* Fictional Development Quick-Fill Accounts */}
            <div className="mt-7 pt-5 border-t border-army-gray/40">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-army-dark/75 mb-2.5">
                <Info className="w-3.5 h-3.5 text-army-reseda" />
                <span>Fictional Development Accounts (Quick Fill)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {DEV_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword(acc.password);
                      setError('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-army-gray/70 bg-[#F6F7F4] hover:bg-army-moss/20 text-army-dark transition-colors"
                  >
                    {acc.label}: <span className="font-mono font-semibold">{acc.username}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
