import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ArrowRight,
  ArrowDown,
  Lock,
  Eye,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, getInitials } from '../utils/formatters';
import RejectionReasonModal from './RejectionReasonModal';
import CorrectionRemarksModal from './CorrectionRemarksModal';

function getCardVisualState(assignment) {
  const isForwarded = assignment.forwarded_status === 'Forwarded';
  const status = assignment.decision_status;

  if (!isForwarded || status === 'Not Forwarded') {
    return {
      key: 'not_forwarded',
      label: 'Not Forwarded',
      cardClass: 'bg-[#F8F9F7] border-army-gray/70 text-army-dark/70',
      avatarClass: 'bg-army-gray/40 text-army-dark/70',
      badgeClass: 'bg-army-gray/25 text-army-dark/70 border-army-gray',
      connectorActive: false,
      Icon: Lock,
    };
  }

  if (status === 'Approved') {
    return {
      key: 'approved',
      label: 'Approved',
      cardClass: 'bg-white border-army-mossDark shadow-sm ring-1 ring-army-mossDark/20',
      avatarClass: 'bg-army-mossDark text-white',
      badgeClass: 'bg-army-mossDark text-white border-army-mossDark',
      connectorActive: true,
      Icon: CheckCircle2,
    };
  }

  if (status === 'Rejected') {
    return {
      key: 'rejected',
      label: 'Declined',
      cardClass: 'bg-white border-army-dark shadow-sm ring-1 ring-army-dark/25 cursor-pointer hover:shadow-md',
      avatarClass: 'bg-army-dark text-white',
      badgeClass: 'bg-army-dark text-white border-army-dark',
      connectorActive: false,
      Icon: XCircle,
    };
  }

  if (status === 'Correction Required') {
    return {
      key: 'correction',
      label: 'Correction Required',
      cardClass: 'bg-white border-army-reseda shadow-sm ring-1 ring-army-reseda/25 cursor-pointer hover:shadow-md',
      avatarClass: 'bg-army-reseda text-white',
      badgeClass: 'bg-army-moss/35 text-army-dark border-army-dark/30',
      connectorActive: false,
      Icon: AlertCircle,
    };
  }

  return {
    key: 'pending',
    label: 'Pending Review',
    cardClass: 'bg-white border-army-reseda shadow-md ring-2 ring-army-moss/40',
    avatarClass: 'bg-army-reseda text-white',
    badgeClass: 'bg-army-reseda/15 text-army-dark border-army-reseda',
    connectorActive: true,
    Icon: Clock,
  };
}

