import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';

export interface CloudMediaRetentionPolicy {
  enabled: boolean;
  retentionDays: number;
  cleanGenerated: boolean;
  cleanCarousels: boolean;
  cleanAudio: boolean;
  cleanExports: boolean;
  cleanPreviews: boolean;
  cleanTemporary: boolean;
}

export interface CloudSocialAccountMeta {
  id: string;
  platform: 'youtube' | 'facebook' | 'instagram' | 'twitter';
  accountLabel: string;
  handle: string;
  languageScope: string;
  dailyCap: number;
  isEnabled: boolean;
  healthStatus: 'healthy' | 'warning' | 'paused' | 'unconfigured';
}

export interface CloudPublishLogInput {
  correlationId: string;
  mode: 'live' | 'dry_run' | 'simulation';
  platform: 'youtube' | 'facebook' | 'instagram' | 'twitter';
  accountLabel: string;
  title: string;
  status: 'RUNNING' | 'PUBLISHED' | 'SIMULATED_OK' | 'SKIPPED' | 'RETRYING' | 'FAILED' | 'POLICY_STOPPED';
  errorClass: string;
  latencyMs: number;
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || 'item';
}

export async function signInWithGoogleForSync(): Promise<User> {
  const cred = await signInWithPopup(firebaseAuth, googleProvider);
  await upsertUserProfile(cred.user);
  return cred.user;
}

export async function signOutGoogleSync(): Promise<void> {
  await signOut(firebaseAuth);
}

export async function upsertUserProfile(user: User): Promise<void> {
  const publicPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  try {
    const pubRef = doc(firestoreDb, 'users', user.uid);
    const existingSnap = await getDoc(pubRef);
    const displayName = (user.displayName || 'Studio User').slice(0, 120);
    if (existingSnap.exists()) {
      await setDoc(
        pubRef,
        {
          ownerId: user.uid,
          displayName,
          createdAt: existingSnap.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(pubRef, {
        ownerId: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  if (user.email) {
    try {
      await setDoc(doc(firestoreDb, 'users', user.uid, 'private', 'info'), {
        ownerId: user.uid,
        email: user.email.slice(0, 254),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export async function syncMediaRetentionToCloud(
  policy: CloudMediaRetentionPolicy
): Promise<void> {
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google first to sync to Cloud Database.');
  const path = `users/${uid}/settings/mediaRetention`;
  try {
    const days = Math.min(365, Math.max(1, Math.round(policy.retentionDays)));
    await setDoc(doc(firestoreDb, 'users', uid, 'settings', 'mediaRetention'), {
      ownerId: uid,
      enabled: Boolean(policy.enabled),
      retentionDays: days,
      cleanGenerated: Boolean(policy.cleanGenerated),
      cleanCarousels: Boolean(policy.cleanCarousels),
      cleanAudio: Boolean(policy.cleanAudio),
      cleanExports: Boolean(policy.cleanExports),
      cleanPreviews: Boolean(policy.cleanPreviews),
      cleanTemporary: Boolean(policy.cleanTemporary),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadMediaRetentionFromCloud(): Promise<CloudMediaRetentionPolicy | null> {
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) return null;
  const path = `users/${uid}/settings/mediaRetention`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid, 'settings', 'mediaRetention'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      enabled: Boolean(d.enabled),
      retentionDays: Number(d.retentionDays) || 3,
      cleanGenerated: Boolean(d.cleanGenerated),
      cleanCarousels: Boolean(d.cleanCarousels),
      cleanAudio: Boolean(d.cleanAudio),
      cleanExports: Boolean(d.cleanExports),
      cleanPreviews: Boolean(d.cleanPreviews),
      cleanTemporary: Boolean(d.cleanTemporary),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncFleetSnapshotToCloud(params: {
  accounts: CloudSocialAccountMeta[];
  logs: CloudPublishLogInput[];
}): Promise<{ syncedAccounts: number; syncedLogs: number }> {
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google first to sync to Cloud Database.');

  const batch = writeBatch(firestoreDb);
  const cappedAccounts = params.accounts.slice(0, 100);
  const cappedLogs = params.logs.slice(0, 100);

  for (const acc of cappedAccounts) {
    const docId = sanitizeDocId(`acc_${acc.id}`);
    batch.set(doc(firestoreDb, 'users', uid, 'socialAccounts', docId), {
      ownerId: uid,
      platform: acc.platform,
      accountLabel: acc.accountLabel.slice(0, 120) || 'Account',
      handle: (acc.handle || '').slice(0, 120),
      languageScope: (acc.languageScope || 'all').slice(0, 32),
      dailyCap: Math.min(500, Math.max(0, Math.round(acc.dailyCap || 0))),
      isEnabled: Boolean(acc.isEnabled),
      healthStatus: acc.healthStatus,
      updatedAt: serverTimestamp(),
    });
  }

  for (const log of cappedLogs) {
    const docId = sanitizeDocId(log.correlationId);
    batch.set(doc(firestoreDb, 'users', uid, 'publishLogs', docId), {
      ownerId: uid,
      correlationId: docId,
      mode: log.mode,
      platform: log.platform,
      accountLabel: (log.accountLabel || 'Account').slice(0, 120),
      title: (log.title || '').slice(0, 200),
      status: log.status,
      errorClass: (log.errorClass || 'NONE').slice(0, 64),
      latencyMs: Math.min(3_600_000, Math.max(0, Math.round(log.latencyMs || 0))),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { syncedAccounts: cappedAccounts.length, syncedLogs: cappedLogs.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function listCloudPublishLogs(): Promise<CloudPublishLogInput[]> {
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) return [];
  const path = `users/${uid}/publishLogs`;
  try {
    const q = query(
      collection(firestoreDb, 'users', uid, 'publishLogs'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        correlationId: String(data.correlationId || d.id),
        mode: data.mode,
        platform: data.platform,
        accountLabel: String(data.accountLabel || ''),
        title: String(data.title || ''),
        status: data.status,
        errorClass: String(data.errorClass || 'NONE'),
        latencyMs: Number(data.latencyMs || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
