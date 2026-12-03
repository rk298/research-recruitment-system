import React, { useCallback, useEffect, useState } from 'react';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function AdminApprovals() {
    const [users, setUsers] = useState([]);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    const fetchUnapprovedUsers = useCallback(async () => {
        try {
            const response = await fetch(`${API_BASE}/admin/unapproved-users/`, {
                headers: {
                    'Authorization': `Token ${token}`
                },
            });
            if (response.ok) {
                const data = await response.json();
                setUsers(data);
            }
        } catch (err) {
          console.error("Error fetching unapproved users:", err);
        }
    }, [token]);

    useEffect(() => {
        fetchUnapprovedUsers();
    }, [fetchUnapprovedUsers]);

    const handleApprove = async (userId) => {
        setMessage('');
        setError('');

        try {
            const response = await fetch(`${API_BASE}/admin/approve-researcher/${userId}/`, {
                method: 'PATCH',
                headers: {
                    'Authorization': `Token ${token}`,
                    'Content-Type': 'application/json'
                },
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('User approved successfully!');
                fetchUnapprovedUsers();
            } else {
                setError(data.detail || 'Failed to approve user.');
            }
        } catch (err) {
            setError('Connection error during approval.');
        }
    };
return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Administrator workspace – review and approve pending accounts.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Admin approvals</h2>

        {message && (
          <div className="banner good" role="status">
            {message}
          </div>
        )}
        {error && (
          <div className="banner bad" role="alert">
            {error}
          </div>
        )}

        <div className="stats">
          <div className="stat">
            Pending approvals
            <strong>{users.length}</strong>
          </div>
        </div>

        <div className="box">
          <h3>Pending accounts</h3>
          <p className="small-note">
            Approve researcher accounts waiting for access to create studies and review applicants.
          </p>

          {users.length === 0 ? (
            <p className="empty">No pending researcher approvals found.</p>
          ) : (
            <div className="table-wrap">
              <table className="proto-table">
                <thead>
                  <tr>
                    <th>Username</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.username}</td>
                      <td>{u.email}</td>
                      <td>
                        <span className="status">{u.role}</span>
                      </td>
                      <td>
                        <button
                          className="btn primary"
                          onClick={() => handleApprove(u.id)}
                        >
                          Approve Researcher
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal – administrator approvals view.
      </footer>
    </div>
  );
}
