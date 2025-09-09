<!-- Use this file to provide workspace-specific custom instructions to Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

# Secure Chat Application - Copilot Instructions

This is a browser-based secure chat application using OpenPGP.js for end-to-end encryption.

## Technology Stack
- **Frontend**: React.js with OpenPGP.js for client-side encryption
- **Backend**: Node.js with Express and Socket.io for real-time messaging
- **Database**: MongoDB for storing users, public keys, and encrypted messages
- **Encryption**: OpenPGP.js for RSA/AES hybrid encryption

## Key Security Features
- RSA public/private key pair generation in the browser
- Private key encryption with user password using AES
- Public key storage on server, private key stored locally
- Hybrid encryption: Random AES key encrypted with recipient's RSA public key
- End-to-end encryption ensures server cannot read message content

## Project Structure
- `/backend/` - Express server with MongoDB integration
- `/frontend/` - React application with OpenPGP.js
- `/frontend/src/components/` - React components (AuthForm, Chat)
- `/frontend/src/services/` - API service and cryptography service

## Development Guidelines
- Always maintain end-to-end encryption principles
- Handle encryption/decryption errors gracefully
- Use proper error handling for network requests
- Follow React best practices for state management
- Implement proper authentication and authorization
- Use environment variables for sensitive configuration
