import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Download, Printer, BarChart3, Filter } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import api from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

export default function ReportsPage() {
  const { user } = useAuth();
  const isOfficer = user?.role === 'approving_officer';
  const [reportType, setReportType] = useState('applications');
  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    category_id: '',
    status: '',
    personnel_id: '',
    officer_user_id: '',
    search: '',
  });
  const [data, setData] = useState({
    applications: [],
    monthlySummary: [],
    officerDecisions: [],
    filters: { categories: [], personnelList: [], officers: [] },
  });
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports', {
        params: { report_type: reportType, ...filters },
      });
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [reportType, filters]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportCsv = async () => {
    const res = await api.get('/reports', {
      params: { report_type: reportType, ...filters, format: 'csv' },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `leave-report-${reportType}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const applyPresetStatus = (presetStatus) => {
    setReportType('applications');
    setFilters((prev) => ({ ...prev, status: presetStatus }));
  };

  return (
    <DashboardLayout
      title="Reports & Administrative Records"
      subtitle="Generate real-time database reports with date, category, status filters, CSV export, and printable layout"
      actions={
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-army-gray text-army-dark hover:bg-army-gray/20 text-xs font-semibold transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Report Tabs & Quick Presets */}
        <div className="bg-white rounded-2xl border border-army-gray/60 p-4 shadow-sm space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'applications', label: 'Personnel / Leave Applications' },
                { id: 'monthly', label: 'Monthly Summary' },
                { id: 'officer_decisions', label: 'Officer-Wise Approval Records' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReportType(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    reportType === tab.id
                      ? 'bg-army-mossDark text-white'
                      : 'bg-[#F6F7F4] text-army-dark hover:bg-army-moss/20'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-army-dark/65 font-medium mr-1">Quick Views:</span>
              <button
                type="button"
                onClick={() => applyPresetStatus('Approved')}
                className="px-2.5 py-1 rounded-lg border border-army-gray hover:bg-army-moss/20 font-medium"
              >
                Approved
              </button>
              <button
                type="button"
                onClick={() => applyPresetStatus('Rejected')}
                className="px-2.5 py-1 rounded-lg border border-army-gray hover:bg-army-moss/20 font-medium"
              >
                Rejected
              </button>
              <button
                type="button"
                onClick={() => applyPresetStatus('Forwarded for Approval')}
                className="px-2.5 py-1 rounded-lg border border-army-gray hover:bg-army-moss/20 font-medium"
              >
                Pending Approval
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilters({
                    start_date: '',
                    end_date: '',
                    category_id: '',
                    status: '',
                    personnel_id: '',
                    officer_user_id: '',
                    search: '',
                  })
                }
                className="px-2.5 py-1 rounded-lg text-army-mossDark font-semibold hover:underline"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-3 border-t border-army-gray/35">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold uppercase text-army-dark/60 mb-1">
                <Filter className="w-3 h-3 inline mr-1" />
                Search
              </label>
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder="Personnel ID, Name, Unit, App ID..."
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-army-dark/60 mb-1">From Date</label>
              <input
                type="date"
                value={filters.start_date}
                onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase text-army-dark/60 mb-1">To Date</label>
              <input
                type="date"
                value={filters.end_date}
                onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-xs"
              />
            </div>
            {!isOfficer && (
              <div>
                <label className="block text-[11px] font-semibold uppercase text-army-dark/60 mb-1">Leave Type</label>
                <select
                  value={filters.category_id}
                  onChange={(e) => setFilters({ ...filters, category_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-xs"
                >
                  <option value="">All Categories</option>
                  {data.filters?.categories?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold uppercase text-army-dark/60 mb-1">Status</label>
              <select
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-xs"
              >
                <option value="">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Forwarded for Approval">Forwarded for Approval</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        {/* Printable Header */}
        <div className="hidden print:block mb-4 border-b border-army-dark pb-3">
          <h2 className="text-lg font-bold">Unit Leave Management System — Official Report ({reportType})</h2>
          <p className="text-xs">Generated on {new Date().toLocaleString()}</p>
        </div>

        {/* Report Table */}
        <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden print-container">
          <div className="px-5 py-3.5 bg-[#F6F7F4] border-b border-army-gray/40 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-army-mossDark" />
            <h3 className="text-sm font-bold text-army-dark">
              {reportType === 'monthly'
                ? 'Monthly Leave Application Summary'
                : reportType === 'officer_decisions'
                ? 'Officer-Wise Approval & Rejection Records'
                : 'Leave Applications & Personnel History Report'}
            </h3>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-army-dark/65">Generating report from database...</div>
          ) : reportType === 'monthly' ? (
            data.monthlySummary.length === 0 ? (
              <div className="p-8 text-center text-sm text-army-dark/65">No monthly data for selected filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F6F7F4] text-xs uppercase text-army-dark/70 border-b border-army-gray/40">
                    <tr>
                      <th className="px-5 py-3">Month</th>
                      <th className="px-5 py-3">Total Applications</th>
                      <th className="px-5 py-3">Approved</th>
                      <th className="px-5 py-3">Rejected</th>
                      <th className="px-5 py-3">Pending</th>
                      <th className="px-5 py-3">Total Leave Days</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-army-gray/35">
                    {data.monthlySummary.map((row) => (
                      <tr key={row.month}>
                        <td className="px-5 py-3 font-mono font-bold text-army-dark">{row.month}</td>
                        <td className="px-5 py-3 font-semibold">{row.total}</td>
                        <td className="px-5 py-3 font-semibold text-army-mossDark">{row.approved}</td>
                        <td className="px-5 py-3 font-semibold">{row.rejected}</td>
                        <td className="px-5 py-3">{row.pending}</td>
                        <td className="px-5 py-3 font-bold">{row.total_days}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : reportType === 'officer_decisions' ? (
            data.officerDecisions.length === 0 ? (
              <div className="p-8 text-center text-sm text-army-dark/65">No officer decisions match filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F7F4] uppercase text-army-dark/70 border-b border-army-gray/40">
                    <tr>
                      <th className="px-4 py-3">App ID</th>
                      <th className="px-4 py-3">Approving Officer</th>
                      <th className="px-4 py-3">Applicant</th>
                      <th className="px-4 py-3">Leave Type</th>
                      <th className="px-4 py-3">Decision</th>
                      <th className="px-4 py-3">Reason / Remarks</th>
                      <th className="px-4 py-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-army-gray/35">
                    {data.officerDecisions.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-3 font-mono font-bold text-army-mossDark">{d.application_code}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-army-dark">{d.officer_name}</p>
                          <p className="text-army-dark/65">{d.officer_designation}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{d.applicant_name}</p>
                          <p className="text-army-dark/65">{d.applicant_personnel_id}</p>
                        </td>
                        <td className="px-4 py-3">{d.category_name}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={d.decision} />
                        </td>
                        <td className="px-4 py-3 max-w-xs">{d.rejection_reason || d.remarks || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(d.decided_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : data.applications.length === 0 ? (
            <div className="p-8 text-center text-sm text-army-dark/65">No matching records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F7F4] uppercase text-army-dark/70 border-b border-army-gray/40">
                  <tr>
                    <th className="px-4 py-3">App ID</th>
                    <th className="px-4 py-3">Personnel</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Leave Type</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right no-print">Tracker</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-army-gray/35">
                  {data.applications.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono font-bold text-army-mossDark">{a.application_id}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-army-dark">{a.applicant_name}</p>
                        <p className="text-army-dark/65">{a.applicant_personnel_id}</p>
                      </td>
                      <td className="px-4 py-3">{a.applicant_unit}</td>
                      <td className="px-4 py-3">{a.category_name}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDate(a.start_date)} – {formatDate(a.end_date)}
                      </td>
                      <td className="px-4 py-3 font-bold">{a.total_days}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="px-4 py-3 text-right no-print">
                        <Link
                          to={`/personnel/applications/${a.id}`}
                          className="text-army-mossDark font-semibold hover:underline"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
