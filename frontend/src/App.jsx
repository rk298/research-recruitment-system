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
import Accessibility from './pages/Accessibility';
import Applicants from './pages/Applicants';
import Dashboard from './pages/Dashboard';
import MatchingResults from './pages/MatchingResults';
import Settings from './pages/Settings';
import Studies from './pages/Studies';
import StudyDetails from './pages/StudyDetails';

// Placeholder compinents for other views until we build them out 
function HomeDashboard() {
  return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Research recruitment portal – access studies, availability, and approvals.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Home</h2>
        <div className="box">
          <h3>Welcome</h3>
          <p className="small-note">
            Use the navigation bar to manage your availability, view studies, or oversee
            administrative approvals.
          </p>
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal.
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <Sessiontimeout timeoutMinutes={15} />
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/portal-home" element={<HomeDashboard />} />
          <Route path="/studies" element={<Studies />} />
          <Route path="/studies/new" element={<CreateStudy />} />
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
