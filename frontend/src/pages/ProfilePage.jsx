import React, { useEffect, useState } from 'react';
import { UserCircle, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import api, { extractErrorMessage } from '../services/api';
import { formatRole } from '../utils/formatters';

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdStatus, setPwdStatus] = useState({ type: '', message: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    api
      .get('/applications/profile')
      .then((res) => {
        setProfile(res.data.profile);
        setBalances(res.data.balances || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdStatus({ type: '', message: '' });
    setSavingPwd(true);
    try {
      const res = await api.post('/auth/change-password', pwdForm);
      setPwdStatus({ type: 'success', message: res.data.message });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwdStatus({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <DashboardLayout title="Personal Profile" subtitle="Account details, configured leave entitlements, and password security">
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/70">
          Loading profile...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Profile Card */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
              <div className="flex items-center gap-4 pb-5 border-b border-army-gray/40">
                <div className="w-14 h-14 rounded-2xl bg-army-mossDark text-white flex items-center justify-center">
                  <UserCircle className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-army-dark">{profile?.full_name || profile?.username}</h3>
                  <p className="text-xs text-army-dark/70">
                    {profile?.designation} · {profile?.unit}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Personnel ID</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">{profile?.personnel_id || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Username</dt>
                  <dd className="font-mono font-semibold text-army-dark mt-0.5">{profile?.username}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Assigned Role</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">{formatRole(profile?.role)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Contact Number</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">{profile?.contact_number || '—'}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Permanent Address</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">{profile?.permanent_address || '—'}</dd>
                </div>
              </dl>
            </div>

            {/* Leave Balances */}
            <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
              <h3 className="text-base font-bold text-army-dark mb-4">Configured Leave Balances ({new Date().getFullYear()})</h3>
              {balances.length === 0 ? (
                <p className="text-sm text-army-dark/65">No leave balances configured for the current year.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {balances.map((b) => (
                    <div key={b.id} className="rounded-xl border border-army-gray/50 bg-[#F6F7F4] p-4">
                      <p className="text-xs font-bold text-army-mossDark">{b.category_code}</p>
                      <p className="text-sm font-semibold text-army-dark">{b.category_name}</p>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="text-xl font-bold text-army-dark">{b.remaining_days}</span>
                        <span className="text-xs text-army-dark/65">
                          of {b.entitled_days} days left
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Password Update */}
          <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm h-fit">
            <div className="flex items-center gap-2.5 mb-4">
              <KeyRound className="w-5 h-5 text-army-mossDark" />
              <h3 className="text-base font-bold text-army-dark">Change Password</h3>
            </div>

            {pwdStatus.message && (
              <div
                className={`mb-4 rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
                  pwdStatus.type === 'success'
                    ? 'bg-army-mossDark/10 border-army-mossDark text-army-dark'
                    : 'bg-army-dark/5 border-army-dark/30 text-army-dark'
                }`}
              >
                {pwdStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-army-mossDark" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-army-dark" />
                )}
                <span>{pwdStatus.message}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-army-dark/80 mb-1">Current Password</label>
                <input
                  type="password"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-army-dark/80 mb-1">New Password</label>
                <input
                  type="password"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-army-dark/80 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                />
              </div>
              <button
                type="submit"
                disabled={savingPwd}
                className="w-full py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {savingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
