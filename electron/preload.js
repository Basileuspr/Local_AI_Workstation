const { contextBridge, ipcRenderer } = require("electron");

// Bind each surface to fixed channels inside the isolated preload. The
// renderer cannot supply an IPC channel or choose a workflow controller.
function browserControls(channel,newWindow) {
    return {
        startViewerBrowser: () => ipcRenderer.invoke(channel+':start'),
        viewerBrowserState: () => ipcRenderer.invoke(channel+':state'),
        placeViewerBrowser: value => ipcRenderer.invoke(channel+':place',value),
        navigateViewerBrowser: url => ipcRenderer.invoke(channel+':navigate',url),
        viewerBrowserCommand: action => ipcRenderer.invoke(channel+':command',action),
        createViewerBrowserTab: url => ipcRenderer.invoke(channel+':createTab',url),
        newViewerBrowserWindow: () => ipcRenderer.invoke(newWindow),
        onViewerBrowserNewWindow: callback => {
            const listener=()=>callback();ipcRenderer.on(channel+':new-window',listener);
            return ()=>ipcRenderer.removeListener(channel+':new-window',listener);
        },
        selectViewerBrowserTab: id => ipcRenderer.invoke(channel+':selectTab',id),
        closeViewerBrowserTab: id => ipcRenderer.invoke(channel+':closeTab',id),
        viewerBrowserTabShortcut: action => ipcRenderer.invoke(channel+':shortcut',action),
        setViewerBrowserTabSettings: value => ipcRenderer.invoke(channel+':setTabSettings',value),
        onViewerBrowserTabShortcut: callback => {
            const listener=(_event,value)=>{if(['new','close','next','previous'].includes(value))callback(value);};
            ipcRenderer.on(channel+':tab-shortcut',listener);
            return ()=>ipcRenderer.removeListener(channel+':tab-shortcut',listener);
        },
        clearViewerBrowserData: kind => ipcRenderer.invoke(channel+':clearData',kind),
        browserBookmarks: () => ipcRenderer.invoke('browser-bookmarks:list'),
        saveBrowserBookmark: value => ipcRenderer.invoke('browser-bookmarks:save',value),
        removeBrowserBookmark: id => ipcRenderer.invoke('browser-bookmarks:remove',id),
        createBrowserBookmarkFolder: value => ipcRenderer.invoke('browser-bookmarks:createFolder',value),
        importBrowserBookmarks: () => ipcRenderer.invoke('browser-bookmarks:import'),
        viewerBrowserProfiles: () => ipcRenderer.invoke(channel+':profiles'),
        createViewerBrowserProfile: name => ipcRenderer.invoke(channel+':createProfile',name),
        selectViewerBrowserProfile: id => ipcRenderer.invoke(channel+':selectProfile',id),
        onViewerBrowserAddress: callback => {
            const listener=()=>callback();ipcRenderer.on(channel+':address',listener);
            return ()=>ipcRenderer.removeListener(channel+':address',listener);
        },
    };
}

