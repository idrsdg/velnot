import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  // ── Database ──────────────────────────────────────────────
  getSessions:    (limit?: number, offset?: number) =>
    ipcRenderer.invoke('db:getSessions', limit, offset),

  getSession:     (id: string) =>
    ipcRenderer.invoke('db:getSession', id),

  searchSessions: (query: string) =>
    ipcRenderer.invoke('db:search', query),

  deleteSession:  (id: string) =>
    ipcRenderer.invoke('db:delete', id),

  saveSession:    (session: object) =>
    ipcRenderer.invoke('db:saveSession', session),

  updateSession:  (session: object) =>
    ipcRenderer.invoke('db:updateSession', session),

  // ── Settings ──────────────────────────────────────────────
  getSetting: (key: string) =>
    ipcRenderer.invoke('settings:get', key),

  setSetting: (key: string, value: string) =>
    ipcRenderer.invoke('settings:set', key, value),

  // ── AI ────────────────────────────────────────────────────
  generateSummary: (transcript: string, mode?: string) =>
    ipcRenderer.invoke('ai:generateSummary', transcript, mode),

  transcribeAudio: (audioData: ArrayBuffer, language: string) =>
    ipcRenderer.invoke('audio:transcribe', audioData, language),

  transcribeChunk: (audioData: ArrayBuffer, language: string) =>
    ipcRenderer.invoke('audio:transcribeChunk', audioData, language),

  transcribeFast: (audioData: ArrayBuffer, language: string) =>
    ipcRenderer.invoke('audio:transcribeFast', audioData, language),

  // ── Audio Storage ─────────────────────────────────────────
  saveAudio: (sessionId: string, audioData: ArrayBuffer) =>
    ipcRenderer.invoke('audio:save', sessionId, audioData),

  // ── Files ─────────────────────────────────────────────────
  saveNote: (data: object) =>
    ipcRenderer.invoke('file:saveNote', data),

  exportSession: (data: object, format: string) =>
    ipcRenderer.invoke('file:exportSession', data, format),

  // ── License ───────────────────────────────────────────────
  getLicenseStatus: () =>
    ipcRenderer.invoke('license:getStatus'),

  startMeetingTranscription: () =>
    ipcRenderer.invoke('license:startMeeting'),
  activateLicense: (key: string) =>
    ipcRenderer.invoke('license:activate', key),

  getLicenseUsage: () =>
    ipcRenderer.invoke('license:getUsage'),

  // ── App settings ──────────────────────────────────────────
  getStartup: () =>
    ipcRenderer.invoke('app:getStartup'),

  setStartup: (enabled: boolean) =>
    ipcRenderer.invoke('app:setStartup', enabled),

  // ── Backup / Restore ──────────────────────────────────────
  exportBackup: () =>
    ipcRenderer.invoke('db:exportBackup'),

  importBackup: () =>
    ipcRenderer.invoke('db:importBackup'),

  // ── Shell ─────────────────────────────────────────────────
  openExternal: (url: string) =>
    ipcRenderer.invoke('shell:openExternal', url),

  // ── Recording events (main → renderer) ───────────────────
  onTranscriptChunk: (cb: (chunk: string) => void) => {
    const handler = (_: Electron.IpcRendererEvent, chunk: string) => cb(chunk);
    ipcRenderer.on('transcript:chunk', handler);
    return () => ipcRenderer.removeListener('transcript:chunk', handler);
  },

  // ── Menu ──────────────────────────────────────────────────
  setMenuLanguage: (lang: string) => ipcRenderer.send('menu:setLanguage', lang),

  onMenuNavigate: (cb: (view: string) => void) => {
    const handler = (_: Electron.IpcRendererEvent, view: string) => cb(view);
    ipcRenderer.on('menu:navigate', handler);
    return () => ipcRenderer.removeListener('menu:navigate', handler);
  },

  // ── Auth (Magic Link) ─────────────────────────────────────
  requestMagicLink: (email: string) =>
    ipcRenderer.invoke('auth:requestMagicLink', email),

  authLogout: () => ipcRenderer.invoke('auth:logout'),

  getAccountEmail: () => ipcRenderer.invoke('auth:getEmail'),
  getAccountPlan:  () => ipcRenderer.invoke('auth:getPlan'),
  getAccountExpires: () => ipcRenderer.invoke('auth:getExpires'),

  onAuthLogin: (cb: (data: { email: string; plan: string; expires: string }) => void) => {
    const handler = (_: Electron.IpcRendererEvent, data: any) => cb(data);
    ipcRenderer.on('auth:login', handler);
    return () => ipcRenderer.removeListener('auth:login', handler);
  },
});
