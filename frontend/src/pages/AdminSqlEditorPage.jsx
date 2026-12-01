import React, { useEffect, useState } from 'react';
import { Database, Play, Table2 } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import ConfirmDialog from '../components/ConfirmDialog';
import api, { extractErrorMessage } from '../services/api';

export default function AdminSqlEditorPage() {
  const [tables, setTables] = useState([]);
  const [openTable, setOpenTable] = useState(null);
  const [sql, setSql] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadTables = async () => {
    const res = await api.get('/admin/sql/tables');
    setTables(res.data.tables || []);
  };

  useEffect(() => {
    loadTables().catch((err) => setError(extractErrorMessage(err)));
  }, []);

  const run = async (query = sql, confirmWrite = false) => {
    if (!query.trim()) return;
    setRunning(true);
    setError('');
    try {
      const res = await api.post('/admin/sql/query', { sql: query, confirm_write: confirmWrite });
      setResult(res.data);
      if (confirmWrite) loadTables();
    } catch (err) {
      if (err?.response?.data?.needs_confirm) {
        setConfirmOpen(true);
      } else {
        setResult(null);
        setError(extractErrorMessage(err));
      }
    } finally {
      setRunning(false);
    }
  };

  const browse = (name) => {
    const query = `SELECT * FROM "${name}" LIMIT 100;`;
    setOpenTable(openTable === name ? null : name);
    setSql(query);
    run(query);
  };

  return (
    <DashboardLayout
      title="SQL Editor"
      subtitle="Browse every table and run SQL against the central database. Changes ask for confirmation and are recorded in the audit log."
    >
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
        <aside className="bg-white rounded-2xl border border-army-gray/60 shadow-sm p-3 h-fit">
          <p className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-army-dark/60">
            <Database className="w-4 h-4" /> Tables ({tables.length})
          </p>
          <ul className="mt-1 space-y-0.5">
            {tables.map((t) => (
              <li key={t.name}>
                <button
                  type="button"
                  onClick={() => browse(t.name)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-sm text-army-dark hover:bg-[#F6F7F4]"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Table2 className="w-4 h-4 text-army-mossDark shrink-0" />
                    <span className="truncate">{t.name}</span>
                  </span>
                  <span className="text-[11px] text-army-dark/55">{t.row_count}</span>
                </button>
                {openTable === t.name && (
                  <ul className="ml-8 mb-1 text-[11px] text-army-dark/70">
                    {t.columns.map((c) => (
                      <li key={c.name}>
                        <span className={c.pk ? 'font-bold' : ''}>{c.name}</span>{' '}
                        <span className="text-army-dark/45">{c.type}{c.pk ? ' · PK' : ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </aside>

        <section className="space-y-4 min-w-0">
          <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm p-4">
            <label htmlFor="sql-input" className="sr-only">SQL statement</label>
            <textarea
              id="sql-input"
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && run()}
              rows={6}
              spellCheck={false}
              placeholder={'SELECT * FROM users LIMIT 50;\nUPDATE leave_balances SET entitled_days = 30 WHERE id = 1;'}
              className="w-full font-mono text-sm p-3 rounded-xl border border-army-gray bg-[#FAFBF9]"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-army-dark/60">One statement at a time · Ctrl/⌘ + Enter to run · results capped at 500 rows</p>
              <button
                type="button"
                onClick={() => run()}
                disabled={running || !sql.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark disabled:opacity-50 text-white text-sm font-semibold"
              >
                <Play className="w-4 h-4" /> {running ? 'Running…' : 'Run'}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 font-mono whitespace-pre-wrap">
              {error}
            </div>
          )}

          {result?.type === 'write' && (
            <div role="status" className="rounded-xl border border-army-moss/50 bg-army-moss/15 p-3 text-sm text-army-dark">
              Done. {result.changes} row(s) changed.
            </div>
          )}

          {result?.type === 'rows' && (
            <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
              <p className="px-4 py-2 text-xs text-army-dark/65 border-b border-army-gray/40">
                {result.rows.length} row(s){result.truncated ? ' (first 500 shown)' : ''}
                {result.changes !== undefined ? ` · ${result.changes} row(s) changed` : ''}
              </p>
              {result.rows.length > 0 && (
                <div className="overflow-auto max-h-[60vh]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F6F7F4] text-army-dark/70 sticky top-0">
                      <tr>
                        {result.columns.map((c) => (
                          <th key={c} className="px-3 py-2 font-semibold whitespace-nowrap">{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-army-gray/30">
                      {result.rows.map((row, i) => (
                        <tr key={i} className="hover:bg-[#FAFBF9]">
                          {result.columns.map((c) => (
                            <td key={c} className="px-3 py-1.5 font-mono whitespace-nowrap max-w-[320px] truncate" title={String(row[c] ?? '')}>
                              {row[c] === null ? <span className="text-army-dark/35">NULL</span> : String(row[c])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          run(sql, true);
        }}
        loading={running}
        title="Change the database?"
        message={`This statement will change data in the live database and cannot be undone: ${sql.trim().slice(0, 300)}`}
        confirmLabel="Yes, run it"
      />
    </DashboardLayout>
  );
}
