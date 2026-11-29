import React from 'react';
import { XCircle, Calendar, UserCheck } from 'lucide-react';
import Modal from './Modal';
import { formatDateTime } from '../utils/formatters';

export default function RejectionReasonModal({
  isOpen,
  onClose,
  selectedAssignment,
  allRejections = [],
}) {
  const items =
    allRejections.length > 0
      ? allRejections
      : selectedAssignment
      ? [selectedAssignment]
      : [];

  // Put clicked officer first if multiple rejections exist
  const ordered = selectedAssignment
    ? [
        selectedAssignment,
        ...items.filter((item) => item.id !== selectedAssignment.id),
      ]
    : items;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Application Declined"
      subtitle="Official officer rejection record from central database"
      icon={XCircle}
      iconClassName="bg-army-dark text-white"
      maxWidthClass="max-w-xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 rounded-lg text-sm font-semibold bg-army-mossDark text-white hover:bg-army-dark transition-colors"
        >
          Close
        </button>
      }
    >
      {ordered.length === 0 ? (
        <p className="text-sm text-army-dark/70">No rejection details recorded.</p>
      ) : (
        <div className="space-y-4">
          {ordered.map((item) => (
            <div
              key={item.id || `${item.officer_user_id}-${item.decision_at}`}
              className="rounded-xl border border-army-dark/25 bg-[#F6F7F4] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-army-gray/40 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-army-dark text-white flex items-center justify-center text-xs font-bold">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-army-dark">{item.officer_name}</p>
                    <p className="text-xs text-army-dark/70">{item.officer_designation}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-army-dark text-white">
                  <XCircle className="w-3.5 h-3.5" />
                  Declined
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs text-army-dark/75">
                <Calendar className="w-3.5 h-3.5 text-army-mossDark" />
                <span className="font-medium">Decision Date:</span>
                <span>{formatDateTime(item.decision_at || item.decided_at)}</span>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/70 mb-1.5">
                  Rejection Reason
                </p>
                <div className="rounded-lg bg-white border border-army-gray/50 p-3.5 text-sm text-army-dark leading-relaxed whitespace-pre-wrap">
                  {item.rejection_reason || 'No reason text provided.'}
                </div>
              </div>

              {item.officer_remarks && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/70 mb-1">
                    Additional Officer Remarks
                  </p>
                  <p className="text-xs text-army-dark/80 bg-white/80 rounded-lg border border-army-gray/40 px-3 py-2">
                    {item.officer_remarks}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
