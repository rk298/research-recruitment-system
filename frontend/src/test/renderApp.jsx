import React from 'react';
import {render} from '@testing-library/react';
import {MemoryRouter, Navigate, Route, Routes} from 'react-router-dom';
import Layout from '../components/Layout';
import {DataProvider} from '../data/store';
import Accessibility from '../pages/Accessibility';
import Applicants from '../pages/Applicants';
import CreateStudy from '../pages/CreateStudy';
import Dashboard from '../pages/Dashboard';
import MatchingResults from '../pages/MatchingResults';
import Settings from '../pages/Settings';
import Studies from '../pages/Studies';
import StudyDetails from '../pages/StudyDetails';

export const STUDIES_KEY = 'kv6014-studies-demo-v1';

export function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <DataProvider>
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
    </MemoryRouter>
  );
}
