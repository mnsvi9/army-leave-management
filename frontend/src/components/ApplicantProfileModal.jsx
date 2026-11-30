import React, { useEffect, useState } from 'react';
import { UserCircle, Calendar, Phone, MapPin, Building, ShieldCheck, Clock, FileText } from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import api, { extractErrorMessage } from '../services/api';
import { formatDate } from '../utils/formatters';

/**
 * ApplicantProfileModal
 * Displays the complete profile of the personnel requesting leave to approving officers.
 */
export default function ApplicantProfileModal({
  isOpen,
  onClose,
  personnelId,
  fallbackApplicant = {},
}) {
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !personnelId) return;

    setLoading(true);
    setError('');
    api
      .get(`/officer/personnel/${personnelId}/profile`)
      .then((res) => {
        setProfileData(res.data);
      })
      .catch((err) => {
        setError(extractErrorMessage(err));
      })
      .finally(() => setLoading(false));
  }, [isOpen, personnelId]);

  const p = profileData?.personnel || fallbackApplicant;
  const balances = profileData?.balances || [];
  const leaveHistory = profileData?.leaveHistory || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Personnel / Applicant Service Profile"
      subtitle={`Comprehensive service profile and leave records for ${p.full_name || 'Personnel'}`}
      icon={UserCircle}
      maxWidthClass="max-w-3xl"
    >
      {loading ? (
        <div className="py-10 text-center text-sm text-army-dark/65">
          Loading applicant profile and service history...
        </div>
      ) : error ? (
        <div className="py-6 text-center text-sm text-army-dark bg-army-dark/5 rounded-xl border border-army-dark/30">
          {error}
        </div>
      ) : (
        <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
          {/* Header Card */}
          <div className="rounded-xl border border-army-gray/60 bg-[#FAFBF9] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-army-mossDark text-white flex items-center justify-center font-bold text-lg">
                <UserCircle className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-base font-bold text-army-dark">{p.full_name || 'Applicant'}</h4>
                <p className="text-xs text-army-dark/70">
                  <span className="font-mono font-semibold text-army-mossDark">{p.personnel_id}</span> ·{' '}
                  {p.designation}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-army-mossDark/10 text-army-mossDark border border-army-mossDark text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                {p.is_active === 0 ? 'Inactive Account' : 'Active Service Personnel'}
              </span>
            </div>
          </div>

          {/* Particulars Grid */}
          <div className="rounded-xl border border-army-gray/60 p-4 bg-white shadow-sm">
            <h5 className="text-xs font-bold uppercase tracking-wider text-army-dark/70 mb-3 border-b border-army-gray/40 pb-1.5">
              Official Service Particulars & Contact
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="flex items-start gap-2">
                <Building className="w-4 h-4 text-army-mossDark shrink-0 mt-0.5" />
                <div>
                  <span className="text-army-dark/60 block text-[10px] uppercase font-semibold">Unit / Formation</span>
                  <span className="font-bold text-army-dark text-sm">{p.unit || '—'}</span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-army-mossDark shrink-0 mt-0.5" />
                <div>
                  <span className="text-army-dark/60 block text-[10px] uppercase font-semibold">Contact Phone Number</span>
                  <span className="font-bold text-army-dark text-sm">{p.contact_number || '—'}</span>
                </div>
              </div>

              <div className="sm:col-span-2 flex items-start gap-2 pt-2 border-t border-army-gray/30">
                <MapPin className="w-4 h-4 text-army-mossDark shrink-0 mt-0.5" />
                <div>
                  <span className="text-army-dark/60 block text-[10px] uppercase font-semibold">Permanent Home Address</span>
                  <span className="font-bold text-army-dark text-xs leading-relaxed">
                    {p.permanent_address || 'As recorded in unit service ledger'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Leave Balances for Current Year */}
          <div className="rounded-xl border border-army-gray/60 p-4 bg-white shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-army-gray/40 pb-1.5">
              <h5 className="text-xs font-bold uppercase tracking-wider text-army-dark/70">
                Current Year Configured Balances ({new Date().getFullYear()})
              </h5>
            </div>
            {balances.length === 0 ? (
              <p className="text-xs text-army-dark/60 italic">No leave balances found for current year.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {balances.map((b) => (
                  <div key={b.id} className="rounded-lg border border-army-gray/45 bg-[#F6F7F4] p-2.5">
                    <p className="text-[10px] font-bold text-army-reseda uppercase">{b.category_code}</p>
                    <p className="text-xs font-semibold text-army-dark truncate" title={b.category_name}>
                      {b.category_name}
                    </p>
                    <p className="text-sm font-bold text-army-dark mt-1">
                      {b.remaining_days} <span className="text-[10px] font-normal text-army-dark/60">/ {b.entitled_days} left</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Leave History Summary */}
          <div className="rounded-xl border border-army-gray/60 p-4 bg-white shadow-sm">
            <h5 className="text-xs font-bold uppercase tracking-wider text-army-dark/70 mb-3 border-b border-army-gray/40 pb-1.5">
              Leave Application History ({leaveHistory.length} Record{leaveHistory.length === 1 ? '' : 's'})
            </h5>
            {leaveHistory.length === 0 ? (
              <p className="text-xs text-army-dark/60 italic">No prior leave applications submitted.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F7F4] text-[10px] uppercase tracking-wider text-army-dark/70 border-b border-army-gray/40">
                    <tr>
                      <th className="py-2 px-2.5">Application ID</th>
                      <th className="py-2 px-2.5">Category</th>
                      <th className="py-2 px-2.5">Duration</th>
                      <th className="py-2 px-2.5">Dates</th>
                      <th className="py-2 px-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-army-gray/30">
                    {leaveHistory.map((lh) => (
                      <tr key={lh.id} className="hover:bg-[#FAFBF9]">
                        <td className="py-2 px-2.5 font-mono font-bold text-army-mossDark">
                          {lh.application_id}
                        </td>
                        <td className="py-2 px-2.5 font-medium text-army-dark">{lh.category_name}</td>
                        <td className="py-2 px-2.5 font-bold text-army-dark">{lh.total_days} Day(s)</td>
                        <td className="py-2 px-2.5 text-army-dark/80">
                          {formatDate(lh.start_date)} – {formatDate(lh.end_date)}
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          <StatusBadge status={lh.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
