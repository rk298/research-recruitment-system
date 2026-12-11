import React from 'react';
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import RegisterPage from './pages/RegisterPage';
import AvailabilityPage from './pages/AvailabilityPage';
import ResearcherDashboard from './pages/ResearcherDashboard';
import AdminApprovals from './pages/AdminApprovals';
import ResetPassword from './pages/ResetPassword';
import ForgotPassword from './pages/ForgotPassword';
import Sessiontimeout from './components/SessionTimeout';
import ParticipantDashboard from './pages/ParticipantDashboard';
import BrowseStudies from './pages/BrowseStudies';
import CreateStudy from './pages/CreateStudy';
import Consent from './pages/Consent';
import MyApplications from './pages/MyApplications';
import Accessibility from './pages/Accessibility';
import Applicants from './pages/Applicants';
import Dashboard from './pages/Dashboard';
import MatchingResults from './pages/MatchingResults';
import Settings from './pages/Settings';
import Studies from './pages/Studies';
import StudyDetails from './pages/StudyDetails';

// Placeholder compinents for other views until we build them out 
function HomeDashboard() {
  const token = localStorage.getItem('token');
  const role = (localStorage.getItem('role') || '').toLowerCase();

  if (!token) {
    return <Login />;
  }
  if (role === 'researcher') {
    return <Navigate to="/researcher-dashboard" replace />;
  }
  if (role === 'participant') {
    return <Navigate to="/participant-dashboard" replace />;
  }
  return <Dashboard />;
}

export default function App() {
  return (
    <Router>
      <Sessiontimeout timeoutMinutes={15} />
      <Layout>
        <Routes>
          <Route path="/" element={<HomeDashboard />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/studies" element={<Studies />} />
          <Route path="/studies/:id" element={<StudyDetails />} />
          <Route path="/studies/:id/results" element={<MatchingResults />} />
          <Route path="/applicants" element={<Applicants />} />
          <Route path="/accessibility" element={<Accessibility />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/login" element={<Login />} />
          <Route path="/availability" element={<AvailabilityPage />} />
          <Route path="/admin-approvals" element={<AdminApprovals />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/researcher-dashboard" element={<ResearcherDashboard />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/participant-dashboard" element={<ParticipantDashboard />} />
          <Route path="/studies" element={<BrowseStudies />} />
          <Route path="/studies/new" element={<CreateStudy />} />
          <Route path="/consent" element={<Consent />} />
          <Route path="/my-applications" element={<MyApplications />} />
        </Routes>
      </Layout>
    </Router>
  );
}
