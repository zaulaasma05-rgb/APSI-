import crypto from 'crypto';

export type PasscodeRole = 'kasir' | 'barista' | 'owner';

export interface RoleAuthStore {
  claimedHash?: string;
  claimedSalt?: string;
  sessionSecret: string;
}

const globalAuthStores = globalThis as unknown as {
  __warkopKasirStore?: RoleAuthStore;
  __warkopBaristaStore?: RoleAuthStore;
  __warkopOwnerStore?: RoleAuthStore;
};

const DEFAULT_KASIR_SALT = '05709e9e98e979a12a258154b5a0a8fb';
const DEFAULT_KASIR_HASH =
  '791026d3f36a270fbac19e7430dc0c1bceb7c345267fa84a08467c7f5573235ad8f4a32497f1426c49b28c883d880b6ef7f9fbe3e9b07937c7b0c18ba6e2b1dc';

const DEFAULT_BARISTA_SALT = '9a55b5e2ab4dd4c618c55310974a29a8';
const DEFAULT_BARISTA_HASH =
  'a7b3388f0f112631367b4a94f987c6f66e6c4e94f1b8541739f3534dcdd118f30743ca616845f4bb97a6871d86f25f08ea8578afe86858f068ffd61625fa7d1d';

const DEFAULT_OWNER_SALT = '64ac2535b5cb1e3617816dc3b78f691b';
const DEFAULT_OWNER_HASH =
  'd905ad0fbce75628949dc664ebd130611ba0faba8fa539fd3889f08b50d6f4370c2280d1a577aba04fe19e1998fc84c33c7626773f2c7d50450559b80c4ae14d';

export function getRoleStore(role: PasscodeRole): RoleAuthStore {
  if (role === 'kasir') {
    if (!globalAuthStores.__warkopKasirStore) {
      globalAuthStores.__warkopKasirStore = {
        claimedSalt: DEFAULT_KASIR_SALT,
        claimedHash: DEFAULT_KASIR_HASH,
        sessionSecret:
          process.env.KASIR_SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
      };
    }
    return globalAuthStores.__warkopKasirStore;
  }

  if (role === 'barista') {
    if (!globalAuthStores.__warkopBaristaStore) {
      globalAuthStores.__warkopBaristaStore = {
        claimedSalt: DEFAULT_BARISTA_SALT,
        claimedHash: DEFAULT_BARISTA_HASH,
        sessionSecret:
          process.env.BARISTA_SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
      };
    }
    return globalAuthStores.__warkopBaristaStore;
  }

  if (!globalAuthStores.__warkopOwnerStore) {
    globalAuthStores.__warkopOwnerStore = {
      claimedSalt: DEFAULT_OWNER_SALT,
      claimedHash: DEFAULT_OWNER_HASH,
      sessionSecret:
        process.env.OWNER_SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    };
  }
  return globalAuthStores.__warkopOwnerStore;
}

export function getEnvPasscode(role: PasscodeRole): string | undefined {
  const raw =
    role === 'kasir'
      ? process.env.KASIR_PASSCODE
      : role === 'barista'
      ? process.env.BARISTA_PASSCODE
      : process.env.OWNER_PASSCODE;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export function hashPasscode(code: string, salt: string): Buffer {
  return crypto.scryptSync(code, salt, 64);
}

export function signRoleSessionToken(role: PasscodeRole, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({ role, iat: Date.now() })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyRoleToken(role: PasscodeRole, authHeader: string | null): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
    };
    if (parsed.role !== role) return false;
  } catch {
    return false;
  }

  const store = getRoleStore(role);
  const expectedSig = crypto
    .createHmac('sha256', store.sessionSecret)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function resetRoleStore(role: PasscodeRole): void {
  const store = getRoleStore(role);
  delete store.claimedHash;
  delete store.claimedSalt;
  store.sessionSecret = crypto.randomBytes(32).toString('hex');
}
