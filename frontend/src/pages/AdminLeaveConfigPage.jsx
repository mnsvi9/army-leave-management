import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Edit3, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Modal from '../components/Modal';
import api, { extractErrorMessage } from '../services/api';

const EMPTY_CAT = {
  code: '',
  name: '',
  description: '',
  default_annual_limit: 30,
  max_consecutive_days: 30,
  requires_document_note: false,
  is_active: true,
};

export default function AdminLeaveConfigPage() {
  const [categories, setCategories] = useState([]);
  const [balances, setBalances] = useState([]);
  const [personnel, setPersonnel] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [selectedPersonnelId, setSelectedPersonnelId] = useState('');
  const [toast, setToast] = useState({ type: '', message: '' });

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState(EMPTY_CAT);
  const [catError, setCatError] = useState('');

  // Balance edit modal
  const [balModalTarget, setBalModalTarget] = useState(null);
  const [balForm, setBalForm] = useState({ personnel_id: '', category_id: '', entitled_days: 0, used_days: 0 });

  const loadData = useCallback(async () => {
    const [catRes, balRes, persRes] = await Promise.all([
      api.get('/admin/categories'),
      api.get('/admin/balances', {
        params: { year, personnel_id: selectedPersonnelId || undefined },
      }),
      api.get('/admin/personnel'),
    ]);
    setCategories(catRes.data.categories || []);
    setBalances(balRes.data.balances || []);
    setPersonnel(persRes.data.personnel || []);
  }, [year, selectedPersonnelId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setCatError('');
    try {
      if (editingCat) {
        await api.put(`/admin/categories/${editingCat.id}`, catForm);
        setToast({ type: 'success', message: `Updated category "${catForm.name}".` });
      } else {
        await api.post('/admin/categories', catForm);
        setToast({ type: 'success', message: `Created leave category "${catForm.name}".` });
      }
      setCatModalOpen(false);
      loadData();
    } catch (err) {
      setCatError(extractErrorMessage(err));
    }
  };

  const handleBulkAllocate = async () => {
    try {
      const res = await api.post('/admin/balances/bulk-allocate', { year });
      setToast({ type: 'success', message: res.data.message });
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: extractErrorMessage(err) });
    }
  };

  const handleSaveBalance = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/balances', {
        ...balForm,
        year,
      });
      setBalModalTarget(null);
      setToast({ type: 'success', message: 'Leave balance updated.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', message: extractErrorMessage(err) });
    }
  };

  return (
    <DashboardLayout
      title="Leave Categories & Configurable Balances"
      subtitle="Configure authorised leave types, limits, and personnel entitlements without hardcoded rules"
    >
      <div className="space-y-6">
        {toast.message && (
          <div className="rounded-xl px-4 py-3 text-sm flex items-center justify-between border bg-army-mossDark/10 border-army-mossDark text-army-dark">
            <span className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-army-mossDark" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
              {toast.message}
            </span>
            <button type="button" onClick={() => setToast({ type: '', message: '' })} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Categories Section */}
        <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-army-gray/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-army-dark">Configured Leave Categories</h3>
              <p className="text-xs text-army-dark/65">Add or adjust default limits and consecutive day caps</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatForm(EMPTY_CAT);
                setCatError('');
                setCatModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Leave Category
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/40">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Category Name</th>
                  <th className="px-5 py-3">Default Annual Limit</th>
                  <th className="px-5 py-3">Max Consecutive</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-army-gray/35">
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="px-5 py-3 font-mono font-bold text-army-mossDark">{cat.code}</td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-army-dark">{cat.name}</p>
                      <p className="text-xs text-army-dark/65">{cat.description}</p>
                    </td>
                    <td className="px-5 py-3 font-semibold">{cat.default_annual_limit} days</td>
                    <td className="px-5 py-3">
                      {cat.max_consecutive_days > 0 ? `${cat.max_consecutive_days} days` : 'Unlimited'}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          cat.is_active ? 'bg-army-mossDark text-white' : 'bg-army-gray/30 text-army-dark/70'
                        }`}
                      >
                        {cat.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(cat);
                          setCatForm({
                            code: cat.code,
                            name: cat.name,
                            description: cat.description || '',
                            default_annual_limit: cat.default_annual_limit,
                            max_consecutive_days: cat.max_consecutive_days,
                            requires_document_note: cat.requires_document_note === 1,
                            is_active: cat.is_active === 1,
                          });
                          setCatError('');
                          setCatModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg border border-army-gray/70 hover:bg-army-moss/20 text-army-dark"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Personnel Leave Balances Section */}
        <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-army-gray/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-army-dark">Personnel Leave Balances</h3>
              <p className="text-xs text-army-dark/65">Adjust individual entitlements or initialize balances for a year</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedPersonnelId}
                onChange={(e) => setSelectedPersonnelId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-army-gray bg-white text-xs"
              >
                <option value="">All Personnel</option>
                {personnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.personnel_id})
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || new Date().getFullYear())}
                className="w-24 px-3 py-2 rounded-xl border border-army-gray text-xs"
              />
              <button
                type="button"
                onClick={handleBulkAllocate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-army-mossDark text-army-mossDark hover:bg-army-mossDark hover:text-white text-xs font-semibold transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Initialize Missing ({year})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[450px]">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/40 sticky top-0">
                <tr>
                  <th className="px-5 py-3">Personnel</th>
                  <th className="px-5 py-3">Leave Category</th>
                  <th className="px-5 py-3">Entitled</th>
                  <th className="px-5 py-3">Used</th>
                  <th className="px-5 py-3">Remaining</th>
                  <th className="px-5 py-3 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-army-gray/35">
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-army-dark">{b.full_name}</p>
                      <p className="font-mono text-xs text-army-dark/65">{b.personnel_code}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-mono text-xs font-bold text-army-mossDark mr-1.5">{b.category_code}</span>
                      <span>{b.category_name}</span>
                    </td>
                    <td className="px-5 py-3 font-semibold">{b.entitled_days}</td>
                    <td className="px-5 py-3">{b.used_days}</td>
                    <td className="px-5 py-3 font-bold text-army-mossDark">{b.remaining_days}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setBalModalTarget(b);
                          setBalForm({
                            personnel_id: b.personnel_id,
                            category_id: b.category_id,
                            entitled_days: b.entitled_days,
                            used_days: b.used_days,
                          });
                        }}
                        className="px-3 py-1 rounded-lg border border-army-gray text-xs font-semibold hover:bg-army-moss/20"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Category Modal */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? `Edit Category: ${editingCat.name}` : 'Create Leave Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          {catError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {catError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Code *</label>
              <input
                type="text"
                required
                value={catForm.code}
                onChange={(e) => setCatForm({ ...catForm, code: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Name *</label>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Annual Limit (days)</label>
              <input
                type="number"
                min="0"
                value={catForm.default_annual_limit}
                onChange={(e) => setCatForm({ ...catForm, default_annual_limit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Max Consecutive Days (0 = no cap)</label>
              <input
                type="number"
                min="0"
                value={catForm.max_consecutive_days}
                onChange={(e) => setCatForm({ ...catForm, max_consecutive_days: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={catForm.is_active}
              onChange={(e) => setCatForm({ ...catForm, is_active: e.target.checked })}
            />
            Category Active
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-army-gray/40">
            <button type="button" onClick={() => setCatModalOpen(false)} className="px-4 py-2 rounded-xl border border-army-gray text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-army-mossDark text-white text-sm font-semibold">
              Save Category
            </button>
          </div>
        </form>
      </Modal>

      {/* Balance Edit Modal */}
      <Modal
        isOpen={Boolean(balModalTarget)}
        onClose={() => setBalModalTarget(null)}
        title="Adjust Leave Balance"
        subtitle={balModalTarget ? `${balModalTarget.full_name} · ${balModalTarget.category_name} (${year})` : ''}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveBalance} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Entitled Days</label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={balForm.entitled_days}
              onChange={(e) => setBalForm({ ...balForm, entitled_days: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Used Days</label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={balForm.used_days}
              onChange={(e) => setBalForm({ ...balForm, used_days: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-army-gray/40">
            <button type="button" onClick={() => setBalModalTarget(null)} className="px-4 py-2 rounded-xl border border-army-gray text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-army-mossDark text-white text-sm font-semibold">
              Save Balance
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
