import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'default' }) {
  const accentClasses =
    accent === 'dark'
      ? 'bg-army-dark text-white border-army-dark'
      : accent === 'moss'
      ? 'bg-army-mossDark text-white border-army-mossDark'
      : 'bg-white text-army-dark border-army-gray/60';

  const subTextClass = accent === 'default' ? 'text-army-dark/65' : 'text-white/75';
  const iconBoxClass =
    accent === 'default'
      ? 'bg-army-moss/20 text-army-mossDark'
      : 'bg-white/15 text-white';

  return (
    <div className={`rounded-xl border p-5 shadow-sm ${accentClasses}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-2xs font-semibold uppercase tracking-wider ${subTextClass}`}>{title}</p>
          <p className="text-2xl font-bold mt-2 tabular-nums">{value ?? 0}</p>
          {subtitle && <p className={`text-xs mt-1 ${subTextClass}`}>{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBoxClass}`}>
            <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
