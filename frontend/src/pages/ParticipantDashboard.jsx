import React, { useState, useEffect, useCallback } from 'react';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function ResearcherDashboard() {
    const [studies, setStudies] = useState([]);
    const [applications, setApplications] = useState([]);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    const fetchStudies = useCallback(async () => {
        try {
            const response = await fetch(`${API_BASE}/studies/`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (response.ok) {
                const data = await response.json();
                setStudies(Array.isArray(data) ? data : []);
            } 
        } catch (err) {
            console.error('Error fetching studies.', err);
        }
    }, [token]);

    const fetchApplications = useCallBack(async () => {
        try {
            const response = await fetch(`${API_BASE}/applications/`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (response.ok) {
                const data = await response.json();
                setApplications(Array.isArray(data) ? data : []);
            } 
        } catch (err) {
            console.error('Error fetching application.', err);
        }
    }, [token]);

    useEffect(() => {
        fetchStudies();
        fetchApplications();
    }, [fetchStudies, fetchApplications]);

    const handleApply = async (studyId) => {
        setMessage('');
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/applications/', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ study: studyId})
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Successfully applied to the study.');
                fetchApplication();
            } else {
                 setError(data.detail || 'Failed to apply for study.');
            }
        } catch (err) {
            setError('Connection error during application.')
        }
    };
   
    return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Participant workspace – browse studies and track your applications.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Participant dashboard</h2>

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
            Available studies
            <strong>{studies.length}</strong>
          </div>
          <div className="stat">
            My applications
            <strong>{applications.length}</strong>
          </div>
        </div>

        {/* Available Studies Section */}
        <div className="box">
          <h3>Available studies</h3>
          <p className="small-note">
            Review study duration and reward details before submitting an application.
          </p>

          {studies.length === 0 ? (
            <p className="empty">No active studies available right now.</p>
          ) : (
            <div className="table-wrap">
              <table className="proto-table">
                <thead>
                  <tr>
                    <th>Study</th>
                    <th>Description</th>
                    <th>Duration</th>
                    <th>Reward</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {studies.map((study) => (
                    <tr key={study.id}>
                      <td>
                        <strong>{study.title}</strong>
                      </td>
                      <td>{study.description}</td>
                      <td>{study.duration_minutes} mins</td>
                      <td>£{study.reward_amount}</td>
                      <td>
                        <button
                          className="btn primary"
                          onClick={() => handleApply(study.id)}
                        >
                          Apply Now
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* My Applications Section */}
        <div className="box">
          <h3>My application &amp; allocation</h3>
          <p className="small-note">
            Current status of studies you have applied for.
          </p>

          {applications.length === 0 ? (
            <p className="empty">You have not applied to any studies yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="proto-table">
                <thead>
                  <tr>
                    <th>Study</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => {
                    const statusVal = (app.status || 'Pending').toLowerCase();
                    const statusClass =
                      statusVal === 'approved' || statusVal === 'confirmed'
                        ? 'status good'
                        : statusVal === 'rejected' || statusVal === 'withdrawn'
                        ? 'status bad'
                        : 'status';

                    return (
                      <tr key={app.id}>
                        <td>{app.study_title || `Study #${app.study}`}</td>
                        <td>
                          <span className={statusClass}>{app.status || 'Pending'}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal – participant view.
      </footer>
    </div>
  );
}