export default function ApprovalChainTracker({
  assignments = [],
  applicationStatus,
  correctionActionSlot = null,
}) {
  const { user } = useAuth();
  const [rejectionModalTarget, setRejectionModalTarget] = useState(null);
  const [correctionModalTarget, setCorrectionModalTarget] = useState(null);

  // Determine if the viewer is an approving officer and identify their stage
  const isOfficer = user?.role === 'approving_officer';
  const myAssignment = isOfficer
    ? assignments.find((a) => a.officer_user_id === user?.id)
    : null;
  const myStageOrder = myAssignment ? myAssignment.stage_order : null;

  const allRejections = assignments.filter((a) => a.decision_status === 'Rejected');

  if (!assignments || assignments.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-army-gray bg-white p-6 text-center">
        <Clock className="w-8 h-8 text-army-moss mx-auto mb-2" />
        <h4 className="text-sm font-semibold text-army-dark">Approval Chain Not Yet Assigned</h4>
        <p className="text-xs text-army-dark/70 mt-1 max-w-md mx-auto">
          {applicationStatus === 'Draft'
            ? 'Submit this draft application so Unit Administrative Staff can verify and forward it to approving officers.'
            : applicationStatus === 'Cancelled'
            ? 'This application was cancelled before officer forwarding.'
            : 'Unit Administrative Staff is reviewing this application. Officer cards will appear once verification and workflow assignment are completed.'}
        </p>
      </div>
    );
  }

  const completedStages = assignments.filter((a) => a.decision_status === 'Approved').length;
  const progressPct = Math.round((completedStages / assignments.length) * 100);

  return (
    <div className="rounded-2xl border border-army-gray/60 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-army-gray/40">
        <div>
          <h3 className="text-base font-bold text-army-dark">Visual Approval Chain Tracker</h3>
          <p className="text-xs text-army-dark/70 mt-0.5">
            Individual officer forwarding and decision status driven by central database records
            {isOfficer && myStageOrder != null && (
              <span className="ml-2 font-medium text-army-mossDark">
                (Viewing as Stage {myStageOrder} Approving Officer — Lower officers' remarks & approvals visible)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-army-dark/60">
              Chain Progress
            </p>
            <p className="text-xs font-bold text-army-mossDark">
              {completedStages} of {assignments.length} Approved ({progressPct}%)
            </p>
          </div>
          <div className="w-24 h-2.5 rounded-full bg-army-gray/30 overflow-hidden">
            <div
              className="h-full bg-army-mossDark rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Horizontal Chain on Large Screens, Responsive Vertical Chain on Smaller Screens */}
      <div className="flex flex-col lg:flex-row lg:items-stretch gap-3 overflow-x-auto pb-2">
        {assignments.map((assignment, index) => {
          const visual = getCardVisualState(assignment);
          const isLast = index === assignments.length - 1;

          // Hierarchical remarks visibility check:
          // Lower officers CANNOT see higher officers' remarks or private rejection reasons.
          // Upper officers CAN see all lower officers' remarks and approvals.
          const isUpperOfficerStage =
            isOfficer && myStageOrder != null && assignment.stage_order > myStageOrder;
          const isLowerOfficerStage =
            isOfficer && myStageOrder != null && assignment.stage_order < myStageOrder;

          const canOpenModal =
            !isUpperOfficerStage && (visual.key === 'rejected' || visual.key === 'correction');

          const handleCardClick = () => {
            if (!canOpenModal) return;
            if (visual.key === 'rejected') {
              setRejectionModalTarget(assignment);
            } else if (visual.key === 'correction') {
              setCorrectionModalTarget(assignment);
            }
          };

          const StatusIcon = isUpperOfficerStage && assignment.forwarded_status === 'Forwarded'
            ? Lock
            : visual.Icon;

          return (
            <React.Fragment key={assignment.id || `${assignment.stage_order}-${assignment.officer_user_id}`}>
              <div
                onClick={handleCardClick}
                role={canOpenModal ? 'button' : undefined}
                tabIndex={canOpenModal ? 0 : undefined}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && canOpenModal) {
                    e.preventDefault();
                    handleCardClick();
                  }
                }}
                className={`flex-1 min-w-[230px] rounded-2xl border-2 p-4 flex flex-col justify-between transition-all ${
                  isUpperOfficerStage
                    ? 'bg-[#F8F9F7] border-army-gray/70 text-army-dark/70'
                    : visual.cardClass
                }`}
              >
                <div>
                  {/* Stage Header + Status Pill */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-army-dark/60">
                      Stage {assignment.stage_order}
                      {isLowerOfficerStage && (
                        <span className="ml-1 text-[10px] text-army-mossDark font-semibold lowercase">
                          (lower officer)
                        </span>
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        isUpperOfficerStage && assignment.forwarded_status === 'Forwarded'
                          ? 'bg-army-gray/25 text-army-dark/70 border-army-gray'
                          : visual.badgeClass
                      }`}
                    >
                      <StatusIcon className="w-3 h-3 shrink-0" />
                      {isUpperOfficerStage && assignment.forwarded_status === 'Forwarded'
                        ? 'Superior Review'
                        : visual.label}
                    </span>
                  </div>

                  {/* Officer Avatar & Details */}
                  <div className="flex items-center gap-3 mb-3">
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        isUpperOfficerStage ? 'bg-army-gray/40 text-army-dark/70' : visual.avatarClass
                      }`}
                    >
                      {getInitials(assignment.officer_name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-army-dark truncate" title={assignment.officer_name}>
                        {assignment.officer_name}
                      </p>
                      <p
                        className="text-xs text-army-dark/70 truncate"
                        title={assignment.officer_designation}
                      >
                        {assignment.officer_designation}
                      </p>
                    </div>
                  </div>

                  {/* Forwarding & Decision Timestamps */}
                  <div className="space-y-1.5 text-xs border-t border-army-gray/35 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-army-dark/60">Forwarding:</span>
                      <span className="font-medium text-army-dark flex items-center gap-1">
                        {assignment.forwarded_status === 'Forwarded' ? (
                          <>
                            <Send className="w-3 h-3 text-army-reseda" />
                            Forwarded
                          </>
                        ) : (
                          'Not Forwarded'
                        )}
                      </span>
                    </div>

                    {assignment.forwarded_status === 'Forwarded' && assignment.forwarded_at && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-army-dark/60">Forwarded On:</span>
                        <span className="text-[11px] font-medium text-army-dark/85">
                          {formatDateTime(assignment.forwarded_at)}
                        </span>
                      </div>
                    )}

                    {!isUpperOfficerStage && assignment.decision_at && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-army-dark/60">Decided On:</span>
                        <span className="text-[11px] font-semibold text-army-dark">
                          {formatDateTime(assignment.decision_at)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Remarks or Interactive Modal Trigger */}
                <div className="mt-3 pt-2.5 border-t border-army-gray/30">
                  {isUpperOfficerStage ? (
                    // Upper officer remarks are protected from lower officers
                    <div className="flex items-center gap-1.5 text-[11px] text-army-dark/60 italic py-1">
                      <Lock className="w-3.5 h-3.5 text-army-gray shrink-0" />
                      <span>Remarks restricted to superior authority.</span>
                    </div>
                  ) : (
                    <>
                      {visual.key === 'not_forwarded' && (
                        <p className="text-[11px] text-army-dark/55 italic">
                          Awaiting completion of preceding stage(s) before forwarding.
                        </p>
                      )}

                      {visual.key === 'pending' && (
                        <p className="text-[11px] font-medium text-army-reseda">
                          Currently awaiting officer review and decision.
                        </p>
                      )}

                      {visual.key === 'approved' && (
                        <div>
                          <p className="text-[11px] text-army-dark/85 font-medium line-clamp-2">
                            {assignment.officer_remarks
                              ? `Remarks: "${assignment.officer_remarks}"`
                              : 'Approved without additional remarks.'}
                          </p>
                          {isLowerOfficerStage && (
                            <span className="inline-block mt-1 text-[10px] font-semibold text-army-mossDark">
                              ✓ Verified lower officer approval
                            </span>
                          )}
                        </div>
                      )}

                      {visual.key === 'rejected' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRejectionModalTarget(assignment);
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-army-dark text-white hover:bg-army-mossDark transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Rejection Reason
                        </button>
                      )}

                      {visual.key === 'correction' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCorrectionModalTarget(assignment);
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-army-reseda text-white hover:bg-army-mossDark transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Correction Details
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Timeline Connector */}
              {!isLast && (
                <div className="flex items-center justify-center shrink-0 py-1 lg:py-0 lg:px-0.5">
                  <div
                    className={`hidden lg:flex items-center justify-center w-8 h-8 rounded-full border ${
                      visual.connectorActive
                        ? 'bg-army-mossDark/10 border-army-mossDark text-army-mossDark'
                        : 'bg-army-gray/20 border-army-gray text-army-gray'
                    }`}
                  >
                    <ArrowRight className="w-4 h-4" />
                  </div>
                  <div
                    className={`flex lg:hidden items-center justify-center w-7 h-7 rounded-full border ${
                      visual.connectorActive
                        ? 'bg-army-mossDark/10 border-army-mossDark text-army-mossDark'
                        : 'bg-army-gray/20 border-army-gray text-army-gray'
                    }`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Custom Rejection Reason Modal */}
      <RejectionReasonModal
        isOpen={Boolean(rejectionModalTarget)}
        onClose={() => setRejectionModalTarget(null)}
        selectedAssignment={rejectionModalTarget}
        allRejections={allRejections}
      />

      {/* Custom Correction Remarks Modal */}
      <CorrectionRemarksModal
        isOpen={Boolean(correctionModalTarget)}
        onClose={() => setCorrectionModalTarget(null)}
        assignment={correctionModalTarget}
        actionSlot={correctionActionSlot}
      />
    </div>
  );
}
