// Puente seguro entre el juego y Electron (actualizador y enlaces externos).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sgnative', {
    platform: 'electron',
    write: (rel, buf) => ipcRenderer.invoke('live-write', rel, buf),
    commit: (version, manifestBuf) => ipcRenderer.invoke('live-commit', version, manifestBuf),
    update: (job) => ipcRenderer.invoke('live-update', job),
    onProgress: (cb) => {
        const fn = (_e, p) => cb(p);
        ipcRenderer.on('live-progress', fn);
        return () => ipcRenderer.removeListener('live-progress', fn);
    },
    openExternal: (url) => ipcRenderer.invoke('open-external', url)
});
