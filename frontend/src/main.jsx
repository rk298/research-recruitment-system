import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import Layout from './Layout.jsx';
import Login from './pages/Login.jsx';
import BrowseStudies from './pages/BrowseStudies.jsx';
import CreateStudy from './pages/CreateStudy.jsx';
import Consent from './pages/Consent.jsx';
import MyApplications from './pages/MyApplications.jsx';

// Django renders a small shell template with <div id="root" data-page="...">.
// The data attributes tell React which page to show and pass server values.
const PAGES = {
  'browse-studies': BrowseStudies,
  'create-study': CreateStudy,
  'consent': Consent,
  'my-applications': MyApplications,
};

const root = document.getElementById('root');
const { page, username, csrf, logoutUrl, loginError, loginUsername } = root.dataset;

let app;
if (page === 'login') {
  document.body.classList.add('login-body');
  app = <Login csrf={csrf} hasError={loginError === "1"} username={loginUsername || ""} />;
} else {
  const Page = PAGES[page];
  app = (
    <Layout username={username} csrf={csrf} logoutUrl={logoutUrl}>
      {(show) => <Page show={show} />}
    </Layout>
  );
}

createRoot(root).render(app);
