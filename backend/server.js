require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/securechat', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

// User Schema
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  publicKey: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

// Message Schema
const messageSchema = new mongoose.Schema({
  from: { type: String, required: true },
  to: { type: String, required: true },
  encryptedContent: { type: String, required: true },
  encryptedAESKey: { type: String, required: true },
  senderEncryptedContent: { type: String, required: true },
  senderEncryptedAESKey: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Message = mongoose.model('Message', messageSchema);

// OTP Schema
const otpSchema = new mongoose.Schema({
  email: { type: String, required: true },
  otp: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 300 } // 5 minutes expiry
});

const OTP = mongoose.model('OTP', otpSchema);

// Email transporter setup (using Gmail)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER || 'your-email@gmail.com',
    pass: process.env.GMAIL_APP_PASSWORD || 'your-app-password'
  }
});

// Generate random OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// JWT middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.sendStatus(401);
  }
  
  jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key', (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// Routes

// Send OTP
app.post('/api/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    
    // Validate Gmail address
    if (!email.endsWith('@gmail.com')) {
      return res.status(400).json({ error: 'Only Gmail addresses are supported' });
    }
    
    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }
    
    // Generate OTP
    const otp = generateOTP();
    
    // Delete any existing OTP for this email
    await OTP.deleteMany({ email });
    
    // Save new OTP
    const otpDoc = new OTP({ email, otp });
    await otpDoc.save();
    
    // Send email
    const mailOptions = {
      from: process.env.GMAIL_USER || 'noreply@securechat.com',
      to: email,
      subject: 'Secure Chat - Email Verification',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Email Verification</h2>
          <p>Your verification code for Secure Chat is:</p>
          <div style="background: #f0f0f0; padding: 20px; text-align: center; font-size: 24px; font-weight: bold; margin: 20px 0;">
            ${otp}
          </div>
          <p>This code will expire in 5 minutes.</p>
          <p>If you didn't request this verification, please ignore this email.</p>
        </div>
      `
    };
    
    await transporter.sendMail(mailOptions);
    res.json({ message: 'OTP sent successfully' });
    
  } catch (error) {
    console.error('Send OTP error:', error);
    res.status(500).json({ error: 'Failed to send OTP' });
  }
});

// Verify OTP
app.post('/api/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;
    
    // Find OTP
    const otpDoc = await OTP.findOne({ email, otp });
    if (!otpDoc) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }
    
    // Delete the OTP after successful verification
    await OTP.deleteOne({ email, otp });
    
    res.json({ message: 'OTP verified successfully' });
    
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
});

// User registration
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password, publicKey } = req.body;
    
    // Check if user already exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Create user
    const user = new User({
      username,
      email,
      password: hashedPassword,
      publicKey
    });
    
    await user.save();
    
    // Generate JWT
    const token = jwt.sign(
      { userId: user._id, username: user.username },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );
    
    res.status(201).json({
      message: 'User created successfully',
      token,
      user: { id: user._id, username: user.username, email: user.email }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// User login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    // Find user
    const user = await User.findOne({ username });
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    // Generate JWT
    const token = jwt.sign(
      { userId: user._id, username: user.username },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );
    
    res.json({
      message: 'Login successful',
      token,
      user: { id: user._id, username: user.username, email: user.email }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all users (for contact list) - REMOVED
// Users will now search for specific users instead

// Search user by email
app.get('/api/search-user/:email', authenticateToken, async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email);
    const user = await User.findOne({ email }, 'username email');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found with this email address' });
    }
    
    // Don't return the current user
    if (user._id.toString() === req.user.userId) {
      return res.status(400).json({ error: 'Cannot search for yourself' });
    }
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user by username (for auto-adding message senders)
app.get('/api/user-by-username/:username', authenticateToken, async (req, res) => {
  try {
    const username = decodeURIComponent(req.params.username);
    const user = await User.findOne({ username }, 'username email');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Don't return the current user
    if (user._id.toString() === req.user.userId) {
      return res.status(400).json({ error: 'Cannot get info for yourself' });
    }
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all users (for contact list)
app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    const users = await User.find({ _id: { $ne: req.user.userId } }, 'username email');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user's public key
app.get('/api/users/:username/publickey', authenticateToken, async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username }, 'publicKey');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ publicKey: user.publicKey });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send message
app.post('/api/messages', authenticateToken, async (req, res) => {
  try {
    const { to, encryptedContent, encryptedAESKey, senderEncryptedContent, senderEncryptedAESKey } = req.body;
    
    console.log('📨 SERVER: Received encrypted message');
    console.log('📤 From:', req.user.username);
    console.log('📥 To:', to);
    console.log('🔒 Encrypted content preview:', encryptedContent.substring(0, 100) + '...');
    console.log('🔐 Server CANNOT read the actual message content (end-to-end encrypted)');
    
    const message = new Message({
      from: req.user.username,
      to,
      encryptedContent,
      encryptedAESKey,
      senderEncryptedContent,
      senderEncryptedAESKey
    });
    
    await message.save();
    console.log('💾 Message stored in database (encrypted)');
    
    // Emit message to recipient via WebSocket
    io.emit('newMessage', {
      id: message._id,
      from: message.from,
      to: message.to,
      encryptedContent: message.encryptedContent,
      encryptedAESKey: message.encryptedAESKey,
      senderEncryptedContent: message.senderEncryptedContent,
      senderEncryptedAESKey: message.senderEncryptedAESKey,
      timestamp: message.timestamp
    });
    
    console.log('📡 Encrypted message broadcasted via WebSocket');
    
    res.status(201).json({ message: 'Message sent successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get messages for a conversation
app.get('/api/messages/:otherUser', authenticateToken, async (req, res) => {
  try {
    const messages = await Message.find({
      $or: [
        { from: req.user.username, to: req.params.otherUser },
        { from: req.params.otherUser, to: req.user.username }
      ]
    }).sort({ timestamp: 1 });
    
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// WebSocket connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  
  socket.on('join', (username) => {
    socket.username = username;
    console.log(`${username} joined the chat`);
  });
  
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
