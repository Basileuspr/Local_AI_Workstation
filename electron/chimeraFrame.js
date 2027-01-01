// Runs only inside the cross-origin instrument. No Electron or backend access.
(() => {
    const host = location.ancestorOrigins[0];
    const report = status => parent.postMessage('chimera:' + status, host);
    const root = document.getElementById('root');
    if (!root) return report('missing');

    let active = false, volume = 0, output;
    function applyMix() {
        if (!output) return;
        const ctx = output.context;
        output.gain.value = active ? volume : 0;
        const change = active ? ctx.resume() : ctx.suspend();
        change.catch(() => report('audio-error'));
    }
    window.addEventListener('message', event => {
        if (event.source !== parent || event.origin !== host || event.data?.type !== 'chimera:mix') return;
        const mix = event.data;
        if (typeof mix.active !== 'boolean' || !Number.isFinite(mix.volume)) return;
        active = mix.active;
        volume = Math.min(1, Math.max(0, mix.volume));
        applyMix();
    });

    // The app mounts after its WASM has loaded. Keep its own volume and recording
    // tap intact and apply Workstation's output level only to the speaker path.
    const mounted = new MutationObserver(() => {
        const engine = window.__chimeraEngine;
        if (!engine && !root.querySelector('.boot-error')) return;
        mounted.disconnect();
        if (!engine?.onReady) return report('failed');
        engine.onReady(() => {
            const { ctx, master } = engine;
            if (!ctx || !master) return report('audio-error');
            if (output?.context === ctx) return;
            try {
                output = ctx.createGain();
                master.disconnect(ctx.destination);
                master.connect(output).connect(ctx.destination);
                applyMix();
                report('started');
            } catch {
                report('audio-error');
            }
        });
        report('ready');
    });
    mounted.observe(root, { childList: true });
})();
