import React from 'react';
import {Link, Outlet, useLocation, useNavigate} from 'react-router-dom';

export default function Layout({children}) {
  const navigate = useNavigate();
  const {pathname} = useLocation();
  const role = (localStorage.getItem('role') || '').toLowerCase();
  const username = localStorage.getItem('username');
  const isAuthPage = pathname === '/' || pathname === '/login';

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };
  
return (
    <div className="integrated-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <nav className="app-nav" aria-label="Main navigation">
        {username ? (
          <>
            <Link to="/">
              <button type="button" className={pathname === '/' ? 'active' : ''}>Dashboard</button>
            </Link>
            <Link to="/studies">
              <button type="button" className={pathname === '/studies' ? 'active' : ''}>Studies</button>
            </Link>
            <Link to="/accessibility">
              <button type="button" className={pathname === '/accessibility' ? 'active' : ''}>Accessibility</button>
            </Link>
            <Link to="/settings">
              <button type="button" className={pathname === '/settings' ? 'active' : ''}>Settings</button>
            </Link>

            {role === 'participant' && (
              <>
                <Link to="/participant-dashboard">
                  <button type="button" className={pathname === '/participant-dashboard' ? 'active' : ''}>Participant Dashboard</button>
                </Link>
                <Link to="/availability">
                  <button type="button" className={pathname === '/availability' ? 'active' : ''}>My Availability</button>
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
                <Link to="/applicants">
                  <button type="button" className={pathname === '/applicants' ? 'active' : ''}>Applicants</button>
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

            <button type="button" className="btn" onClick={handleLogout}>Logout ({username})</button>
          </>
        ) : (
          <>
            {!isAuthPage && (
              <Link to="/login">
                <button type="button" className={pathname === '/login' ? 'active' : ''}>Login</button>
              </Link>
            )}
            <Link to="/register">
              <button type="button" className={pathname === '/register' ? 'active' : ''}>Register</button>
            </Link>
            <Link to="/accessibility">
              <button type="button" className={pathname === '/accessibility' ? 'active' : ''}>Accessibility</button>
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