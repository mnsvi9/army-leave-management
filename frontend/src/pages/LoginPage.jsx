import React, { useState } from 'react';
import { useNavigate, Navigate, Link } from 'react-router-dom';
import { Lock, User, AlertCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { getHomeRouteForRole } from '../utils/formatters';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="min-h-screen flex items-center justify-center bg-[#F6F7F4] p-4 sm:p-8">
      <div className="w-full max-w-md rounded-2xl overflow-hidden shadow-xl border border-army-gray/60 bg-white">
        <div className="bg-army-dark text-white px-8 py-6 flex items-center gap-4 border-b border-army-mossDark">
          <div className="w-16 h-[6.5rem] rounded-xl bg-white p-1.5 ring-1 ring-army-moss/40 shrink-0">
            <img src="/logo.png" alt="" width="246" height="400" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Unit Leave Management System</h1>
            <p className="text-xs text-army-gray mt-0.5">Sign in with your assigned credentials</p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {error && (
            <div className="mb-4 rounded-xl bg-army-dark/5 border border-army-dark/30 px-4 py-3 flex items-start gap-2.5 text-sm text-army-dark">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-army-dark" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-army-gray focus:outline-none focus:ring-2 focus:ring-army-mossDark focus:border-army-mossDark text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-army-dark/55 hover:text-army-dark transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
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

          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-army-mossDark hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to unit summary
          </Link>
        </div>
      </div>
    </div>
  );
}
