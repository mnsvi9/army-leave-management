import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, FilePlus2, ArrowRight, Award, Loader2 } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import LeaveCertificate from '../components/LeaveCertificate';
import api, { extractErrorMessage } from '../services/api';
import { formatDate } from '../utils/formatters';

const STATUS_OPTIONS = [
  '',
  'Draft',
  'Submitted',
  'Under Verification',
  'Forwarded for Approval',
  'Approved',
  'Rejected',
  'Correction Required',
  'Cancelled',
];

export default function MyApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Certificate modal state
  const [certApp, setCertApp] = useState(null);     // full application object
  const [certLoading, setCertLoading] = useState(false);
  const [certError, setCertError] = useState('');

  const loadApplications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/applications/my', { params: { status, search } });
      setApplications(res.data.applications || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, [status]);

  const openCertificate = async (app) => {
    setCertError('');
    setCertLoading(true);
    try {
      // Fetch full details so we have assignments, remarks, permanent_address, etc.
      const res = await api.get(`/applications/${app.id}`);
      setCertApp(res.data.application);
    } catch (err) {
      setCertError(extractErrorMessage(err));
    } finally {
      setCertLoading(false);
    }
  };

  return (
    <DashboardLayout
      title="My Leave Applications"
      subtitle="View application history, approval chain progress, and officer remarks"
      actions={
        <Link
          to="/personnel/apply"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors"
        >
          <FilePlus2 className="w-4 h-4" />
          Apply for Leave
        </Link>
      }
    >
      <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-army-gray/40 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-army-dark/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadApplications()}
              placeholder="Search by Application ID, leave type, or reason..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-army-gray bg-white text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.filter(Boolean).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadApplications}
            className="px-4 py-2 rounded-xl bg-army-reseda hover:bg-army-mossDark text-white text-sm font-semibold transition-colors"
          >
            Search
          </button>
        </div>

        {certError && (
          <div className="mx-4 mt-3 rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
            {certError}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-army-dark/65">Loading applications...</div>
        ) : applications.length === 0 ? (
          <div className="p-8 text-center text-sm text-army-dark/65">
            No matching leave applications found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/50">
                <tr>
                  <th className="px-5 py-3.5">Application ID</th>
                  <th className="px-5 py-3.5">Leave Type</th>
                  <th className="px-5 py-3.5">Period</th>
                  <th className="px-5 py-3.5">Days</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-army-gray/35">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-5 py-3.5 font-mono font-bold text-army-mossDark">
                      {app.application_id}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-army-dark">{app.category_name}</td>
                    <td className="px-5 py-3.5 text-army-dark/80">
                      {formatDate(app.start_date)} – {formatDate(app.end_date)}
                    </td>
                    <td className="px-5 py-3.5 font-semibold">{app.total_days}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {app.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => openCertificate(app)}
                            disabled={certLoading}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#4B5320]/10 hover:bg-[#4B5320] hover:text-white text-[#4B5320] text-xs font-semibold transition-colors disabled:opacity-50"
                            title="View Leave Certificate"
                          >
                            {certLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Award className="w-3.5 h-3.5" />
                            )}
                            Certificate
                          </button>
                        )}
                        <Link
                          to={`/personnel/applications/${app.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-army-mossDark/10 hover:bg-army-mossDark hover:text-white text-army-mossDark text-xs font-semibold transition-colors"
                        >
                          Track Chain
                          <ArrowRight className="w-3.5 h-3.5" />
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
