import { OAuth2Client } from 'google-auth-library';

const clientId = '714234613111-qrdv5v4o7k6vrfn4t8h62asp21nm7b47.apps.googleusercontent.com';
const client = new OAuth2Client(clientId);

console.log('Testing Google Client ID format & OAuth client initialization...');
console.log('Client ID:', clientId);

if (/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId)) {
  console.log('✅ Client ID matches standard Google Cloud OAuth2 format!');
} else {
  console.log('⚠️ Client ID format differs from standard Google format');
}

// Check public certificates from Google
try {
  const certs = await client.getFederatedSignonCertsAsync();
  console.log('✅ Successfully fetched Google federated sign-on certificates from Google APIs!');
  console.log('Google Cert Keys count:', Object.keys(certs.certs).length);
} catch (err) {
  console.error('Failed to fetch Google certificates:', err.message);
}
