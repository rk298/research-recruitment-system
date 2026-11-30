import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

export default function Layout({ children }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const role = (localStorage.getItem('role') || '' ).toLowerCase();
    const username = localStorage.getItem('username');

    const handleLogout = () => {
        localStorage.clear();
        navigate('/login');
    };

    return (
    <div>
      <nav className="app-nav" aria-label="Primary navigation">
        <Link to="/">
          <button type="button" className={pathname === '/' ? 'active' : ''}>
            Dashboard
          </button>
        </Link>

        {role === 'participant' && (
          <>
            <Link to="/participant-dashboard">
              <button
                type="button"
                className={pathname === '/participant-dashboard' ? 'active' : ''}
              >
                Participant Dashboard
              </button>
            </Link>
            <Link to="/availability">
              <button
                type="button"
                className={pathname === '/availability' ? 'active' : ''}
              >
                My Availability
              </button>
            </Link>
          </>
        )}

        {role === 'researcher' && (
          <Link to="/researcher-dashboard">
            <button
              type="button"
              className={pathname === '/researcher-dashboard' ? 'active' : ''}
            >
              Researcher Dashboard
            </button>
          </Link>
        )}

        {role === 'admin' && (
          <Link to="/admin-approvals">
            <button
              type="button"
              className={pathname === '/admin-approvals' ? 'active' : ''}
            >
              Researcher Approvals
            </button>
          </Link>
        )}

        {username ? (
          <button type="button" className="btn" onClick={handleLogout}>
            Logout ({username})
          </button>
        ) : (
          <>
            <Link to="/login">
              <button type="button" className={pathname === '/login' ? 'active' : ''}>
                Login
              </button>
            </Link>
            <Link to="/register">
              <button type="button" className={pathname === '/register' ? 'active' : ''}>
                Register
              </button>
            </Link>
          </>
        )}
      </nav>

      {children}
    </div>
  );
}