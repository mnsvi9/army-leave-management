import React from 'react';

// S/O and home address parts, exactly as printed on the leave certificate.
export const HOME_FIELDS = [
  ['father_name', 'S/O (Father\'s Name)', 'e.g., Ram Prakash Tiwari'],
  ['addr_village', 'Village', 'e.g., Rampur'],
  ['addr_po', 'Post Office (PO)', 'e.g., Kotdwar'],
  ['addr_tehsil', 'Tehsil (Teh)', 'e.g., Kotdwar'],
  ['addr_district', 'District (Dist)', 'e.g., Pauri Garhwal'],
  ['addr_state', 'State', 'e.g., Uttarakhand'],
  ['addr_pin', 'PIN Code', '6 digits'],
];

export const EMPTY_HOME_DETAILS = Object.fromEntries(HOME_FIELDS.map(([key]) => [key, '']));

export const pickHomeDetails = (src) =>
  Object.fromEntries(HOME_FIELDS.map(([key]) => [key, src?.[key] || '']));

export default function HomeDetailsFields({ value, onChange }) {
  const set = (key, v) => onChange({ ...value, [key]: v });
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {HOME_FIELDS.map(([key, label, placeholder]) => (
        <div key={key} className={key === 'father_name' ? 'sm:col-span-2' : ''}>
          <label htmlFor={`home-${key}`} className="block text-xs font-semibold text-army-dark/80 mb-1">
            {label}
          </label>
          <input
            id={`home-${key}`}
            type="text"
            value={value[key] || ''}
            onChange={(e) => set(key, key === 'addr_pin' ? e.target.value.replace(/\D/g, '').slice(0, 6) : e.target.value)}
            placeholder={placeholder}
            maxLength={key === 'addr_pin' ? 6 : 150}
            inputMode={key === 'addr_pin' ? 'numeric' : undefined}
            pattern={key === 'addr_pin' ? '\\d{6}' : undefined}
            title={key === 'addr_pin' ? 'Enter exactly 6 digits' : undefined}
            className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
          />
        </div>
      ))}
    </div>
  );
}
