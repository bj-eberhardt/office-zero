import type { Page } from '@playwright/test';
import type { Program } from '../../src/lib/core/types';
import { defaultProfilePreferences, type PlayerProfile, type ProfilePreferences } from '../../src/lib/persistence/profiles';

export async function openStoragePage(page: Page) {
  const path = '/__test-storage';
  await page.route(path, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Test storage</title>' }));
  await page.goto(path);
  await page.unroute(path);
}

export async function seedProfile(page: Page, options: {
  name?: string;
  additionalNames?: string[];
  completed?: string[];
  selectedLevelId?: string;
  seenScenes?: string[];
  preferences?: Partial<ProfilePreferences>;
  programs?: Program[];
  progress?: PlayerProfile['progress'];
  proofs?: PlayerProfile['proofs'];
} = {}) {
  const profile: PlayerProfile = {
    id: 'test-profile',
    name: options.name ?? 'Test',
    nameKey: options.name?.toLowerCase() ?? 'test',
    selectedLevelId: options.selectedLevelId ?? null,
    seenScenes: options.seenScenes ?? [],
    progress: {
      ...Object.fromEntries((options.completed ?? []).map((id) => [id, {
        completedAt: 1, sizePassed: false, speedPassed: false,
      }])),
      ...options.progress,
    },
    ...(options.proofs ? { proofs: options.proofs } : {}),
    preferences: { ...defaultProfilePreferences('de'), ...options.preferences },
  };
  await openStoragePage(page);
  const additionalProfiles = (options.additionalNames ?? []).map((name, index): PlayerProfile => ({
    ...profile,
    id: `test-profile-${index}`,
    name,
    nameKey: name.toLowerCase(),
    selectedLevelId: null,
    progress: {},
  }));
  await page.evaluate(({ record, additionalProfiles, programs }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('office-zero', 2);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('profiles', { keyPath: 'id' }).createIndex('byName', 'nameKey', { unique: true });
      const programs = db.createObjectStore('profilePrograms', { keyPath: ['profileId', 'id'] });
      programs.createIndex('byProfile', 'profileId');
      programs.createIndex('byProfileAndLevel', ['profileId', 'levelId']);
      db.createObjectStore('profileMeta');
    };
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['profiles', 'profileMeta', 'profilePrograms'], 'readwrite');
      transaction.objectStore('profiles').put(record);
      for (const profile of additionalProfiles) transaction.objectStore('profiles').put(profile);
      for (const program of programs) transaction.objectStore('profilePrograms').put({ ...program, profileId: record.id });
      transaction.objectStore('profileMeta').put(record.id, 'lastProfileId');
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  }), { record: profile, additionalProfiles, programs: options.programs ?? [] });
}

export async function readProfiles(page: Page): Promise<PlayerProfile[]> {
  return page.evaluate(() => new Promise<PlayerProfile[]>((resolve, reject) => {
    const request = indexedDB.open('office-zero', 2);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      request.transaction?.abort();
      reject(new Error('Expected the profiles schema to exist'));
    };
    request.onsuccess = () => {
      const db = request.result;
      const result = db.transaction('profiles').objectStore('profiles').getAll();
      result.onsuccess = () => { db.close(); resolve(result.result); };
      result.onerror = () => { db.close(); reject(result.error); };
    };
  }));
}

export async function overwritePreference(page: Page, key: keyof ProfilePreferences, value: unknown) {
  await page.evaluate(({ preference, storedValue }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('office-zero', 2);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('profiles', 'readwrite');
      const profiles = transaction.objectStore('profiles');
      const get = profiles.getAll();
      get.onsuccess = () => {
        const [profile] = get.result;
        profile.preferences[preference] = storedValue;
        profiles.put(profile);
      };
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  }), { preference: key, storedValue: value });
}
