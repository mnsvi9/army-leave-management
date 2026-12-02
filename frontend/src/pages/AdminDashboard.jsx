import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserCheck, UserX, FileText, GitBranch, ShieldAlert, ArrowRight } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import DashboardGrid from '../components/DashboardGrid';
import StatCard from '../components/StatCard';
import api from '../services/api';
import { formatDateTime } from '../utils/formatters';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const users = data?.users || {};
  const leaves = data?.leaves || {};
  const recentAuditLogs = data?.recentAuditLogs || [];

  return (
    <DashboardLayout
      title="Administrator Dashboard"
      subtitle="System user management, leave policy configuration, approval workflows, and audit oversight"
      actions={
        <Link
          to="/admin/users"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-army-mossDark hover:bg-army-dark text-white text-sm font-semibold transition-colors"
        >
          <Users className="w-4 h-4" />
          Manage & Register Users
        </Link>
      }
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-army-gray/50 p-8 text-center text-sm text-army-dark/65">
          Loading administrator metrics...
        </div>
      ) : (
        <div className="space-y-6">
          <DashboardGrid
            layoutKey="admin"
            items={[
              { id: 'total-users', title: 'Total Users', size: 'sm', node: (
                <StatCard title="Total Users" value={users.total_users} icon={Users} accent="dark" />
              ) },
              { id: 'active', title: 'Active Accounts', size: 'sm', node: (
                <StatCard title="Active Accounts" value={users.active_users} icon={UserCheck} accent="moss" />
              ) },
              { id: 'inactive', title: 'Inactive Accounts', size: 'sm', node: (
                <StatCard title="Inactive Accounts" value={users.inactive_users} icon={UserX} />
              ) },
              { id: 'applications', title: 'Total Applications', size: 'sm', node: (
                <StatCard title="Total Applications" value={leaves.total_applications} icon={FileText} />
              ) },
              { id: 'roles', title: 'Account Role Distribution', size: 'md', node: (
                <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm space-y-4">
                  <h3 className="text-base font-bold text-army-dark">Account Role Distribution</h3>
                  <div className="space-y-2.5 text-sm">
                    <div className="flex justify-between py-1.5 border-b border-army-gray/30">
                      <span className="text-army-dark/75">Personnel / Soldiers</span>
                      <span className="font-bold">{users.personnel_count || 0}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-army-gray/30">
                      <span className="text-army-dark/75">Approving Officers</span>
                      <span className="font-bold">{users.officer_count || 0}</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-army-dark/75">Administrator</span>
                      <span className="font-bold">{users.admin_count || 0}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-army-gray/40 space-y-2">
                    <Link
                      to="/admin/workflows"
                      className="flex items-center justify-between p-3 rounded-xl bg-[#F6F7F4] hover:bg-army-moss/20 text-xs font-semibold text-army-dark transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <GitBranch className="w-4 h-4 text-army-mossDark" />
                        Active Workflows ({data?.activeWorkflowsCount || 0})
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to="/admin/leave-config"
                      className="flex items-center justify-between p-3 rounded-xl bg-[#F6F7F4] hover:bg-army-moss/20 text-xs font-semibold text-army-dark transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-army-mossDark" />
                        Active Leave Categories ({data?.activeCategoriesCount || 0})
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ) },
              { id: 'status', title: 'Application Status Overview', size: 'md', node: (
                <div className="bg-white rounded-2xl border border-army-gray/60 p-5 shadow-sm">
                  <h3 className="text-base font-bold text-army-dark mb-4">Application Status Overview</h3>
                  <div className="space-y-2.5 text-sm">
                    {[
                      { label: 'Submitted (New)', val: leaves.submitted_count },
                      { label: 'Under Verification', val: leaves.verification_count },
                      { label: 'Forwarded for Approval', val: leaves.forwarded_count },
                      { label: 'Approved', val: leaves.approved_count },
                      { label: 'Rejected', val: leaves.rejected_count },
                      { label: 'Cancelled', val: leaves.cancelled_count },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center justify-between py-1.5 border-b border-army-gray/30 last:border-b-0">
                        <span className="text-army-dark/75">{item.label}</span>
                        <span className="font-bold text-army-dark">{item.val || 0}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) },
            ]}
          />
        </div>
      )}
    </DashboardLayout>
  );
}
