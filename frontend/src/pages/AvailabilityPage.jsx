import React, { useCallback, useEffect, useState } from 'react';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function AvailabilityPage() {
  const [availabilities, setAvailabilities] = useState([]);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [participantId, setParticipantId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const token = localStorage.getItem('token');

  // Fetch participant's current availabilities
  const fetchAvailabilities = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/availabilities/`, {
        headers: {
          ...(token ? { Authorization: `Token ${token}` } : {}),
          'Content-Type': 'application/json',
        },
      });
      const data = await response.json().catch(() => []);
      if (response.ok) {
        setAvailabilities(Array.isArray(data) ? data : data?.results || []);
      } else {
        setError('Failed to load availability slots.');
      }
    } catch {
      setError('Connection error while fetching availability.');
    }
  }, [token]);

  useEffect(() => {
    fetchAvailabilities();
  }, [fetchAvailabilities]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (new Date(endTime) <= new Date(startTime)) {
      setError('End time must be after start time.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/availabilities/`, {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Token ${token}` } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          participant: Number(participantId), // participant profile id
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        setMessage('Availability slot added successfully.');
        setStartTime('');
        setEndTime('');
        fetchAvailabilities();
      } else {
        // Extract error details from serializer validation
        const errString =
          typeof data === 'object' && data !== null
            ? Object.entries(data)
                .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
                .join(' | ')
            : 'Failed to add availability.';
        setError(errString);
      }
    } catch {
      setError('Connection error during submission.');
    }
  };

  const handleDelete = async (id) => {
    setMessage('');
    setError('');
    try {
      const response = await fetch(`${API_BASE}/availabilities/${id}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Token ${token}` } : {},
      });

      if (response.ok) {
        setMessage('Availability slot deleted.');
        fetchAvailabilities();
      } else {
        setError('Failed to delete slot.');
      }
    } catch {
      setError('Connection error during deletion.');
    }
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PARTICIPANT AVAILABILITY</p>
          <h1>Manage My Availability</h1>
          <p className="muted">Add and manage time slots for study sessions.</p>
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

      <div
        className="card-grid"
        aria-label="Availability summary"
        style={{ marginBottom: '1.25rem' }}
      >
        <article className="study-card">
          <div className="section-top">
            <span className="tag">Schedule</span>
          </div>
          <h2>{availabilities.length}</h2>
          <p className="muted">Registered slots</p>
        </article>
      </div>

      <div className="panel form-panel" style={{ marginBottom: '1.25rem' }}>
        <p className="eyebrow">NEW TIME WINDOW</p>
        <h2>Add availability slot</h2>
        <p className="muted">
          Enter your participant profile ID and a start and end time when you are free.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="participantId">Participant ID</label>
              <input
                id="participantId"
                type="number"
                value={participantId}
                onChange={(e) => setParticipantId(e.target.value)}
                placeholder="Enter ID"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="startTime">Start time</label>
              <input
                id="startTime"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="endTime">End time</label>
              <input
                id="endTime"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>

          <button className="btn primary" type="submit">
            Add Availability Slot
          </button>
        </form>
      </div>

      <div className="panel">
        <p className="eyebrow">SAVED WINDOWS</p>
        <h2>Your current time slots</h2>
        <p className="muted">
          Review or remove availability windows currently saved to your profile.
        </p>

        {availabilities.length === 0 ? (
          <p className="muted">No availability slots registered yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="proto-table">
              <thead>
                <tr>
                  <th>Start time</th>
                  <th>End time</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {availabilities.map((slot, index) => {
                  const slotId = slot.availability_id ?? slot.id ?? index;
                  return (
                    <tr key={slotId}>
                      <td>{new Date(slot.start_time).toLocaleString()}</td>
                      <td>{new Date(slot.end_time).toLocaleString()}</td>
                      <td>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={() => handleDelete(slot.availability_id ?? slot.id)}
                        >
                          Delete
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
    </>
  );
}