import { createId } from '#lib/createId';
import type { EvaluationResult, Language, Program } from '#lib/core/types';
import type { ProfileTransfer } from './profileTransfer';
import { defaultProfilePreferences, mergeLevelProgress, normalizeProfileName, recordSolutionProof } from './profiles';
import type { PlayerProfile, ProfileListEntry, ProfilePreferences, SolutionProof } from './profiles';

const DB_NAME = 'office-zero';
const DB_VERSION = 2;
const PROFILES = 'profiles';
const PROGRAMS = 'profilePrograms';
const META = 'profileMeta';
const LAST_PROFILE = 'lastProfileId';
let database: Promise<IDBDatabase> | undefined;

interface ProfileProgram extends Program {
  profileId: string;
}

export class ProfileStorageError extends Error {
  constructor(readonly code: 'invalid-name' | 'duplicate-name' | 'missing-profile') {
    super(code);
  }
}

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(PROFILES, { keyPath: 'id' }).createIndex('byName', 'nameKey', { unique: true });
      const programs = db.createObjectStore(PROGRAMS, { keyPath: ['profileId', 'id'] });
      programs.createIndex('byProfile', 'profileId');
      programs.createIndex('byProfileAndLevel', ['profileId', 'levelId']);
      db.createObjectStore(META);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      db.onclose = () => { database = undefined; };
      resolve(db);
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Profile storage upgrade is blocked'));
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    database = undefined;
    throw error;
  });
  return database;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openDatabase();
  const transaction = db.transaction(stores, mode);
  const finished = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Profile storage transaction aborted'));
  });
  try {
    const [result] = await Promise.all([operation(transaction), finished]);
    return result;
  } catch (error) {
    if (transaction.error === null) {
      try { transaction.abort(); } catch { /* The transaction has already finished. */ }
    }
    throw error;
  }
}

async function requireProfile(store: IDBObjectStore, id: string): Promise<PlayerProfile> {
  const profile: PlayerProfile | undefined = await requestResult(store.get(id));
  if (!profile) throw new ProfileStorageError('missing-profile');
  return profile;
}

async function requireAvailableProfileName(store: IDBObjectStore, value: string) {
  const normalized = normalizeProfileName(value);
  if (!normalized) throw new ProfileStorageError('invalid-name');
  if (await requestResult(store.index('byName').getKey(normalized.nameKey)) !== undefined) {
    throw new ProfileStorageError('duplicate-name');
  }
  return normalized;
}

export function listProfiles(): Promise<ProfileListEntry[]> {
  return transact([PROFILES], 'readonly', async (transaction) => {
    const profiles: PlayerProfile[] = await requestResult(transaction.objectStore(PROFILES).getAll());
    return profiles.map(({ id, name, progress }) => ({ id, name, progress }));
  });
}

export function getLastProfile(): Promise<PlayerProfile | undefined> {
  return transact([PROFILES, META], 'readonly', async (transaction) => {
    const id: string | undefined = await requestResult(transaction.objectStore(META).get(LAST_PROFILE));
    if (!id) return;
    return requestResult<PlayerProfile | undefined>(transaction.objectStore(PROFILES).get(id));
  });
}

export function createProfile(value: string, language: Language): Promise<PlayerProfile> {
  return transact([PROFILES, META], 'readwrite', async (transaction) => {
    const profiles = transaction.objectStore(PROFILES);
    const normalized = await requireAvailableProfileName(profiles, value);
    const profile: PlayerProfile = {
      id: createId(),
      ...normalized,
      preferences: { ...defaultProfilePreferences(language), walkthroughPending: true },
      selectedLevelId: null,
      seenScenes: [],
      progress: {},
    };
    await Promise.all([
      requestResult(profiles.add(profile)),
      requestResult(transaction.objectStore(META).put(profile.id, LAST_PROFILE)),
    ]);
    return profile;
  });
}

export function readProfileForTransfer(id: string): Promise<{ profile: PlayerProfile; programs: Program[] }> {
  return transact([PROFILES, PROGRAMS], 'readonly', async (transaction) => {
    const byProfile = transaction.objectStore(PROGRAMS).index('byProfile');
    const [profile, programs] = await Promise.all([
      requireProfile(transaction.objectStore(PROFILES), id),
      requestResult<ProfileProgram[]>(byProfile.getAll(id)),
    ]);
    return { profile, programs: programs.map(({ profileId: _profileId, ...program }) => program) };
  });
}

