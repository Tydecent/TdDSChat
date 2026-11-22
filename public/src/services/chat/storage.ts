import { appConfig } from '../config.js'
import { CloudError, fetchApi, jsonBody, requestJson } from '../api/http.js'
import * as db from './db.js'
import type { Session, SessionSummary } from './types.js'

export type { StoredFile } from './db.js'
import type { StoredFile } from './db.js'

/** 会话与附件的持久化：cloud 走服务端，local 走 IndexedDB。 */

type StorageAdapter = {
  loadSessionSummaries: () => Promise<SessionSummary[]>
  loadSession: (id: string) => Promise<Session | undefined>
  saveSession: (session: Session, files?: StoredFile[]) => Promise<void>
  renameSession: (id: string, title: string) => Promise<void>
  deleteSession: (id: string) => Promise<void>
  saveFiles: (files: StoredFile[]) => Promise<void>
  loadFile: (id: string) => Promise<Blob | undefined>
  clearStaging: () => Promise<void>
  addStagingSession: (session: Session) => Promise<void>
  saveStagingFiles: (files: StoredFile[]) => Promise<void>
  updateStagingFileTypes: (types: ReadonlyMap<string, string>) => Promise<void>
  commitStaging: () => Promise<SessionSummary[]>
  reportStorageError: (action: string) => (error: unknown) => void
}

const toSummary = (value: Session): SessionSummary => ({
  id: value.id,
  title: value.title,
  createdAt: value.createdAt,
  updatedAt: value.updatedAt,
})

const conversationPath = (id: string) => `/conversations/${encodeURIComponent(id)}`
const filePath = (id: string) => `/files/${encodeURIComponent(id)}`

// 同一会话的写入按发起顺序串行，避免后发的 PUT 覆盖先发的内容。
const writeQueues = new Map<string, Promise<unknown>>()
const enqueueWrite = <T>(id: string, run: () => Promise<T>): Promise<T> => {
  const chained = (writeQueues.get(id) ?? Promise.resolve()).then(run, run)
  writeQueues.set(
    id,
    chained.catch(() => undefined)
  )
  return chained
}

const uploadStoredFile = async (file: StoredFile): Promise<void> => {
  const { id, blob } = file
  const response = await fetchApi(filePath(id), {
    method: 'PUT',
    headers: { 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  })
  if (!response.ok) {
    throw new CloudError(`附件上传失败（HTTP ${response.status}）`, response.status)
  }
}

const saveFilesCloud = async (files: StoredFile[]): Promise<void> => {
  for (const file of files) {
    await uploadStoredFile(file)
  }
}

// 历史导入的暂存会话；commitStaging 成功后整体替换并清空。
let stagingSessions: Session[] = []

const loadSessionSummariesCloud = async (): Promise<SessionSummary[]> =>
  ((await requestJson('/conversations')) as { conversations: Session[] }).conversations.map(toSummary)

const loadSessionCloud = async (id: string): Promise<Session | undefined> => {
  const response = await fetchApi(conversationPath(id))
  if (response.status !== 404) {
    if (!response.ok) {
      throw new CloudError(`读取会话失败（HTTP ${response.status}）`, response.status)
    }
    return (await response.json()) as Session
  }
  return undefined
}

const saveSessionCloud = async (session: Session, files: StoredFile[] = []): Promise<void> => {
  await enqueueWrite(session.id, async () => {
    if (files.length > 0) {
      await saveFilesCloud(files)
    }
    await requestJson(conversationPath(session.id), jsonBody('PUT', session))
  })
}

const renameSessionCloud = async (id: string, title: string): Promise<void> => {
  await enqueueWrite(id, async () => {
    await requestJson(conversationPath(id), jsonBody('PUT', { title }))
  })
}

const deleteSessionCloud = async (id: string): Promise<void> => {
  await enqueueWrite(id, async () => {
    await requestJson(conversationPath(id), { method: 'DELETE' })
  })
  writeQueues.delete(id)
}

const loadFileCloud = async (id: string): Promise<Blob | undefined> => {
  const response = await fetchApi(filePath(id))
  if (response.status !== 404) {
    if (!response.ok) {
      throw new CloudError(`读取附件失败（HTTP ${response.status}）`, response.status)
    }
    return await response.blob()
  }
  return undefined
}

const clearStagingCloud = async (): Promise<void> => {
  stagingSessions = []
}

const addStagingSessionCloud = async (session: Session): Promise<void> => {
  stagingSessions.push(session)
}

const saveStagingFilesCloud = (files: StoredFile[]): Promise<void> => saveFilesCloud(files)

const updateStagingFileTypesCloud = async (types: ReadonlyMap<string, string>): Promise<void> => {
  for (const session of stagingSessions) {
    for (const message of session.messages) {
      if (message.role === 'user') {
        for (const file of message.files) {
          file.mimeType = types.get(file.id) ?? ''
        }
      }
    }
  }
}

const commitStagingCloud = async (): Promise<SessionSummary[]> => {
  const sessions = stagingSessions
  stagingSessions = []
  try {
    return (
      (await requestJson('/conversations/replace', jsonBody('POST', { sessions }))) as {
        conversations: Session[]
      }
    ).conversations.map(toSummary)
  } catch (error) {
    stagingSessions = sessions
    throw error
  }
}

const reportStorageErrorCloud =
  (action: string) =>
  (error: unknown): void => {
    console.error(`[storage:cloud] ${action} failed`, error)
  }

const localAdapter: StorageAdapter = {
  loadSessionSummaries: db.loadSessionSummaries,
  loadSession: db.loadSession,
  saveSession: db.saveSession,
  renameSession: db.renameSession,
  deleteSession: db.deleteSession,
  saveFiles: db.saveFiles,
  loadFile: db.loadFile,
  clearStaging: db.clearStaging,
  addStagingSession: db.addStagingSession,
  saveStagingFiles: db.saveStagingFiles,
  updateStagingFileTypes: db.updateStagingFileTypes,
  commitStaging: db.commitStaging,
  reportStorageError: db.reportStorageError,
}

const cloudAdapter: StorageAdapter = {
  loadSessionSummaries: loadSessionSummariesCloud,
  loadSession: loadSessionCloud,
  saveSession: saveSessionCloud,
  renameSession: renameSessionCloud,
  deleteSession: deleteSessionCloud,
  saveFiles: saveFilesCloud,
  loadFile: loadFileCloud,
  clearStaging: clearStagingCloud,
  addStagingSession: addStagingSessionCloud,
  saveStagingFiles: saveStagingFilesCloud,
  updateStagingFileTypes: updateStagingFileTypesCloud,
  commitStaging: commitStagingCloud,
  reportStorageError: reportStorageErrorCloud,
}

const adapter: StorageAdapter = appConfig.storage === 'cloud' ? cloudAdapter : localAdapter

export const loadSessionSummaries = adapter.loadSessionSummaries
export const loadSession = adapter.loadSession
export const saveSession = adapter.saveSession
export const renameSession = adapter.renameSession
export const deleteSession = adapter.deleteSession
export const saveFiles = adapter.saveFiles
export const loadFile = adapter.loadFile
export const clearStaging = adapter.clearStaging
export const addStagingSession = adapter.addStagingSession
export const saveStagingFiles = adapter.saveStagingFiles
export const updateStagingFileTypes = adapter.updateStagingFileTypes
export const commitStaging = adapter.commitStaging
export const reportStorageError = adapter.reportStorageError
