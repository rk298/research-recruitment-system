import React from 'react';
import { Link, useNavigate } from 'react-router-dom';

export default function Layout({ children }) {
    const navigate = useNavigate();
    const role = localStorage.getItem('role');
    const username = localStorage.getItem('username');

    const handleLogout = () => {
        localStorage.clear();
        navigate('/login');
    };

    return (
        <div className="flex h-screen bg-gray-100">
            {/* Sidebar */}
            <aside className="w-64 bg-slate-800 text-white flex flex-col">
                <div className="p-5 text-xl font-bold border-b border-slate-700">
                    Research Portal
                </div>   
                <nav className="flex-1 p-4 space-y-2">
                        <Link to="/" className="block px-4 py-2 rounded hover:bg-slate-700">
                            Dashboard
                        </Link>

                        {role === 'participant' && (
                            <Link to="/availability" className="block px-4 py-2 rounded hover:bg-slate-700">
                                My Availability
                            </Link>
                        )}
                        {role === 'participant' && (
                            <>
                                <Link to="/studies" className="block px-4 py-2 rounded hover:bg-slate-700">
                                    Browse Studies
                                </Link>
                                <Link to="/consent" className="block px-4 py-2 rounded hover:bg-slate-700">
                                    Consent
                                </Link>
                                <Link to="/my-applications" className="block px-4 py-2 rounded hover:bg-slate-700">
                                    My Applications
                                </Link>
                            </>
                        )}
                        {role === 'researcher' && (
                            <Link to="/researcher-dashboard" className="block px-4 py-2 rounded hover:bg-slate-700">
                                Researcher Dashboard
                            </Link>
                        )}
                        {role === 'researcher' && (
                            <Link to="/studies/new" className="block px-4 py-2 rounded hover:bg-slate-700">
                                Create Study
                            </Link>
                        )}
                        {role === 'admin' && (
                            <Link to="/admin-approvals" className="block px-4 py-2 rounded hover:bg-slate-700">
                                Researcher Approvals
                            </Link>
                        )}
                    </nav>

                    <div className="p-4 border-t border-slate-700">
                        {username ? (
                            <div>
                                <p className="text-sm text-slate-300 mb-2">Logged in as: <span className="font-semibold text-white">{username}</span></p>
                                <button
                                    onClick={handleLogout}
                                    className="w-fullbg-red-600 rounded hover:bg-red-700 text-white px-4 py-2 rounded text-sm transition"
                                >
                                    Logout
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <Link to="/login" className="block text-centerbg-blue-600 hover:bg-blue-700 py-2 rounded text-sm">Login</Link>
                            </div>
                        )}
                    </div>
            </aside>

            {/* Main Content Area*/}
            <main className="flex-1 overflow-y-auto p-8">
                {children}
            </main>
        </div>
    );
}
                    