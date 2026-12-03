import React, { useCallback, useEffect, useState } from 'react';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function AvailabilityPage() {
    const [availabilities, setAvailabilities] = useState([])
    const [startTime, setStartTime] = useState('');
    const [endTime, setEndTime] = useState('');
    const [participantId, setParticipantId] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    //Fetch participant's current availabilities
    const fetchAvailabilities = useCallback(async () => {
        try {
            const response = await fetch(`${API_BASE}/availabilities/`, {
                headers: {
                    'Authorization': `Token ${token}`,
                    'Content-Type': 'application/json',
                }
            });
            const data = await response.json();
            if (response.ok) {
                setAvailabilities(data);
            } else {
                setError('Failed to load availability slots.');
            }
        } catch (err) {
            setError('Connection error while fetching availability.')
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
        setError('End Time mst be after start time.');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/availabilities/`, {
            method: 'POST',
            headers: {
                'Authorization': `Token ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                participant: Number(participantId), //participant profile id
                start_time: new Date(startTime).toISOString(),
                end_time: new Date(endTime).toISOString(),
            }),

        });

        const data = await response.json();

        if (response.ok) {
            setMessage('Availability slot added successfully');
            setStartTime('');
            setEndTime('');
            fetchAvailabilities();
        } else {
            //Extract error details from serializer validation
            const errString = typeof data === 'object'
                ? Object.entries(data).map(([k, v]) => `${k}: ${v}`).join(' | ')
                : 'Failed to add availability.';
            setError(errString);
        }
    } catch (err) {
        setError('Connection error during submission.');
    }
};

const handleDelete = async (id) => {
    setMessage('');
    setError('');
    try {
        const response = await fetch(`http://127.0.0.1:8000/api/availabilities/${id}/`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Token ${token}`
            }
        });

        if (response.ok) {
            setMessage('Availability slot deleted.');
            fetchAvailabilities();
        } else {
            setError('Failed to delete slot.');
        }
    } catch (err) {
            setError('Connection error during deletion.')    
    }   
};

return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Participant availability – add and manage time slots for study sessions.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Manage my availability</h2>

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
            Registered slots
            <strong>{availabilities.length}</strong>
          </div>
        </div>

        <div className="box">
          <h3>Add availability slot</h3>
          <p className="small-note">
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

        <div className="box">
          <h3>Your current time slots</h3>
          <p className="small-note">
            Review or remove availability windows currently saved to your profile.
          </p>

          {availabilities.length === 0 ? (
            <p className="empty">No availability slots registered yet.</p>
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
                  {availabilities.map((slot) => {
                    const slotId = slot.availability_id ?? slot.id;
                    return (
                      <tr key={slotId}>
                        <td>{new Date(slot.start_time).toLocaleString()}</td>
                        <td>{new Date(slot.end_time).toLocaleString()}</td>
                        <td>
                          <button
                            className="btn"
                            onClick={() => handleDelete(slotId)}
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
      </main>

      <footer className="app-footer">
        Research recruitment portal – participant availability view.
      </footer>
    </div>
  );
}
