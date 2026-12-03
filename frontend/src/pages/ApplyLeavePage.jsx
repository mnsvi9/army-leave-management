import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Send, Save, AlertCircle, CalendarDays } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import api, { extractErrorMessage } from '../services/api';

function computeInclusiveDays(start, end) {
  if (!start || !end) return 0;
  const s = Date.parse(`${start}T00:00:00Z`);
  const e = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.round((e - s) / 86400000) + 1;
}

function splitContactDuringLeave(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return { phone: '', address: '' };
  const sepIdx = s.indexOf(' | ') !== -1 ? s.indexOf(' | ') : s.indexOf(' / ');
  if (sepIdx !== -1) {
    return {
      phone: s.slice(0, sepIdx).trim(),
      address: s.slice(sepIdx + 3).trim(),
    };
  }
  return { phone: '', address: s };
}

export default function ApplyLeavePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');

  const [categories, setCategories] = useState([]);
  const [balances, setBalances] = useState([]);
  const [form, setForm] = useState({
    category_id: '',
    start_date: '',
    end_date: '',
    reason: '',
    contact_phone: '',
    leave_address: '',
    nrs: '',
  });
  const [editingApp, setEditingApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const [catRes, balRes] = await Promise.all([
          api.get('/applications/categories'),
          api.get('/applications/balances'),
        ]);
        const cats = catRes.data.categories || [];
        setCategories(cats);
        setBalances(balRes.data.balances || []);

        if (editId) {
          const appRes = await api.get(`/applications/${editId}`);
          const app = appRes.data.application;
          const parsed = splitContactDuringLeave(app.contact_during_leave);
          setEditingApp(app);
          setForm({
            category_id: String(app.category_id),
            start_date: app.start_date,
            end_date: app.end_date,
            reason: app.reason,
            contact_phone: parsed.phone,
            leave_address: parsed.address,
            nrs: app.nrs || '',
          });
        } else if (cats.length > 0) {
          setForm((prev) => ({ ...prev, category_id: String(cats[0].id) }));
        }
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [editId]);

  const totalDays = computeInclusiveDays(form.start_date, form.end_date);
  const selectedBalance = balances.find((b) => String(b.category_id) === String(form.category_id));
  const selectedCategory = categories.find((c) => String(c.id) === String(form.category_id));

  const handleSubmit = async (saveAsDraft) => {
    setError('');
    if (
      !form.category_id ||
      !form.start_date ||
      !form.end_date ||
      !form.reason.trim() ||
      !form.contact_phone.trim() ||
      !form.leave_address.trim() ||
      !form.nrs.trim()
    ) {
      setError('Please complete all required fields.');
      return;
    }
    if (!/^\d{10}$/.test(form.contact_phone.trim())) {
      setError('Phone number during leave must be exactly 10 digits.');
      return;
    }
    if (totalDays <= 0) {
      setError('End date must be on or after start date.');
      return;
    }

    const combinedContact = `${form.contact_phone.trim()} | ${form.leave_address.trim()}`;

    setSubmitting(true);
    try {
      let targetAppId = null;
      if (editingApp) {
        const res = await api.put(`/applications/${editingApp.id}`, {
          category_id: Number(form.category_id),
          start_date: form.start_date,
          end_date: form.end_date,
          reason: form.reason,
          contact_phone: form.contact_phone.trim(),
          leave_address: form.leave_address.trim(),
          nrs: form.nrs.trim(),
          contact_during_leave: combinedContact,
          resubmit: !saveAsDraft,
        });
        targetAppId = res.data.application.id;
      } else {
        const res = await api.post('/applications', {
          category_id: Number(form.category_id),
          start_date: form.start_date,
          end_date: form.end_date,
          reason: form.reason,
          contact_phone: form.contact_phone.trim(),
          leave_address: form.leave_address.trim(),
          nrs: form.nrs.trim(),
          contact_during_leave: combinedContact,
          save_as_draft: saveAsDraft,
        });
        targetAppId = res.data.application.id;
      }
      navigate(`/personnel/applications/${targetAppId}`);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title={editingApp ? `Update & Resubmit (${editingApp.application_id})` : 'Apply for Leave'}
      subtitle="Submit a new leave application or save as draft before verification"
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/70">
          Loading leave categories and balances...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-army-gray/60 p-6 shadow-sm">
            {error && (
              <div className="mb-5 rounded-xl bg-army-dark/5 border border-army-dark/30 px-4 py-3 flex items-start gap-2.5 text-sm text-army-dark">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit(false);
              }}
              className="space-y-5"
            >
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                  Leave Category *
                </label>
                <select
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray bg-white text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.code})
                    </option>
                  ))}
                </select>
                {selectedCategory?.description && (
                  <p className="text-xs text-army-dark/65 mt-1.5">{selectedCategory.description}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                    End Date *
                  </label>
                  <input
                    type="date"
                    value={form.end_date}
                    min={form.start_date || undefined}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#F6F7F4] border border-army-gray/50 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-army-dark">
                  <CalendarDays className="w-4 h-4 text-army-mossDark" />
                  <span>Calculated Leave Duration:</span>
                </div>
                <span className="text-sm font-bold text-army-mossDark">
                  {totalDays > 0 ? `${totalDays} day(s)` : 'Select valid dates'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                  Reason for Leave *
                </label>
                <textarea
                  rows={4}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Provide clear details and any reference numbers requested by unit policy..."
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                    Phone Number During Leave *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={form.contact_phone}
                    onChange={(e) => setForm({ ...form, contact_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    placeholder="e.g., 9876543210"
                    pattern="\d{10}"
                    maxLength={10}
                    title="Enter exactly 10 digits"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                    Address During Leave *
                  </label>
                  <input
                    type="text"
                    value={form.leave_address}
                    onChange={(e) => setForm({ ...form, leave_address: e.target.value })}
                    placeholder="House No, Village/Street, Post, District, State, PIN"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                  />
                </div>
                <div>
                  <label htmlFor="nrs" className="block text-xs font-semibold uppercase tracking-wider text-army-dark/80 mb-1.5">
                    NRS (Nearest Railway Station) *
                  </label>
                  <input
                    id="nrs"
                    type="text"
                    value={form.nrs}
                    onChange={(e) => setForm({ ...form, nrs: e.target.value })}
                    placeholder="e.g., Kotdwar"
                    maxLength={150}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-army-gray/40">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-army-gray text-army-dark hover:bg-army-gray/20 text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  Save as Draft
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {submitting
                    ? 'Submitting...'
                    : editingApp
                    ? 'Update & Resubmit Application'
                    : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Panel: Selected Balance & Rules */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-army-dark mb-3">Selected Category Summary</h3>
              {selectedBalance ? (
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-army-dark/65">Entitled ({selectedBalance.year}):</span>
                    <span className="font-semibold">{selectedBalance.entitled_days} days</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-army-dark/65">Used:</span>
                    <span className="font-semibold">{selectedBalance.used_days} days</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-army-gray/40">
                    <span className="font-semibold text-army-dark">Available Balance:</span>
                    <span className="font-bold text-army-mossDark">{selectedBalance.remaining_days} days</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-army-dark/65">
                  Balance record will follow unit administrator configuration.
                </p>
              )}

              {selectedCategory && selectedCategory.max_consecutive_days > 0 && (
                <p className="mt-3 text-xs text-army-dark/70 bg-[#F6F7F4] rounded-lg p-2.5 border border-army-gray/40">
                  Max consecutive days per request: <strong>{selectedCategory.max_consecutive_days} days</strong>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
