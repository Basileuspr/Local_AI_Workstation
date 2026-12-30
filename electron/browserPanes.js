const path = require('node:path');
const {createViewerBrowser} = require('./viewerBrowser');
const {createBrowserProfiles} = require('./browserProfiles');
const {createWorkflowStore} = require('./browserWorkflowStore');

function createBrowserPanes({profileDirectory, workflowDirectory, profileRegistry=createBrowserProfiles(profileDirectory), ...options}) {
    const store=createWorkflowStore(workflowDirectory);
    const reelsDirectory=path.join(profileDirectory,'reels-browser');
    const reelsProfiles=createBrowserProfiles(reelsDirectory,{reelsFrom:profileRegistry});
    return {
        viewerBrowser:createViewerBrowser({...options,profileDirectory,profileRegistry,workflowStore:store}),
        reelsBrowser:createViewerBrowser({...options,profileDirectory:reelsDirectory,profileRegistry:reelsProfiles,
            reelsPane:true,workflowStore:store.transient()}),
    };
}

const PAGE_ACTIONS=['start','state','place','navigate','command','clearData','profiles','createProfile','selectProfile',
    'createTab','selectTab','closeTab','shortcut','setTabSettings'];
const BROWSER_ACTIONS=[...PAGE_ACTIONS,'inspect','source','startWorkflow','browserTool','workflowState',
    'cancelWorkflow','resumeWorkflow','clearWorkflowMedia','releaseWorkflowMedia'];

// Only the main desktop can control the Reels page. Extra windows keep their
// own restricted controllers, even when opened from a Reels account profile.
function registerBrowserPaneIpc({ipcMain,trustedDesktop,viewerBrowser,reelsBrowser,browserWindows,reelsAnalyzer,repaint}) {
    function register(channel,actions,reels) {
        for(const action of actions)ipcMain.handle(channel+':'+action,async(event,value)=>{
            const main=trustedDesktop(event);
            const browser=main ? (reels?reelsBrowser:viewerBrowser) : !reels && browserWindows?.controller(event);
            if(!browser || (!main && !browserWindows.allows(action)))return {error:'Desktop access required.'};
            if(reels && !['state','place','profiles'].includes(action) && reelsAnalyzer.busy())
                return {error:'Wait for Reels to finish or pause before changing its account page.'};
            try {
                const result=await browser[action](value);
                if(action==='place' && result)repaint?.();
                return result;
            }catch(error){return {error:error.message};}
        });
    }
    register('viewer-browser',BROWSER_ACTIONS,false);
    register('reels-browser',PAGE_ACTIONS,true);
    for(const reels of [false,true])ipcMain.handle(reels?'reels-browser:new':'browser-window:new',async event=>{
        const browser=trustedDesktop(event) ? (reels?reelsBrowser:viewerBrowser) : !reels && browserWindows?.controller(event);
        if(!browser || !browserWindows)return {error:'Desktop access required.'};
        try{return await browserWindows.open(browser);}catch(error){return {error:error.message};}
    });
}
module.exports={createBrowserPanes,registerBrowserPaneIpc};
