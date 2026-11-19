import React, { useState, useEffect } from 'react';

export default function ResearcherDashboard() {
    const [studies, setStudies] = useState([]);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [duration, setDuration] = useState('');
    const [reward, setReward] = useState('');
    const [message, setMessage] = useState('');
    const [eligibilityCriteria, setEligibilityCriteria] = useState('');
    const [totalParticipants, setTotalParticipants] = useState('');
    const [experienceTarget, setExperienceTarget] = useState('');

    const [error, setError] = useState('');

    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    const isApproved = localStorage.getItem('is_approved');

    //Fetch studies created by or available to researcher
    const fetchStudies = async () => {
        try {
            const response = await fetch('http://127.0.0.1:8000/api/studies/', {
                headers: {
                    'Authorization': `Token ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json',
                }
            });
            const data = await response.json();
            if (response.ok) {
                setStudies(data);
            } else {
                setError('Failed to load studies.');
            }
        } catch (err) {
            setError('Connection error while fetching studies.');
        }
    };

    useEffect(() => {
        fetchStudies();
    }, []);

    const handleCreateStudy = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');
        setEligibilityCriteria('');
        setTotalParticipants('');
        setExperienceTarget('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/studies/', {
                method: 'POST',
                headers: {
                    'Authorization': `Token ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    title,
                    description,
                    duration_minutes: duration,
                    reward_amount: reward,
                    eligibility_criteria: eligibilityCriteria,
                    total_participants: totalParticipants,
                    experience_target: experienceTarget
                })
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Study created successfully');
                setTitle('');
                setDescription('');
                setDuration('');
                setReward('');
                fetchStudies();
            } else {
                const errString = typeof data === 'object'
                    ? Object.entries(data).map(([k, v]) => `${k}: ${v}`).join(' | ')
                    : 'Failed to create study.';
                setError(errString)
            }
        } catch (err) {
            setError('Connection error during study creation.');
        }
    };

    if (role !== 'researcher' || isApproved !== 'true') {
        return (
            <div className="max-w-xl mx-auto mt-20 bg-amber-50 border border-amber-200 p-6 rounded-lg text-center">
                <h2 className="text-xl font-bold text-amber-800 mb-2">Access Restricted</h2>
                <p className="text-amber-700 text-sm">
                    This dashboard is restricted to approved researcher accounts. If you have recently registered, please wait for admin approval.
                </p>
            </div>
        );
    }
    
    return (
        <div className="max-w-5xl mx-auto mt-10 bg-white p-6 rounded-lg shadow border">
            <h2 className="text-2xl font-bold mb-6 text-gray-800">Research Dashboard</h2>

            {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded text-sm">{message}</div>}
            {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}

            {/* Create Study Form */}
            <form onSubmit={handleCreateStudy} className="mb-10 bg-gray-50 p-6 rounded-lg border">
                <h3 className="text-lg font-semibold mb-4 text-gray-800">Create New Study</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Study Title</label>
                        <input 
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full p-2 border rounded"
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Duration (minutes)</label>
                        <input 
                            type="number"
                            value={duration}
                            onChange={(e) => setDuration(e.target.value)}
                            className="w-full p-2 border rounded"
                            required
                        />
                    </div>    
                </div>
                <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                    <textarea 
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="w-full p-2 border rounded"
                        rows="3"
                        required
                    />
                </div>
                <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Reward Amount (£)</label>
                    <input
                        type="number"
                        step="0.01"
                        value={reward}
                        onChange={(e) => setReward(e.target.value)}
                        className="w-full p-2 border rounded"
                        required
                    />
                    
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Eligibility Criteria</label>
                        <input
                            type="text"
                            value={eligibilityCriteria}
                            onChange={(e) => setEligibilityCriteria(e.target.value)}
                            className="w-full p-2 border rounded"
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Total Participants</label>
                        <input
                            type="number"
                            value={totalParticipants}
                            onChange={(e) => setTotalParticipants(e.target.value)}
                            className="w-full p-2 border rounded"
                            required
                        />
                    </div>
                </div>
                <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Experience Target</label>
                    <input
                        type="text"
                        value={experienceTarget}
                        onChange={(e) => setExperienceTarget(e.target.value)}
                        className="w-full p-2 border rounded"
                        required
                    />   
                </div>
                <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded text-sm transition"
                >
                    Publish Study
                </button>
            </form>

            {/* Studies List */}
            <h3 className="text-lg font-semibold m-4 text-gray-800">Your Active Studies</h3>
            {studies.length === 0 ? (
                <p className="text-gray-500">No studies posted yet.</p>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {studies.map((study) => (
                        <div key={study.id || study.study_id} className="border p-4 rounded-lg bg-white shadow-sm flex flex-col justify-between">
                            <div>
                                <h4 className="font-bold text-lg text-gray-800 mb-1">{study.title}</h4>
                                <p className="text-gray-600 text-sm mb-3">{study.description}</p>
                            </div>
                            <div className="text-xs text-gray-500 border-t pt-3 flex justify-between items-center">
                                <span>Duration: {study.duration_minutes} mins</span>
                                <span className="font-semibold text-green-600">Reward: £{study.reward_amount}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}