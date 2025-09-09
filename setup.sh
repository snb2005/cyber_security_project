#!/bin/bash

echo "🚀 Setting up Secure Chat Application..."

# Install main dependencies
echo "📦 Installing main dependencies..."
npm install concurrently

# Install backend dependencies
echo "📦 Installing backend dependencies..."
cd backend
npm install express socket.io mongoose cors bcryptjs jsonwebtoken dotenv nodemon

# Install frontend dependencies
echo "📦 Installing frontend dependencies..."
cd ../frontend
npm install react react-dom openpgp socket.io-client axios
npm install --save-dev @babel/core @babel/preset-env @babel/preset-react babel-loader css-loader html-webpack-plugin style-loader webpack webpack-cli webpack-dev-server

echo "✅ Setup complete!"
echo ""
echo "📋 Next steps:"
echo "1. Make sure MongoDB is running"
echo "2. Run 'npm run dev' to start both servers"
echo "3. Open http://localhost:3000 in your browser"
echo ""
echo "🔧 Individual commands:"
echo "- Backend only: npm run dev:backend"
echo "- Frontend only: npm run dev:frontend"
echo "- Install all: npm run install:all"
