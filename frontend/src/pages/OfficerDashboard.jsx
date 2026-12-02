import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, AlertCircle, CheckSquare, ArrowRight } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import DashboardGrid from '../components/DashboardGrid';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import api from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';

export default function OfficerDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/officer/dashboard')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats || {};
  const pendingQueue = data?.pendingQueue || [];
  const recentDecisions = data?.recentDecisions || [];

  return (
    <DashboardLayout
      title="Approving Officer Dashboard"
      subtitle="Review applications forwarded to your stage, record decisions, and view past determinations"
      actions={
        <Link
          to="/officer/reviews"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors"
        >
          <CheckSquare className="w-4 h-4" />
          Open Review Panel
        </Link>
      }
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
          Loading officer dashboard...
        </div>
      ) : (
        <div className="space-y-6">
          <DashboardGrid
            layoutKey="officer"
            items={[
              { id: 'awaiting', title: 'Awaiting Review', size: 'md', node: (
                <StatCard title="Awaiting Review" value={stats.awaiting_review} icon={Clock} accent="dark" />
              ) },
              { id: 'approved', title: 'Approved by You', size: 'sm', node: (
                <StatCard title="Approved by You" value={stats.approved_applications} icon={CheckCircle2} accent="moss" />
              ) },
              { id: 'rejected', title: 'Rejected by You', size: 'sm', node: (
                <StatCard title="Rejected by You" value={stats.rejected_applications} icon={XCircle} />
              ) },
              { id: 'queue', title: 'Applications for Your Decision', size: 'lg', node: (
                <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-army-dark">Applications Forwarded for Your Decision</h3>
                    <Link
                      to="/officer/reviews"
                      className="text-xs font-semibold text-army-mossDark hover:underline inline-flex items-center gap-1"
                    >
                      Open Panel <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {pendingQueue.length === 0 ? (
                    <p className="text-sm text-army-dark/65 py-6 text-center">
                      No applications are currently pending your review.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {pendingQueue.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-army-gray/60 bg-[#FAFBF9] p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-army-mossDark">
                                {item.application_id}
                              </span>
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-army-moss/25 text-army-dark">
                                {item.stage_label}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-army-dark mt-1">
                              {item.applicant_name} ({item.applicant_personnel_id})
                            </p>
                            <p className="text-xs text-army-dark/70">
                              {item.category_name} · {formatDate(item.start_date)} – {formatDate(item.end_date)} ({item.total_days}d)
                            </p>
                          </div>
                          <Link
                            to={`/officer/reviews?selected=${item.id}`}
                            className="px-4 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold transition-colors"
                          >
                            Review & Decide
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) },
              { id: 'decisions', title: 'Recent Decisions', size: 'sm', node: (
                <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-army-dark">Recent Decisions</h3>
                    <Link to="/officer/history" className="text-xs font-semibold text-army-mossDark hover:underline">
                      All
                    </Link>
                  </div>
                  {recentDecisions.length === 0 ? (
                    <p className="text-sm text-army-dark/65 py-6 text-center">No recorded decisions yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {recentDecisions.map((dec) => (
                        <div key={dec.id} className="rounded-xl border border-army-gray/40 bg-[#F6F7F4] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-army-mossDark">
                              {dec.application_code}
                            </span>
                            <StatusBadge status={dec.decision} />
                          </div>
                          <p className="text-xs font-semibold text-army-dark mt-1">{dec.applicant_name}</p>
                          <p className="text-2xs text-army-dark/65 mt-0.5">{formatDateTime(dec.decided_at)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) },
            ]}
          />
        </div>
      )}
    </DashboardLayout>
  );
}
