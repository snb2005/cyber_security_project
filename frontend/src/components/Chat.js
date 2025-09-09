import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import ApiService from '../services/ApiService';
import CryptoService from '../services/CryptoService';

const Chat = ({ user, onLogout }) => {
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [socket, setSocket] = useState(null);
  const [privateKey, setPrivateKey] = useState(null);
  const [passwordPrompt, setPasswordPrompt] = useState(true);
  const [password, setPassword] = useState('');
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const [debugMessages, setDebugMessages] = useState([]);
  const [searchEmail, setSearchEmail] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [chatContacts, setChatContacts] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const messagesEndRef = useRef(null);

  useEffect(() => {
    // Initialize socket connection
    const socketConnection = io('http://localhost:5001');
    setSocket(socketConnection);
    
    socketConnection.emit('join', user.username);
    
    socketConnection.on('newMessage', (message) => {
      if (message.to === user.username || message.from === user.username) {
        handleNewMessage(message);
      }
    });

    // Load chat contacts from localStorage
    loadChatContacts();

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    return () => {
      socketConnection.disconnect();
    };
  }, [user]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadChatContacts = () => {
    const savedContacts = localStorage.getItem(`chatContacts_${user.username}`);
    const savedUnreadCounts = localStorage.getItem(`unreadCounts_${user.username}`);
    
    if (savedContacts) {
      setChatContacts(JSON.parse(savedContacts));
    }
    
    if (savedUnreadCounts) {
      setUnreadCounts(JSON.parse(savedUnreadCounts));
    }
  };

  const saveChatContacts = (contacts) => {
    localStorage.setItem(`chatContacts_${user.username}`, JSON.stringify(contacts));
    setChatContacts(contacts);
  };

  const saveUnreadCounts = (counts) => {
    localStorage.setItem(`unreadCounts_${user.username}`, JSON.stringify(counts));
    setUnreadCounts(counts);
  };

  const moveContactToTop = (contactToMove) => {
    const updatedContacts = chatContacts.filter(contact => 
      contact.username !== contactToMove.username
    );
    updatedContacts.unshift(contactToMove);
    saveChatContacts(updatedContacts);
  };

  const incrementUnreadCount = (username) => {
    if (selectedUser?.username !== username) {
      const newCounts = {
        ...unreadCounts,
        [username]: (unreadCounts[username] || 0) + 1
      };
      saveUnreadCounts(newCounts);
    }
  };

  const clearUnreadCount = (username) => {
    if (unreadCounts[username]) {
      const newCounts = { ...unreadCounts };
      delete newCounts[username];
      saveUnreadCounts(newCounts);
    }
  };

  const showNotification = (senderName, messagePreview) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification(`New message from ${senderName}`, {
        body: messagePreview,
        icon: '/favicon.ico', // You can add a custom icon
        badge: '/favicon.ico',
        tag: senderName, // This will replace previous notifications from the same sender
        requireInteraction: false
      });

      // Auto-close notification after 5 seconds
      setTimeout(() => {
        notification.close();
      }, 5000);

      // Focus window when notification is clicked
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    }
  };

  const searchUser = async (e) => {
    e.preventDefault();
    if (!searchEmail.trim()) return;

    try {
      setSearchLoading(true);
      setError('');
      
      const foundUser = await ApiService.searchUser(searchEmail);
      
      // Check if user is already in contacts
      const existingContact = chatContacts.find(contact => contact.email === foundUser.email);
      if (existingContact) {
        setSelectedUser(existingContact);
        setSearchEmail('');
        return;
      }
      
      // Add to contacts and select
      const newContacts = [...chatContacts, foundUser];
      saveChatContacts(newContacts);
      setSelectedUser(foundUser);
      setSearchEmail('');
      
    } catch (err) {
      setError(err.error || 'User not found with this email address');
    } finally {
      setSearchLoading(false);
    }
  };

  const loadUsers = async () => {
    // This function is no longer needed as we use search instead
    return;
    try {
      const usersData = await ApiService.getUsers();
      setUsers(usersData);
    } catch (err) {
      setError('Failed to load users');
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    try {
      const encryptedPrivateKey = localStorage.getItem(`privateKey_${user.username}`);
      if (!encryptedPrivateKey) {
        setError('Private key not found for this user. Please login from the device where you registered or restore from backup.');
        return;
      }
      
      const decryptedPrivateKey = await CryptoService.decryptPrivateKey(
        encryptedPrivateKey,
        password
      );
      setPrivateKey(decryptedPrivateKey);
      setPasswordPrompt(false);
      setPassword('');
      setError(''); // Clear any previous errors
    } catch (err) {
      setError('Invalid password. Please try again.');
    }
  };

  const handleUserSelect = async (selectedUserData) => {
    setSelectedUser(selectedUserData);
    // Clear unread count for this user
    clearUnreadCount(selectedUserData.username);
    await loadMessages(selectedUserData.username);
  };

  const loadMessages = async (otherUsername) => {
    try {
      setIsLoading(true);
      const messagesData = await ApiService.getMessages(otherUsername);
      
      // Decrypt messages
      const decryptedMessages = await Promise.all(
        messagesData.map(async (msg) => {
          try {
            let decryptedContent;
            
            // Choose the right encrypted content based on who we are
            if (msg.to === user.username) {
              // We are the recipient, use recipient encryption
              decryptedContent = await CryptoService.decryptMessage(
                msg.encryptedContent,
                msg.encryptedAESKey,
                privateKey
              );
            } else if (msg.from === user.username) {
              // We are the sender, use sender encryption
              decryptedContent = await CryptoService.decryptMessage(
                msg.senderEncryptedContent,
                msg.senderEncryptedAESKey,
                privateKey
              );
            } else {
              // Neither sender nor recipient (shouldn't happen)
              throw new Error('Message not intended for this user');
            }
            
            return { ...msg, content: decryptedContent };
          } catch (err) {
            console.error('Message decryption error:', err);
            return { ...msg, content: '[Failed to decrypt]' };
          }
        })
      );
      
      setMessages(decryptedMessages);
    } catch (err) {
      setError('Failed to load messages');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNewMessage = async (message) => {
    let senderContact = null;
    
    // Auto-add sender to contacts if not already present and move to top
    if (message.from !== user.username) {
      const existingContact = chatContacts.find(contact => contact.username === message.from);
      
      if (!existingContact) {
        try {
          // Fetch sender's details and add to contacts
          const senderUser = await ApiService.getUserByUsername(message.from);
          senderContact = senderUser;
          
          // Add to top of contact list
          const newContacts = [senderUser, ...chatContacts];
          saveChatContacts(newContacts);
        } catch (err) {
          console.error('Failed to fetch sender details:', err);
        }
      } else {
        senderContact = existingContact;
        // Move existing contact to top
        moveContactToTop(existingContact);
      }
      
      // Increment unread count for this sender (only if not currently viewing their chat)
      incrementUnreadCount(message.from);
    }

    if (selectedUser && 
        (message.from === selectedUser.username || message.to === selectedUser.username)) {

      try {
        // Add debug tracking for decryption
        const debugEntry = {
          timestamp: new Date().toLocaleTimeString(),
          type: 'decrypt',
          encrypted: null,
          recipient: message.to,
          sender: message.from,
          decrypted: null
        };
        
        let decryptedContent;
        
        // Choose the right encrypted content based on who we are
        if (message.to === user.username) {
          // We are the recipient, use recipient encryption
          debugEntry.encrypted = message.encryptedContent.substring(0, 100) + '...';
          decryptedContent = await CryptoService.decryptMessage(
            message.encryptedContent,
            message.encryptedAESKey,
            privateKey
          );
        } else if (message.from === user.username) {
          // We are the sender, use sender encryption
          debugEntry.encrypted = message.senderEncryptedContent.substring(0, 100) + '...';
          decryptedContent = await CryptoService.decryptMessage(
            message.senderEncryptedContent,
            message.senderEncryptedAESKey,
            privateKey
          );
        }
        
        // Update debug entry with decrypted content
        debugEntry.decrypted = decryptedContent;
        setDebugMessages(prev => [...prev.slice(-9), debugEntry]); // Keep only last 10 entries
        
        const decryptedMessage = { ...message, content: decryptedContent };
        setMessages(prev => [...prev, decryptedMessage]);
        
        // Show notification for incoming messages (not from ourselves)
        if (message.from !== user.username && senderContact) {
          const messagePreview = decryptedContent.length > 50 
            ? decryptedContent.substring(0, 50) + '...' 
            : decryptedContent;
          showNotification(senderContact.username, messagePreview);
        }
        
        // If we're viewing this chat, clear unread count
        if (message.from !== user.username) {
          clearUnreadCount(message.from);
        }
        
      } catch (err) {
        console.error('Decryption error:', err);
        const errorMessage = { ...message, content: '[Failed to decrypt]' };
        setMessages(prev => [...prev, errorMessage]);
      }
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedUser) return;

    try {
      setIsLoading(true);
      
      // Add debug tracking
      const debugEntry = {
        timestamp: new Date().toLocaleTimeString(),
        type: 'encrypt',
        original: newMessage,
        recipient: selectedUser.username,
        encrypted: null
      };
      
      // Get recipient's public key
      const recipientPublicKeyData = await ApiService.getUserPublicKey(selectedUser.username);
      
      // Get our own public key for dual encryption
      const senderPublicKeyData = await ApiService.getUserPublicKey(user.username);
      
      // Encrypt message for recipient
      const recipientEncryption = await CryptoService.encryptMessage(
        newMessage,
        recipientPublicKeyData.publicKey
      );
      
      // Encrypt message for sender (ourselves) so we can decrypt it later
      const senderEncryption = await CryptoService.encryptMessage(
        newMessage,
        senderPublicKeyData.publicKey
      );
      
      // Update debug entry with encrypted content
      debugEntry.encrypted = recipientEncryption.encryptedContent.substring(0, 100) + '...';
      setDebugMessages(prev => [...prev.slice(-9), debugEntry]); // Keep only last 10 entries
      
      // Send message with dual encryption
      await ApiService.sendMessage(
        selectedUser.username, 
        recipientEncryption.encryptedContent, 
        recipientEncryption.encryptedAESKey,
        senderEncryption.encryptedContent,
        senderEncryption.encryptedAESKey
      );
      
      // Add to local messages
      const localMessage = {
        from: user.username,
        to: selectedUser.username,
        content: newMessage,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, localMessage]);
      setNewMessage('');
    } catch (err) {
      setError('Failed to send message');
      console.error('Send message error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (passwordPrompt) {
    return (
      <div className="auth-container">
        <form className="auth-form" onSubmit={handlePasswordSubmit}>
          <div style={{textAlign: 'center', marginBottom: '2rem'}}>
            <div style={{
              width: '80px',
              height: '80px',
              margin: '0 auto 1rem',
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2rem'
            }}>
              🔐
            </div>
            <h2>Unlock Your Messages</h2>
            <p style={{color: '#666', marginBottom: '2rem'}}>
              Enter your password to decrypt your private key and access your secure messages.
              <br />
              <small style={{color: '#999'}}>This is the same password you used when registering.</small>
            </p>
          </div>
          
          {error && <div className="error">{error}</div>}
          
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>
          
          <button type="submit" className="btn">
            🔓 Unlock & Continue
          </button>
          
          <button type="button" className="btn btn-secondary" onClick={onLogout}>
            🚪 Logout
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="header">
        <h1>Secure Chat - {user.username}</h1>
        <div style={{display: 'flex', gap: '1rem', alignItems: 'center'}}>
          <button 
            className="btn btn-secondary" 
            onClick={() => setShowDebugPanel(!showDebugPanel)}
            style={{padding: '0.5rem 1rem', fontSize: '0.9rem'}}
          >
            {showDebugPanel ? '🔍 Hide Debug' : '🔍 Show Encryption Debug'}
          </button>
          <button className="btn btn-secondary" onClick={onLogout} style={{padding: '0.5rem 1rem'}}>
            🚪 Logout
          </button>
        </div>
      </div>
      
      <div className="main-content">
        {showDebugPanel && (
          <div className="debug-panel">
            <h4>🔐 Encryption Debug Panel</h4>
            <div className="debug-content">
              {debugMessages.map((debug, index) => (
                <div key={index} className={`debug-entry ${debug.type}`}>
                  <div className="debug-header">
                    <span className="debug-time">{debug.timestamp}</span>
                    <span className={`debug-type ${debug.type}`}>
                      {debug.type === 'encrypt' ? '🔒 ENCRYPTING' : '🔓 DECRYPTING'}
                    </span>
                  </div>
                  <div className="debug-details">
                    <div><strong>Original:</strong> <span className="original-text">"{debug.original}"</span></div>
                    {debug.encrypted && <div><strong>Encrypted:</strong> <span className="encrypted-text">{debug.encrypted}</span></div>}
                    {debug.decrypted && <div><strong>Decrypted:</strong> <span className="decrypted-text">"{debug.decrypted}"</span></div>}
                    <div><strong>Recipient:</strong> {debug.recipient}</div>
                  </div>
                </div>
              ))}
              {debugMessages.length === 0 && (
                <div className="debug-empty">No encryption activity yet. Send a message to see the encryption process!</div>
              )}
            </div>
          </div>
        )}
        
        <div className="sidebar">
          <div className="sidebar-header">
            <h3>🔍 Find Users</h3>
          </div>
          
          {/* User Search */}
          <div style={{padding: '1rem'}}>
            <form onSubmit={searchUser}>
              <div className="form-group" style={{marginBottom: '1rem'}}>
                <input
                  type="email"
                  placeholder="Search by email address..."
                  value={searchEmail}
                  onChange={(e) => setSearchEmail(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    border: '2px solid #e1e8ed',
                    borderRadius: '8px',
                    fontSize: '0.9rem'
                  }}
                />
              </div>
              <button 
                type="submit" 
                disabled={searchLoading || !searchEmail.trim()}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  background: searchLoading ? '#ccc' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: searchLoading ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem',
                  fontWeight: '600'
                }}
              >
                {searchLoading ? '🔍 Searching...' : '🔍 Search User'}
              </button>
            </form>
          </div>

          {/* Chat Contacts */}
          <div className="sidebar-header" style={{paddingTop: 0}}>
            <h3>💬 Your Chats</h3>
          </div>
          <div className="user-list">
            {chatContacts.map(contact => {
              const unreadCount = unreadCounts[contact.username] || 0;
              const hasUnread = unreadCount > 0;
              
              return (
                <div
                  key={contact._id || contact.email}
                  className={`user-item ${selectedUser?.email === contact.email ? 'active' : ''} ${hasUnread ? 'has-unread' : ''}`}
                  onClick={() => handleUserSelect(contact)}
                >
                  <div className="user-info">
                    <div className="user-details">
                      <div className="username">
                        <strong>{contact.username}</strong>
                        {hasUnread && (
                          <span className="unread-badge">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </div>
                      <div style={{fontSize: '0.85em', opacity: 0.7, color: hasUnread ? '#2c3e50' : '#666'}}>
                        {contact.email}
                      </div>
                    </div>
                    {hasUnread && (
                      <div className="new-message-indicator">
                        💬
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {chatContacts.length === 0 && (
              <div style={{
                padding: '2rem 1rem',
                textAlign: 'center',
                color: '#666',
                fontSize: '0.9rem'
              }}>
                No chats yet. Search for users by email to start chatting!
              </div>
            )}
          </div>
        </div>
        
        <div className="chat-area">
          {selectedUser ? (
            <>
              <div className="chat-header">
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                  <span>Chat with {selectedUser.username}</span>
                  <div style={{
                    background: 'linear-gradient(135deg, #51cf66 0%, #40c057 100%)',
                    color: 'white',
                    padding: '0.5rem 1rem',
                    borderRadius: '20px',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}>
                    🔒 End-to-End Encrypted
                  </div>
                </div>
              </div>
              
              {error && <div className="error">{error}</div>}
              
              <div className="messages-container">
                {isLoading ? (
                  <div className="loading">Loading messages...</div>
                ) : (
                  messages.map((message, index) => (
                    <div
                      key={index}
                      className={`message ${message.from === user.username ? 'own' : ''}`}
                    >
                      <div className="message-content">
                        <div>{message.content}</div>
                        <div className="message-time">
                          {new Date(message.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>
              
              <form className="message-input" onSubmit={sendMessage}>
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type your message..."
                  disabled={isLoading}
                />
                <button type="submit" disabled={isLoading || !newMessage.trim()}>
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="chat-area" style={{
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              flexDirection: 'column',
              textAlign: 'center',
              padding: '3rem'
            }}>
              <div style={{
                width: '120px',
                height: '120px',
                margin: '0 auto 2rem',
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '3rem',
                opacity: 0.8
              }}>
                💬
              </div>
              <h3 style={{color: '#2c3e50', marginBottom: '1rem'}}>Welcome to Secure Chat</h3>
              <p style={{color: '#666', maxWidth: '400px', lineHeight: '1.6'}}>
                Search for users by their email address to start a secure, end-to-end encrypted conversation. 
                Your messages are protected with OpenPGP encryption.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Chat;
