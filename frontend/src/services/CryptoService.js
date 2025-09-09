import * as openpgp from 'openpgp';

const CryptoService = {
  // Generate RSA key pair
  generateKeyPair: async () => {
    try {
      console.log('🔑 GENERATING RSA KEY PAIR...');
      
      const { privateKey, publicKey } = await openpgp.generateKey({
        type: 'rsa',
        rsaBits: 2048,
        userIDs: [{ name: 'SecureChat User', email: 'user@securechat.app' }],
        passphrase: '' // We'll handle passphrase separately
      });

      console.log('🔐 Public key preview:', publicKey.substring(0, 100) + '...');
      console.log('🗝️ Private key preview:', privateKey.substring(0, 100) + '...');
      console.log('✅ KEY GENERATION COMPLETED');

      return {
        privateKey: privateKey,
        publicKey: publicKey
      };
    } catch (error) {
      console.error('❌ KEY GENERATION ERROR:', error);
      throw new Error('Failed to generate key pair: ' + error.message);
    }
  },

  // Encrypt private key with password using AES
  encryptPrivateKey: async (privateKey, password) => {
    // Convert private key to Uint8Array for encryption
    const privateKeyData = new TextEncoder().encode(privateKey);
    
    // Generate salt for key derivation
    const salt = crypto.getRandomValues(new Uint8Array(16));
    
    // Derive key from password
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits', 'deriveKey']
    );
    
    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: 100000,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    
    // Generate IV for encryption
    const iv = crypto.getRandomValues(new Uint8Array(12));
    
    // Encrypt the private key
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      privateKeyData
    );
    
    // Combine salt, iv, and encrypted data
    const combined = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
    combined.set(salt, 0);
    combined.set(iv, salt.length);
    combined.set(new Uint8Array(encrypted), salt.length + iv.length);
    
    // Convert to base64 for storage
    return btoa(String.fromCharCode(...combined));
  },

  // Decrypt private key with password
  decryptPrivateKey: async (encryptedPrivateKey, password) => {
    try {
      // Convert from base64
      const combined = new Uint8Array(
        atob(encryptedPrivateKey).split('').map(char => char.charCodeAt(0))
      );
      
      // Extract salt, iv, and encrypted data
      const salt = combined.slice(0, 16);
      const iv = combined.slice(16, 28);
      const encrypted = combined.slice(28);
      
      // Derive key from password
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits', 'deriveKey']
      );
      
      const key = await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: salt,
          iterations: 100000,
          hash: 'SHA-256'
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      
      // Decrypt the data
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv },
        key,
        encrypted
      );
      
      // Convert back to string
      return new TextDecoder().decode(decrypted);
    } catch (error) {
      throw new Error('Failed to decrypt private key. Invalid password.');
    }
  },

  // Encrypt message using hybrid encryption (AES + RSA)
  encryptMessage: async (message, recipientPublicKey) => {
    try {
      console.log('🔐 ENCRYPTION PROCESS STARTED');
      console.log('📝 Original message:', message);
      console.log('🔑 Recipient public key preview:', recipientPublicKey.substring(0, 100) + '...');
      
      // Use OpenPGP for the entire encryption process for compatibility
      const publicKey = await openpgp.readKey({ armoredKey: recipientPublicKey });
      
      // Create message from text
      const messageObj = await openpgp.createMessage({ text: message });
      
      // Encrypt with recipient's public key
      const encrypted = await openpgp.encrypt({
        message: messageObj,
        encryptionKeys: publicKey
      });
      
      console.log('🔒 Encrypted message preview:', encrypted.substring(0, 150) + '...');
      console.log('✅ ENCRYPTION COMPLETED');
      
      // For compatibility with hybrid approach, we'll use the armored message
      // as both content and key (simplified for this fix)
      return {
        encryptedContent: encrypted,
        encryptedAESKey: encrypted // Same for both for now
      };
    } catch (error) {
      console.error('❌ ENCRYPTION ERROR:', error);
      throw new Error('Failed to encrypt message: ' + error.message);
    }
  },

  // Decrypt message using simplified approach
  decryptMessage: async (encryptedContent, encryptedAESKey, privateKey) => {
    try {
      console.log('🔓 DECRYPTION PROCESS STARTED');
      console.log('🔒 Encrypted content preview:', encryptedContent.substring(0, 150) + '...');
      console.log('🗝️ Private key preview:', privateKey.substring(0, 100) + '...');
      
      // Validate inputs
      if (!encryptedContent || !privateKey) {
        throw new Error('Missing encrypted content or private key');
      }
      
      // Check if the encrypted content is properly formatted
      if (!encryptedContent.includes('-----BEGIN PGP MESSAGE-----')) {
        throw new Error('Invalid encrypted message format');
      }
      
      // Parse private key
      const privateKeyObj = await openpgp.readPrivateKey({ armoredKey: privateKey });
      
      // Read the encrypted message
      const encryptedMessage = await openpgp.readMessage({ armoredMessage: encryptedContent });
      
      // Decrypt the message
      const { data: decrypted } = await openpgp.decrypt({
        message: encryptedMessage,
        decryptionKeys: privateKeyObj
      });
      
      console.log('📖 Decrypted message:', decrypted);
      console.log('✅ DECRYPTION COMPLETED');
      
      return decrypted;
    } catch (error) {
      console.error('❌ DECRYPTION ERROR:', error);
      
      // Provide more user-friendly error messages
      if (error.message.includes('Session key decryption failed')) {
        throw new Error('Message was not encrypted for your key');
      } else if (error.message.includes('Misformed armored text')) {
        throw new Error('Corrupted message data');
      } else {
        throw new Error('Failed to decrypt message: ' + error.message);
      }
    }
  },

  // Download private key as file
  downloadPrivateKey: (encryptedPrivateKey, username) => {
    const blob = new Blob([encryptedPrivateKey], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${username}_private_key.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
};

export default CryptoService;
