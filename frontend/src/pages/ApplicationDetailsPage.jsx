import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  Edit3,
  Ban,
  Printer,
  MessageSquare,
  AlertCircle,
  XCircle,
  Award,
  UserCircle,
  CheckCircle2,
  Circle,
  ArrowDown,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import RejectionReasonModal from '../components/RejectionReasonModal';
import LeaveCertificate from '../components/LeaveCertificate';
import ApplicantProfileModal from '../components/ApplicantProfileModal';
import api, { extractErrorMessage } from '../services/api';
import { formatDate, formatDateTime, formatRole } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

const FLOW_STYLES = {
  approved: { box: 'border-[#2E7D32] bg-[#EDF7EE]', icon: 'text-[#2E7D32]', tag: 'bg-[#2E7D32] text-white', Icon: CheckCircle2 },
  rejected: { box: 'border-[#C62828] bg-[#FDEDED]', icon: 'text-[#C62828]', tag: 'bg-[#C62828] text-white', Icon: XCircle },
  step: { box: 'border-army-reseda/60 bg-[#F6F7F4]', icon: 'text-army-reseda', tag: 'bg-army-moss/30 text-army-dark', Icon: Circle },
  waiting: { box: 'border-dashed border-army-gray bg-white', icon: 'text-army-gray', tag: 'bg-army-gray/30 text-army-dark/70', Icon: Circle },
};

