const fs = require("node:fs/promises");
const path = require("node:path");
const { containedAsset } = require("./security");

const CHIMERA_ENTRY = "app://chimera/index.html";
const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".wasm": "application/wasm",
    ".woff2": "font/woff2", ".otf": "font/otf", ".gz": "application/gzip",
};

// The synth uses root-relative URLs for its worklet, engine, fonts and dictionary.
// Serve just those files on a separate origin. Never expose Documents as a file server.
async function chimeraResponse(value, documents, devUrl = null) {
    const url = new URL(value);
    const name = url.pathname.slice(1);
    if (value !== "app://chimera/" + name ||
        !/^(?:index\.html|workstation\.js|assets\/[\w-]+\.(?:js|css|wasm)|fonts\/[\w-]+\.(?:otf|woff2)|data\/cmudict\.txt\.gz)$/.test(name)) {
        return new Response(null, { status: 404 });
    }
    const root = path.join(documents, "Chimera", "app", "dist");
    const headers = {
        "Content-Type": types[path.extname(name)],
        "Content-Security-Policy": "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors app://local" + (devUrl ? " " + devUrl : ""),
        "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
    };
    try {
        if (name === "workstation.js") return new Response(await fs.readFile(path.join(__dirname, "chimeraFrame.js")), { headers });
        const file = containedAsset(root, name);
        if (name !== "index.html") return new Response(await fs.readFile(file), { headers });
        const html = await fs.readFile(file, "utf8");
        return new Response(html.replace("</body>", '<script src="/workstation.js"></script></body>'), { headers });
    } catch {
        if (name === "index.html") {
            return new Response('<!doctype html><title>CHIMERA unavailable</title><script src="/workstation.js"></script>', { headers });
        }
        return new Response(null, { status: 404 });
    }
}

module.exports = { CHIMERA_ENTRY, chimeraResponse };
