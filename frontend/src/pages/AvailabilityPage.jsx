import React, { useState, useEffect } from 'react';

export default function AvailabilityPage() {
    const [availabilities, setAvailabilities] = useState([])
    const [startTime, setStartTime] = useState('');
    const [endTime, setEndTime] = useState('');
    const [participantId, setParticipantId] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    //Fetch participant's current availabilities
    const fetchAvailabilities = async () => {
        try {
            const response = await fetch(`http://127.0.0.1:8000/api/availabilities/`, {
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
};

useEffect(() => {
    fetchAvailabilities();
}, []);

const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    try {
        const response = await fetch(`http://127.0.0.1:8000/api/availabilities/`, {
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
    <div className="max-w-4xl mx-auto mt-10 bg-white p-6 rounded-lg shadow border">
        <h2 className="text-2xl font-bold mb-6 text-gray-800">Manage My Availability</h2>

        {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded text-sm">{message}</div>}
        {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}

        {/* Add Slot Form */}
        <form onSubmit={handleSubmit} className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-4 rounded border">
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Participant ID</label>
                <input
                    type="number"
                    value={participantId}
                    onChange={(e) => setParticipantId(e.target.value)}
                    className="w-full p-2 border rounded"
                    placeholder="Enter ID"
                    required
                />
            </div>
                        <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
                <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full p-2 border rounded"
                    required
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Time</label>
                <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full p-2 border rounded"
                    required
                />
            </div>
            <div className="md:col-span-3">
                <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded text-sm transition w-full md:w-auto"
                >
                    Add Availability Slot
                </button>
            </div>
        </form>

        {/* Existing Slots Table */}
        <h3 className="text-lg font-semibold mb-3 text-gray-800">Your Current Time Slots</h3>
        {availabilities.length === 0 ? (
            <p className="text-gray-500">No availability slots registered yet.</p>
        ) : (
            <table className="w-full border-collapse">
                <thead>
                    <tr className="bg-gray-100 border-b text-left text-sm font-medium text-gray-700">
                        <th className="p-3">Start Time</th>
                        <th className="p-3">End Time</th>
                        <th className="p-3 text-right">Actions</th>
                    </tr>
                    </thead>
                    <tbody>
                        {availabilities.map((slot) => (
                            <tr key={slot.availability_id} className="border-b hover:bg-gray-50">
                                <td className="p-3 text-gray-800">{new Date(slot.start_time).toLocaleString()}</td>
                                <td className="p-3 text-gray-800">{new Date(slot.end_time).toLocaleString()}</td>
                                <td className="p-3 text-right">
                                    <button
                                        onClick={() => handleDelete(slot.availability_id)}
                                        className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded text-sm transition"
                                    >
                                        Delete
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}