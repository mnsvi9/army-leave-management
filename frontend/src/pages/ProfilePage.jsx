import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserCircle,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Clock,
  ArrowRight,
  Award,
  Home,
  Pencil,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import LeaveCertificate from '../components/LeaveCertificate';
import Modal from '../components/Modal';
import HomeDetailsFields, { HOME_FIELDS, pickHomeDetails } from '../components/HomeDetailsFields';
import api, { extractErrorMessage } from '../services/api';
import { formatRole, formatDate } from '../utils/formatters';

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [balances, setBalances] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);

  // Certificate Modal state
  const [certApp, setCertApp] = useState(null);
  const [certLoading, setCertLoading] = useState(false);

  // Compact Change Password Modal state
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdStatus, setPwdStatus] = useState({ type: '', message: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  const [homeOpen, setHomeOpen] = useState(false);
  const [homeForm, setHomeForm] = useState(pickHomeDetails(null));
  const [homeError, setHomeError] = useState('');
  const [savingHome, setSavingHome] = useState(false);

  useEffect(() => {
    api
      .get('/applications/profile')
      .then((res) => {
        setProfile(res.data.profile);
        setBalances(res.data.balances || []);
        setLeaves(res.data.leaves || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const openCertificate = async (appId) => {
    setCertLoading(true);
    try {
      const res = await api.get(`/applications/${appId}`);
      setCertApp(res.data.application);
    } catch (_) {
      // ignore
    } finally {
      setCertLoading(false);
    }
  };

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

  const openHomeEdit = () => {
    setHomeForm(pickHomeDetails(profile));
    setHomeError('');
    setHomeOpen(true);
  };

  const handleHomeSave = async (e) => {
    e.preventDefault();
    setHomeError('');
    setSavingHome(true);
    try {
      const res = await api.put('/applications/profile/home', homeForm);
      setProfile((prev) => ({ ...prev, ...res.data.profile }));
      setHomeOpen(false);
    } catch (err) {
      setHomeError(extractErrorMessage(err));
    } finally {
      setSavingHome(false);
    }
  };

  const totalDaysApplied = leaves.reduce((sum, l) => sum + (Number(l.total_days) || 0), 0);
  const approvedLeavesCount = leaves.filter((l) => l.status === 'Approved').length;

  return (
    <DashboardLayout
      title="Personal Profile & Service Records"
      subtitle="Account details, leave balances, and applied leaves overview summary"
      actions={
        <button
          type="button"
          onClick={() => {
            setPwdStatus({ type: '', message: '' });
            setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            setPwdModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-army-gray bg-white hover:bg-[#F6F7F4] text-army-dark text-xs font-semibold transition-colors shadow-sm"
        >
          <KeyRound className="w-3.5 h-3.5 text-army-mossDark" />
          Change Password
        </button>
      }
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/70">
          Loading profile...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Profile Particulars Card */}
          <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-army-gray/40">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-army-mossDark text-white flex items-center justify-center">
                  <UserCircle className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-army-dark">
                    {profile?.full_name || profile?.username}
                  </h3>
                  <p className="text-xs text-army-dark/70">
                    {profile?.designation} · {profile?.unit}
                  </p>
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">
                  Personnel ID
                </dt>
                <dd className="font-semibold text-army-dark mt-0.5">{profile?.personnel_id || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">
                  Username
                </dt>
                <dd className="font-mono font-semibold text-army-dark mt-0.5">{profile?.username}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">
                  Assigned Role
                </dt>
                <dd className="font-semibold text-army-dark mt-0.5">{formatRole(profile?.role)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">
                  Contact Number
                </dt>
                <dd className="font-semibold text-army-dark mt-0.5">{profile?.contact_number || '—'}</dd>
              </div>
            </dl>
          </div>

          {/* S/O and home address, used on the leave certificate */}
          <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-army-gray/40">
              <div className="flex items-center gap-2.5">
                <Home className="w-5 h-5 text-army-mossDark" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-army-dark">Family & Home Address</h3>
                  <p className="text-xs text-army-dark/70">Printed on your leave certificate. Keep it correct.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={openHomeEdit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-army-gray bg-white hover:bg-[#F6F7F4] text-army-dark text-xs font-semibold transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-army-mossDark" aria-hidden="true" />
                Edit Details
              </button>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-5 text-sm">
              {HOME_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">{label}</dt>
                  <dd className={`font-semibold mt-0.5 ${profile?.[key] ? 'text-army-dark' : 'text-army-dark/45 italic'}`}>
                    {profile?.[key] || 'Not filled in'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Leave Balances (hidden for Administrator) */}
          {profile?.role !== 'administrator' && (
            <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
              <h3 className="text-base font-bold text-army-dark mb-4">
                Configured Leave Balances ({new Date().getFullYear()})
              </h3>
              {balances.length === 0 ? (
                <p className="text-sm text-army-dark/65">No leave balances configured for the current year.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {balances.map((b) => (
                    <div key={b.id} className="rounded-xl border border-army-gray/50 bg-[#F6F7F4] p-4">
                      <p className="text-xs font-bold text-army-mossDark">{b.category_code}</p>
                      <p className="text-sm font-semibold text-army-dark">{b.category_name}</p>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="text-xl font-bold text-army-dark">{b.remaining_days}</span>
                        <span className="text-xs text-army-dark/65">of {b.entitled_days} days left</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Applied Leaves Overview Summary Section (hidden for Administrator) */}
          {profile?.role !== 'administrator' && (
            <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4 pb-4 border-b border-army-gray/40">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-5 h-5 text-army-mossDark" />
                <div>
                  <h3 className="text-base font-bold text-army-dark">Applied Leaves Overview Summary</h3>
                  <p className="text-xs text-army-dark/70">
                    Comprehensive chronological record of all leave applications submitted by your account
                  </p>
                </div>
              </div>

              {/* Metric Chips */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-xl bg-[#F6F7F4] border border-army-gray/50 text-xs font-semibold text-army-dark">
                  Total Applied: <strong>{leaves.length}</strong>
                </span>
                <span className="px-3 py-1 rounded-xl bg-army-mossDark/10 border border-army-mossDark/30 text-xs font-semibold text-army-dark">
                  Approved: <strong>{approvedLeavesCount}</strong>
                </span>
                <span className="px-3 py-1 rounded-xl bg-[#F6F7F4] border border-army-gray/50 text-xs font-semibold text-army-dark">
                  Total Duration: <strong>{totalDaysApplied} Day(s)</strong>
                </span>
              </div>
            </div>

            {leaves.length === 0 ? (
              <p className="text-sm text-army-dark/65 py-6 text-center">
                No leave applications have been submitted by this account yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/40">
                    <tr>
                      <th className="px-4 py-3">Application ID</th>
                      <th className="px-4 py-3">Leave Category</th>
                      <th className="px-4 py-3">Duration</th>
                      <th className="px-4 py-3">Start & End Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-army-gray/30">
                    {leaves.map((l) => (
                      <tr key={l.id} className="hover:bg-[#FAFBF9]">
                        <td className="px-4 py-3 font-mono font-bold text-army-mossDark">
                          {l.application_id}
                        </td>
                        <td className="px-4 py-3 font-medium text-army-dark">
                          {l.category_name} ({l.category_code})
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 font-bold text-army-mossDark">
                            <Clock className="w-3.5 h-3.5" />
                            {l.total_days} Day(s)
                          </span>
                        </td>
                        <td className="px-4 py-3 text-army-dark/85 font-medium whitespace-nowrap">
                          {formatDate(l.start_date)} – {formatDate(l.end_date)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={l.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-army-dark/70 max-w-xs truncate" title={l.reason}>
                          {l.reason}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {l.status === 'Approved' && (
                              <button
                                type="button"
                                onClick={() => openCertificate(l.id)}
                                disabled={certLoading}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#4B5320] hover:bg-[#2B310A] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                                title="View Leave Certificate"
                              >
                                <Award className="w-3.5 h-3.5" />
                                Certificate
                              </button>
                            )}
                            <Link
                              to={`/personnel/applications/${l.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-army-mossDark/10 hover:bg-army-mossDark hover:text-white text-army-mossDark text-xs font-semibold transition-colors"
                            >
                              Track
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={homeOpen}
        onClose={() => setHomeOpen(false)}
        title="Family & Home Address"
        subtitle="These details are printed on your leave certificate"
        icon={Home}
        maxWidthClass="max-w-lg"
      >
        {homeError && (
          <div className="mb-4 rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border bg-army-dark/5 border-army-dark/30 text-army-dark">
            <AlertCircle className="w-4 h-4 shrink-0 text-army-dark" />
            <span>{homeError}</span>
          </div>
        )}
        <form onSubmit={handleHomeSave} className="space-y-4">
          <HomeDetailsFields value={homeForm} onChange={setHomeForm} />
          <div className="flex justify-end gap-2 pt-3 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setHomeOpen(false)}
              className="px-4 py-2 rounded-xl border border-army-gray text-xs font-semibold text-army-dark"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingHome}
              className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              {savingHome ? 'Saving...' : 'Save Details'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Compact Change Password Modal */}
      <Modal
        isOpen={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        title="Change Password"
        subtitle="Update your account login password"
        icon={KeyRound}
        maxWidthClass="max-w-md"
      >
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
            <label className="block text-xs font-semibold text-army-dark/80 mb-1">
              Current Password
            </label>
            <input
              type="password"
              value={pwdForm.currentPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              required
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-army-dark/80 mb-1">
              New Password
            </label>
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
            <label className="block text-xs font-semibold text-army-dark/80 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              value={pwdForm.confirmPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
              required
              minLength={6}
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setPwdModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-army-gray text-xs font-semibold text-army-dark"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPwd}
              className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              {savingPwd ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Leave Certificate Modal */}
      {certApp && (
        <LeaveCertificate
          application={certApp}
          onClose={() => setCertApp(null)}
        />
      )}
    </DashboardLayout>
  );
}
