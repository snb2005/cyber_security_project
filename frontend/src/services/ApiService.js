import axios from 'axios';

const API_BASE_URL = 'http://localhost:5001/api';

// Create axios instance with default config
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.reload();
    }
    return Promise.reject(error.response?.data || error);
  }
);

const ApiService = {
  // Authentication
  register: async (username, email, password, publicKey) => {
    const response = await api.post('/register', {
      username,
      email,
      password,
      publicKey
    });
    return response.data;
  },

  login: async (username, password) => {
    const response = await api.post('/login', {
      username,
      password
    });
    return response.data;
  },

  // OTP Verification
  sendOtp: async (email) => {
    const response = await api.post('/send-otp', { email });
    return response.data;
  },

  verifyOtp: async (email, otp) => {
    const response = await api.post('/verify-otp', { email, otp });
    return response.data;
  },

  // Users
  getUsers: async () => {
    const response = await api.get('/users');
    return response.data;
  },

  getUserPublicKey: async (username) => {
    const response = await api.get(`/users/${username}/publickey`);
    return response.data;
  },

  // Messages
  sendMessage: async (to, encryptedContent, encryptedAESKey, senderEncryptedContent, senderEncryptedAESKey) => {
    const response = await api.post('/messages', {
      to,
      encryptedContent,
      encryptedAESKey,
      senderEncryptedContent,
      senderEncryptedAESKey
    });
    return response.data;
  },

  getMessages: async (otherUser) => {
    const response = await api.get(`/messages/${otherUser}`);
    return response.data;
  },

  // User Search
  searchUser: async (email) => {
    const response = await api.get(`/search-user/${encodeURIComponent(email)}`);
    return response.data;
  },

  getUserByUsername: async (username) => {
    const response = await api.get(`/user-by-username/${encodeURIComponent(username)}`);
    return response.data;
  }
};

export default ApiService;
