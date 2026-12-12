import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { systemKeys } from '../db/schema.ts';

let cachedSigningSecret: string | null = null;
let cachedVapid: { publicKey: string; privateKey: string; subject: string } | null = null;

export async function getSigningSecret(): Promise<string> {
  const envSecret = process.env['PHOTO_SIGNING_SECRET']?.trim();
  if (envSecret) {
    return envSecret;
  }
  if (cachedSigningSecret) {
    return cachedSigningSecret;
  }

  const existing = await db
    .select()
    .from(systemKeys)
    .where(eq(systemKeys.key, 'photo_signing_secret'))
    .limit(1);

  if (existing.length > 0) {
    cachedSigningSecret = existing[0].value;
    return cachedSigningSecret;
  }

  const generated = crypto.randomBytes(32).toString('hex');
  await db
    .insert(systemKeys)
    .values({ key: 'photo_signing_secret', value: generated })
    .onConflictDoNothing();

  const reloaded = await db
    .select()
    .from(systemKeys)
    .where(eq(systemKeys.key, 'photo_signing_secret'))
    .limit(1);

  cachedSigningSecret = reloaded[0]?.value ?? generated;
  return cachedSigningSecret;
}

export async function createSignedPhotoUrl(
  photoId: number,
  familyGroupId: number,
  ttlSeconds = 900,
): Promise<string> {
  const secret = await getSigningSecret();
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${photoId}:${familyGroupId}:${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `/api/photos/${photoId}/view?fg=${familyGroupId}&exp=${exp}&sig=${sig}`;
}

export async function verifySignedPhotoToken(
  photoId: number,
  familyGroupId: number,
  exp: number,
  sig: string,
): Promise<boolean> {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  if (!sig || !/^[a-f0-9]+$/i.test(sig)) {
    return false;
  }
  const secret = await getSigningSecret();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${photoId}:${familyGroupId}:${exp}`)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function getVapidKeys(): Promise<{
  publicKey: string;
  privateKey: string;
  subject: string;
}> {
  const envPub = process.env['VAPID_PUBLIC_KEY']?.trim();
  const envPriv = process.env['VAPID_PRIVATE_KEY']?.trim();
  const envSub = process.env['VAPID_SUBJECT']?.trim() || 'mailto:cuidadores@criscontrol.app';

  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject: envSub };
  }
  if (cachedVapid) {
    return cachedVapid;
  }

  const existing = await db
    .select()
    .from(systemKeys)
    .where(eq(systemKeys.key, 'vapid_keys'))
    .limit(1);

  if (existing.length > 0) {
    const parsed = JSON.parse(existing[0].value) as {
      publicKey: string;
      privateKey: string;
      subject: string;
    };
    cachedVapid = parsed;
    return parsed;
  }

  const webPush = await import('web-push');
  const generated = webPush.generateVAPIDKeys();
  const bundle = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: envSub,
  };
  await db
    .insert(systemKeys)
    .values({ key: 'vapid_keys', value: JSON.stringify(bundle) })
    .onConflictDoNothing();

  const reloaded = await db
    .select()
    .from(systemKeys)
    .where(eq(systemKeys.key, 'vapid_keys'))
    .limit(1);

  cachedVapid = reloaded[0] ? JSON.parse(reloaded[0].value) : bundle;
  return cachedVapid!;
}
