import React, { useEffect, useState, useCallback } from 'react';
import { GitBranch, Plus, Edit3, Trash2, ArrowUp, ArrowDown, CheckCircle2 } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Modal from '../components/Modal';
import api, { extractErrorMessage } from '../services/api';

export default function AdminWorkflowsPage() {
  const [workflows, setWorkflows] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWf, setEditingWf] = useState(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    category_id: '',
    applies_to: 'soldiers',
    completion_rule: 'sequential_required',
    terminate_on_rejection: true,
    is_default: false,
    is_active: true,
    stages: [],
  });
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [wfRes, offRes, catRes] = await Promise.all([
        api.get('/admin/workflows'),
        api.get('/admin/officers'),
        api.get('/admin/categories'),
      ]);
      setWorkflows(wfRes.data.workflows || []);
      setOfficers(offRes.data.officers || []);
      setCategories(catRes.data.categories || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingWf(null);
    setError('');
    const firstOff = officers[0];
    setForm({
      name: '',
      description: '',
      category_id: '',
      applies_to: 'soldiers',
      completion_rule: 'sequential_required',
      terminate_on_rejection: true,
      is_default: false,
      is_active: true,
      stages: firstOff
        ? [{ officer_user_id: String(firstOff.id), stage_label: `Stage 1: ${firstOff.designation}`, is_required: true }]
        : [],
    });
    setModalOpen(true);
  };

  const openEdit = (wf) => {
    setEditingWf(wf);
    setError('');
    setForm({
      name: wf.name,
      description: wf.description || '',
      category_id: wf.category_id ? String(wf.category_id) : '',
      applies_to: wf.applies_to || 'soldiers',
      completion_rule: wf.completion_rule || 'sequential_required',
      terminate_on_rejection: wf.terminate_on_rejection === 1,
      is_default: wf.is_default === 1,
      is_active: wf.is_active === 1,
      stages: (wf.stages || []).map((s) => ({
        officer_user_id: String(s.officer_user_id),
        stage_label: s.stage_label,
        is_required: s.is_required === 1,
      })),
    });
    setModalOpen(true);
  };

  const moveStage = (index, direction) => {
    const next = [...form.stages];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    setForm({ ...form, stages: next });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (form.stages.length === 0) {
      setError('Add at least one approving officer stage.');
      return;
    }

    try {
      const payload = {
        ...form,
        category_id: form.category_id ? Number(form.category_id) : null,
        stages: form.stages.map((s) => ({
          officer_user_id: Number(s.officer_user_id),
          stage_label: s.stage_label,
          is_required: s.is_required,
          is_optional: !s.is_required,
        })),
      };

      if (editingWf) {
        await api.put(`/admin/workflows/${editingWf.id}`, payload);
        setToast(`Updated workflow "${form.name}".`);
      } else {
        await api.post('/admin/workflows', payload);
        setToast(`Created workflow "${form.name}".`);
      }
      setModalOpen(false);
      loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <DashboardLayout
      title="Approval Workflow Configuration"
      subtitle="Configure sequential approving officer chains, required/optional stages, and decision rules"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          New Approval Workflow
        </button>
      }
    >
      <div className="space-y-5">
        {toast && (
          <div className="rounded-xl px-4 py-3 text-sm flex items-center justify-between border bg-army-mossDark/10 border-army-mossDark text-army-dark">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-army-mossDark" />
              {toast}
            </span>
            <button type="button" onClick={() => setToast('')} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
            Loading workflows...
          </div>
        ) : (
          <div className="space-y-4">
            {workflows.map((wf) => (
              <div key={wf.id} className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-army-gray/40">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <GitBranch className="w-4 h-4 text-army-mossDark" />
                      <h3 className="text-base font-bold text-army-dark">{wf.name}</h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-2xs font-semibold ${
                          wf.applies_to === 'officers' ? 'bg-army-dark text-white' : 'bg-army-reseda/25 text-army-dark'
                        }`}
                      >
                        {wf.applies_to === 'officers' ? "Officers' leave" : 'Soldiers (JCOs & ORs)'}
                      </span>
                      {wf.is_default === 1 && (
                        <span className="px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-army-mossDark text-white">
                          Default
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-2xs font-semibold ${
                          wf.is_active ? 'bg-army-moss/25 text-army-dark' : 'bg-army-gray/30 text-army-dark/70'
                        }`}
                      >
                        {wf.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-army-dark/70 mt-1">{wf.description}</p>
                    <p className="text-xs text-army-dark/75 mt-1">
                      Category Scope: <strong>{wf.category_name || 'All Categories'}</strong> · Rule:{' '}
                      <strong>{wf.completion_rule === 'all_stages' ? 'All Stages Required' : 'Required Stages Sequential'}</strong> · Terminate on Rejection:{' '}
                      <strong>{wf.terminate_on_rejection ? 'Yes' : 'No'}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(wf)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-army-gray hover:bg-army-moss/20 text-xs font-semibold text-army-dark"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Workflow
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  {wf.stages.map((st, idx) => (
                    <React.Fragment key={st.id}>
                      <div className="rounded-xl border border-army-gray/60 bg-[#F6F7F4] px-3.5 py-2.5 text-xs">
                        <p className="font-bold text-army-mossDark">Stage {st.stage_order}</p>
                        <p className="font-semibold text-army-dark mt-0.5">{st.officer_name}</p>
                        <p className="text-army-dark/65">{st.officer_designation}</p>
                        <p className="text-2xs mt-1 font-medium text-army-dark/80">
                          {st.is_required ? 'Required' : 'Optional'}
                        </p>
                      </div>
                      {idx < wf.stages.length - 1 && <span className="text-army-mossDark font-bold">→</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingWf ? `Edit Workflow: ${editingWf.name}` : 'Create Approval Workflow'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Workflow Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Applies To</label>
              <select
                value={form.applies_to}
                onChange={(e) => setForm({ ...form, applies_to: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="soldiers">Soldiers (JCOs &amp; ORs)</option>
                <option value="officers">Officers' own leave</option>
              </select>
              {form.applies_to === 'officers' && (
                <p className="text-2xs text-army-dark/70 mt-1">
                  List officers junior to senior. An officer&apos;s leave goes only to the officers in later stages.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Leave Category Scope</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="">All Categories (General)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Completion Rule</label>
              <select
                value={form.completion_rule}
                onChange={(e) => setForm({ ...form, completion_rule: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="sequential_required">Required Stages Sequential</option>
                <option value="all_stages">All Assigned Stages Must Approve</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.terminate_on_rejection}
                onChange={(e) => setForm({ ...form, terminate_on_rejection: e.target.checked })}
              />
              Terminate process on officer rejection
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              />
              Set as default workflow for this group
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active
            </label>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-army-gray/40">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-army-dark/70">
                Sequential Officer Stages
              </p>
              <button
                type="button"
                onClick={() => {
                  const first = officers[0];
                  if (!first) return;
                  setForm({
                    ...form,
                    stages: [
                      ...form.stages,
                      {
                        officer_user_id: String(first.id),
                        stage_label: `Stage ${form.stages.length + 1}: ${first.designation}`,
                        is_required: true,
                      },
                    ],
                  });
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-army-mossDark hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Stage
              </button>
            </div>

            {form.stages.map((st, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 bg-[#F6F7F4] p-2.5 rounded-xl border border-army-gray/40">
                <span className="text-xs font-bold w-14">Stage {idx + 1}</span>
                <select
                  value={st.officer_user_id}
                  onChange={(e) => {
                    const next = [...form.stages];
                    const off = officers.find((o) => String(o.id) === e.target.value);
                    next[idx].officer_user_id = e.target.value;
                    if (off) next[idx].stage_label = `Stage ${idx + 1}: ${off.designation}`;
                    setForm({ ...form, stages: next });
                  }}
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-army-gray bg-white text-xs"
                >
                  {officers.map((off) => (
                    <option key={off.id} value={off.id}>
                      {off.full_name} ({off.designation})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={st.stage_label}
                  onChange={(e) => {
                    const next = [...form.stages];
                    next[idx].stage_label = e.target.value;
                    setForm({ ...form, stages: next });
                  }}
                  placeholder="Stage label"
                  className="w-40 px-2.5 py-1.5 rounded-lg border border-army-gray text-xs"
                />
                <label className="inline-flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={st.is_required}
                    onChange={(e) => {
                      const next = [...form.stages];
                      next[idx].is_required = e.target.checked;
                      setForm({ ...form, stages: next });
                    }}
                  />
                  Required
                </label>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => moveStage(idx, -1)} className="p-1 text-army-dark/70 hover:text-army-dark">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => moveStage(idx, 1)} className="p-1 text-army-dark/70 hover:text-army-dark">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {form.stages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, stages: form.stages.filter((_, i) => i !== idx) })}
                      className="p-1 text-army-dark/70 hover:text-army-dark"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-army-gray/40">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-army-gray text-sm">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-army-mossDark text-white text-sm font-semibold">
              Save Workflow
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
