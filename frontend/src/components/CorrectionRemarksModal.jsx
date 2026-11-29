import React from 'react';
import { AlertCircle, Calendar, User } from 'lucide-react';
import Modal from './Modal';
import { formatDateTime } from '../utils/formatters';

export default function CorrectionRemarksModal({
  isOpen,
  onClose,
  assignment,
  actionSlot,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Correction Requested"
      subtitle="Review officer remarks and update your application if required"
      icon={AlertCircle}
      iconClassName="bg-army-reseda text-white"
      maxWidthClass="max-w-lg"
      footer={
        <>
          {actionSlot}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg text-sm font-semibold bg-army-mossDark text-white hover:bg-army-dark transition-colors"
          >
            Close
          </button>
        </>
      }
    >
      {!assignment ? (
        <p className="text-sm text-army-dark/70">No correction remarks found.</p>
      ) : (
        <div className="rounded-xl border border-army-moss/60 bg-[#F6F7F4] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-army-gray/40 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-army-reseda text-white flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-army-dark">{assignment.officer_name}</p>
                <p className="text-xs text-army-dark/70">{assignment.officer_designation}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-army-moss/35 text-army-dark border border-army-dark/30">
              <AlertCircle className="w-3.5 h-3.5" />
              Correction Required
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-army-dark/75">
            <Calendar className="w-3.5 h-3.5 text-army-mossDark" />
            <span className="font-medium">Requested On:</span>
            <span>{formatDateTime(assignment.decision_at)}</span>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-army-dark/70 mb-1.5">
              Correction Instructions / Remarks
            </p>
            <div className="rounded-lg bg-white border border-army-gray/50 p-3.5 text-sm text-army-dark leading-relaxed whitespace-pre-wrap">
              {assignment.officer_remarks || 'Please review application details and resubmit.'}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
