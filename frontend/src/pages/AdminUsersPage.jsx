import React, { useEffect, useState, useCallback } from 'react';
import {
  UserPlus,
  Search,
  Edit3,
  KeyRound,
  UserCheck,
  UserX,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import api, { extractErrorMessage } from '../services/api';
import { formatRole, formatDateTime } from '../utils/formatters';

const EMPTY_CREATE_FORM = {
  full_name: '',
  personnel_id: '',
  username: '',
  password: '',
  confirm_password: '',
  role: 'personnel',
  designation: '',
  rank_category: '',
  unit: '',
  contact_number: '',
  permanent_address: '',
  is_active: '1',
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ search: '', role: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ type: '', message: '' });

  // Create / Edit Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState(null);
  const [resetForm, setResetForm] = useState({ new_password: '', confirm_password: '' });

  // Activate / Deactivate Confirm Dialog
  const [statusTarget, setStatusTarget] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users', { params: filters });
      setUsers(res.data.users || []);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setModalError('');
    if (createForm.password !== createForm.confirm_password) {
      setModalError('Password and Confirm Password do not match.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/admin/users', {
        ...createForm,
        is_active: Number(createForm.is_active),
      });
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      setToast({ type: 'success', message: `User "${createForm.username}" registered in database.` });
      loadUsers();
    } catch (err) {
      setModalError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (u) => {
    setModalError('');
    setEditTarget(u);
    setEditForm({
      full_name: u.full_name || '',
      personnel_id: u.personnel_id || '',
      username: u.username || '',
      role: u.role || 'personnel',
      designation: u.designation || '',
      rank_category: u.rank_category || 'OR',
      unit: u.unit || '',
      contact_number: u.contact_number || '',
      permanent_address: u.permanent_address || '',
      is_active: String(u.is_active),
    });
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    setModalError('');
    setSaving(true);
    try {
      await api.put(`/admin/users/${editTarget.id}`, {
        ...editForm,
        is_active: Number(editForm.is_active),
      });
      setEditTarget(null);
      setToast({ type: 'success', message: `Updated account "${editForm.username}".` });
      loadUsers();
    } catch (err) {
      setModalError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    setSaving(true);
    try {
      const nextActive = statusTarget.is_active === 1 ? 0 : 1;
      await api.patch(`/admin/users/${statusTarget.id}/status`, { is_active: nextActive });
      setToast({
        type: 'success',
        message: `Account "${statusTarget.username}" has been ${nextActive === 1 ? 'activated' : 'deactivated'}.`,
      });
      setStatusTarget(null);
      loadUsers();
    } catch (err) {
      setToast({ type: 'error', message: extractErrorMessage(err) });
      setStatusTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setModalError('');
    if (resetForm.new_password !== resetForm.confirm_password) {
      setModalError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/admin/users/${resetTarget.id}/reset-password`, resetForm);
      setResetTarget(null);
      setResetForm({ new_password: '', confirm_password: '' });
      setToast({ type: 'success', message: res.data.message });
    } catch (err) {
      setModalError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Soldiers & Officers Management"
      subtitle="Add soldiers and approving officers"
      actions={
        <button
          type="button"
          onClick={() => {
            setModalError('');
            setCreateForm(EMPTY_CREATE_FORM);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          Add Soldier / Officer
        </button>
      }
    >
      <div className="space-y-5">
        {toast.message && (
          <div
            className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3 border ${
              toast.type === 'success'
                ? 'bg-army-mossDark/10 border-army-mossDark text-army-dark'
                : 'bg-army-dark/5 border-army-dark/30 text-army-dark'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-army-mossDark" />
              ) : (
                <AlertCircle className="w-4 h-4 text-army-dark" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast({ type: '', message: '' })}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search & Filters */}
        <div className="bg-white rounded-2xl border border-army-gray/60 p-4 shadow-sm flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="w-4 h-4 text-army-dark/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search by Full Name, Personnel ID, Username, Designation, or Unit..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-army-gray text-sm focus:outline-none focus:ring-2 focus:ring-army-mossDark"
            />
          </div>
          <select
            value={filters.role}
            onChange={(e) => setFilters({ ...filters, role: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-army-gray bg-white text-sm"
          >
            <option value="">All Roles</option>
            <option value="personnel">Personnel / Soldier</option>
            <option value="approving_officer">Approving Officer</option>
            <option value="administrator">Administrator</option>
          </select>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-army-gray bg-white text-sm"
          >
            <option value="">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-2xl border border-army-gray/60 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-army-dark/65">Loading users...</div>
          ) : users.length === 0 ? (
            <div className="p-8 text-center text-sm text-army-dark/65">No user accounts match the current filters.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F6F7F4] text-xs uppercase tracking-wider text-army-dark/70 border-b border-army-gray/50">
                  <tr>
                    <th className="px-4 py-3.5">Personnel ID & Name</th>
                    <th className="px-4 py-3.5">Username</th>
                    <th className="px-4 py-3.5">Role</th>
                    <th className="px-4 py-3.5">Designation / Unit</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Last Login</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-army-gray/35">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-army-dark">{u.full_name}</p>
                        <p className="font-mono text-xs text-army-mossDark">{u.personnel_id}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-army-dark">{u.username}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs font-semibold text-army-dark">{formatRole(u.role)}</td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-army-dark">
                          {u.designation}
                          {u.rank_category && <span className="ml-1.5 text-army-mossDark font-bold">· {u.rank_category}</span>}
                        </p>
                        <p className="text-army-dark/65">{u.unit}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            u.is_active === 1
                              ? 'bg-army-mossDark text-white'
                              : 'bg-army-gray/30 text-army-dark/75 border border-army-gray'
                          }`}
                        >
                          {u.is_active === 1 ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-army-dark/70">{formatDateTime(u.last_login_at)}</td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            title="Edit User"
                            className="p-1.5 rounded-lg border border-army-gray/70 hover:bg-army-moss/20 text-army-dark"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalError('');
                              setResetForm({ new_password: '', confirm_password: '' });
                              setResetTarget(u);
                            }}
                            title="Reset Password"
                            className="p-1.5 rounded-lg border border-army-gray/70 hover:bg-army-moss/20 text-army-dark"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusTarget(u)}
                            title={u.is_active === 1 ? 'Deactivate Account' : 'Activate Account'}
                            className="p-1.5 rounded-lg border border-army-gray/70 hover:bg-army-moss/20 text-army-dark"
                          >
                            {u.is_active === 1 ? (
                              <UserX className="w-3.5 h-3.5" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New User Account"
        subtitle="Password is hashed securely using bcrypt before storage"
        icon={UserPlus}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {modalError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={createForm.full_name}
                onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })}
                placeholder="e.g., Nk. Rohan Deshpande"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Personnel ID / Employee ID *</label>
              <input
                type="text"
                required
                value={createForm.personnel_id}
                onChange={(e) => setCreateForm({ ...createForm, personnel_id: e.target.value })}
                placeholder="e.g., SOL-DEV-310"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Username *</label>
              <input
                type="text"
                required
                value={createForm.username}
                onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                placeholder="3-32 chars (letters, digits, . _ -)"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Role *</label>
              <select
                value={createForm.role}
                onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="personnel">Personnel / Soldier</option>
                <option value="approving_officer">Approving Officer (Auto-added to Workflow)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Initial Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Confirm Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={createForm.confirm_password}
                onChange={(e) => setCreateForm({ ...createForm, confirm_password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Designation *</label>
              <input
                type="text"
                required
                value={createForm.designation}
                onChange={(e) => setCreateForm({ ...createForm, designation: e.target.value })}
                placeholder="e.g., Platoon Commander / Signalman"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Rank Category *</label>
              <select
                required
                value={createForm.rank_category || ''}
                onChange={(e) => setCreateForm({ ...createForm, rank_category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="" disabled>Select OFFR / JCO / OR</option>
                <option value="OFFR">OFFR (Officer)</option>
                <option value="JCO">JCO (Junior Commissioned Officer)</option>
                <option value="OR">OR (Other Ranks)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Unit / Department *</label>
              <input
                type="text"
                required
                value={createForm.unit}
                onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                placeholder="e.g., 101 Signals Prototype Unit"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Contact Number (Optional)</label>
              <input
                type="text"
                value={createForm.contact_number}
                onChange={(e) => setCreateForm({ ...createForm, contact_number: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Permanent Address (Optional)</label>
              <input
                type="text"
                value={createForm.permanent_address}
                onChange={(e) => setCreateForm({ ...createForm, permanent_address: e.target.value })}
                placeholder="e.g., Vill. Rampur, Distt. Almora, Uttarakhand"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Account Status</label>
              <select
                value={createForm.is_active}
                onChange={(e) => setCreateForm({ ...createForm, is_active: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-army-gray text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Registering...' : 'Register User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit User: ${editTarget?.username || ''}`}
        icon={Edit3}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleEditUser} className="space-y-4">
          {modalError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {modalError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={editForm.full_name || ''}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Personnel ID *</label>
              <input
                type="text"
                required
                value={editForm.personnel_id || ''}
                onChange={(e) => setEditForm({ ...editForm, personnel_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Username *</label>
              <input
                type="text"
                required
                value={editForm.username || ''}
                onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Role *</label>
              <select
                value={editForm.role || 'personnel'}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                disabled={editTarget?.role === 'administrator'}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm disabled:opacity-70"
              >
                <option value="personnel">Personnel / Soldier</option>
                <option value="approving_officer">Approving Officer</option>
                {editTarget?.role === 'administrator' && (
                  <option value="administrator">Administrator</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Designation *</label>
              <input
                type="text"
                required
                value={editForm.designation || ''}
                onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Rank Category *</label>
              <select
                required
                value={editForm.rank_category || ''}
                onChange={(e) => setEditForm({ ...editForm, rank_category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="" disabled>Select OFFR / JCO / OR</option>
                <option value="OFFR">OFFR (Officer)</option>
                <option value="JCO">JCO (Junior Commissioned Officer)</option>
                <option value="OR">OR (Other Ranks)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Unit *</label>
              <input
                type="text"
                required
                value={editForm.unit || ''}
                onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Contact Number</label>
              <input
                type="text"
                value={editForm.contact_number || ''}
                onChange={(e) => setEditForm({ ...editForm, contact_number: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Permanent Address</label>
              <input
                type="text"
                value={editForm.permanent_address || ''}
                onChange={(e) => setEditForm({ ...editForm, permanent_address: e.target.value })}
                placeholder="e.g., Vill. Rampur, Distt. Almora, Uttarakhand"
                className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-army-dark/80 mb-1">Status</label>
              <select
                value={editForm.is_active || '1'}
                onChange={(e) => setEditForm({ ...editForm, is_active: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-army-gray bg-white text-sm"
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl border border-army-gray text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset Password: ${resetTarget?.username || ''}`}
        icon={KeyRound}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          {modalError && (
            <div className="rounded-xl bg-army-dark/5 border border-army-dark/30 px-3 py-2 text-xs text-army-dark">
              {modalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-army-dark/80 mb-1">New Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={resetForm.new_password}
              onChange={(e) => setResetForm({ ...resetForm, new_password: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-army-dark/80 mb-1">Confirm New Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={resetForm.confirm_password}
              onChange={(e) => setResetForm({ ...resetForm, confirm_password: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-army-gray text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-army-gray/40">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="px-4 py-2 rounded-xl border border-army-gray text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleToggleStatus}
        loading={saving}
        title={statusTarget?.is_active === 1 ? 'Deactivate Account' : 'Reactivate Account'}
        message={
          statusTarget?.is_active === 1
            ? `Are you sure you want to deactivate "${statusTarget?.full_name}" (${statusTarget?.username})? They will immediately lose access to the portal.`
            : `Reactivate account "${statusTarget?.full_name}" (${statusTarget?.username})?`
        }
        confirmLabel={statusTarget?.is_active === 1 ? 'Deactivate Account' : 'Activate Account'}
      />
    </DashboardLayout>
  );
}
