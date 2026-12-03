import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, Users, Plane, ClipboardList } from 'lucide-react';
import api from '../services/api';

const RANK_ROWS = [
  ['OFFR', 'OFFRs'],
  ['JCO', 'JCOs'],
  ['OR', 'ORs'],
];

function StatBox({ icon: Icon, title, total, children }) {
  return (
    <section className="bg-white rounded-2xl border border-army-gray/60 shadow-sm p-5 flex flex-col">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-army-dark">
        <Icon className="w-4 h-4 text-army-mossDark" aria-hidden="true" />
        <span>{title}</span>
        {total != null && <span className="ml-auto text-2xl font-bold text-army-mossDark">{total}</span>}
      </h2>
      <div className="mt-4 flex-1">{children}</div>
    </section>
  );
}

function RankCounts({ counts }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {RANK_ROWS.map(([key, label]) => (
        <div key={key} className="rounded-xl bg-[#F6F7F4] border border-army-gray/40 px-3 py-2.5 text-center">
          <dt className="text-2xs font-semibold uppercase tracking-wider text-army-dark/65">{label}</dt>
          <dd className="text-xl font-bold text-army-dark mt-0.5">{counts?.[key] ?? '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

function UnitSummary() {
  const [stats, setStats] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .get('/public/login-stats')
      .then((res) => setStats(res.data))
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return <p className="text-sm text-army-dark/65">Unit summary is unavailable right now.</p>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <StatBox icon={Users} title="Total Unit Strength" total={stats?.strength.total}>
        <RankCounts counts={stats?.strength} />
      </StatBox>

      <StatBox icon={Plane} title="On Leave" total={stats?.on_leave.total}>
        <RankCounts counts={stats?.on_leave} />
      </StatBox>

      <div className="md:col-span-2">
        <StatBox icon={ClipboardList} title="Leave Requests Pending by Officer">
          {!stats ? null : stats.pending_by_officer.length === 0 ? (
            <p className="text-sm text-army-dark/65">No approving officers configured.</p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3">
              {stats.pending_by_officer.map((o) => (
                <li key={o.label} className="text-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-army-dark border-b-2 border-army-mossDark/70 pb-1 mb-2">
                    {o.label}
                  </p>
                  <p
                    className={`rounded-xl border-2 py-3 text-2xl font-bold ${
                      o.pending > 0
                        ? 'border-army-mossDark bg-army-mossDark text-white'
                        : 'border-army-gray/60 bg-[#F6F7F4] text-army-dark/60'
                    }`}
                    aria-label={`${o.label}: ${o.pending} pending`}
                  >
                    {o.pending}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </StatBox>
      </div>
    </div>
  );
}

// Public start page: unit summary for everyone, with a Login box that opens the sign-in page.
export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F6F7F4] flex flex-col">
      <header className="bg-army-dark text-white border-b border-army-mossDark">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex items-center gap-4">
          <div className="w-12 h-[4.9rem] rounded-lg bg-white p-1 ring-1 ring-army-moss/40 shrink-0">
            <img src="/logo.png" alt="Simulator Development Division logo" width="246" height="400" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Simulator Development Division</h1>
            <p className="text-xs sm:text-sm text-army-gray mt-0.5">Unit Leave Management System</p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[1fr_22rem] gap-6 items-start">
        <div className="order-2 lg:order-1">
          <UnitSummary />
        </div>

        <Link
          to="/login"
          className="order-1 lg:order-2 w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-army-mossDark hover:bg-army-dark text-white font-bold text-base shadow-xl transition-colors"
        >
          <LogIn className="w-5 h-5" aria-hidden="true" />
          Login
        </Link>
      </main>
    </div>
  );
}
