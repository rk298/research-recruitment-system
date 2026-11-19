import React, { useState, useEffect } from 'react';

export default function ResearcherDashboard() {
    const [studies, setStudies] = useState([]);
    const [applications, setApplications] = useState([]);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const token = localStorage.getItem('token');

    useEffect(() => {
        fetchStudies();
        fetchApplications();
    }, []);

    const fetchStudies = async () => {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/studies/', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (response.ok) {
                const data = await response.json();
                setStudies(data);
            } 
        } catch (err) {
            console.error('Error fetching studies.', err);
        }
    };

    const fetchApplications = async () => {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/applications/', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (response.ok) {
                const data = await response.json();
                setApplications(data);
            } 
        } catch (err) {
            console.error('Error fetching application.', err);
        }
    };

    const handleApply = async (studyId) => {
        setMessage('');
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/studies/', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ study: studyId})
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Successfully aplied to the study.');
                fetchApplication();
            } else {
                 setError(data.detail || 'Failed to apply for study.');
            }
        } catch (err) {
            setError('Connection error during application.')
        }
    };
   
    return (
        <div className="max-w-4xl mx-auto mt-10 bg-white p-6 rounded-lg shadow border">
            <h2 className="text-2xl font-bold mb-6 text-gray-800">Participant Dashboard</h2>

            {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded text-sm">{message}</div>}
            {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}

            {/* Available Studies Section */}
            <div className="mb-8">
                <h3 className="text-lg font-semibold mb-4 text-gray-700">Available Studies</h3>
                {studies.length === 0 ? (
                    <p className="text-gray-500 text-sm">No active studies available right now.</p>
                ) : (
                    <div className="grid md:grid-cols-2 gap-4">
                        {studies.map((study) => (
                            <div key={study.id} className="border p-4 rounded-lg shadow-sm bg-gray-50 flex flex-col justify-between">
                                <div>
                                    <h4 className="font-bold text-lg tex-gray-800">{study.title}</h4>
                                    <p className="textsm text-gray-600 mt-1">{study.description}</p>
                                    <div className="mt-3 text-xs text-gay-500 flex justify-between">
                                        <span>Duration: {study.duration_minutes} mins</span>
                                        <span className="font-semibold text-green-600">Rewards: £{study.reward_amount}</span>
                                    </div>
                                </div>
                                <button
                                    onClick={() => handleApple(study.id)}
                                    className="mt-4 bg-blue-600 hover:bg-blue-700 text-white py-1.5 px-4 rounded text-sm transition font-medium"
                                >
                                    Apply Now
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* My Appication Section */}
            <div>
                <h3 className="text-xl font-semibold text-gray-700 mb-4">My Application & Allocation</h3>
                {applications.length === 0 ? (
                    <p className="text-gray-500 text-sm">You haven't applied to any studies yet.</p>
                ) : (
                    <div className="space-y-3">
                        {applications.map((app) => (
                            <div key={app.id} className="border p-3 rounded flex justify-between items-center bg-white shadow-sm">
                                <div>
                                    <h4 className="font-medium text-gray-800">{app.study_title || `Study #${app.study}`}</h4>
                                    <span className="text-xs text-gray-500">Status: </span>
                                    <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                                        app.status === 'approved' ? 'bg-green-100 text-green-700' :
                                        app.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                                    }`}>
                                        {app.status || 'Pending'}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

