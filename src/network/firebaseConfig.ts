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

// Pre-wired live Firebase Realtime Database config (can still be overridden in-game via Connect Firebase modal)
export const DEFAULT_FIREBASE_CONFIG: FirebaseClientConfig = {
  apiKey: 'AIzaSyBPq8NQvYD8EBNN-XguFXiuJOnnZmPjAIk',
  authDomain: 'vanguard-bb604.firebaseapp.com',
  databaseURL: 'https://vanguard-bb604-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'vanguard-bb604',
  storageBucket: 'vanguard-bb604.firebasestorage.app',
  messagingSenderId: '53331309166',
  appId: '1:53331309166:web:7b403e7bb23a756bff6c7f'
};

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
    return DEFAULT_FIREBASE_CONFIG;
  }
  return null;
}

export function saveFirebaseConfig(cfg: FirebaseClientConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem(STORAGE_KEY);
}
