import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import { getHomeRouteForRole } from './utils/formatters';

import LoginPage from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import PersonnelDashboard from './pages/PersonnelDashboard';
import ApplyLeavePage from './pages/ApplyLeavePage';
import MyApplicationsPage from './pages/MyApplicationsPage';
import ApplicationDetailsPage from './pages/ApplicationDetailsPage';
import StaffDashboard from './pages/StaffDashboard';
import StaffApplicationsPage from './pages/StaffApplicationsPage';
import StaffPersonnelHistoryPage from './pages/StaffPersonnelHistoryPage';
import OfficerDashboard from './pages/OfficerDashboard';
import OfficerReviewPage from './pages/OfficerReviewPage';
import OfficerHistoryPage from './pages/OfficerHistoryPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminLeaveConfigPage from './pages/AdminLeaveConfigPage';
import AdminWorkflowsPage from './pages/AdminWorkflowsPage';
import AdminAuditLogsPage from './pages/AdminAuditLogsPage';
import ReportsPage from './pages/ReportsPage';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F4] text-army-dark text-sm">
        Loading portal...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getHomeRouteForRole(user.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Shared Authenticated Routes */}
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/personnel/applications/:id"
            element={
              <ProtectedRoute>
                <ApplicationDetailsPage />
              </ProtectedRoute>
            }
          />

          {/* Personnel / Soldier Routes */}
          <Route
            path="/personnel"
            element={
              <ProtectedRoute allowedRoles={['personnel']}>
                <PersonnelDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/personnel/apply"
            element={
              <ProtectedRoute allowedRoles={['personnel']}>
                <ApplyLeavePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/personnel/applications"
            element={
              <ProtectedRoute allowedRoles={['personnel']}>
                <MyApplicationsPage />
              </ProtectedRoute>
            }
          />

          {/* Unit Administrative Staff Routes */}
          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRoles={['admin_staff', 'administrator']}>
                <StaffDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff/applications"
            element={
              <ProtectedRoute allowedRoles={['admin_staff', 'administrator']}>
                <StaffApplicationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff/personnel-history"
            element={
              <ProtectedRoute allowedRoles={['admin_staff', 'administrator']}>
                <StaffPersonnelHistoryPage />
              </ProtectedRoute>
            }
          />

          {/* Approving Officer Routes */}
          <Route
            path="/officer"
            element={
              <ProtectedRoute allowedRoles={['approving_officer']}>
                <OfficerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/officer/reviews"
            element={
              <ProtectedRoute allowedRoles={['approving_officer']}>
                <OfficerReviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/officer/history"
            element={
              <ProtectedRoute allowedRoles={['approving_officer']}>
                <OfficerHistoryPage />
              </ProtectedRoute>
            }
          />

          {/* Administrator Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['administrator']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['administrator']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/leave-config"
            element={
              <ProtectedRoute allowedRoles={['administrator']}>
                <AdminLeaveConfigPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/workflows"
            element={
              <ProtectedRoute allowedRoles={['administrator']}>
                <AdminWorkflowsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/audit-logs"
            element={
              <ProtectedRoute allowedRoles={['administrator']}>
                <AdminAuditLogsPage />
              </ProtectedRoute>
            }
          />

          {/* Reports (Admin, Staff, Scoped Officer) */}
          <Route
            path="/reports"
            element={
              <ProtectedRoute allowedRoles={['administrator', 'admin_staff', 'approving_officer']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
