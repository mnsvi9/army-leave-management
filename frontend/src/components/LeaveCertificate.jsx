import React, { useRef, useState } from 'react';
import { Printer, Download, X } from 'lucide-react';
import { downloadLeaveCertificatePdf } from '../utils/pdfGenerator';

/**
 * Parses address components from freeform address string
 */
function parseAddress(addrStr) {
  const res = { vill: 'â€”', po: 'â€”', teh: 'â€”', dist: 'â€”', state: 'â€”', pin: 'â€”', nrs: 'â€”' };
  if (!addrStr) return res;
  const s = String(addrStr).trim();

  const pinM = s.match(/\b(\d{6})\b/);
  if (pinM) res.pin = pinM[1];

  const villM = s.match(/Vill(?:age)?\.?\s*:?\s*([^,;]+)/i);
  if (villM) res.vill = villM[1].trim();

  const poM = s.match(/(?:P\.?O\.?|Post(?:\s+Office)?)\.?\s*:?\s*([^,;]+)/i);
  if (poM) res.po = poM[1].trim();

  const tehM = s.match(/Teh(?:sil)?\.?\s*:?\s*([^,;]+)/i);
  if (tehM) res.teh = tehM[1].trim();

  const distM = s.match(/Dist(?:t|rict)?\.?\s*:?\s*([^,;]+)/i);
  if (distM) res.dist = distM[1].trim();

  const stateM = s.match(/State\.?\s*:?\s*([^,;]+)/i);
  if (stateM) res.state = stateM[1].trim();

  const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
  if (res.vill === 'â€”' && parts[0]) res.vill = parts[0].replace(/^(Vill\.?|Village)\s*/i, '');
  if (res.po === 'â€”' && parts[1]) res.po = parts[1].replace(/^(P\.?O\.?|Post Office)\s*/i, '');
  if (res.dist === 'â€”' && parts[2]) res.dist = parts[2].replace(/^(Dist\.?|District)\s*/i, '');
  if (res.state === 'â€”' && parts[3]) res.state = parts[3].replace(/\d+/g, '').trim();

  if (res.teh === 'â€”') res.teh = res.po !== 'â€”' ? res.po : res.vill;
  if (res.nrs === 'â€”') res.nrs = res.dist !== 'â€”' ? res.dist : res.teh;

  return res;
}

