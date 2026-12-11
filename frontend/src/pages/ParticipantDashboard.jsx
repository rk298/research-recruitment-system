import React, { useState, useEffect, useCallback } from 'react';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function ParticipantDashboard() {
  const [studies, setStudies] = useState([]);
  const [applications, setApplications] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const token = localStorage.getItem('token');

  const fetchStudies = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/studies/`, {
        headers: token ? { Authorization: `Token ${token}` } : {},
      });
      if (response.ok) {
        const data = await response.json();
        setStudies(Array.isArray(data) ? data : data?.results || []);
      }
    } catch (err) {
      console.error('Error fetching studies.', err);
    }
  }, [token]);

  const fetchApplications = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/applications/`, {
        headers: token ? { Authorization: `Token ${token}` } : {},
      });
      if (response.ok) {
        const data = await response.json();
        setApplications(Array.isArray(data) ? data : data?.results || []);
      }
    } catch (err) {
      console.error('Error fetching application.', err);
    }
  }, [token]);

  useEffect(() => {
    fetchStudies();
    fetchApplications();
  }, [fetchStudies, fetchApplications]);

  const handleApply = (studyId) => {
    setMessage('');
    setError(
      `Application submission for study ${studyId} is unavailable until the ` +
        'participant profile and consent integration is supplied.'
    );
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PARTICIPANT WORKSPACE</p>
          <h1>Participant Dashboard</h1>
          <p className="muted">Browse open studies and track your applications.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div
        className="card-grid"
        aria-label="Participant summary"
        style={{ marginBottom: '1.25rem' }}
      >
        <article className="study-card">
          <div className="section-top">
            <span className="tag">Studies</span>
          </div>
          <h2>{studies.length}</h2>
          <p className="muted">Available studies</p>
        </article>

        <article className="study-card">
          <div className="section-top">
            <span className="tag">Applications</span>
          </div>
          <h2>{applications.length}</h2>
          <p className="muted">My applications</p>
        </article>
      </div>

      {/* Available Studies Section */}
      <div className="panel" style={{ marginBottom: '1.25rem' }}>
        <p className="eyebrow">OPEN OPPORTUNITIES</p>
        <h2>Available studies</h2>
        <p className="muted">
          Review study duration and reward details before submitting an application.
        </p>

        {studies.length === 0 ? (
          <p className="muted">No active studies available right now.</p>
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
                {studies.map((study) => {
                  const id = study.study_id ?? study.id;
                  return (
                    <tr key={id}>
                      <td>
                        <strong>{study.title}</strong>
                      </td>
                      <td>{study.description || 'No description provided.'}</td>
                      <td>
                        {study.duration_minutes != null
                          ? `${study.duration_minutes} mins`
                          : '—'}
                      </td>
                      <td>
                        {study.reward_amount != null
                          ? `£${study.reward_amount}`
                          : '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn primary"
                          onClick={() => handleApply(id)}
                        >
                          Apply Now
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* My Applications Section */}
      <div className="panel">
        <p className="eyebrow">TRACKING</p>
        <h2>My applications &amp; allocations</h2>
        <p className="muted">Current status of studies you have applied for.</p>

        {applications.length === 0 ? (
          <p className="muted">You have not applied to any studies yet.</p>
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
                {applications.map((app, index) => (
                  <tr key={app.application_id ?? app.id ?? index}>
                    <td>{app.study_title || `Study #${app.study}`}</td>
                    <td>
                      <span className="tag">{app.status || 'Pending'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}