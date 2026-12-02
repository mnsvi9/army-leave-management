import React, { useEffect, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Lock, User, AlertCircle, Eye, EyeOff, Users, Plane, ClipboardList } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api, { extractErrorMessage } from '../services/api';
import { getHomeRouteForRole, formatDate } from '../utils/formatters';

const RANK_ROWS = [
  ['OFFR', 'OFFRs'],
  ['JCO', 'JCOs'],
  ['OR', 'ORs'],
];

function StatBox({ icon: Icon, title, total, children }) {
  return (
    <section className="bg-white rounded-2xl border border-army-gray/60 shadow-sm p-5 flex flex-col">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-army-dark">
        <Icon className="w-4 h-4 text-army-mossDark" aria-hidden="true" />
        <span>{title}</span>
        {total != null && <span className="ml-auto text-2xl font-bold text-army-mossDark">{total}</span>}
      </h2>
      <div className="mt-4 flex-1">{children}</div>
    </section>
  );
}

function RankCounts({ counts }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {RANK_ROWS.map(([key, label]) => (
        <div key={key} className="rounded-xl bg-[#F6F7F4] border border-army-gray/40 px-3 py-2.5 text-center">
          <dt className="text-2xs font-semibold uppercase tracking-wider text-army-dark/65">{label}</dt>
          <dd className="text-xl font-bold text-army-dark mt-0.5">{counts?.[key] ?? '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

function UnitSummary() {
  const [stats, setStats] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .get('/public/login-stats')
      .then((res) => setStats(res.data))
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return <p className="text-sm text-army-dark/65">Unit summary is unavailable right now.</p>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <StatBox icon={Users} title="Total Unit Strength" total={stats?.strength.total}>
        <RankCounts counts={stats?.strength} />
      </StatBox>

      <StatBox icon={Plane} title="On Leave" total={stats?.on_leave.total}>
        <RankCounts counts={stats?.on_leave} />
        {stats?.on_leave.people.length > 0 && (
          <ul className="mt-3 space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {stats.on_leave.people.map((p, i) => (
              <li key={i} className="flex items-baseline gap-2 text-xs text-army-dark">
                <span className="font-bold text-army-mossDark w-9 shrink-0">{p.rank_category}</span>
                <span className="font-semibold truncate">{p.full_name}</span>
                <span className="ml-auto text-army-dark/60 shrink-0">till {formatDate(p.end_date)}</span>
              </li>
            ))}
          </ul>
        )}
      </StatBox>

      <div className="md:col-span-2">
        <StatBox icon={ClipboardList} title="Pending Approvals by Officer">
          {!stats ? null : stats.pending_by_officer.length === 0 ? (
            <p className="text-sm text-army-dark/65">No approving officers configured.</p>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {stats.pending_by_officer.map((o, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-xl bg-[#F6F7F4] border border-army-gray/40 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-army-dark truncate">{o.full_name}</p>
                    <p className="text-2xs text-army-dark/65 truncate">{o.designation}</p>
                  </div>
                  <span
                    className={`ml-auto min-w-[2rem] text-center px-2 py-0.5 rounded-full text-sm font-bold ${
                      o.pending > 0 ? 'bg-army-mossDark text-white' : 'bg-army-gray/30 text-army-dark/70'
                    }`}
                  >
                    {o.pending}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </StatBox>
      </div>
    </div>
  );
}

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
    <div className="min-h-screen bg-[#F6F7F4] flex flex-col">
      <header className="bg-army-dark text-white border-b border-army-mossDark">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex items-center gap-4">
          <div className="w-12 h-[4.9rem] rounded-lg bg-white p-1 ring-1 ring-army-moss/40 shrink-0">
            <img src="/logo.png" alt="Simulator Development Division logo" width="246" height="400" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Simulator Development Division</h1>
            <p className="text-xs sm:text-sm text-army-gray mt-0.5">Unit Leave Management System</p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[1fr_22rem] gap-6 items-start">
        <div className="order-2 lg:order-1">
          <UnitSummary />
        </div>

        <div className="order-1 lg:order-2 w-full rounded-2xl overflow-hidden shadow-xl border border-army-gray/60 bg-white">
          <div className="px-6 pt-5">
            <h2 className="text-base font-bold text-army-dark">Sign In</h2>
            <p className="text-xs text-army-dark/65 mt-0.5">Use your assigned credentials</p>
          </div>
        <div className="p-6 pt-4">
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
        </div>
        </div>
      </main>
    </div>
  );
}
