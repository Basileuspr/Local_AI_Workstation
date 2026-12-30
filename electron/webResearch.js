const {redactSecrets}=require('./redactSecrets');

// Named read-only fallback. The user chooses and navigates the Browser page.
// No JS, cookies, account fields, URLs or selectors are accepted from a model.
function createWebResearch({browser, researchBrowser, request}) {
    async function readPage(browser,id) {
        if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw Error('Select a current research request.');
        const initial=browser.state();const url=new URL(initial.url);
        if(url.protocol!=='https:'||url.username||url.password||[...url.searchParams.keys()].some(k=>/token|secret|password|signature|session|authorization|api.?key|csrf|cookie/i.test(k)||/^(sig|key|code|state|nonce|auth|jwt|ticket|sso)$/i.test(k)))throw Error('Choose a public HTTPS page with a stable address.');
        const text=await browser.researchExcerpt();
        const current=browser.state();
        if(current.selected!==initial.selected || current.url!==initial.url || current.activeTabId!==initial.activeTabId || current.revision!==initial.revision)
            throw Error('The browser document changed during capture.');
        return request('/web-system/research/'+id+'/browser-page',{
            url:initial.url,title:redactSecrets(initial.title||url.hostname).slice(0,300),text:redactSecrets(text).slice(0,8000),
        });
    }
    return {
        background:enabled=>{if(typeof enabled!=='boolean')throw Error('Choose enable or disable monitoring.');return request('/web-system/background',{enabled});},
        read:id=>readPage(browser,id),
        readFallback:id=>readPage(researchBrowser,id),
    };
}
module.exports={createWebResearch};
