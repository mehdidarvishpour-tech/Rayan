'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rayanDesktop', {
  isDesktop: true,
  getSetupState: () => ipcRenderer.invoke('rayan:get-setup-state'),
  saveSetup: (payload) => ipcRenderer.invoke('rayan:save-setup', payload),
  skipSetup: () => ipcRenderer.invoke('rayan:skip-setup'),
  clearGeminiKey: () => ipcRenderer.invoke('rayan:clear-gemini-key'),
});
