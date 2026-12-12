import crypto from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json';

export interface DecodedIdToken {
  uid: string;
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  [key: string]: unknown;
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

async function fetchGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`No se pudieron obtener los certificados de Firebase (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = certs;
  cachedCertsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(raw) as T;
}

export async function verifyFirebaseIdToken(token: string): Promise<DecodedIdToken> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token JWT mal formado.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error('Token JWT incompleto.');
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Algoritmo o identificador de clave JWT inválido.');
  }

  let certs = await fetchGoogleCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGoogleCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Certificado público de Firebase no encontrado para este token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = Buffer.from(signatureB64, 'base64url');
  const validSignature = verifier.verify(certPem, signature);
  if (!validSignature) {
    throw new Error('Firma del token de Firebase inválida.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const nowSec = Math.floor(Date.now() / 1000);
  const projectId = firebaseConfig.projectId;
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  const exp = Number(payload['exp']);
  const iat = Number(payload['iat']);
  const authTime = payload['auth_time'] !== undefined ? Number(payload['auth_time']) : undefined;
  const aud = payload['aud'];
  const iss = payload['iss'];
  const sub = payload['sub'];

  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error('El token de sesión ha expirado.');
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw new Error('Fecha de emisión del token inválida.');
  }
  if (authTime !== undefined && (!Number.isFinite(authTime) || authTime > nowSec + 300)) {
    throw new Error('Fecha de autenticación del token inválida.');
  }
  if (aud !== projectId) {
    throw new Error('El token no corresponde a este proyecto.');
  }
  if (iss !== expectedIssuer) {
    throw new Error('Emisor del token inválido.');
  }
  if (typeof sub !== 'string' || !sub || sub.length > 128) {
    throw new Error('Identificador de usuario inválido en el token.');
  }

  return {
    ...(payload as Omit<DecodedIdToken, 'uid' | 'sub' | 'aud' | 'iss' | 'exp' | 'iat'>),
    uid: sub,
    sub,
    aud,
    iss,
    exp,
    iat,
  };
}

export const adminAuth = {
  verifyIdToken: verifyFirebaseIdToken,
};
