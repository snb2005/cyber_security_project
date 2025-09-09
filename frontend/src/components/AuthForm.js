import React, { useState } from 'react';
import CryptoService from '../services/CryptoService';
import ApiService from '../services/ApiService';

const AuthForm = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: ''
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [keyGenerationStatus, setKeyGenerationStatus] = useState('');
  const [uploadedPrivateKey, setUploadedPrivateKey] = useState('');
  const [showOtpVerification, setShowOtpVerification] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [pendingRegistration, setPendingRegistration] = useState(null);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handlePrivateKeyFile = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setUploadedPrivateKey(event.target.result);
      };
      reader.readAsText(file);
    }
  };

  const sendOtp = async () => {
    if (!formData.email) {
      setError('Please enter your email address');
      return;
    }

    // Validate Gmail address
    if (!formData.email.endsWith('@gmail.com')) {
      setError('Please use a valid Gmail address');
      return;
    }

    try {
      setIsLoading(true);
      setError('');
      await ApiService.sendOtp(formData.email);
      setOtpSent(true);
      setShowOtpVerification(true);
      setKeyGenerationStatus('OTP sent to your email. Please check your inbox.');
    } catch (err) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setIsLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (!otp) {
      setError('Please enter the OTP');
      return;
    }

    try {
      setIsLoading(true);
      setError('');
      await ApiService.verifyOtp(formData.email, otp);
      
      // Continue with registration after OTP verification
      await completeRegistration();
    } catch (err) {
      setError(err.message || 'Invalid OTP');
    } finally {
      setIsLoading(false);
    }
  };

  const completeRegistration = async () => {
    try {
      setKeyGenerationStatus('Email verified! Generating encryption keys...');
      
      // Generate RSA key pair
      const keyPair = await CryptoService.generateKeyPair();
      
      // Encrypt private key with password
      const encryptedPrivateKey = await CryptoService.encryptPrivateKey(
        keyPair.privateKey,
        formData.password
      );
      
      setKeyGenerationStatus('Creating your account...');
      
      // Register user with public key
      const response = await ApiService.register(
        formData.username,
        formData.email,
        formData.password,
        keyPair.publicKey
      );
      
      // Store encrypted private key locally with username prefix
      localStorage.setItem(`privateKey_${formData.username}`, encryptedPrivateKey);
      
      // Download private key as backup
      CryptoService.downloadPrivateKey(encryptedPrivateKey, formData.username);
      
      onLogin(response.user, response.token);
    } catch (err) {
      setError(err.message || 'Registration failed');
      setKeyGenerationStatus('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      if (isLogin) {
        // Login
        const response = await ApiService.login(formData.username, formData.password);
        
        // Check if user has a private key stored locally or uploaded
        let storedPrivateKey = localStorage.getItem(`privateKey_${formData.username}`);
        
        if (!storedPrivateKey && uploadedPrivateKey) {
          // Store the uploaded private key
          localStorage.setItem(`privateKey_${formData.username}`, uploadedPrivateKey);
          storedPrivateKey = uploadedPrivateKey;
        }
        
        if (!storedPrivateKey) {
          // If no private key found, this might be a different device
          setError('Private key not found. Please upload your backup file or use the device where you registered.');
          return;
        }
        
        onLogin(response.user, response.token);
      } else {
        // Registration
        if (showOtpVerification) {
          // Verify OTP and complete registration
          await verifyOtp();
        } else {
          // Send OTP
          await sendOtp();
        }
      }
    } catch (err) {
      setError(err.message || 'An error occurred');
    } finally {
      setIsLoading(false);
      setKeyGenerationStatus('');
    }
  };

  return (
    <div className="auth-container">
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>{isLogin ? 'Login' : 'Register'}</h2>
        
        {error && <div className="error">{error}</div>}
        {keyGenerationStatus && (
          <div className="key-status loading">{keyGenerationStatus}</div>
        )}
        
        <div className="form-group">
          <label htmlFor="username">Username</label>
          <input
            type="text"
            id="username"
            name="username"
            value={formData.username}
            onChange={handleChange}
            required
          />
        </div>
        
        {!isLogin && (
          <div className="form-group">
            <label htmlFor="email">Gmail Address</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="your.email@gmail.com"
              required
              disabled={showOtpVerification}
            />
            <small style={{color: '#666', fontSize: '0.8rem', display: 'block', marginTop: '0.5rem'}}>
              Only Gmail addresses are supported for verification
            </small>
          </div>
        )}

        {showOtpVerification && (
          <div className="form-group">
            <label htmlFor="otp">Enter OTP from Gmail</label>
            <input
              type="text"
              id="otp"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="Enter 6-digit OTP"
              maxLength="6"
              required
            />
            <small style={{color: '#666', fontSize: '0.8rem', display: 'block', marginTop: '0.5rem'}}>
              Check your Gmail inbox for the verification code
            </small>
          </div>
        )}
        
        {isLogin && (
          <div className="form-group">
            <label htmlFor="privateKeyFile">Or restore from backup file (optional)</label>
            <input
              type="file"
              id="privateKeyFile"
              accept=".txt"
              onChange={handlePrivateKeyFile}
              style={{
                padding: '0.5rem',
                fontSize: '0.9rem',
                background: '#f8f9fa'
              }}
            />
            <small style={{color: '#666', fontSize: '0.8rem', display: 'block', marginTop: '0.5rem'}}>
              Upload your private key backup file if logging in from a new device
            </small>
          </div>
        )}
        
        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            required
          />
        </div>
        
        <button type="submit" className="btn" disabled={isLoading}>
          {isLoading ? (
            <>
              <span style={{marginRight: '0.5rem'}}>⏳</span>
              {isLogin ? 'Signing In...' : (showOtpVerification ? 'Verifying...' : 'Sending OTP...')}
            </>
          ) : (
            <>
              <span style={{marginRight: '0.5rem'}}>
                {isLogin ? '🔑' : (showOtpVerification ? '✅' : '�')}
              </span>
              {isLogin ? 'Sign In' : (showOtpVerification ? 'Verify & Create Account' : 'Send OTP')}
            </>
          )}
        </button>

        {showOtpVerification && (
          <button 
            type="button" 
            className="btn btn-secondary" 
            onClick={sendOtp}
            disabled={isLoading}
          >
            🔄 Resend OTP
          </button>
        )}
        
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setIsLogin(!isLogin)}
          disabled={isLoading}
        >
          {isLogin ? '📝 Need an account? Sign Up' : '🔑 Have an account? Sign In'}
        </button>
        
        {!isLogin && (
          <div className="key-status ready">
            <strong>🔒 Security Notice:</strong> Your private key will be encrypted with your password and stored locally. 
            A backup file will be automatically downloaded for safekeeping.
          </div>
        )}
      </form>
    </div>
  );
};

export default AuthForm;
