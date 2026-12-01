import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Navigate, Route, Routes} from 'react-router-dom';
import Layout from './components/Layout';
import {DataProvider} from './data/store';
import Accessibility from './pages/Accessibility';
import Applicants from './pages/Applicants';
import CreateStudy from './pages/CreateStudy';
import Dashboard from './pages/Dashboard';
import MatchingResults from './pages/MatchingResults';
import Settings from './pages/Settings';
import Studies from './pages/Studies';
import StudyDetails from './pages/StudyDetails';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <DataProvider>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="studies" element={<Studies />} />
            <Route path="studies/new" element={<CreateStudy />} />
            <Route path="studies/:id" element={<StudyDetails />} />
            <Route path="studies/:id/results" element={<MatchingResults />} />
            <Route path="applicants" element={<Applicants />} />
            <Route path="accessibility" element={<Accessibility />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </DataProvider>
    </BrowserRouter>
  </React.StrictMode>
);