export function importProfile(value: string, transfer: ProfileTransfer): Promise<ProfileListEntry> {
  return transact([PROFILES, PROGRAMS], 'readwrite', async (transaction) => {
    const profiles = transaction.objectStore(PROFILES);
    const normalized = await requireAvailableProfileName(profiles, value);
    const { selectedLevelId, seenScenes, progress, preferences, proofs } = transfer;
    const id = createId();
    const profile: PlayerProfile = {
      id, ...normalized, selectedLevelId, seenScenes, progress, proofs,
      preferences: { ...preferences, workflowPosition: null, walkthroughPending: false },
    };
    await requestResult(profiles.add(profile));
    const programs = transaction.objectStore(PROGRAMS);
    await Promise.all(transfer.programs.map((program) => requestResult(programs.add({ ...program, profileId: id }))));
    return { id, name: profile.name, progress };
  });
}

export function selectProfile(id: string): Promise<PlayerProfile> {
  return transact([PROFILES, META], 'readwrite', async (transaction) => {
    const profile = await requireProfile(transaction.objectStore(PROFILES), id);
    await requestResult(transaction.objectStore(META).put(id, LAST_PROFILE));
    return profile;
  });
}

export function deleteProfile(id: string): Promise<void> {
  return transact([PROFILES, PROGRAMS, META], 'readwrite', async (transaction) => {
    const profiles = transaction.objectStore(PROFILES);
    const programs = transaction.objectStore(PROGRAMS);
    const meta = transaction.objectStore(META);
    const [programKeys, lastProfileId] = await Promise.all([
      requestResult(programs.index('byProfile').getAllKeys(id)),
      requestResult(meta.get(LAST_PROFILE)),
    ]);
    const deletes = [requestResult(profiles.delete(id)), ...programKeys.map((key) => requestResult(programs.delete(key)))];
    if (lastProfileId === id) deletes.push(requestResult(meta.delete(LAST_PROFILE)));
    await Promise.all(deletes);
  });
}

function updateProfile<T>(id: string, change: (profile: PlayerProfile) => T): Promise<T> {
  return transact([PROFILES], 'readwrite', async (transaction) => {
    const store = transaction.objectStore(PROFILES);
    const profile = await requireProfile(store, id);
    const result = change(profile);
    await requestResult(store.put(profile));
    return result;
  });
}

export function savePreferences(id: string, preferences: Partial<ProfilePreferences>) {
  return updateProfile(id, (profile) => { Object.assign(profile.preferences, preferences); });
}

export function saveSelectedLevel(id: string, levelId: string) {
  return updateProfile(id, (profile) => { profile.selectedLevelId = levelId; });
}

export function saveSeenScene(id: string, levelId: string) {
  return updateProfile(id, (profile) => {
    if (!profile.seenScenes.includes(levelId)) profile.seenScenes.push(levelId);
  });
}

export function saveLevelProgress(id: string, levelId: string, result: EvaluationResult, completedAt: number, proof: SolutionProof) {
  return updateProfile(id, (profile) => {
    const proofs = profile.proofs ??= {};
    const savedProofs = recordSolutionProof(proofs[levelId], proof, result.speed);
    proofs[levelId] = savedProofs;
    const progress = mergeLevelProgress(profile.progress[levelId], {
      ...result,
      bestSize: savedProofs.size.instructions.length,
    }, completedAt);
    profile.progress[levelId] = progress;
    return progress;
  });
}

export function saveProgram(profileId: string, program: Program): Promise<void> {
  return transact([PROFILES, PROGRAMS], 'readwrite', async (transaction) => {
    await requireProfile(transaction.objectStore(PROFILES), profileId);
    await requestResult(transaction.objectStore(PROGRAMS).put({ ...program, profileId }));
  });
}

export function loadPrograms(profileId: string, levelId: string): Promise<Program[]> {
  return transact([PROFILES, PROGRAMS], 'readonly', async (transaction) => {
    await requireProfile(transaction.objectStore(PROFILES), profileId);
    const index = transaction.objectStore(PROGRAMS).index('byProfileAndLevel');
    const programs: ProfileProgram[] = await requestResult(index.getAll([profileId, levelId]));
    return programs.map(({ profileId: _profileId, ...program }) => program);
  });
}
