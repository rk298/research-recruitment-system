import React from 'react';
import {Link, Outlet, useLocation, useNavigate} from 'react-router-dom';

const workspaceLinks = [
  ['/', 'Dashboard'],
  ['/portal-home', 'Portal Home'],
  ['/studies', 'Studies'],
  ['/applicants', 'Applicants'],
  ['/accessibility', 'Accessibility'],
  ['/settings', 'Settings']
];

export default function Layout({children}) {
  const navigate = useNavigate();
  const {pathname} = useLocation();
  const role = (localStorage.getItem('role') || '').toLowerCase();
  const username = localStorage.getItem('username');

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };
  
return (
    <div className="integrated-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <nav className="app-nav" aria-label="Main navigation">
        {workspaceLinks.map(([path, label]) => (
          <Link key={path} to={path}>
            <button type="button" className={pathname === path ? 'active' : ''}>{label}</button>
          </Link>
        ))}

        {role === 'participant' && (
          <>
            <Link to="/participant-dashboard">
              <button type="button" className={pathname === '/participant-dashboard' ? 'active' : ''}>Participant Dashboard</button>
            </Link>
            <Link to="/availability">
              <button type="button" className={pathname === '/availability' ? 'active' : ''}>My Availability</button>
            </Link>
            <Link to="/studies">
              <button type="button" className={pathname === '/studies' ? 'active' : ''}>Browse Studies</button>
            </Link>
            <Link to="/consent">
              <button type="button" className={pathname === '/consent' ? 'active' : ''}>Consent</button>
            </Link>
            <Link to="/my-applications">
              <button type="button" className={pathname === '/my-applications' ? 'active' : ''}>My Applications</button>
            </Link>
          </>
        )}

        {role === 'researcher' && (
          <>
            <Link to="/researcher-dashboard">
              <button type="button" className={pathname === '/researcher-dashboard' ? 'active' : ''}>Researcher Dashboard</button>
            </Link>
            <Link to="/studies/new">
              <button type="button" className={pathname === '/studies/new' ? 'active' : ''}>Create Study</button>
            </Link>
          </>
        )}

        {role === 'admin' && (
          <Link to="/admin-approvals">
            <button type="button" className={pathname === '/admin-approvals' ? 'active' : ''}>Researcher Approvals</button>
          </Link>
        )}

        {username ? (
          <button type="button" className="btn" onClick={handleLogout}>Logout ({username})</button>
        ) : (
          <>
            <Link to="/login">
              <button type="button" className={pathname === '/login' ? 'active' : ''}>Login</button>
            </Link>
            <Link to="/register">
              <button type="button" className={pathname === '/register' ? 'active' : ''}>Register</button>
            </Link>
          </>
        )}
      </nav>
      <main id="main-content" className={children ? undefined : 'main'} tabIndex="-1">
        {children || <Outlet />}
      </main>
    </div>
  );
}