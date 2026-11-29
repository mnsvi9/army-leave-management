import React from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  FileText,
  Send,
  SearchCheck,
  Ban,
} from 'lucide-react';

const STATUS_STYLES = {
  Draft: {
    classes: 'bg-army-gray/25 text-army-dark border-army-gray',
    icon: FileText,
  },
  Submitted: {
    classes: 'bg-army-moss/25 text-army-dark border-army-moss',
    icon: Send,
  },
  'Under Verification': {
    classes: 'bg-army-moss/35 text-army-dark border-army-reseda/50',
    icon: SearchCheck,
  },
  'Forwarded for Approval': {
    classes: 'bg-army-reseda/15 text-army-dark border-army-reseda',
    icon: Clock,
  },
  'Pending Review': {
    classes: 'bg-army-reseda/15 text-army-dark border-army-reseda',
    icon: Clock,
  },
  'Not Forwarded': {
    classes: 'bg-army-gray/20 text-army-dark/65 border-army-gray',
    icon: Clock,
  },
  Approved: {
    classes: 'bg-army-mossDark text-white border-army-mossDark',
    icon: CheckCircle2,
  },
  Rejected: {
    classes: 'bg-army-dark text-white border-army-dark',
    icon: XCircle,
  },
  Declined: {
    classes: 'bg-army-dark text-white border-army-dark',
    icon: XCircle,
  },
  'Correction Required': {
    classes: 'bg-army-moss/30 text-army-dark border-army-dark/40',
    icon: AlertCircle,
  },
  Cancelled: {
    classes: 'bg-army-gray/30 text-army-dark/70 border-army-gray',
    icon: Ban,
  },
};

export default function StatusBadge({ status, labelOverride }) {
  const config = STATUS_STYLES[status] || {
    classes: 'bg-army-gray/25 text-army-dark border-army-gray',
    icon: FileText,
  };
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${config.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{labelOverride || status}</span>
    </span>
  );
}
