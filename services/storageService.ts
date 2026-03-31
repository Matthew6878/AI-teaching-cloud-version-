import { ChatSession, AppView, Resource } from '../types';

const SESSIONS_KEY = 'aisac_sessions';
const RESOURCES_KEY = 'aisac_resources';
const DB_NAME = 'AIProf_DB';
const STORE_NAME = 'keyval';

// IndexedDB Helper
const getDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
};

const dbGet = async <T>(key: string): Promise<T | null> => {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  } catch (e) {
    console.error("IDB Get Error", e);
    return null;
  }
};

const dbSet = async (key: string, value: any): Promise<void> => {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(value, key);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  } catch (e) {
    console.error("IDB Set Error", e);
  }
};

export const saveSession = async (session: ChatSession) => {
  const sessions = await getAllSessions();
  const index = sessions.findIndex(s => s.id === session.id);
  if (index >= 0) {
    sessions[index] = session;
  } else {
    sessions.unshift(session);
  }
  await dbSet(SESSIONS_KEY, sessions);
};

export const getSessionsByView = async (view: AppView): Promise<ChatSession[]> => {
  const sessions = await getAllSessions();
  return sessions
    .filter(s => s.view === view)
    .sort((a, b) => b.lastModified - a.lastModified);
};

export const getAllSessions = async (): Promise<ChatSession[]> => {
  const stored = await dbGet<ChatSession[]>(SESSIONS_KEY);
  return stored || [];
};

export const deleteSession = async (id: string) => {
  const sessions = await getAllSessions();
  const updated = sessions.filter(s => s.id !== id);
  await dbSet(SESSIONS_KEY, updated);
};

export const saveResources = async (resources: Resource[]) => {
  await dbSet(RESOURCES_KEY, resources);
};

export const getResources = async (): Promise<Resource[]> => {
  const stored = await dbGet<Resource[]>(RESOURCES_KEY);
  return stored || [];
};
