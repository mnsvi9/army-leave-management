import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, CheckCircle2, Send, AlertCircle, Plus, Trash2, ExternalLink } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import ApprovalChainTracker from '../components/ApprovalChainTracker';
import Modal from '../components/Modal';
import api, { extractErrorMessage } from '../services/api';
import { formatDate } from '../utils/formatters';

const STATUS_FILTERS = [
  '',
  'Submitted',
  'Under Verification',
  'Forwarded for Approval',
  'Approved',
  'Rejected',
  'Correction Required',
  'Cancelled',
];

export default function StaffApplicationsPage() {
  const [searchParams] = useSearchParams();
  const initialSelected = searchParams.get('selected');

  const [applications, setApplications] = useState([]);
  const [options, setOptions] = useState({ workflows: [], officers: [], categories: [] });
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    category_id: '',
    start_date: '',
    end_date: '',
  });
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Verification & Forwarding Modal
  const [forwardModalOpen, setForwardModalOpen] = useState(false);
  const [verificationRemarks, setVerificationRemarks] = useState('');
  const [chainMode, setChainMode] = useState('preset'); // 'preset' | 'custom'
  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [customStages, setCustomStages] = useState([]);
  const [actionError, setActionError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/staff/applications', { params: filters });
      setApplications(res.data.applications || []);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const loadDetails = useCallback(async (id) => {
    setDetailLoading(true);
    try {
      const res = await api.get(`/applications/${id}`);
      setSelectedApp(res.data.application);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    api.get('/staff/options').then((res) => {
      setOptions(res.data);
      const defWf = (res.data.workflows || []).find((w) => w.is_default) || res.data.workflows?.[0];
      if (defWf) {
        setSelectedWorkflowId(String(defWf.id));
      }
    });
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (initialSelected) {
      loadDetails(initialSelected);
    }
  }, [initialSelected, loadDetails]);

  const handleStartVerification = async (appId) => {
    setActionError('');
    setSubmitting(true);
    try {
      const res = await api.post(`/staff/applications/${appId}/start-verification`, {
        remarks: verificationRemarks || 'Verification initiated by unit administrative staff.',
      });
      setSelectedApp(res.data.application);
      loadList();
    } catch (err) {
      setActionError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openForwardModal = () => {
    setActionError('');
    setVerificationRemarks(selectedApp?.verification_remarks || 'Service record and leave eligibility verified.');
    const matchingWf =
      options.workflows.find((w) => String(w.id) === String(selectedApp?.workflow_id)) ||
      options.workflows.find((w) => w.is_default) ||
      options.workflows[0];
    if (matchingWf) {
      setSelectedWorkflowId(String(matchingWf.id));
      setCustomStages(
        matchingWf.stages.map((s) => ({
          officer_user_id: String(s.officer_user_id),
          stage_label: s.stage_label,
          is_required: s.is_required === 1,
        }))
      );
    } else if (options.officers.length > 0) {
      setChainMode('custom');
      setCustomStages([
        {
          officer_user_id: String(options.officers[0].id),
          stage_label: `Stage 1: ${options.officers[0].designation}`,
          is_required: true,
        },
      ]);
    }
    setForwardModalOpen(true);
  };

  const handleForwardSubmit = async (e) => {
    e.preventDefault();
    setActionError('');
    setSubmitting(true);
    try {
      const payload =
        chainMode === 'preset'
          ? { workflow_id: Number(selectedWorkflowId), verification_remarks: verificationRemarks }
          : {
              custom_stages: customStages.map((s) => ({
                officer_user_id: Number(s.officer_user_id),
                stage_label: s.stage_label,
                is_required: s.is_required,
              })),
              verification_remarks: verificationRemarks,
            };

      const res = await api.post(`/staff/applications/${selectedApp.id}/forward`, payload);
      setSelectedApp(res.data.application);
      setForwardModalOpen(false);
      loadList();
    } catch (err) {
      setActionError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Verify & Forward Applications"
      subtitle="Search submitted leave requests, verify personnel eligibility, and forward to Stage 1 approving officer"
    >
      <div className="space-y-6">
        {/* Search & Filter Bar */}
        <div className="bg-white rounded-2xl border border-army-gray/60 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-army-dark/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search Personnel ID, Name, App ID, Unit..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
          >
            <option value="">All Statuses</option>
            {STATUS_FILTERS.filter(Boolean).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            value={filters.category_id}
            onChange={(e) => setFilters({ ...filters, category_id: e.target.value })}
            className="px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
          >
            <option value="">All Leave Types</option>
            {options.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={filters.start_date}
            onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
            title="Start Date From"
            className="px-3 py-2 rounded-xl border border-army-gray text-sm"
          />
          <input
            type="date"
            value={filters.end_date}
            onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
            title="End Date To"
            className="px-3 py-2 rounded-xl border border-army-gray text-sm"
          />
        </div>

        {/* Split Table + Detail Panel */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#F6F7F4] border-b border-army-gray/40 text-xs font-bold uppercase tracking-wider text-army-dark/70">
              Submitted Applications ({applications.length})
            </div>
            {loading ? (
              <div className="p-6 text-center text-sm text-army-dark/65">Searching...</div>
            ) : applications.length === 0 ? (
              <div className="p-6 text-center text-sm text-army-dark/65">No applications match filters.</div>
            ) : (
              <div className="divide-y divide-army-gray/35 max-h-[650px] overflow-y-auto">
                {applications.map((app) => {
                  const isSelected = selectedApp?.id === app.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => loadDetails(app.id)}
                      className={`w-full text-left p-4 transition-colors ${
                        isSelected ? 'bg-army-moss/15 border-l-4 border-l-army-mossDark' : 'hover:bg-[#FAFBF9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-army-mossDark">
                          {app.application_id}
                        </span>
                        <StatusBadge status={app.status} />
                      </div>
                      <p className="text-sm font-bold text-army-dark mt-1">{app.applicant_name}</p>
                      <p className="text-xs text-army-dark/70">
                        {app.applicant_personnel_id} · {app.applicant_unit}
                      </p>
                      <p className="text-xs text-army-dark/80 mt-1.5">
                        {app.category_name}: {formatDate(app.start_date)} – {formatDate(app.end_date)} ({app.total_days}d)
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="xl:col-span-7 space-y-5">
            {detailLoading ? (
              <div className="bg-white rounded-2xl border border-army-gray/60 p-8 text-center text-sm text-army-dark/65">
                Loading application details...
              </div>
            ) : !selectedApp ? (
              <div className="bg-white rounded-2xl border border-dashed border-army-gray p-10 text-center text-sm text-army-dark/65">
                Select an application on the left to verify details, inspect its approval chain, and forward it to officers.
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-army-gray/40">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-base font-bold text-army-mossDark">
                          {selectedApp.application_id}
                        </span>
                        <StatusBadge status={selectedApp.status} />
                      </div>
                      <p className="text-xs text-army-dark/70 mt-1">
                        {selectedApp.applicant_name} ({selectedApp.applicant_personnel_id}) · {selectedApp.applicant_designation}, {selectedApp.applicant_unit}
                      </p>
                    </div>
                    <Link
                      to={`/personnel/applications/${selectedApp.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-army-mossDark hover:underline"
                    >
                      Full Printable View <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {actionError && (
                    <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-4 py-2.5 text-xs text-army-dark flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div className="rounded-xl bg-[#F6F7F4] p-3 border border-army-gray/40">
                      <p className="text-[11px] font-semibold uppercase text-army-dark/60">Leave Type</p>
                      <p className="font-bold text-army-dark mt-0.5">{selectedApp.category_name}</p>
                      {selectedApp.balance && (
                        <p className="text-xs text-army-mossDark mt-0.5">
                          Available: {selectedApp.balance.remaining_days} days
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-[#F6F7F4] p-3 border border-army-gray/40">
                      <p className="text-[11px] font-semibold uppercase text-army-dark/60">Duration</p>
                      <p className="font-bold text-army-dark mt-0.5">{selectedApp.total_days} day(s)</p>
                      <p className="text-xs text-army-dark/70">
                        {formatDate(selectedApp.start_date)} – {formatDate(selectedApp.end_date)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F6F7F4] p-3 border border-army-gray/40">
                      <p className="text-[11px] font-semibold uppercase text-army-dark/60">Leave Contact</p>
                      <p className="text-xs font-medium text-army-dark mt-0.5">{selectedApp.contact_during_leave}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/60 mb-1">
                      Reason Stated by Applicant
                    </p>
                    <p className="text-sm text-army-dark bg-[#F6F7F4] rounded-xl border border-army-gray/40 p-3">
                      {selectedApp.reason}
                    </p>
                  </div>

                  {['Submitted', 'Under Verification'].includes(selectedApp.status) && (
                    <div className="pt-3 border-t border-army-gray/40 flex flex-wrap items-center justify-end gap-3">
                      {selectedApp.status === 'Submitted' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleStartVerification(selectedApp.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-army-mossDark text-army-mossDark hover:bg-army-mossDark hover:text-white text-xs font-semibold transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Mark Under Verification
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={openForwardModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold transition-colors"
                      >
                        <Send className="w-4 h-4" />
                        Verify & Forward to Approving Officer
                      </button>
                    </div>
                  )}
                </div>

                <ApprovalChainTracker
                  assignments={selectedApp.assignments}
                  applicationStatus={selectedApp.status}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Forward Modal */}
      <Modal
        isOpen={forwardModalOpen}
        onClose={() => setForwardModalOpen(false)}
        title="Verify & Forward Application"
        subtitle="Only Stage 1 is forwarded immediately; subsequent stages remain Not Forwarded until reached."
        icon={Send}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleForwardSubmit} className="space-y-4">
          {actionError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {actionError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
              Verification Remarks
            </label>
            <textarea
              rows={2}
              value={verificationRemarks}
              onChange={(e) => setVerificationRemarks(e.target.value)}
              placeholder="Record verification notes (leave balance, duty roster check, etc.)"
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>

          <div className="flex items-center gap-4 border-b border-army-gray/40 pb-2">
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                checked={chainMode === 'preset'}
                onChange={() => setChainMode('preset')}
              />
              Use Configured Workflow
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                checked={chainMode === 'custom'}
                onChange={() => setChainMode('custom')}
              />
              Assign Custom Officer Sequence
            </label>
          </div>

          {chainMode === 'preset' ? (
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1.5">
                Select Approval Workflow
              </label>
              <select
                value={selectedWorkflowId}
                onChange={(e) => setSelectedWorkflowId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-army-gray bg-white text-sm"
              >
                {options.workflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.name} ({wf.stages.length} stages)
                  </option>
                ))}
              </select>
              {selectedWorkflowId && (
                <div className="mt-3 rounded-xl bg-[#F6F7F4] border border-army-gray/40 p-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase text-army-dark/60">Workflow Stages Preview</p>
                  {options.workflows
                    .find((w) => String(w.id) === String(selectedWorkflowId))
                    ?.stages.map((st, idx) => (
                      <div key={st.id} className="text-xs flex items-center justify-between">
                        <span>
                          <strong>Stage {st.stage_order}:</strong> {st.officer_name} ({st.officer_designation})
                        </span>
                        <span className="text-[11px] font-semibold text-army-mossDark">
                          {idx === 0 ? 'Forwarded Immediately' : 'Not Forwarded Initially'}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {customStages.map((stage, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 bg-[#F6F7F4] p-2.5 rounded-xl border border-army-gray/40">
                  <span className="text-xs font-bold text-army-dark w-14">Stage {idx + 1}</span>
                  <select
                    value={stage.officer_user_id}
                    onChange={(e) => {
                      const next = [...customStages];
                      const off = options.officers.find((o) => String(o.id) === e.target.value);
                      next[idx].officer_user_id = e.target.value;
                      if (off) next[idx].stage_label = `Stage ${idx + 1}: ${off.designation}`;
                      setCustomStages(next);
                    }}
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-army-gray bg-white text-xs"
                  >
                    {options.officers.map((off) => (
                      <option key={off.id} value={off.id}>
                        {off.full_name} ({off.designation})
                      </option>
                    ))}
                  </select>
                  {customStages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCustomStages(customStages.filter((_, i) => i !== idx))}
                      className="p-1.5 text-army-dark/70 hover:text-army-dark"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const first = options.officers[0];
                  if (!first) return;
                  setCustomStages([
                    ...customStages,
                    {
                      officer_user_id: String(first.id),
                      stage_label: `Stage ${customStages.length + 1}: ${first.designation}`,
                      is_required: true,
                    },
                  ]);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-army-mossDark hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Another Stage
              </button>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setForwardModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-army-gray text-sm font-medium text-army-dark"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? 'Forwarding...' : 'Confirm Verification & Forward'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
