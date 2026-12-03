import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Search, UserCircle, MessageSquare } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import ApplicantProfileModal from '../components/ApplicantProfileModal';
import api, { extractErrorMessage } from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

export default function OfficerReviewPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSelected = searchParams.get('selected');

  const [applications, setApplications] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Decision Modal State (Approve / Reject)
  const [decisionModal, setDecisionModal] = useState(null); // 'approve' | 'reject' | null
  const [rejectionReason, setRejectionReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/officer/applications', { params: { filter, search } });
      setApplications(res.data.applications || []);
    } finally {
      setLoading(false);
    }
  }, [filter, search]);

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
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (initialSelected) {
      loadDetails(initialSelected);
    }
  }, [initialSelected, loadDetails]);

  const openDecisionModal = (mode) => {
    setDecisionError('');
    setRejectionReason('');
    setRemarks('');
    setDecisionModal(mode);
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    setDecisionError('');

    if (decisionModal === 'reject' && !rejectionReason.trim()) {
      setDecisionError('A rejection reason is mandatory before declining this application.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/officer/applications/${selectedApp.id}/decision`, {
        decision: decisionModal,
        rejection_reason: decisionModal === 'reject' ? rejectionReason.trim() : undefined,
        remarks: remarks.trim() || undefined,
      });
      setSelectedApp(res.data.application);
      setDecisionModal(null);
      loadQueue();
    } catch (err) {
      setDecisionError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Check if the current logged-in officer has an active Pending Review assignment on selectedApp
  const canActOnSelected = Boolean(
    selectedApp &&
      selectedApp.status === 'Forwarded for Approval' &&
      applications.some(
        (a) => a.id === selectedApp.id && a.my_decision_status === 'Pending Review' && a.forwarded_status === 'Forwarded'
      )
  );

  // Hierarchical lower-officer remarks: Officer 2 sees Officer 1, Officer 3 sees Officer 1 & 2, etc.
  const myAssignment = selectedApp
    ? (selectedApp.assignments || []).find((a) => a.officer_user_id === user?.id)
    : null;
  const lowerOfficerAssignments = myAssignment
    ? (selectedApp?.assignments || []).filter((a) => a.stage_order < myAssignment.stage_order)
    : [];

  return (
    <DashboardLayout
      title="Application Review Panel"
      subtitle="Review forwarded applications, inspect sequential chain status, and record your official decision"
    >
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-army-gray/60 p-4 shadow-sm flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-army-gray/70 overflow-hidden text-xs font-semibold">
            {[
              { id: 'pending', label: 'Awaiting My Decision' },
              { id: 'decided', label: 'Previously Decided' },
              { id: 'all', label: 'All Forwarded to Me' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-2 transition-colors ${
                  filter === tab.id ? 'bg-army-mossDark text-white' : 'bg-white text-army-dark hover:bg-[#F6F7F4]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-army-dark/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Application ID, Personnel ID, Name..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#F6F7F4] border-b border-army-gray/40 text-xs font-bold uppercase tracking-wider text-army-dark/70">
              Assigned Queue ({applications.length})
            </div>
            {loading ? (
              <div className="p-6 text-center text-sm text-army-dark/65">Loading applications...</div>
            ) : applications.length === 0 ? (
              <div className="p-6 text-center text-sm text-army-dark/65">
                No applications found in this view.
              </div>
            ) : (
              <div className="divide-y divide-army-gray/35 max-h-[650px] overflow-y-auto">
                {applications.map((app) => {
                  const isSelected = selectedApp?.id === app.id;
                  return (
                    <button
                      key={`${app.id}-${app.stage_order}`}
                      type="button"
                      onClick={() => loadDetails(app.id)}
                      className={`w-full text-left p-4 transition-colors ${
                        isSelected ? 'bg-army-moss/20 ring-1 ring-inset ring-army-mossDark/45' : 'hover:bg-[#FAFBF9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-army-mossDark">
                          {app.application_id}
                        </span>
                        <StatusBadge status={app.my_decision_status} />
                      </div>
                      <p className="text-sm font-bold text-army-dark mt-1">{app.applicant_name}</p>
                      <p className="text-xs text-army-dark/70">
                        {app.applicant_personnel_id} · {app.stage_label}
                      </p>
                      <p className="text-xs text-army-dark/80 mt-1">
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
                Select a forwarded leave application from the left panel to review and decide.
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
                        Applicant: <strong>{selectedApp.applicant_name}</strong> ({selectedApp.applicant_personnel_id}) · {selectedApp.applicant_designation}, {selectedApp.applicant_unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProfileModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-army-mossDark text-army-mossDark hover:bg-army-mossDark hover:text-white text-xs font-semibold transition-colors shrink-0 shadow-sm"
                      title="Inspect applicant full service profile and leave history"
                    >
                      <UserCircle className="w-4 h-4" />
                      View Applicant Profile
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="rounded-xl bg-[#F6F7F4] p-3 border border-army-gray/40">
                      <p className="text-2xs font-semibold uppercase text-army-dark/60">Leave Type</p>
                      <p className="font-bold text-army-dark mt-0.5">{selectedApp.category_name}</p>
                      {selectedApp.balance && (
                        <p className="text-xs text-army-mossDark mt-0.5">
                          Remaining: {selectedApp.balance.remaining_days} / {selectedApp.balance.entitled_days} days
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-[#F6F7F4] p-3 border border-army-gray/40">
                      <p className="text-2xs font-semibold uppercase text-army-dark/60">Requested Dates</p>
                      <p className="font-bold text-army-dark mt-0.5">{selectedApp.total_days} day(s)</p>
                      <p className="text-xs text-army-dark/70">
                        {formatDate(selectedApp.start_date)} – {formatDate(selectedApp.end_date)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/60 mb-1">
                        Reason for Leave
                      </p>
                      <p className="text-sm text-army-dark bg-[#F6F7F4] rounded-xl border border-army-gray/40 p-3">
                        {selectedApp.reason}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/60 mb-1">
                        Leave Contact Information
                      </p>
                      <p className="text-sm text-army-dark bg-[#F6F7F4] rounded-xl border border-army-gray/40 p-3">
                        {selectedApp.contact_during_leave}
                        {selectedApp.nrs && (
                          <span className="block mt-1 text-xs">
                            <strong>NRS:</strong> {selectedApp.nrs}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Officer Action Buttons */}
                  {canActOnSelected && (
                    <div className="pt-4 border-t border-army-gray/40 flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => openDecisionModal('reject')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-army-dark hover:bg-black text-white text-xs font-semibold transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject Application
                      </button>
                      <button
                        type="button"
                        onClick={() => openDecisionModal('approve')}
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-reseda text-white text-xs font-semibold transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approve Application
                      </button>
                    </div>
                  )}
                </div>

                {/* Preceding Officers' Remarks (Strict Hierarchy: Officer 2 sees Officer 1, Officer 3 sees 1 & 2, etc.) */}
                {lowerOfficerAssignments.length > 0 && (
                  <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
                    <div className="flex items-center gap-2 mb-4">
                      <MessageSquare className="w-4 h-4 text-army-mossDark" />
                      <h3 className="text-base font-bold text-army-dark">Preceding Officers&apos; Remarks & Decisions</h3>
                    </div>
                    <div className="space-y-3">
                      {lowerOfficerAssignments.map((lower) => (
                        <div
                          key={lower.id || lower.stage_order}
                          className="rounded-xl border border-army-gray/45 bg-[#F6F7F4] p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-bold uppercase tracking-wider text-army-mossDark mr-2">
                                Stage {lower.stage_order}
                              </span>
                              <span className="text-sm font-bold text-army-dark">{lower.officer_name}</span>
                              <span className="mx-1.5 text-army-gray">·</span>
                              <span className="text-xs text-army-dark/70">{lower.officer_designation}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={lower.decision_status} />
                              {lower.decision_at && (
                                <span className="text-2xs text-army-dark/60">
                                  {formatDateTime(lower.decision_at)}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-army-dark mt-2">
                            <strong>Remarks:</strong>{' '}
                            {lower.rejection_reason || lower.officer_remarks || 'Approved without additional remarks.'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Decision Modal */}
      <Modal
        isOpen={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={
          decisionModal === 'approve'
            ? 'Approve Leave Application'
            : 'Decline Leave Application'
        }
        subtitle={selectedApp ? `${selectedApp.application_id} · ${selectedApp.applicant_name}` : ''}
        icon={decisionModal === 'approve' ? CheckCircle2 : XCircle}
        iconClassName={decisionModal === 'reject' ? 'bg-army-dark text-white' : 'bg-army-mossDark text-white'}
      >
        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          {decisionError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {decisionError}
            </div>
          )}

          {decisionModal === 'reject' && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                Mandatory Rejection Reason *
              </label>
              <textarea
                rows={4}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="State the clear administrative or operational reason for declining this application..."
                className="w-full px-3 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-dark"
              />
              <p className="text-2xs text-army-dark/65 mt-1">
                This reason will be stored in the central database and shown to the applicant when viewing the rejection modal.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
              {decisionModal === 'request_correction'
                ? 'Mandatory Correction Remarks *'
                : 'Officer Remarks (Optional)'}
            </label>
            <textarea
              rows={3}
              required={decisionModal === 'request_correction'}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                decisionModal === 'request_correction'
                  ? 'Specify exactly what the applicant needs to correct and resubmit...'
                  : 'Optional remarks for the next stage or applicant record...'
              }
              className="w-full px-3 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setDecisionModal(null)}
              className="px-4 py-2 rounded-xl border border-army-gray text-sm font-medium text-army-dark"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2 rounded-xl text-white text-sm font-semibold disabled:opacity-60 ${
                decisionModal === 'reject'
                  ? 'bg-army-dark hover:bg-black'
                  : 'bg-army-mossDark hover:bg-army-dark'
              }`}
            >
              {submitting
                ? 'Recording Decision...'
                : decisionModal === 'approve'
                ? 'Confirm Approval'
                : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Applicant Service Profile Modal */}
      {selectedApp && (
        <ApplicantProfileModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          personnelId={selectedApp.personnel_id}
          fallbackApplicant={{
            full_name: selectedApp.applicant_name,
            personnel_id: selectedApp.applicant_personnel_id,
            designation: selectedApp.applicant_designation,
            unit: selectedApp.applicant_unit,
            contact_number: selectedApp.applicant_contact,
            permanent_address: selectedApp.applicant_permanent_address,
          }}
        />
      )}
    </DashboardLayout>
  );
}
