import React, { useEffect, useState, useRef } from 'react';
import { Printer, Download, X, Award, CheckCircle2, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';
import { downloadLeaveCertificatePdf } from '../utils/pdfGenerator';

/**
 * LeaveCertificate
 * Props:
 *   application  – full application object (from /api/applications/:id)
 *   onClose      – called when modal is dismissed
 */
export default function LeaveCertificate({ application, onClose }) {
  const [balance, setBalance] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const printRef = useRef(null);

  useEffect(() => {
    if (!application) return;
    // Fetch the current leave balance for this category/year so we show remaining days.
    const year = new Date().getUTCFullYear();
    api
      .get('/applications/balances', { params: { year } })
      .then((res) => {
        const bal = (res.data.balances || []).find(
          (b) => b.category_id === application.category_id
        );
        if (bal) setBalance(bal);
      })
      .catch(() => {
        // Fallback: use balance already embedded in application object
        if (application.balance) setBalance(application.balance);
      });
  }, [application]);

  if (!application) return null;

  const approvedOfficer = (application.assignments || [])
    .filter((a) => a.decision_status === 'Approved')
    .sort((a, b) => b.stage_order - a.stage_order)[0];

  const currentYear = new Date().getFullYear();
  const certNumber = `CERT/${application.application_id}/${currentYear}`;
  const issueDate = application.completed_at || application.updated_at || new Date().toISOString();
  const remainingDays =
    balance?.remaining_days != null
      ? balance.remaining_days
      : application.balance?.remaining_days ?? '—';

  const handleDownloadPdf = () => {
    setDownloading(true);
    try {
      downloadLeaveCertificatePdf(application, balance);
    } finally {
      setTimeout(() => setDownloading(false), 800);
    }
  };

  const handlePrint = () => {
    const content = printRef.current;
    if (!content) return;
    const printWindow = window.open('', '_blank', 'width=920,height=750');
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Leave Certificate – ${application.application_id}</title>
          <style>
            @page { size: A4; margin: 15mm; }
            * { box-sizing: border-box; }
            body { font-family: 'Times New Roman', serif; color: #1a1a1a; background: #fff; margin: 0; padding: 10px; }
            .cert-wrap { max-width: 780px; margin: 0 auto; padding: 28px; border: 3px double #4B5320; background: #fff; }
            .header { text-align: center; border-bottom: 2px solid #4B5320; padding-bottom: 14px; margin-bottom: 16px; }
            .header h1 { font-size: 22px; letter-spacing: 4px; text-transform: uppercase; margin: 0 0 4px; color: #2B310A; }
            .header h2 { font-size: 13px; letter-spacing: 1.5px; margin: 0 0 4px; color: #4B5320; font-weight: normal; text-transform: uppercase; }
            .header .meta { font-size: 11px; color: #444; margin-top: 6px; }
            .preamble { font-size: 12px; color: #333; line-height: 1.5; margin-bottom: 16px; }
            .section-title { font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color: #4B5320; font-weight: bold; border-bottom: 1px solid #c8ccb0; margin: 16px 0 10px; padding-bottom: 4px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; }
            .field label { display: block; font-size: 10px; color: #666; margin-bottom: 2px; text-transform: uppercase; letter-spacing: 0.5px; }
            .field p { margin: 0; font-size: 13px; font-weight: bold; color: #1a1a1a; word-break: break-word; }
            .highlight { background: #f4f5ec; border: 1px solid #c8ccb0; border-radius: 4px; padding: 8px 12px; margin-top: 8px; }
            .highlight label { display: block; font-size: 10px; color: #666; margin-bottom: 2px; text-transform: uppercase; letter-spacing: 0.5px; }
            .highlight p { margin: 0; font-size: 13px; font-weight: bold; color: #2B310A; }
            .address-block { grid-column: 1 / -1; }
            .footer { margin-top: 28px; display: flex; justify-content: space-between; align-items: flex-end; }
            .footer .sig { text-align: center; }
            .footer .sig .line { width: 170px; border-top: 1px solid #222; margin: 0 auto 4px; }
            .footer .sig p { font-size: 11px; color: #444; margin: 0; }
            .watermark { text-align: center; font-size: 9px; color: #888; margin-top: 20px; border-top: 1px solid #e0e0e0; padding-top: 8px; letter-spacing: 0.5px; text-transform: uppercase; }
          </style>
        </head>
        <body>${content.innerHTML}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 overflow-y-auto py-6 px-4">
      {/* Overlay click closes modal */}
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Modal header toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#2B310A] text-white no-print">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#929A68]" />
            <div>
              <span className="font-bold text-base tracking-wide">Leave Certificate</span>
              <span className="ml-2 text-xs text-white/70 font-mono">
                {application.application_id}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-army-gray/20 text-[#2B310A] text-xs font-bold transition-all shadow-sm disabled:opacity-60"
              title="Download Certificate as PDF"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Downloading...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4B5320] hover:bg-[#6A7337] text-white text-xs font-semibold transition-colors"
              title="Print Certificate / Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors ml-1"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate body (formatted for both on-screen display & print) */}
        <div className="p-6 bg-[#F6F7F4] overflow-y-auto max-h-[82vh]">
          <div ref={printRef}>
            <div className="cert-wrap border-4 border-double border-[#4B5320] rounded-xl p-7 bg-white shadow-sm">

              {/* Certificate Header Banner */}
              <div className="header text-center border-b-2 border-[#4B5320] pb-4 mb-5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F5EC] border border-[#C8CCB0] text-[10px] font-bold uppercase tracking-wider text-[#4B5320] mb-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#4B5320]" />
                  Indian Army Leave Management System (LAN Prototype)
                </div>
                <h1 className="text-2xl font-black tracking-[5px] uppercase text-[#2B310A] mb-1">
                  Leave Certificate
                </h1>
                <h2 className="text-xs font-semibold tracking-widest text-[#4B5320] uppercase">
                  {application.applicant_unit || 'Unit Headquarters'}
                </h2>
                <div className="meta text-xs text-gray-600 mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                  <span>
                    Certificate No: <strong className="font-mono text-[#2B310A]">{certNumber}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Issue Date: <strong className="text-[#2B310A]">{formatDate(issueDate)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Status: <strong className="text-green-700 uppercase">SANCTIONED & APPROVED</strong>
                  </span>
                </div>
              </div>

              {/* Preamble */}
              <p className="preamble text-xs text-gray-700 leading-relaxed mb-5">
                This is to officially certify that the undermentioned personnel has been granted leave as
                recorded in the central database of the Army Leave Management System. All sanctioned
                leave details, dates, station address, and remaining balance are detailed hereunder:
              </p>

              {/* SECTION 1: Personnel Details (including Permanent Address, Contact Number, Leaves Left) */}
              <div className="section-title text-[11px] uppercase tracking-widest text-[#4B5320] font-bold border-b border-[#c8ccb0] pb-1 mb-3">
                1. Personnel Particulars
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-5 text-sm">
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Full Name
                  </label>
                  <p className="font-bold text-[#2B310A]">{application.applicant_name}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Personnel ID / Army No.
                  </label>
                  <p className="font-bold font-mono text-[#2B310A]">{application.applicant_personnel_id}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Designation
                  </label>
                  <p className="font-medium text-[#2B310A]">{application.applicant_designation}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Unit / Department
                  </label>
                  <p className="font-medium text-[#2B310A]">{application.applicant_unit}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Contact Number
                  </label>
                  <p className="font-bold text-[#2B310A]">{application.applicant_contact || '—'}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-[#4B5320] font-bold">
                    Leaves Left (Remaining Balance)
                  </label>
                  <p className="font-bold text-[#4B5320] text-sm">
                    {remainingDays} Day(s) Left
                  </p>
                </div>
                <div className="field sm:col-span-2 address-block">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Permanent Address
                  </label>
                  <div className="rounded-lg bg-[#FAFBF9] border border-[#E0E2D5] px-3.5 py-2 mt-0.5 text-xs font-semibold text-[#2B310A]">
                    {application.applicant_permanent_address || 'As per unit personnel records'}
                  </div>
                </div>
              </div>

              {/* SECTION 2: Leave Particulars (Duration, Start Date, End Date, Present Address) */}
              <div className="section-title text-[11px] uppercase tracking-widest text-[#4B5320] font-bold border-b border-[#c8ccb0] pb-1 mb-3">
                2. Leave Particulars & Station Address
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-5 text-sm">
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Leave Category
                  </label>
                  <p className="font-bold text-[#2B310A]">
                    {application.category_name} ({application.category_code})
                  </p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Application ID
                  </label>
                  <p className="font-bold font-mono text-[#2B310A]">{application.application_id}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Leave Start Date
                  </label>
                  <p className="font-bold text-[#2B310A]">{formatDate(application.start_date)}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Leave End Date
                  </label>
                  <p className="font-bold text-[#2B310A]">{formatDate(application.end_date)}</p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-[#4B5320] font-bold">
                    Duration of Leave
                  </label>
                  <p className="font-extrabold text-[#4B5320] text-base">
                    {application.total_days} Day(s)
                  </p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Approval Status
                  </label>
                  <span className="inline-flex items-center gap-1 font-bold text-green-700 text-xs uppercase">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approved & Sanctioned
                  </span>
                </div>
                <div className="field sm:col-span-2 address-block highlight rounded-lg bg-[#F4F5EC] border border-[#C8CCB0] p-3">
                  <label className="text-[10px] uppercase tracking-wider text-[#4B5320] font-bold">
                    Present Address / Station During Leave (Contact Location)
                  </label>
                  <p className="font-bold text-[#2B310A] text-xs mt-0.5">
                    {application.contact_during_leave}
                  </p>
                </div>
                <div className="field sm:col-span-2">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Reason for Leave
                  </label>
                  <p className="text-xs text-gray-700 font-medium leading-relaxed">
                    {application.reason}
                  </p>
                </div>
              </div>

              {/* SECTION 3: Approval Record */}
              <div className="section-title text-[11px] uppercase tracking-widest text-[#4B5320] font-bold border-b border-[#c8ccb0] pb-1 mb-3">
                3. Approving Authority Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-6 text-sm">
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Approved By Officer
                  </label>
                  <p className="font-bold text-[#2B310A]">
                    {approvedOfficer ? approvedOfficer.officer_name : 'Designated Officer'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {approvedOfficer ? approvedOfficer.officer_designation : 'Approving Officer'}
                  </p>
                </div>
                <div className="field">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Approval Timestamp
                  </label>
                  <p className="font-bold text-[#2B310A]">
                    {approvedOfficer?.decision_at ? formatDateTime(approvedOfficer.decision_at) : formatDateTime(issueDate)}
                  </p>
                </div>
                <div className="field sm:col-span-2">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    Officer Remarks
                  </label>
                  <p className="text-xs text-gray-700 italic">
                    "{approvedOfficer?.officer_remarks || 'Application verified and sanctioned as per unit establishment policy.'}"
                  </p>
                </div>
              </div>

              {/* SECTION 4: Signatures */}
              <div className="footer mt-6 flex flex-col sm:flex-row justify-between items-end gap-6 border-t border-[#c8ccb0] pt-5">
                <div className="sig text-center">
                  <div className="line w-44 border-t border-gray-800 mx-auto mb-1.5" />
                  <p className="text-xs text-gray-700 font-bold">Signature of Applicant</p>
                  <p className="text-[11px] text-gray-500">{application.applicant_name}</p>
                </div>
                <div className="sig text-center">
                  <div className="line w-44 border-t border-gray-800 mx-auto mb-1.5" />
                  <p className="text-xs text-gray-700 font-bold">Signature of Sanctioning Officer</p>
                  <p className="text-[11px] text-gray-500">
                    {approvedOfficer ? approvedOfficer.officer_name : 'Approving Officer'}
                  </p>
                </div>
              </div>

              {/* Watermark / Disclaimer */}
              <div className="watermark text-center text-[10px] text-gray-400 tracking-wider uppercase border-t border-gray-200 pt-3 mt-6">
                System-generated leave certificate — Army Leave Management System (LAN Prototype).
                For internal administrative record.
              </div>
            </div>
          </div>

          {/* Action buttons below the certificate in modal */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 no-print">
            <p className="text-xs text-gray-500">
              Click <strong>Download PDF</strong> to save the certificate directly as a PDF file, or <strong>Print</strong> to open the browser print dialog.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B310A] hover:bg-[#4B5320] text-white text-xs font-bold transition-colors shadow-sm disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {downloading ? 'Downloading...' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-army-gray hover:bg-army-gray/20 text-army-dark text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
