import React, { useState, useEffect } from 'react';

export default function AdminApprovals() {
    const [users, setUsers] = useState([]);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    const fetchUnapprovedUsers = async () => {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/admin/unapproved-users/', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (response.ok) {
                const data = await response.json();
                setUsers(data);
            }
        } catch (err) {
            console.error("Error fetching unapproved users:", err);
        }
    };

    useEffect(() => {
        fetchUnapprovedUsers();
    }, []);

    const handleApprove = async (userId) => {
        setMessage('');
        setError('');

        try {
            const resonse = await fetch(`http://127.0.0.1:8000/api/approve-user/${userId}/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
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
        <div className="max-w-4xl mx-auto mt-10 p-6 bg-white rounded-lg shadow border">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Admin Approvals</h2>

            {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded text-sm">{message}</div>}
            {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}

            {users.length === 0 ? (
                <p className="text-gray-500 text-sm">No pending researcher approvals found.</p>
            ) : (
                <div className="space-y-4">
                    {users.map((u) => (
                        <div key={u.id} className="border p-4 rounded-lg shadow-sm flex justify-between items-center bg-gray-50">
                            <div>
                                <h4 className="font-bld text-gray-800">{u.username}</h4>
                                <p className="text-sm text-gray-600">{u.email}</p>
                                <span className="text-xs text-blue-600 font-semibold uppercase mt-1 inline-block">
                                    Role: {u.role}
                                </span>
                            </div>
                            <button
                                onClick={() => handleApprove(u.id)}
                                className="bg-green-600 hover:bg-green-700 text-white py-1.5 px-4 rounded text-sm transition font-medium"
                            >
                                Approve Researcher
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

        