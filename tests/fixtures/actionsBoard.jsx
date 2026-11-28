import './workspaceControlsBackend';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../src/App';
import { getBoard, ACTIONS_KEY } from '../../src/actionsBoard';
import '../../src/styles.css';
import '../../src/components/WorkspaceControls.css';

window.actionsQA = { getBoard, key: ACTIONS_KEY, failSave: false, imports: [], downloads: [] };
const setItem = Storage.prototype.setItem;
Storage.prototype.setItem = function(key, value) {
  if (key === ACTIONS_KEY && window.actionsQA.failSave) throw Error('Synthetic storage full; draft kept.');
  return setItem.call(this, key, value);
};
const originalFetch = window.fetch;
window.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (url.pathname !== '/workspaces/actions/import') return originalFetch(input, options);
  const file = options.body.get('file'); window.actionsQA.imports.push(file.name);
  const value = { title: file.name.replace(/\.[^.]+$/, ''), text: await file.text(), notice: 'Text-only fixture import; review before saving.' };
  return new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
};
const createURL = URL.createObjectURL;
URL.createObjectURL = blob => { if (blob.type === 'application/json') blob.text().then(text => window.actionsQA.downloads.push(JSON.parse(text))); return createURL(blob); };
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
