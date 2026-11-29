import React, { useEffect, useState, useCallback } from 'react';
import { Search, ShieldAlert } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import api from '../services/api';
import { formatDateTime, formatRole } from '../utils/formatters';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/audit-logs', { params: { search, limit: 250 } });
      setLogs(res.data.logs || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <DashboardLayout
      title="System Audit Logs"
      subtitle="Immutable trail of authentication, user management, verification, and officer decision events"
    >
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-army-gray/60 p-4 shadow-sm flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="w-4 h-4 text-army-dark/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadLogs()}
              placeholder="Search actor, action, target ID, or details..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-army-gray text-sm"
            />
          </div>
          <button
            type="button"
            onClick={loadLogs}
            className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold"
          >
            Search Logs
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-army-dark/65">Loading audit logs...</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-army-dark/65">No matching audit entries.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F7F4] uppercase tracking-wider text-army-dark/70 border-b border-army-gray/50">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-army-gray/30">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3 whitespace-nowrap text-army-dark/75">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-army-dark">{log.actor_username}</span>
                        <span className="block text-[11px] text-army-dark/60">{formatRole(log.actor_role)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-army-mossDark">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {log.target_type} ({log.target_id || '—'})
                      </td>
                      <td className="px-4 py-3 max-w-md break-words text-army-dark/80">{log.details || '—'}</td>
                      <td className="px-4 py-3 font-mono text-army-dark/65">{log.ip_address || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
