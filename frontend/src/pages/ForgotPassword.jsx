import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const handlePasswordResetRequest = async (e) => {
        e.prevenDefault();
        setMessage('');
        setError('');

        try {
            const response= await fetch('http://127.0.0.1:8000/api/passwod-reset/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email })
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Password reset instrucions have been sent to youe email.');
            } else {
                setError(data.detail || 'Failed to send password reset request.');
            }
        } catch {
            setError('Connection error during password reset request.');
        }
    };

    return (
        <div className="ax-w-md mx-auto mt-20 bg-white p-8 rounded-lg shadow border">
            <h2 className="text-2xl font-bold mb-4 text-gray-800 ext-center">Forgot Password</h2>
            <p className="text-sm text-gray600 mb-6 text-center">
                Enter your account email address below and we'll send you instructions to reset your password.
            </p>

            {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded text-sm">{message}</div>}
            {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>}

            <form onSubmit={handlePasswordReetRequest} className="space-y-4">
                <div>
                    <label className="block tex-sm font-medium text-gray-700 mb-1">Email Address</label>
                    <input 
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full p-2 border rounded"
                        required
                    />
                </div>
                <button
                    type="submit"
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded text-sm transition font-medium"
                >
                    Send Reset Link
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