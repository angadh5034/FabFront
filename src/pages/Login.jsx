import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { extractErrorMessage } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import './Login.css';

function Login() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFeedback(null);
        setSubmitting(true);

        try {
            await login(username.trim(), password);
            navigate('/photos');
        } catch (error) {
            setFeedback({
                type: 'danger',
                message: extractErrorMessage(error, 'Unable to connect to server'),
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="login-page" style={{ paddingTop: '110px' }}>
            <div className="login-card">

                <h2>Admin Login</h2>
                <p>Only existing admin users can sign in</p>

                {feedback && (
                    <div className={`alert alert-${feedback.type} py-2`} role="alert">
                        {feedback.message}
                    </div>
                )}

                <form onSubmit={handleSubmit}>

                    <div className="mb-3">
                        <label className="form-label">Username</label>
                        <input
                            type="text"
                            className="form-control"
                            placeholder="Enter admin username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                        />
                    </div>

                    <div className="mb-3">
                        <label className="form-label">Password</label>

                        <div className="password-field">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="form-control"
                                placeholder="Enter password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                <i className={showPassword ? 'bi bi-eye-slash' : 'bi bi-eye'}></i>
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary w-100"
                        disabled={submitting}
                    >
                        {submitting ? 'Signing in...' : 'Login'}
                    </button>

                </form>

            </div>
        </div>
    );
}

export default Login;
