export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const STORAGE_KEY = 'vanguard_zero_firebase_cfg_v1';

// Optional default config — can be populated at build time or at runtime via the in-game Connect Firebase modal
export const DEFAULT_FIREBASE_CONFIG: Partial<FirebaseClientConfig> = {};

export function getFirebaseConfig(): FirebaseClientConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;
      if (parsed.apiKey && parsed.databaseURL && parsed.projectId) {
        return parsed as FirebaseClientConfig;
      }
    }
  } catch {
    // ignore storage errors
  }

  if (
    DEFAULT_FIREBASE_CONFIG.apiKey &&
    DEFAULT_FIREBASE_CONFIG.databaseURL &&
    DEFAULT_FIREBASE_CONFIG.projectId
  ) {
    return DEFAULT_FIREBASE_CONFIG as FirebaseClientConfig;
  }
  return null;
}

export function saveFirebaseConfig(cfg: FirebaseClientConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem(STORAGE_KEY);
}
