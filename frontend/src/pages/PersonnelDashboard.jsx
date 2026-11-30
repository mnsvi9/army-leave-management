import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  FilePlus2,
  ArrowRight,
  Bell,
  Award,
  Loader2,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LeaveCertificate from '../components/LeaveCertificate';
import api, { extractErrorMessage } from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';

export default function PersonnelDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Certificate Modal State
  const [certApp, setCertApp] = useState(null);
  const [certLoading, setCertLoading] = useState(false);
  const [certError, setCertError] = useState('');

  useEffect(() => {
    api
      .get('/applications/dashboard')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const openCertificate = async (appId) => {
    setCertError('');
    setCertLoading(true);
    try {
      const res = await api.get(`/applications/${appId}`);
      setCertApp(res.data.application);
    } catch (err) {
      setCertError(extractErrorMessage(err));
    } finally {
      setCertLoading(false);
    }
  };

  const stats = data?.stats || {};
  const balances = data?.balances || [];
  const recentApplications = data?.recentApplications || [];
  const recentUpdates = data?.recentUpdates || [];

  return (
    <DashboardLayout
      title="Personnel Leave Dashboard"
      subtitle="Track applications, approval chain progress, and configured leave balances"
      actions={
        <Link
          to="/personnel/apply"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors shadow-sm"
        >
          <FilePlus2 className="w-4 h-4" />
          Apply for Leave
        </Link>
      }
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/70">
          Loading dashboard...
        </div>
      ) : (
        <div className="space-y-6">
          {certError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-4 py-2 text-xs text-army-dark">
              {certError}
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Total Applications" value={stats.total_applications} icon={FileText} accent="dark" />
            <StatCard title="Pending / In Progress" value={stats.pending_applications} icon={Clock} />
            <StatCard title="Approved Applications" value={stats.approved_applications} icon={CheckCircle2} accent="moss" />
            <StatCard title="Rejected Applications" value={stats.rejected_applications} icon={XCircle} />
          </div>

          {/* Configured Leave Balances */}
          <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-army-dark">Configured Leave Balances</h3>
              <span className="text-xs text-army-dark/65">Year {new Date().getFullYear()}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {balances.map((b) => (
                <div key={b.id} className="rounded-xl border border-army-gray/50 bg-[#F6F7F4] p-3.5">
                  <p className="text-[11px] font-bold uppercase text-army-reseda">{b.category_code}</p>
                  <p className="text-xs font-semibold text-army-dark truncate" title={b.category_name}>
                    {b.category_name}
                  </p>
                  <p className="text-lg font-bold text-army-dark mt-2">
                    {b.remaining_days}{' '}
                    <span className="text-xs font-normal text-army-dark/60">/ {b.entitled_days}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Applications with Visual Mini Progress & Leave Certificate Action */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-army-dark">Recent Applications & Approval Progress</h3>
                <Link
                  to="/personnel/applications"
                  className="text-xs font-semibold text-army-mossDark hover:underline inline-flex items-center gap-1"
                >
                  View All <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentApplications.length === 0 ? (
                <p className="text-sm text-army-dark/65 py-6 text-center">
                  No leave applications submitted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {recentApplications.map((app) => {
                    const totalStages = app.assignments?.length || 0;
                    const approvedStages = (app.assignments || []).filter(
                      (a) => a.decision_status === 'Approved'
                    ).length;

                    return (
                      <div
                        key={app.id}
                        className="rounded-xl border border-army-gray/60 hover:border-army-mossDark p-4 transition-colors bg-[#FAFBF9] hover:bg-white"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            to={`/personnel/applications/${app.id}`}
                            className="flex items-center gap-2 hover:underline"
                          >
                            <span className="font-mono text-xs font-bold text-army-mossDark">
                              {app.application_id}
                            </span>
                            <span className="text-army-gray">·</span>
                            <span className="text-sm font-semibold text-army-dark">
                              {app.category_name}
                            </span>
                          </Link>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={app.status} />
                            {app.status === 'Approved' && (
                              <button
                                type="button"
                                onClick={() => openCertificate(app.id)}
                                disabled={certLoading}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#4B5320] hover:bg-[#2B310A] text-white text-xs font-bold transition-colors shadow-sm disabled:opacity-50"
                                title="View & Download Leave Certificate"
                              >
                                <Award className="w-3.5 h-3.5 text-[#929A68]" />
                                Leave Certificate
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-army-dark/70">
                          <span>
                            {formatDate(app.start_date)} to {formatDate(app.end_date)} ({app.total_days} days)
                          </span>
                          {totalStages > 0 && (
                            <span className="font-medium text-army-dark">
                              Approval Stages: {approvedStages}/{totalStages} approved
                            </span>
                          )}
                        </div>

                        {totalStages > 0 && (
                          <div className="mt-2.5 flex items-center gap-1.5">
                            {app.assignments.map((st) => (
                              <span
                                key={st.id}
                                title={`${st.officer_name}: ${st.decision_status}`}
                                className={`h-2 flex-1 rounded-full ${
                                  st.decision_status === 'Approved'
                                    ? 'bg-army-mossDark'
                                    : st.decision_status === 'Rejected'
                                    ? 'bg-army-dark'
                                    : st.decision_status === 'Pending Review'
                                    ? 'bg-army-reseda'
                                    : st.decision_status === 'Correction Required'
                                    ? 'bg-army-moss'
                                    : 'bg-army-gray/50'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Updates */}
            <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Bell className="w-4 h-4 text-army-mossDark" />
                <h3 className="text-base font-bold text-army-dark">Recent Updates</h3>
              </div>

              {recentUpdates.length === 0 ? (
                <p className="text-sm text-army-dark/65 py-6 text-center">No recent updates.</p>
              ) : (
                <div className="space-y-3">
                  {recentUpdates.map((upd) => (
                    <div key={upd.id} className="rounded-xl border border-army-gray/40 bg-[#F6F7F4] p-3">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-bold text-army-mossDark">{upd.application_code}</span>
                        <span className="text-army-dark/60">{formatDateTime(upd.created_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-army-dark mt-1">{upd.author_name}</p>
                      <p className="text-xs text-army-dark/80 mt-0.5 line-clamp-3">{upd.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
