/**
 * Script to generate RSA private/public key pair for JWT signing
 * 
 * Usage: node scripts/generate-rsa-keys.js
 * 
 * This will generate:
 * - private.pem (store in backend .env as JWT_PRIVATE_KEY)
 * - public.pem (copy content to Convex .env as JWT_PUBLIC_KEY)
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Generate RSA key pair (2048 bits)
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: {
    type: 'spki',
    format: 'pem',
  },
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem',
  },
});

// Ensure scripts directory exists
const scriptsDir = path.join(__dirname);
if (!fs.existsSync(scriptsDir)) {
  fs.mkdirSync(scriptsDir, { recursive: true });
}

// Write keys to files
const privateKeyPath = path.join(scriptsDir, 'private.pem');
const publicKeyPath = path.join(scriptsDir, 'public.pem');

fs.writeFileSync(privateKeyPath, privateKey);
fs.writeFileSync(publicKeyPath, publicKey);

console.log('✅ RSA key pair generated successfully!');
console.log('\n📝 Next steps:');
console.log('1. Copy the content of private.pem to your backend .env file as JWT_PRIVATE_KEY');
console.log('   (Make sure to include the entire key including BEGIN/END markers)');
console.log('2. Copy the content of public.pem to your Convex .env file as JWT_PUBLIC_KEY');
console.log('   (Make sure to include the entire key including BEGIN/END markers)');
console.log('\n⚠️  IMPORTANT: Keep private.pem secure and never commit it to version control!');
console.log('   Add *.pem to your .gitignore file if not already present.');
console.log('\n📄 Files generated:');
console.log(`   - ${privateKeyPath}`);
console.log(`   - ${publicKeyPath}`);

