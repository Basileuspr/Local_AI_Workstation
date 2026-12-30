const path = require('node:path');
const {createViewerBrowser} = require('./viewerBrowser');
const {createBrowserProfiles} = require('./browserProfiles');
const {createWorkflowStore} = require('./browserWorkflowStore');

function createBrowserPanes({profileDirectory, workflowDirectory, profileRegistry=createBrowserProfiles(profileDirectory), ...options}) {
    const store=createWorkflowStore(workflowDirectory);
    const reelsDirectory=path.join(profileDirectory,'reels-browser');
    const researchDirectory=path.join(profileDirectory,'research-browser');
    const reelsProfiles=createBrowserProfiles(reelsDirectory,{reelsFrom:profileRegistry});
    return {
        viewerBrowser:createViewerBrowser({...options,profileDirectory,profileRegistry,workflowStore:store}),
        reelsBrowser:createViewerBrowser({...options,profileDirectory:reelsDirectory,profileRegistry:reelsProfiles,
            pane:'reels-analyzer',workflowStore:store.transient()}),
        researchBrowser:createViewerBrowser({...options,profileDirectory:researchDirectory,
            profileRegistry:createBrowserProfiles(researchDirectory,{research:true}),pane:'web-system',workflowStore:store.transient()}),
    };
}

const PAGE_ACTIONS=['start','state','place','navigate','command','clearData','profiles','createProfile','selectProfile',
    'createTab','selectTab','closeTab','shortcut','setTabSettings'];
const BROWSER_ACTIONS=[...PAGE_ACTIONS,'inspect','source','startWorkflow','browserTool','workflowState',
    'cancelWorkflow','resumeWorkflow','clearWorkflowMedia','releaseWorkflowMedia'];

// Only the main desktop controls the embedded guests. Extra windows use
// viewer-browser channels restricted to their own controller.
function registerBrowserPaneIpc({ipcMain,trustedDesktop,viewerBrowser,reelsBrowser,researchBrowser,browserWindows,reelsAnalyzer,repaint}) {
    function register(channel,actions,controller,newWindow) {
        const standalone=channel==='viewer-browser';
        const resolve=(event,main)=>main ? controller : standalone && browserWindows?.controller(event);
        for(const action of actions)ipcMain.handle(channel+':'+action,async(event,value)=>{
            const main=trustedDesktop(event);
            const browser=resolve(event,main);
            if(!browser || (!main && !browserWindows.allows(action)))return {error:'Desktop access required.'};
            if(channel==='reels-browser' && !['state','place','profiles'].includes(action) && reelsAnalyzer.busy())
                return {error:'Wait for Reels to finish or pause before changing its account page.'};
            try {
                const result=await browser[action](value);
                if(action==='place' && result)repaint?.();
                return result;
            }catch(error){return {error:error.message};}
        });
        ipcMain.handle(newWindow,async event=>{
            const browser=resolve(event,trustedDesktop(event));
            if(!browser || !browserWindows)return {error:'Desktop access required.'};
            try{return await browserWindows.open(browser);}catch(error){return {error:error.message};}
        });
    }
    register('viewer-browser',BROWSER_ACTIONS,viewerBrowser,'browser-window:new');
    register('reels-browser',PAGE_ACTIONS,reelsBrowser,'reels-browser:new');
    register('research-browser',PAGE_ACTIONS,researchBrowser,'research-browser:new');
}
module.exports={createBrowserPanes,registerBrowserPaneIpc};
