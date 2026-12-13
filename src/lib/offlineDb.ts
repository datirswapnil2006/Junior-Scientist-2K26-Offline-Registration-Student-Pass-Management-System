import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { OfflineQueueItem, School, Student, Team } from '@/types/database'

interface JS26DB extends DBSchema {
  sync_queue: {
    key: string
    value: OfflineQueueItem
    indexes: { 'by-status': string; 'by-created': string }
  }
  cached_schools: {
    key: string
    value: School
  }
  cached_teams: {
    key: string
    value: Team
  }
  cached_students: {
    key: string
    value: Student
  }
}

const DB_NAME = 'js26-offline-db'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<JS26DB>> | null = null

export function getOfflineDb(): Promise<IDBPDatabase<JS26DB>> {
  if (!dbPromise) {
    dbPromise = openDB<JS26DB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sync_queue')) {
          const queueStore = db.createObjectStore('sync_queue', { keyPath: 'id' })
          queueStore.createIndex('by-status', 'status')
          queueStore.createIndex('by-created', 'created_at')
        }
        if (!db.objectStoreNames.contains('cached_schools')) {
          db.createObjectStore('cached_schools', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('cached_teams')) {
          db.createObjectStore('cached_teams', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('cached_students')) {
          db.createObjectStore('cached_students', { keyPath: 'id' })
        }
      },
    })
  }
  return dbPromise
}

export async function enqueueOfflineItem(item: OfflineQueueItem): Promise<void> {
  const db = await getOfflineDb()
  await db.put('sync_queue', item)
}

export async function getAllQueueItems(): Promise<OfflineQueueItem[]> {
  const db = await getOfflineDb()
  const items = await db.getAll('sync_queue')
  return items.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export async function updateQueueItem(item: OfflineQueueItem): Promise<void> {
  const db = await getOfflineDb()
  await db.put('sync_queue', { ...item, updated_at: new Date().toISOString() })
}

export async function removeQueueItem(id: string): Promise<void> {
  const db = await getOfflineDb()
  await db.delete('sync_queue', id)
}

export async function cacheSchools(schools: School[]): Promise<void> {
  const db = await getOfflineDb()
  const tx = db.transaction('cached_schools', 'readwrite')
  await tx.store.clear()
  for (const s of schools) {
    await tx.store.put(s)
  }
  await tx.done
}

export async function getCachedSchools(): Promise<School[]> {
  const db = await getOfflineDb()
  return db.getAll('cached_schools')
}

export async function cacheTeams(teams: Team[]): Promise<void> {
  const db = await getOfflineDb()
  const tx = db.transaction('cached_teams', 'readwrite')
  await tx.store.clear()
  for (const t of teams) {
    await tx.store.put(t)
  }
  await tx.done
}

export async function getCachedTeams(): Promise<Team[]> {
  const db = await getOfflineDb()
  return db.getAll('cached_teams')
}

export async function cacheStudents(students: Student[]): Promise<void> {
  const db = await getOfflineDb()
  const tx = db.transaction('cached_students', 'readwrite')
  await tx.store.clear()
  for (const st of students) {
    await tx.store.put(st)
  }
  await tx.done
}

export async function getCachedStudents(): Promise<Student[]> {
  const db = await getOfflineDb()
  return db.getAll('cached_students')
}
