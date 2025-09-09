# Secure Chat Application

A browser-based secure chat application implementing end-to-end encryption using OpenPGP.js. This application ensures that messages can only be read by the intended recipients, with the server acting only as a relay for encrypted data.

## Features

### 🔐 End-to-End Encryption
- **RSA Key Pair Generation**: Generates 2048-bit RSA keys in the browser
- **Hybrid Encryption**: Uses AES for message content and RSA for key exchange
- **Private Key Protection**: Private keys are encrypted with user passwords using AES-256

### 💬 Real-time Messaging
- **WebSocket Communication**: Real-time message delivery using Socket.io
- **User Management**: User registration and authentication
- **Contact List**: Browse and select users to chat with

### 🛡️ Security Architecture
- **Client-side Encryption**: All encryption/decryption happens in the browser
- **Private Key Storage**: Private keys are stored locally and encrypted
- **Public Key Infrastructure**: Public keys are stored on the server for key exchange
- **Zero-knowledge Server**: Server cannot decrypt messages

## Technology Stack

- **Frontend**: React.js, OpenPGP.js, Socket.io-client, Webpack
- **Backend**: Node.js, Express.js, Socket.io, JWT authentication
- **Database**: MongoDB with Mongoose ODM
- **Encryption**: OpenPGP.js for RSA operations, Web Crypto API for AES

## Installation & Setup

### Prerequisites
- Node.js (v14 or higher)
- MongoDB (local or cloud instance)
- npm or yarn package manager

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. Start the backend server:
   ```bash
   npm run dev
   ```

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

### Database Setup

1. Install MongoDB locally or use MongoDB Atlas
2. Update the `MONGODB_URI` in your `.env` file
3. The application will create the necessary collections automatically

## Usage

### User Registration
1. Open the application in your browser (http://localhost:3000)
2. Click "Register" to create a new account
3. The application will:
   - Generate a RSA key pair
   - Encrypt your private key with your password
   - Store your public key on the server
   - Download an encrypted backup of your private key

### Sending Messages
1. Log in with your credentials
2. Enter your password to decrypt your private key
3. Select a user from the contact list
4. Type your message and click "Send"
5. The application will:
   - Generate a random AES key
   - Encrypt your message with the AES key
   - Encrypt the AES key with the recipient's public key
   - Send both encrypted payloads to the server

### Receiving Messages
1. Messages arrive in real-time via WebSocket
2. The application automatically:
   - Decrypts the AES key with your private key
   - Decrypts the message content with the AES key
   - Displays the plaintext message

## Security Considerations

### What's Protected
- ✅ Message content is end-to-end encrypted
- ✅ Private keys never leave the client unencrypted
- ✅ Server cannot read message contents
- ✅ Passwords are hashed using bcrypt

### What's Not Protected (by design)
- ❌ Metadata (who talks to whom, when)
- ❌ User online status
- ❌ Message timestamps

### Best Practices
- Use strong passwords for your account and key encryption
- Keep your private key backup file secure
- Don't share your private key with anyone
- Regularly update your browser for latest security patches

## API Endpoints

### Authentication
- `POST /api/register` - Register new user
- `POST /api/login` - User login

### Users
- `GET /api/users` - Get all users (authenticated)
- `GET /api/users/:username/publickey` - Get user's public key

### Messages
- `POST /api/messages` - Send encrypted message
- `GET /api/messages/:otherUser` - Get conversation history

## WebSocket Events

### Client to Server
- `join` - Join chat with username

### Server to Client
- `newMessage` - New encrypted message received

## Development

### Project Structure
```
cs-project/
├── backend/
│   ├── server.js          # Express server with Socket.io
│   ├── package.json       # Backend dependencies
│   └── .env              # Environment variables
├── frontend/
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── services/      # API and crypto services
│   │   ├── App.js        # Main React app
│   │   └── index.js      # React entry point
│   ├── webpack.config.js  # Webpack configuration
│   └── package.json      # Frontend dependencies
└── README.md             # This file
```

### Available Scripts

#### Backend
- `npm start` - Start production server
- `npm run dev` - Start development server with nodemon

#### Frontend
- `npm start` - Start webpack dev server
- `npm run build` - Build for production
- `npm run dev` - Start development server with hot reload

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the ISC License - see the LICENSE file for details.

## Disclaimer

This is a demonstration application for educational purposes. While it implements proper cryptographic practices, it should undergo thorough security review before use in production environments.
