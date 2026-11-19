import React from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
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

// Placeholder compinents for other views until we build them out 
function HomeDashboard() {
  return (
    <div className="max-w-4xl mx-auto mt-10 bg-white p-8 rounded-lg shadow border text-center">
      <h1 className="text-3xl font-bold text-gray-800 mb-4">Research Recruitment Portal</h1>
      <p className="text-gray-600">
        Welcome! Use the navigation bar above to manage your availability, view studies, or oversee admnistrative approvals.
      </p>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <Sessiontimeout timeoutMinutes={15} />
      <Layout>
        <Routes>
          <Route path="/" element={<HomeDashboard />} />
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