// Generates users.json (scrypt hashes only) and writes the plain passwords ONLY to the secrets file.
import crypto from 'node:crypto'; import fs from 'node:fs';
const [,, outJson, outSecrets] = process.argv;
const spec = { clifford: 'owner', gareth: 'viewer' };
const users = {}; let secrets = '# Co Host money logins (private). URL: https://145-241-118-107.sslip.io/money/\n';
for (const [u, role] of Object.entries(spec)) {
  const pw = crypto.randomBytes(15).toString('base64url');
  const salt = crypto.randomBytes(16);
  users[u] = { role, salt: salt.toString('base64'), hash: crypto.scryptSync(pw, salt, 32).toString('base64') };
  secrets += `${u} (${role === 'owner' ? 'owner/admin' : 'view + comment only, NOT shared yet'}): ${pw}\n`;
}
fs.writeFileSync(outJson, JSON.stringify(users, null, 1), { mode: 0o600 });
fs.writeFileSync(outSecrets, secrets, { mode: 0o600 });
