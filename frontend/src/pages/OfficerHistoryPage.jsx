import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import api from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';

export default function OfficerHistoryPage() {
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/officer/decisions')
      .then((res) => setDecisions(res.data.decisions || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="My Decision History"
      subtitle="Chronological log of all leave approvals, rejections, and correction requests recorded by you"
    >
      <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-army-dark/65">Loading decision history...</div>
        ) : decisions.length === 0 ? (
          <div className="p-8 text-center text-sm text-army-dark/65">No decisions recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/50">
                <tr>
                  <th className="px-5 py-3.5">Application</th>
                  <th className="px-5 py-3.5">Applicant</th>
                  <th className="px-5 py-3.5">Leave Details</th>
                  <th className="px-5 py-3.5">My Decision</th>
                  <th className="px-5 py-3.5">Reason / Remarks</th>
                  <th className="px-5 py-3.5">Decided At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-army-gray/35">
                {decisions.map((d) => (
                  <tr key={d.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/personnel/applications/${d.application_id}`}
                        className="font-mono font-bold text-army-mossDark hover:underline"
                      >
                        {d.application_code}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-army-dark">{d.applicant_name}</p>
                      <p className="text-xs text-army-dark/65">
                        {d.applicant_personnel_id} · {d.applicant_unit}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-army-dark">{d.category_name}</p>
                      <p className="text-army-dark/70">
                        {formatDate(d.start_date)} – {formatDate(d.end_date)} ({d.total_days}d)
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={d.decision} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-army-dark/85 max-w-xs">
                      {d.rejection_reason || d.remarks || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-army-dark/70 whitespace-nowrap">
                      {formatDateTime(d.decided_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
