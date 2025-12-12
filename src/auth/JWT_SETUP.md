# JWT RS256 Setup Guide

This guide explains how to set up RSA key-based JWT authentication for external service verification (e.g., Convex).

## Overview

The backend now uses **RS256** algorithm for signing JWTs with an RSA private/public key pair. This allows external services to verify tokens using the public key without needing the private key.

## Key Features

- ✅ **RS256 Algorithm**: Asymmetric signing using RSA keys
- ✅ **Clean JWT Payload**: Contains `sub` (required), `email` (optional), `role` (optional)
- ✅ **30-minute Token Expiry**: Tokens expire after 30 minutes (within 15-60 min range)
- ✅ **Stable Token Shape**: Payload format is locked and documented

## Step 1: Generate RSA Key Pair

Run the key generation script:

```bash
node scripts/generate-rsa-keys.js
```

This will create two files in the `scripts/` directory:
- `private.pem` - Private key (keep secret!)
- `public.pem` - Public key (safe to share)

## Step 2: Configure Backend Environment

Add both keys to your backend `.env` file:

```env
# Private key for signing tokens (required)
JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC...
(entire private key content)
-----END PRIVATE KEY-----"

# Public key for verifying tokens in protected routes (required)
JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...
(entire public key content)
-----END PUBLIC KEY-----"
```

**Important Notes:**
- Include the entire key including `-----BEGIN PRIVATE KEY-----` / `-----BEGIN PUBLIC KEY-----` and `-----END PRIVATE KEY-----` / `-----END PUBLIC KEY-----` markers
- If your environment variable system requires escaping newlines, use `\n` (the code handles this automatically)
- Never commit the private key to version control!
- The backend needs the public key to verify tokens for its own protected routes

## Step 3: Configure External Service (e.g., Convex)

Add the public key to your external service's environment variables:

```env
JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...
(entire public key content)
-----END PUBLIC KEY-----"
```

The external service will use this public key to verify tokens signed by your backend.

## JWT Token Structure

### Payload Format

```typescript
{
  sub: string;      // User ID (required)
  email?: string;   // User email (optional)
  role?: string;    // User role (optional)
  iat: number;      // Issued at (auto-added)
  exp: number;      // Expiration (auto-added)
}
```

### Token Expiry

- Tokens expire after **30 minutes** (1800 seconds)
- This is within the recommended 15-60 minute range for access tokens

## Endpoints That Issue JWTs

The following endpoints return JWT tokens:

1. **POST /auth/login** - Email/password login
2. **POST /auth/register** - User registration
3. **POST /auth/login/otp/verify** - OTP verification
4. **POST /auth/refresh** - Token refresh

All tokens follow the same payload structure and are signed with RS256.

## Security Best Practices

1. ✅ **Never commit private keys** - Add `*.pem` to `.gitignore`
2. ✅ **Use environment variables** - Never hardcode keys in source code
3. ✅ **Rotate keys periodically** - Generate new keys if compromised
4. ✅ **Keep private key secure** - Only backend should have access
5. ✅ **Public key is safe to share** - External services need it for verification

## Troubleshooting

### Error: "JWT_PRIVATE_KEY is required"
- Make sure you've added `JWT_PRIVATE_KEY` to your `.env` file
- Verify the key includes BEGIN/END markers
- Check for any formatting issues

### Error: "JWT_PUBLIC_KEY is required"
- This is only needed if you're verifying tokens in the same backend
- For external services, they should have their own copy of the public key

### Token Verification Fails
- Ensure the public key matches the private key used for signing
- Verify the key format (PEM format with proper headers)
- Check that newlines are properly handled in environment variables

## Example: Using with Convex

1. Generate keys using the script
2. Add `JWT_PRIVATE_KEY` to backend `.env`
3. Copy `public.pem` content to Convex environment as `JWT_PUBLIC_KEY`
4. Configure Convex to verify tokens using the public key
5. Backend tokens will now be verifiable by Convex

## Migration Notes

If you're migrating from HS256 (symmetric) to RS256 (asymmetric):

1. Generate new RSA keys
2. Update environment variables
3. Existing tokens will become invalid (users need to re-authenticate)
4. Update any external services that verify tokens