function formatShortDate(isoStr) {
  if (!isoStr) return 'â€”';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = String(d.getUTCFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}

function formatFullDate(isoStr) {
  if (!isoStr) return 'â€”';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function getShiftedDate(isoStr, offsetDays) {
  if (!isoStr) return 'â€”';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'â€”';
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return formatShortDate(d.toISOString());
}

function cleanRankAndName(name, designation) {
  let cleanName = (name || '').replace(/\(Dev\)/gi, '').trim();
  let rank = (designation || 'NK').trim();

  const rankMatch = cleanName.match(/^(Nk\.?|Sep\.?|L\/Nk\.?|Hav\.?|Sub\.?|Capt\.?|Maj\.?|Col\.?)\s+/i);
  if (rankMatch) {
    if (!rank || rank === 'Signalman' || rank === 'Radio Operator') {
      rank = rankMatch[1].replace('.', '').toUpperCase();
    }
    cleanName = cleanName.slice(rankMatch[0].length).trim();
  }

  return { rank: rank || 'NK', name: cleanName || 'Personnel' };
}

export default function LeaveCertificate({ application, onClose }) {
  const [downloading, setDownloading] = useState(false);
  const printRef = useRef(null);

  if (!application) return null;

  const { rank, name } = cleanRankAndName(application.applicant_name, application.applicant_designation);
  const addr = parseAddress(application.applicant_permanent_address || application.contact_during_leave);

  const startDateFormatted = formatShortDate(application.start_date);
  const endDateFormatted = formatShortDate(application.end_date);
  const prefixDate = getShiftedDate(application.start_date, -1);
  const suffixDate = getShiftedDate(application.end_date, 1);
  const reportingDate = suffixDate;

  const sanctionDate = formatFullDate(application.completed_at || application.updated_at);
  const approvedOfficer = (application.assignments || [])
    .filter((a) => a.decision_status === 'Approved')
    .sort((a, b) => b.stage_order - a.stage_order)[0];

  // Extract station and short unit from applicant_unit
  const unitText = application.applicant_unit || 'MCEME';
  let stationText = 'Secunderabad - 15';
  if (unitText.includes(',')) {
    const parts = unitText.split(',');
    stationText = parts[parts.length - 1].trim();
  }

  const handleDownloadPdf = () => {
    setDownloading(true);
    try {
      downloadLeaveCertificatePdf(application);
    } finally {
      setTimeout(() => setDownloading(false), 800);
    }
  };

  const handlePrint = () => {
    const content = printRef.current;
    if (!content) return;
    const printWindow = window.open('', '_blank', 'width=950,height=700');
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>LEAVE CERTIFICATE - ${application.application_id}</title>
          <style>
            @page { size: A4 landscape; margin: 12mm; }
            * { box-sizing: border-box; }
            body { font-family: "Courier New", Courier, monospace, serif; color: #111; background: #fff; margin: 0; padding: 10px; }
            .cert-box { border: 2px solid #222; padding: 22px 26px; max-width: 900px; margin: 0 auto; background: #fff; }
            .title { text-align: center; font-size: 20px; font-weight: bold; text-decoration: underline; letter-spacing: 2px; margin-bottom: 20px; text-transform: uppercase; }
            .line { line-height: 2.1; font-size: 13.5px; }
            .val { font-weight: bold; text-decoration: underline; padding: 0 4px; font-family: Arial, sans-serif; }
            .note { margin-top: 14px; font-size: 11.5px; line-height: 1.55; }
            .bhm { margin-top: 12px; font-size: 12.5px; font-weight: bold; }
            .liquor { margin-top: 10px; font-size: 12px; }
            .bottom-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 22px; font-size: 12.5px; }
            .footer-sig { text-align: center; min-width: 200px; }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 overflow-y-auto py-6 px-4">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl overflow-hidden my-auto border border-gray-300">
        {/* Minimal Toolbar */}
        <div className="flex items-center justify-between px-6 py-3 bg-[#2B310A] text-white no-print">
          <div className="font-bold text-sm tracking-wider uppercase">
            Leave Certificate â€” {application.application_id}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-white text-[#2B310A] text-xs font-bold hover:bg-gray-100 transition-colors shadow-sm disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Downloading...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4B5320] text-white text-xs font-semibold hover:bg-[#6A7337] transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Document (Faithfully Matching Uploaded Format) */}
        <div className="p-6 md:p-8 bg-[#F6F6F2] overflow-y-auto max-h-[84vh]">
          <div ref={printRef}>
            <div className="cert-box bg-white border-2 border-black p-6 md:p-8 text-[#111] font-mono leading-relaxed shadow-sm">
              {/* Title */}
              <div className="title text-center text-xl md:text-2xl font-bold uppercase underline tracking-widest mb-6">
                LEAVE CERTIFICATE
              </div>

              {/* Line 1: Gtd ... Days ... From ... to ... TJRA ... LRA ... */}
              <div className="line text-sm md:text-base mb-1.5">
                Gtd <span className="val font-sans font-bold underline px-1 text-base">{application.total_days}</span> Days{' '}
                <span className="val font-sans font-bold underline px-1 text-base">{application.category_code || 'CL'}</span>{' '}
                From <span className="val font-sans font-bold underline px-1 text-base">{startDateFormatted}</span>{' '}
                to <span className="val font-sans font-bold underline px-1 text-base">{endDateFormatted}</span>{' '}
                TJRA <span className="underline">_________</span>{' '}
                LRA <span className="underline">_________</span>
              </div>

              {/* Line 2: with permission to prefix ... & suffix ... being Sunday/holiday. */}
              <div className="line text-sm md:text-base mb-3">
                with permission to prefix <span className="val font-sans font-bold underline px-1">{prefixDate}</span>{' '}
                & suffix <span className="val font-sans font-bold underline px-1">{suffixDate}</span>{' '}
                being Sunday/holiday.
              </div>

              {/* Line 3: Army No ... Rank/Trade ... Name ... */}
              <div className="line text-sm md:text-base mb-2">
                Army No <span className="val font-sans font-bold underline px-1">{application.applicant_personnel_id}</span>{' '}
                Rank/Trade <span className="val font-sans font-bold underline px-1">{rank}</span>{' '}
                Name <span className="val font-sans font-bold underline px-1">{name}</span>
              </div>

              {/* Line 4: Unit ... Staff/Course No. ... */}
              <div className="line text-sm md:text-base mb-2">
                Unit : <span className="val font-sans font-bold underline px-1">{unitText}</span>{' '}
                Staff/Course No. <span className="val font-sans font-bold underline px-1">SDD</span>
              </div>

              {/* Line 5: S/O Shri ... Tele No ... */}
              <div className="line text-sm md:text-base mb-2">
                S/O Shri <span className="val font-sans font-bold underline px-1">Late Net Ram</span>{' '}
                Tele No <span className="val font-sans font-bold underline px-1">{application.applicant_contact || 'â€”'}</span>
              </div>

              {/* Line 6: Vill ... PO ... Teh ... */}
              <div className="line text-sm md:text-base mb-2">
                Vill <span className="val font-sans font-bold underline px-1">{addr.vill}</span>{' '}
                PO <span className="val font-sans font-bold underline px-1">{addr.po}</span>{' '}
                Teh <span className="val font-sans font-bold underline px-1">{addr.teh}</span>
              </div>

              {/* Line 7: Dist ... State ... Pin ... */}
              <div className="line text-sm md:text-base mb-2">
                Dist <span className="val font-sans font-bold underline px-1">{addr.dist}</span>{' '}
                State <span className="val font-sans font-bold underline px-1">{addr.state}</span>{' '}
                Pin <span className="val font-sans font-bold underline px-1">{addr.pin}</span>
              </div>

              {/* Line 8: CV/FRW & Family No ... Date ... NRS ... */}
              <div className="line text-sm md:text-base mb-4">
                CV/FRW & Family No <span className="underline">______________________</span>{' '}
                Date <span className="underline">____________</span>{' '}
                NRS <span className="val font-sans font-bold underline px-1">{addr.nrs}</span>
              </div>

              {/* Note :- 1. ... */}
              <div className="note text-xs leading-relaxed text-gray-900 border-t border-gray-300 pt-3 mb-2 font-sans">
                <strong>Note :-</strong> 1. During journey period, if any problems/difficulties is being faced, you can report to nearest MCO/GRPF for necessary help. You have been instructed for safe custody of the I/Card and Pay book during journey and also during the leave period. Please open joint account in a Nationalised Bank with NOK. Your report is on{' '}
                <span className="font-bold underline">{reportingDate}</span> at 1800 hrs.
              </div>

              {/* Check line */}
              <div className="bhm text-xs md:text-sm font-bold uppercase tracking-wide mt-3 mb-2">
                INDIVIDUAL I/CARD HAS BEEN CHECKED AND FOUND CORRECT : BHM
              </div>

              {/* Liquor line */}
              <div className="liquor text-xs md:text-sm mb-6">
                2. The above indl has been drawn the quota of liquor for the month of <span className="underline">____________</span>
              </div>

              {/* Bottom Row: Unit / Station / Dated on left, Signature on right */}
              <div className="bottom-row flex justify-between items-end pt-4 border-t border-gray-400 text-xs md:text-sm">
                <div className="space-y-1">
                  <div>Unit &nbsp; &nbsp; : <span className="font-bold">{unitText.split(',')[0]}</span></div>
                  <div>Station : <span className="font-bold">{stationText}</span></div>
                  <div>Dated &nbsp; : <span className="font-bold">{sanctionDate}</span></div>
                </div>

                <div className="footer-sig text-center">
                  <div className="text-base font-bold text-gray-800 italic mb-1" style={{ fontFamily: 'cursive' }}>
                    {approvedOfficer?.officer_name || 'Officer Commanding'}
                  </div>
                  <div className="font-bold">Col</div>
                  <div className="font-bold">Officer Commanding</div>
                  <div className="text-xs text-gray-700">(Signature of OC Unit)</div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