// Soldier view: each remark is one step of the approval flow, ending in the final outcome.
function RemarksFlowchart({ remarks, status }) {
  const steps = remarks.map((rem) => ({
    key: rem.id,
    kind: rem.remark_type === 'approval' ? 'approved' : rem.remark_type === 'rejection' ? 'rejected' : 'step',
    title: rem.remark_type.replace('_', ' '),
    who: `${rem.author_name} · ${formatRole(rem.author_role)}`,
    when: formatDateTime(rem.created_at),
    text: rem.content,
  }));
  steps.push(
    status === 'Approved'
      ? { key: 'end', kind: 'approved', title: 'Leave approved' }
      : status === 'Rejected'
      ? { key: 'end', kind: 'rejected', title: 'Leave rejected' }
      : { key: 'end', kind: 'waiting', title: status === 'Cancelled' ? 'Cancelled' : `Awaiting next step (${status})` }
  );

  return (
    <ol className="flex flex-col items-stretch max-w-xl mx-auto">
      {steps.map((s, i) => {
        const st = FLOW_STYLES[s.kind];
        return (
          <li key={s.key} className="flex flex-col items-center">
            <div className={`w-full rounded-xl border-2 p-3.5 ${st.box}`}>
              <div className="flex items-center gap-2">
                <st.Icon className={`w-5 h-5 shrink-0 ${st.icon}`} aria-hidden="true" />
                <span className={`px-2 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider ${st.tag}`}>
                  {s.title}
                </span>
                {s.when && <span className="ml-auto text-2xs text-army-dark/60">{s.when}</span>}
              </div>
              {s.who && <p className="text-xs font-semibold text-army-dark mt-2">{s.who}</p>}
              {s.text && <p className="text-sm text-army-dark mt-1 whitespace-pre-wrap">{s.text}</p>}
            </div>
            {i < steps.length - 1 && <ArrowDown className="w-5 h-5 my-1 text-army-gray" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

export default function ApplicationDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rejectionBannerModalOpen, setRejectionBannerModalOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [applicantProfileOpen, setApplicantProfileOpen] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/applications/${id}`);
      setApplication(res.data.application);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleSubmitDraft = async () => {
    setActionLoading(true);
    try {
      const res = await api.post(`/applications/${application.id}/submit`);
      setApplication(res.data.application);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async () => {
    setActionLoading(true);
    try {
      const res = await api.post(`/applications/${application.id}/cancel`);
      setApplication(res.data.application);
      setCancelOpen(false);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setActionLoading(false);
    }
  };

  const isOwner = application && user && application.applicant_user_id === user.id;
  const isOfficer = user?.role === 'approving_officer';
  const myOfficerAssignment = isOfficer
    ? (application?.assignments || []).find((a) => a.officer_user_id === user.id)
    : null;
  const myStageOrder = myOfficerAssignment ? myOfficerAssignment.stage_order : null;

  // Lower-stage officer assignments visible to an upper officer (Officer 2 sees Officer 1, Officer 3 sees 1 & 2, etc.)
  const lowerOfficerAssignments =
    isOfficer && myStageOrder != null
      ? (application?.assignments || []).filter((a) => a.stage_order < myStageOrder)
      : [];

  // Hierarchical remarks filtering: Approving officers only see remarks from lower officers (or their own)
  const visibleRemarks = (application?.remarks || []).filter((rem) => {
    if (!isOfficer || myStageOrder == null) return true;
    if (rem.author_role === 'approving_officer') {
      const authorAssign = (application?.assignments || []).find(
        (a) => a.officer_user_id === rem.author_user_id
      );
      if (authorAssign && authorAssign.stage_order > myStageOrder) {
        return false;
      }
    }
    return true;
  });

  const canCancel =
    isOwner &&
    ['Draft', 'Submitted', 'Forwarded for Approval'].includes(application?.status);
  const canEdit = isOwner && application?.status === 'Draft';
  const rejectedAssignments = (application?.assignments || []).filter(
    (a) => a.decision_status === 'Rejected'
  );

  return (
    <>
      <DashboardLayout
        title={application ? `Application ${application.application_id}` : 'Leave Application Details'}
        subtitle="Application summary and officer remarks history"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-army-gray text-army-dark hover:bg-army-gray/20 text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-army-gray text-army-dark hover:bg-army-gray/20 text-sm font-medium"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            {application && application.status === 'Approved' && isOwner && (
              <button
                type="button"
                onClick={() => setCertOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors"
              >
                <Award className="w-4 h-4" />
                Leave Certificate
              </button>
            )}
          </div>
        }
      >
        {loading ? (
          <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
            Loading application details...
          </div>
        ) : error && !application ? (
          <div className="bg-white rounded-xl border border-army-dark/30 p-6 text-sm text-army-dark">
            {error}
          </div>
        ) : (
          <div className="space-y-6">
            {error && (
              <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-4 py-3 flex items-start gap-2.5 text-sm text-army-dark">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Status Banner for Rejection */}
            {application.status === 'Rejected' && rejectedAssignments.length > 0 && (
              <div className="rounded-2xl border border-army-dark bg-army-dark text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-army-gray" />
                  <div>
                    <p className="text-sm font-bold">This leave application was declined</p>
                    <p className="text-xs text-white/80 mt-0.5">
                      Open the rejection reason modal to inspect full details.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRejectionBannerModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-white text-army-dark hover:bg-army-gray/20 text-xs font-bold transition-colors"
                >
                  View Rejection Reason
                </button>
              </div>
            )}

            {/* Application Metadata Card */}
            <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm print-container">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-army-gray/40">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-lg font-bold text-army-mossDark">
                      {application.application_id}
                    </span>
                    <StatusBadge status={application.status} />
                  </div>
                  <p className="text-xs text-army-dark/70 mt-1">
                    Submitted: {formatDateTime(application.submitted_at)}
                  </p>
                </div>

                {isOwner && (
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    {application.status === 'Draft' && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={handleSubmitDraft}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Submit Application
                      </button>
                    )}
                    {canEdit && (
                      <Link
                        to={`/personnel/apply?edit=${application.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-army-mossDark text-army-mossDark hover:bg-army-mossDark hover:text-white text-xs font-semibold transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Application
                      </Link>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => setCancelOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-army-dark/40 text-army-dark hover:bg-army-dark hover:text-white text-xs font-semibold transition-colors"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Cancel Application
                      </button>
                    )}
                  </div>
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-5 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Applicant</dt>
                  <dd className="font-bold text-army-dark mt-0.5">{application.applicant_name}</dd>
                  <dd className="text-xs text-army-dark/70">
                    {application.applicant_personnel_id} · {application.applicant_designation}
                  </dd>
                  {user?.role === 'approving_officer' && (
                    <dd className="mt-1.5 no-print">
                      <button
                        type="button"
                        onClick={() => setApplicantProfileOpen(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-army-mossDark hover:underline"
                      >
                        <UserCircle className="w-3.5 h-3.5" />
                        View Personnel Profile
                      </button>
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Unit / Department</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">{application.applicant_unit}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Leave Type</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">
                    {application.category_name} ({application.category_code})
                  </dd>
                  {application.balance && (
                    <dd className="text-xs text-army-dark/70">
                      Remaining balance: {application.balance.remaining_days} days
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-army-dark/60">Leave Dates</dt>
                  <dd className="font-semibold text-army-dark mt-0.5">
                    {formatDate(application.start_date)} – {formatDate(application.end_date)}
                  </dd>
                  <dd className="text-xs font-bold text-army-mossDark">{application.total_days} day(s)</dd>
                </div>
              </dl>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5 pt-5 border-t border-army-gray/35 text-sm">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/60 mb-1">
                    Reason for Leave
                  </p>
                  <div className="rounded-xl bg-[#F6F7F4] border border-army-gray/40 p-3.5 text-army-dark leading-relaxed">
                    {application.reason}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/60 mb-1">
                    Contact Information During Leave
                  </p>
                  <div className="rounded-xl bg-[#F6F7F4] border border-army-gray/40 p-3.5 text-army-dark leading-relaxed">
                    {application.contact_during_leave}
                    {application.nrs && (
                      <span className="block mt-1 text-xs">
                        <strong>NRS:</strong> {application.nrs}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Preceding Officers' Remarks (Hierarchical for Approving Officers) */}
            {isOfficer && lowerOfficerAssignments.length > 0 && (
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

            {/* Remarks & Activity Log */}
            <div className="bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <MessageSquare className="w-4 h-4 text-army-mossDark" />
                <h3 className="text-base font-bold text-army-dark">Officer Remarks & Activity Log</h3>
              </div>

              {!visibleRemarks || visibleRemarks.length === 0 ? (
                <p className="text-sm text-army-dark/65">No remarks recorded yet.</p>
              ) : user?.role === 'personnel' || isOwner ? (
                <RemarksFlowchart remarks={visibleRemarks} status={application.status} />
              ) : (
                <div className="space-y-3">
                  {visibleRemarks.map((rem) => (
                    <div key={rem.id} className="rounded-xl border border-army-gray/45 bg-[#F6F7F4] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-army-dark">{rem.author_name}</span>
                          <span className="mx-1.5 text-army-gray">·</span>
                          <span className="text-army-dark/70">{formatRole(rem.author_role)}</span>
                          <span className="ml-2 px-2 py-0.5 rounded-full text-2xs font-semibold uppercase bg-army-moss/25 text-army-dark">
                            {rem.remark_type.replace('_', ' ')}
                          </span>
                        </div>
                        <span className="text-army-dark/60">{formatDateTime(rem.created_at)}</span>
                      </div>
                      <p className="text-sm text-army-dark mt-2 whitespace-pre-wrap">{rem.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <ConfirmDialog
              isOpen={cancelOpen}
              onClose={() => setCancelOpen(false)}
              onConfirm={handleCancel}
              loading={actionLoading}
              title="Cancel Leave Application"
              message={`Are you sure you want to cancel leave application ${application.application_id}?`}
              confirmLabel="Yes, Cancel Application"
            />

            <RejectionReasonModal
              isOpen={rejectionBannerModalOpen}
              onClose={() => setRejectionBannerModalOpen(false)}
              selectedAssignment={rejectedAssignments[0]}
              allRejections={rejectedAssignments}
            />
          </div>
        )}
      </DashboardLayout>

      {/* Leave Certificate Modal */}
      {certOpen && application && (
        <LeaveCertificate
          application={application}
          onClose={() => setCertOpen(false)}
        />
      )}

      {/* Applicant Profile Modal */}
      {application && (
        <ApplicantProfileModal
          isOpen={applicantProfileOpen}
          onClose={() => setApplicantProfileOpen(false)}
          personnelId={application.personnel_id}
          fallbackApplicant={{
            full_name: application.applicant_name,
            personnel_id: application.applicant_personnel_id,
            designation: application.applicant_designation,
            unit: application.applicant_unit,
            contact_number: application.applicant_contact,
            permanent_address: application.applicant_permanent_address,
          }}
        />
      )}
    </>
  );
}
