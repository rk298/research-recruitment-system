import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const tokenFromUrl = searchParams.get('token') || '';

    const [token, setToken] = useState(tokenFromUrl);
    const [newPassword, setNewPassword] = useState('');
    const [message, setMessage] = useState('')
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleResetSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/password-reset/confirm/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',  
                },
                body: JSON.stringify({
                    token,
                    new_password: newPassword
                })
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Password successfully reset! Redirectly to login...');
                setTimeout(() => {
                    navigate('/login');
                }, 2000);
            } else {
                setError(data.detail || 'Failed to reset password. Invalid or expired token.');
            }
        } catch (err) {
            setError('Connection error during password reset.');
        }
    
    };

    return (
        <div className="max-w-md mx-auto mt-20 bg-white p-8 rounded-lg shadow border">
            <h2 className="text-2xl font-bold mb-6 text-gray-800 text-center">Set New Password</h2>

            {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded text-sm">{message}</div>}
            {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}

            <form onSubmit={handlePasswordReetRequest} className="space-y-4">
                <div>
                    <label className="block tex-sm font-medium text-gray-700 mb-1">Reset Token</label>
                    <input 
                        type="text"
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                        className="w-full p-2 border rounded"
                        placeholder="Paste reset token from email"
                        required
                    />
                </div>
                <div>
                    <label className="vlock text-sm font-medium text-gray-700 mb-1">New Password</label>
                    <input 
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full p-2 border rounded"
                        required
                    />
                </div>
                <button
                    type="submit"
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded text-sm transition font-medium"
                >
                    Update Password
                </button>
            </form>

            <div className="mt-4 text-center text-sm">
                <Link to="/login" className="text-blue-600 hover:underline">
                    Back to Login
                </Link>
            </div>
        </div>
    );
}
