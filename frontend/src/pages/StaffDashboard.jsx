import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Inbox, SearchCheck, Send, ArrowRight, Activity } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import DashboardGrid from '../components/DashboardGrid';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import api from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';

export default function StaffDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/staff/dashboard')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats || {};
  const queue = data?.queue || [];
  const recentActivity = data?.recentActivity || [];

  return (
    <DashboardLayout
      title="Unit Administrative Staff Dashboard"
      subtitle="Verify submitted applications, assign approval workflows, and maintain unit leave records"
      actions={
        <Link
          to="/staff/applications"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors"
        >
          <SearchCheck className="w-4 h-4" />
          Open Verification Queue
        </Link>
      }
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
          Loading administrative dashboard...
        </div>
      ) : (
        <div className="space-y-6">
          <DashboardGrid
            layoutKey="staff"
            items={[
              { id: 'personnel', title: 'Active Personnel', size: 'sm', node: (
                <StatCard title="Active Personnel" value={stats.total_personnel} icon={Users} accent="dark" />
              ) },
              { id: 'new', title: 'New Submissions', size: 'sm', node: (
                <StatCard title="New Submissions" value={stats.new_applications} icon={Inbox} />
              ) },
              { id: 'verification', title: 'Awaiting Verification', size: 'sm', node: (
                <StatCard title="Awaiting Verification" value={stats.awaiting_verification} icon={SearchCheck} accent="moss" />
              ) },
              { id: 'approval', title: 'Awaiting Approval', size: 'sm', node: (
                <StatCard title="Awaiting Approval" value={stats.awaiting_approval} icon={Send} />
              ) },
              { id: 'queue', title: 'Applications Needing Action', size: 'lg', node: (
                <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-army-dark">Applications Needing Action</h3>
                    <Link
                      to="/staff/applications"
                      className="text-xs font-semibold text-army-mossDark hover:underline inline-flex items-center gap-1"
                    >
                      Search & Filter All <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {queue.length === 0 ? (
                    <p className="text-sm text-army-dark/65 py-6 text-center">No active applications in queue.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/50">
                          <tr>
                            <th className="px-4 py-3">App ID</th>
                            <th className="px-4 py-3">Applicant</th>
                            <th className="px-4 py-3">Type / Dates</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-army-gray/35">
                          {queue.map((app) => (
                            <tr key={app.id} className="hover:bg-[#FAFBF9]">
                              <td className="px-4 py-3 font-mono text-xs font-bold text-army-mossDark">
                                {app.application_id}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-army-dark">{app.applicant_name}</p>
                                <p className="text-xs text-army-dark/65">
                                  {app.applicant_personnel_id} · {app.applicant_unit}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <p className="font-semibold text-army-dark">{app.category_name}</p>
                                <p className="text-army-dark/70">
                                  {formatDate(app.start_date)} – {formatDate(app.end_date)} ({app.total_days}d)
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge status={app.status} />
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Link
                                  to={`/staff/applications?selected=${app.id}`}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-army-mossDark text-white hover:bg-army-dark text-xs font-semibold"
                                >
                                  Inspect
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) },
              { id: 'activity', title: 'Recent Activity', size: 'sm', node: (
                <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-4">
                    <Activity className="w-4 h-4 text-army-mossDark" />
                    <h3 className="text-base font-bold text-army-dark">Recent Activity</h3>
                  </div>
                  <div className="space-y-3">
                    {recentActivity.map((act) => (
                      <div key={act.id} className="rounded-xl border border-army-gray/40 bg-[#F6F7F4] p-3">
                        <div className="flex items-center justify-between text-2xs">
                          <span className="font-mono font-bold text-army-mossDark">{act.application_code}</span>
                          <span className="text-army-dark/60">{formatDateTime(act.created_at)}</span>
                        </div>
                        <p className="text-xs font-semibold text-army-dark mt-1">{act.author_name}</p>
                        <p className="text-xs text-army-dark/75 mt-0.5 line-clamp-2">{act.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) },
            ]}
          />
        </div>
      )}
    </DashboardLayout>
  );
}
