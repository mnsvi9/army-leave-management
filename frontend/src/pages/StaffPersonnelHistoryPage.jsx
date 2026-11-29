import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatusBadge from '../components/StatusBadge';
import api from '../services/api';
import { formatDate } from '../utils/formatters';

export default function StaffPersonnelHistoryPage() {
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const res = await api.get('/staff/personnel-history', { params: { search } });
      setRecords(res.data.records || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  return (
    <DashboardLayout
      title="Personnel Leave Records & History"
      subtitle="Inspect unit personnel leave balances and historical applications"
    >
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-army-gray/60 p-4 shadow-sm flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-army-dark/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadRecords()}
              placeholder="Search by Personnel ID, Name, or Unit..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
          <button
            type="button"
            onClick={loadRecords}
            className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold"
          >
            Search Records
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
            Loading personnel records...
          </div>
        ) : records.length === 0 ? (
          <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
            No personnel records found.
          </div>
        ) : (
          <div className="space-y-4">
            {records.map((person) => (
              <div key={person.id} className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-army-gray/40">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-army-mossDark text-white flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-army-dark">{person.full_name}</h3>
                      <p className="text-xs text-army-dark/70">
                        {person.personnel_id} · {person.designation} · {person.unit}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      person.is_active ? 'bg-army-mossDark text-white' : 'bg-army-gray/30 text-army-dark'
                    }`}
                  >
                    {person.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {/* Balances strip */}
                {person.balances?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {person.balances.map((b) => (
                      <div
                        key={b.id}
                        className="px-3 py-1.5 rounded-lg bg-[#F6F7F4] border border-army-gray/40 text-xs"
                      >
                        <span className="font-bold text-army-mossDark">{b.category_code}:</span>{' '}
                        <span className="font-semibold text-army-dark">
                          {b.remaining_days}/{b.entitled_days} days left
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Applications */}
                <div className="mt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-army-dark/60 mb-2">
                    Leave Applications ({person.applications?.length || 0})
                  </p>
                  {!person.applications || person.applications.length === 0 ? (
                    <p className="text-xs text-army-dark/60">No leave applications recorded.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#F6F7F4] text-army-dark/70">
                          <tr>
                            <th className="px-3 py-2">App ID</th>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Dates</th>
                            <th className="px-3 py-2">Days</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-army-gray/30">
                          {person.applications.map((a) => (
                            <tr key={a.id}>
                              <td className="px-3 py-2 font-mono font-bold text-army-mossDark">{a.application_id}</td>
                              <td className="px-3 py-2">{a.category_name}</td>
                              <td className="px-3 py-2">
                                {formatDate(a.start_date)} – {formatDate(a.end_date)}
                              </td>
                              <td className="px-3 py-2 font-semibold">{a.total_days}</td>
                              <td className="px-3 py-2">
                                <StatusBadge status={a.status} />
                              </td>
                              <td className="px-3 py-2 text-right">
                                <Link
                                  to={`/personnel/applications/${a.id}`}
                                  className="text-army-mossDark font-semibold hover:underline"
                                >
                                  View Chain
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
