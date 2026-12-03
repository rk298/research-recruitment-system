import { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Sessiontimeout({ timeoutMinutes = 15 }) {
    const navigate = useNavigate();
    const timeoutRef = useRef(null);

    const logoutUser = useCallback(() => {

        const hadSession = Boolean(localStorage.getItem('token'));
        //clear tokens and user session data
        localStorage.removeItem('token');
        localStorage.removeItem('role');
        localStorage.removeItem('username');
        localStorage.removeItem('is_approved');

        //Redirect to login with alert message
        if (hadSession) {
            alert('Your session has expired due to inactivity. Please log in again.');
            navigate('/login');
        }
    }, [navigate]);

    const resetTimer = useCallback(() =>{
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        //Convert mins to milisecs
        const timeoutMs = timeoutMinutes * 60 * 1000;
        timeoutRef.current = setTimeout(logoutUser, timeoutMs);
    }, [logoutUser, timeoutMinutes]);

    useEffect(() => {
        //Events hat indicate user activity 
        const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];

        //Bind event listeners
        events.forEach((event) => {
            window.addEventListener(event, resetTimer);
        });

        //Initialize timer on load
        resetTimer();

        //Cleanup event listeners on amount
        return () => {
            events.forEach((event) => {
                window.removeEventListener(event, resetTimer);
            });
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
        };
    }, [resetTimer]);

    return null;
}