contextBridge.exposeInMainWorld("workstationDesktop", {
    phoneToolsStatus: () => ipcRenderer.invoke('phone-tools:status'),
    choosePhoneToolFolder: id => ipcRenderer.invoke('phone-tools:choose', id),
    resetPhoneToolFolder: id => ipcRenderer.invoke('phone-tools:reset', id),
    findWorkspaceText: value => ipcRenderer.invoke('workspace-find:search', value),
    stopWorkspaceFind: (target, restoreFocus = false) => ipcRenderer.invoke('workspace-find:stop', {target, restoreFocus}),
    onWorkspaceFind: callback => {
        const open = (_event, value) => callback(value), close = () => callback({close:true});
        ipcRenderer.on('workspace-find:open', open); ipcRenderer.on('workspace-find:close', close);
        return () => { ipcRenderer.removeListener('workspace-find:open', open); ipcRenderer.removeListener('workspace-find:close', close); };
    },
    openSoundSettings: () => ipcRenderer.invoke('sound-output:open-settings'),
    setSoundMix: value => ipcRenderer.invoke('sound-mixer:configure', value),
    openLinkedContent: value => ipcRenderer.invoke('linked-content:open', value),
    placeLinkedContent: value => ipcRenderer.invoke('linked-content:place', value),
    closeLinkedContent: () => ipcRenderer.invoke('linked-content:close'),
    requestPlaybackCapture: value => ipcRenderer.invoke('playback-capture:arm', value),
    playbackCaptureStatus: () => ipcRenderer.invoke('playback-capture:status'),
    saveConvertedImage: id => ipcRenderer.invoke('converted-image:save', id),
    downloadLibraryImage: id => ipcRenderer.invoke('image-library:download', id),
    revealLibraryImage: id => ipcRenderer.invoke('image-library:reveal', id),
    exportLibraryImages: ids => ipcRenderer.invoke('image-library:export', ids),
    openSavedLibraryImage: (receipt, action) => ipcRenderer.invoke('image-library:saved-file', receipt, action),
    cancelPlaybackCapture: () => ipcRenderer.invoke('playback-capture:cancel'),
    save3DEditorFile: request => ipcRenderer.invoke('model-editor:save', request),
    savePaintFile: request => ipcRenderer.invoke('paint:save', request),
    printPaint: request => ipcRenderer.invoke('paint:print', request),
    request3DTextureCamera: () => ipcRenderer.invoke('model-editor:camera-start'),
    end3DTextureCamera: () => ipcRenderer.invoke('model-editor:camera-stop'),
    ...(process.platform === 'win32' ? {
        repair3DModel: request => ipcRenderer.invoke('mesh-repair:run', request),
        cancel3DRepair: id => ipcRenderer.invoke('mesh-repair:cancel', id),
        save3DRepair: request => ipcRenderer.invoke('mesh-repair:save', request),
        release3DRepair: id => ipcRenderer.invoke('mesh-repair:release', id),
        on3DRepairProgress: callback => {
            const listener = (_event, value) => callback(value);
            ipcRenderer.on('mesh-repair:progress', listener);
            return () => ipcRenderer.removeListener('mesh-repair:progress', listener);
        },
    } : {}),
    openLocalFile: () => ipcRenderer.invoke('local-files:open'),
    chooseCodingProject: () => ipcRenderer.invoke('coding:choose'),
    codingControl: value => ipcRenderer.invoke('coding:control', value),
    saveLocalDocument: options => ipcRenderer.invoke('local-files:save', options),
    localDocumentDirty: value => ipcRenderer.send('local-files:dirty', !!value),
    forgetLocalFile: id => ipcRenderer.send('local-files:forget', id),
    connection: ipcRenderer.sendSync("app:connection"),
    startupStatus: () => ipcRenderer.invoke("app:startup-status"),
    capabilities: () => ipcRenderer.invoke("app:capabilities"),
    openLogs: () => ipcRenderer.invoke("app:open-logs"),
    renderingStatus: () => ipcRenderer.invoke('app:rendering-status'),
    setRenderingMode: mode => ipcRenderer.invoke('app:rendering-mode', mode),
    repaintWindow: (reason='interaction') => ipcRenderer.send('app:window-repaint',reason),
    onWindowLayout: callback => {
        const listener = () => callback();
        ipcRenderer.on('app:window-layout', listener);
        return () => ipcRenderer.removeListener('app:window-layout', listener);
    },
    copyImage: (dataUrl) => ipcRenderer.invoke("functions:copy-image", dataUrl),
    runAction: (action) => ipcRenderer.invoke("functions:run-action", action),
    openWindowsUtility: id => ipcRenderer.invoke('functions:utility-open', id),
    chooseWindowsUtility: id => ipcRenderer.invoke('functions:utility-choose', id),
    chooseProgram: () => ipcRenderer.invoke("functions:choose-program"),
    openProgram: (id) => ipcRenderer.invoke("functions:open-program", id),
    reverseEngineerInstallations: () => ipcRenderer.invoke('reverse-engineer:installations'),
    captureTab: (tab) => ipcRenderer.invoke("functions:capture-tab", tab),
    chooseFunctionFolder: purpose => ipcRenderer.invoke('function-workflows:choose-folder', purpose),
    inspectFunctionWindow: request => ipcRenderer.invoke('function-workflows:inspect', request),
    startFunction: workflow => ipcRenderer.invoke('function-workflows:start', workflow),
    functionRunState: () => ipcRenderer.invoke('function-workflows:state'),
    stopFunction: id => ipcRenderer.invoke('function-workflows:stop', id),
    softwareRuntime: () => ipcRenderer.invoke("dashboard:software-runtime"),
    prepareDependencyUpdate: (name, profile) => ipcRenderer.invoke('dependencies:prepare', { name, profile }),
    approveDependencyUpdate: ticket => ipcRenderer.invoke('dependencies:apply', { ticket, approved: true }),
    cancelDependencyUpdate: ticket => ipcRenderer.invoke('dependencies:cancel', ticket),
    prepareGitHubPublication: () => ipcRenderer.invoke('github-publication:prepare'),
    validateGitHubSelection: request => ipcRenderer.invoke('github-publication:validate', request),
    commitGitHubSelection: request => ipcRenderer.invoke('github-publication:commit', request),
    pushGitHubCommit: request => ipcRenderer.invoke('github-publication:push', request),
    pullGitHubUpdates: () => ipcRenderer.invoke('github-publication:pull'),
    githubPublicationState: () => ipcRenderer.invoke('github-publication:state'),
    openGitHubPublicationLog: () => ipcRenderer.invoke('github-publication:log'),
    startMediaManager: () => ipcRenderer.invoke("media-manager:start"),
    mediaManagerStatus: () => ipcRenderer.invoke("media-manager:status"),
    ...browserControls('viewer-browser','browser-window:new'),
    researchBrowser: browserControls('research-browser','research-browser:new'),
    readResearchFallback: id => ipcRenderer.invoke('web-research:readFallback',id),
    reelsBrowser: browserControls('reels-browser','reels-browser:new'),
    reelsState: () => ipcRenderer.invoke('reels:state'),
    webBackground: enabled => ipcRenderer.invoke('web-research:background',enabled),
    readWebResearchBrowser: id => ipcRenderer.invoke('web-research:read',id),
    discoverReels: value => ipcRenderer.invoke('reels:discover',value),
    reelsAccountControls: value => ipcRenderer.invoke('reels:controls',value),
    startReels: value => ipcRenderer.invoke('reels:start',value),
    pauseReels: () => ipcRenderer.invoke('reels:pause'),
    resumeReels: value => ipcRenderer.invoke('reels:resume',value),
    cancelReels: () => ipcRenderer.invoke('reels:cancel'),
    clearReelsCache: () => ipcRenderer.invoke('reels:clear'),
    inspectViewerBrowser: () => ipcRenderer.invoke('viewer-browser:inspect'),
    viewerBrowserSource: id => ipcRenderer.invoke('viewer-browser:source',id),
    startBrowserWorkflow: value => ipcRenderer.invoke('viewer-browser:startWorkflow',value),
    browserTool: value => ipcRenderer.invoke('viewer-browser:browserTool',value),
    browserWorkflowState: () => ipcRenderer.invoke('viewer-browser:workflowState'),
    cancelBrowserWorkflow: value => ipcRenderer.invoke('viewer-browser:cancelWorkflow',value),
    resumeBrowserWorkflow: value => ipcRenderer.invoke('viewer-browser:resumeWorkflow',value),
    clearBrowserWorkflowMedia: () => ipcRenderer.invoke('viewer-browser:clearWorkflowMedia'),
    placeMediaManager: (placement) => ipcRenderer.invoke("media-manager:place", placement),
    focusMediaManager: () => ipcRenderer.invoke("media-manager:focus"),
    refreshMediaManager: () => ipcRenderer.invoke("media-manager:refresh"),
    onMediaManagerNavigation: (callback) => {
        const listener = () => callback();
        ipcRenderer.on("media-manager:navigation", listener);
        return () => ipcRenderer.removeListener("media-manager:navigation", listener);
    },
    openDriveRoot: (root) => ipcRenderer.invoke("dashboard:open-drive-root", root),
    scanDriveFolders: (root) => ipcRenderer.invoke("dashboard:scan-drive", root),
    driveFolderScanStatus: (id) => ipcRenderer.invoke("dashboard:drive-scan-status", id),
    cancelDriveFolderScan: (id) => ipcRenderer.invoke("dashboard:cancel-drive-scan", id),
    openAppFolder: () => ipcRenderer.invoke("dashboard:open-app-folder"),
    pickUploadFiles: (options) => ipcRenderer.invoke("uploads:choose", options),
    chooseImageOutputFolder: () => ipcRenderer.invoke("image-generation:choose-output"),
    chooseHashAuditFolders: () => ipcRenderer.invoke("hash-auditor:choose-folders"),
    chooseStorageLibraryParent: () => ipcRenderer.invoke("storage-library:choose-parent"),
    openStorageLibrary: id => ipcRenderer.invoke("storage-library:open", id),
    chooseFolderReviewFolder: () => ipcRenderer.invoke("folder-review:choose-folder"),
    exportHashAudit: (scope, mode) => ipcRenderer.invoke("hash-auditor:export", scope, mode),
    chooseImageManagerFolder: purpose => ipcRenderer.invoke("image-manager:choose-folder", purpose),
    revealManagedImage: id => ipcRenderer.invoke("image-manager:reveal", id),
    saveGif: (value) => ipcRenderer.invoke('gif:save', value),
    chooseGifOutputFolder: () => ipcRenderer.invoke('gif:choose-output'),
    useGifStorageLibrary: () => ipcRenderer.invoke('gif:use-library'),
    revealGif: (id) => ipcRenderer.invoke('gif:reveal', id),
    chooseFaceInputs: (options) => ipcRenderer.invoke("faces:choose-inputs", options),
    readFaceInputs: (ticket) => ipcRenderer.invoke("faces:read-inputs", ticket),
    releaseFaceInputs: (ticket) => ipcRenderer.invoke("faces:release-inputs", ticket),
    saveFaceFolder: (selection) => ipcRenderer.invoke("faces:save-folder", selection),
    exportResetInventory: () => ipcRenderer.invoke("maintenance:export"),
    prepareAppReset: () => ipcRenderer.invoke("maintenance:prepare-reset"),
    exportAppBackup: () => ipcRenderer.invoke("maintenance:backup"),
    prepareBackupImport: () => ipcRenderer.invoke("maintenance:prepare-import"),
    importAppBackup: (ticket, confirmation) => ipcRenderer.invoke("maintenance:import", { ticket, confirmation }),
    backupImportStatus: () => ipcRenderer.invoke("maintenance:import-status"),
    recoverBackupImport: () => ipcRenderer.invoke("maintenance:recover-import"),
    resetAppData: (ticket, confirmation, keepImageManager = false, options) => ipcRenderer.invoke("maintenance:reset", { ticket, confirmation, keepImageManager, ...(options ? {options} : {}) }),
    onResetResult: (callback) => {
        const listener = (_event, result) => callback(result);
        ipcRenderer.on("maintenance:result", listener);
        return () => ipcRenderer.removeListener("maintenance:result", listener);
    },
});
