export const ROLE_LABELS = {
  personnel: 'Personnel / Soldier',
  admin_staff: 'Unit Administrative Staff',
  approving_officer: 'Approving Officer',
  administrator: 'Administrator',
};

export function formatRole(role) {
  return ROLE_LABELS[role] || role;
}

export function formatDate(isoStr) {
  if (!isoStr) return '—';
  const datePart = String(isoStr).slice(0, 10);
  const dt = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getInitials(name = '') {
  const cleaned = String(name)
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(Capt\.|Maj\.|Col\.|Lt\.|Gen\.|Hav\.|Nk\.|L\/Nk\.|Sep\.|Sub\.)/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getHomeRouteForRole(role) {
  switch (role) {
    case 'administrator':
      return '/admin';
    case 'admin_staff':
      return '/staff';
    case 'approving_officer':
      return '/officer';
    default:
      return '/personnel';
  }
}
