import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Edit3, CheckCircle2, AlertCircle } from 'lucide-react';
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
  const [toast, setToast] = useState({ type: '', message: '' });

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState(EMPTY_CAT);
  const [catError, setCatError] = useState('');

  const loadData = useCallback(async () => {
    const catRes = await api.get('/admin/categories');
    setCategories(catRes.data.categories || []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setCatError('');
    try {
      if (editingCat) {
        await api.put(`/admin/categories/${editingCat.id}`, catForm);
        setToast({
          type: 'success',
          message: `Updated "${catForm.name}" — total acceptable leaves set to ${catForm.default_annual_limit} days.`,
        });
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

  return (
    <DashboardLayout
      title="Leave Categories & Acceptable Leave Limits"
      subtitle="Edit total acceptable leaves per category (individual user balance overrides are disabled)"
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
              <p className="text-xs text-army-dark/65">
                Update the total number of acceptable leaves and consecutive day limits for each leave type
              </p>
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
                  <th className="px-5 py-3">Total Acceptable Leaves</th>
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
              <label className="block text-xs font-semibold mb-1">Total Acceptable Leaves (days)</label>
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
    </DashboardLayout>
  );
}
