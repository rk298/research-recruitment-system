import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Login() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/login/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });

            const data = await response.json();
            const userRole = (data.role || '').toLowerCase();

            if (response.ok) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('role', userRole);
                localStorage.setItem('username', username);
                localStorage.setItem('is_approved', data.is_approved);

                if (userRole === 'researcher') {
                    navigate('/researcher-dashboard');
                } else if (userRole === 'participant') {
                    navigate('/participant-dashboard');
                } else if (userRole === 'admin') {
                    navigate('/admin-approvals');
                } else {
                    navigate('/');
                }
            } else {
                setError(data.message || 'Login failed');
            }
        } catch (err) {
            setError('An error occurred during login');
        }
    };

    return (
        <div className = "max-w-md mx-auto mt-20 bg-white p-8 rounded-lg shadow border">
            <h2 className="text-2xl font-bold mb-6 text-gray-800">Login to Portal</h2>
            {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}
            <form onSubmit={handleLogin} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700">Username</label>
                    <input 
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full mt-1 p-2 border rounded focus:ring-blue-300"
                        required
                    />  
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">Password</label>
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full mt-1 p-2 border rounded focus:ring-blue-300"
                        required
                    />
                </div>
                <button 
                    type="submit"
                    className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 transition"
                >
                    Login
                </button>
            </form>
        </div>
    );
}