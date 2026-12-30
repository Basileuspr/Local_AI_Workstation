import { inks, sets } from './atlasStyles';

// Keep routes and CSS in source. Saved profiles only select known keys.
export const layouts = {
  studio: ['Studio', 'top', ['generate', 'images', 'image-editor', 'workflows']],
  dashboard: ['Dashboard', 'cards', ['dashboard', 'queue', 'testing-lab', 'info-center']],
  chat: ['Chat', 'bottom', ['chats', 'library', 'knowledge', 'memory']],
  'Inference monitor': ['Inference monitor', 'cards', ['testing-lab', 'dashboard', 'queue', 'chats']],
  'Render queue': ['Render queue', 'bottom', ['queue', 'generate', 'workflows', 'images']],
  'Color grading': ['Color grading', 'right', ['image-editor', 'images', 'review', 'image-manager']],
  'Prompt builder': ['Prompt builder', 'top', ['generate', 'characters', 'lora', 'queue']],
  'Model shelf': ['Model shelf', 'cards', ['testing-lab', 'chats', 'lora', 'dashboard']],
  'Research notebook': [
    'Research notebook',
    'right',
    ['web-system', 'knowledge', 'document-editor', 'coordinator'],
  ],
  Conversation: ['Conversation', 'bottom', ['chats', 'memory', 'coordinator', 'library']],
  'Runtime preferences': ['Runtime preferences', 'right', ['dashboard', 'tools', 'testing-lab', 'info-center']],
  'Command finder': ['Command finder', 'search', ['tools', 'coordinator', 'actions', 'info-center']],
  'Audio timeline': ['Audio timeline', 'bottom', ['audio', 'sound-mixer', 'local-files', 'converter']],
};
export const defaults = { ink: 'Workstation colors', Buttons: '', Surfaces: '', Motion: '' };
const pick = (options, value, fallback = '') =>
  typeof value === 'string' && Object.hasOwn(options, value) ? value : fallback;
export function treatments(value) {
  const result = { ink: pick(inks, value?.ink, defaults.ink) };
  for (const k of Object.keys(sets)) result[k] = pick(sets[k], value?.[k]);
  return result;
}
export function normalizeAtlas(value) {
  if (!value || typeof value !== 'object') return null;
  const clean = { ...treatments(value), layout: pick(layouts, value.layout) };
  return clean.layout || clean.ink !== defaults.ink || clean.Buttons || clean.Surfaces || clean.Motion
    ? clean
    : null;
}

// Apply layout geometry only to the matching real tools. Split panes retain their own sizing.
const layoutCSS = {
  studio:
    '#app .image-studio-layout{gap:var(--ui-space);max-width:1480px} #app .image-studio-controls{padding:var(--ui-space);background:var(--bg-card);border-radius:var(--ui-radius)}',
  dashboard:
    '#app .dashboard-grid{grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:var(--ui-space)}',
  chat: '#app .chat-conversation .message{max-width:min(100%,860px);gap:var(--ui-space)}',
  Conversation:
    '#app .message.user{flex-direction:row-reverse} #app .message.assistant .content{background:var(--bg-card);border-radius:var(--ui-radius);padding:var(--ui-space)}',
  'Inference monitor':
    '@container workspace (min-width:1000px){#app .workspace-panes:not(.split-chat) .tl-layout:not(.tl-history-layout){grid-template-columns:minmax(0,2fr) minmax(0,3fr)}}',
  'Render queue':
    '#app .prompt-queue>*{max-width:1280px} #app .queue-job{padding:var(--ui-space);border-inline-start:4px solid var(--accent)}',
  'Color grading':
    '@container workspace (min-width:960px){#app .workspace-panes:not(.split-chat) .ie-workspace{grid-template-columns:minmax(0,1fr) 330px;gap:var(--ui-space)}}',
  'Prompt builder':
    '#app .image-studio-controls textarea{min-height:9em} @container workspace (min-width:960px){#app .workspace-panes:not(.split-chat) .image-studio-layout{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}',
  'Model shelf':
    '#app .testing-lab .tl-form{grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:var(--ui-space)}',
  'Research notebook':
    '@container workspace (min-width:1050px){#app .workspace-panes:not(.split-chat) .vault-workspace:not(.vault-workspace-expanded){grid-template-columns:200px minmax(0,1fr) 330px}}',
  'Runtime preferences':
    '#app .dashboard-grid{grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));gap:10px}',
  'Command finder': '#app .atlas-dock input{flex:1 0 170px;max-width:420px}',
  'Audio timeline': '#app .audio-columns{grid-template-columns:minmax(0,1fr);gap:var(--ui-space)}',
};
export function liveCSS(value, reduced) {
  const atlas = normalizeAtlas(value);
  if (!atlas) return '';
  // Keep tools whose shape or color conveys data outside of action-button styling.
  const scopes = [
    '.workspace-navigation',
    '.atlas-dock',
    '#sidebar-header',
    '.appearance-footer',
    '.pane',
    '.appearance-dialog',
    '.de-dialog',
    '.atlas-profiles',
    '.sidebar-utilities',
    '.sidebar-group-list',
    '.im-dialog',
    '.character-dialog',
    '.visual-review-dialog',
    '.image-request-editor',
    '.iterate-dialog',
    '.workspace-info-dialog',
    '.face-help-dialog',
    '.app-update-dialog',
    '.collection-dialog',
    '.chat-rename-dialog',
    '.save-image-prompts-dialog',
    '.reset-confirmation',
    '.folder-space-dialog',
  ];
  const protectedControls = [
    ':disabled',
    ':empty',
    '[role="switch"]',
    '[role="slider"]',
    '[role="separator"]',
    '[aria-haspopup]',
    '[aria-pressed=true]',
    '[aria-selected=true]',
    '[aria-current]',
    '.navigation-toggle',
    '.disclosure-trigger[aria-expanded=true]',
    '.workspace-info-trigger',
    '.setting-hint-button',
    '.piano-key',
    '.dp-accent button',
    '.paint-colors button',
    '.de-paper button',
    '.de-style',
    '.de-style-preview',
    ':has(img,canvas,video)',
    '.gallery-item',
    '.im-image',
    '.im-name',
    '.chat-image-open',
    '.face-thumb',
    '.gif-thumbnail',
    '.gif-frame-preview',
    '.generate-reference-preview',
    '.character-tile-image',
    '.match-card',
    '.paint-handle',
    '.paint-canvas-handle',
    '.paint-palette button',
    '.code-blackboard-toolbar button',
    '.emoji-grid button',
    '.emoji-launch',
    '.workspace-info-button',
    '.image-info-button',
    '.workstation-clock',
    '.de-quick .de-button',
    '.image-viewer-arrow',
    '.paint-tool',
    '.paint-swatch',
    '.sm-muted',
    '.sm-solo',
    '.sm-record-button',
    '.sm-playing',
    '[class*="danger"]',
    '[class*="delete"]',
    '[class*="remove"]',
    '[class*="icon"]',
    '[class*="close"]',
    '[class*="resize"]',
    '[class*="slider"]',
    '[class*="color"]',
    '[aria-label]:not([class])',
    '[aria-label]:has(>svg:only-child)',
  ];
  const button = `#app :is(${scopes.join(',')}) button:not(${protectedControls.join(',')})`;
  const panels = [
    '.pane-content > section:not(.design-workspace,.document-editor)',
    '.image-library-content',
    '.workflow-mode-tabs',
    '.workflow-mode-panel > section',
    '.generation-workspace',
    '#image-studio',
    '.character-studio',
    '.audio-workspace',
    '.sm-workspace',
    '.sm-master',
    '.sm-recorder',
    '.sm-channel',
    '.design-heading',
    '.de-ribbon',
    '.queue-job',
    '.audio-speech',
    '.audio-transcription',
    '.image-studio-controls',
    '.message.assistant .content',
    '.dashboard-card',
    '.info-center-card',
    '.sl-example',
    '.function-launcher',
    '.functions-editor',
    '.appearance-preview',
    '.dp-apply-panel',
    '.dp-preview-panel',
    '.da-shell',
    '.atlas-dock',
    '.workspace-navigation',
    '.tools-toolbar',
    '.sidebar-shell #sidebar',
  ];
  const surface = `#app :is(${panels.join(',')})`;
  const styles = [layoutCSS[atlas.layout] || ''];
  if (atlas.Buttons) {
    if (['Pill', 'Corner cut', 'Inset key', 'Soft tint', 'Ghost'].includes(atlas.Buttons)) {
      styles.push(`${button} :is(small,span,strong,b,em,code){color:inherit}`);
    }
    styles.push(`${button}{${sets.Buttons[atlas.Buttons]};max-width:100%;overflow-wrap:anywhere}
 ${button}[aria-expanded=true]{outline:2px solid var(--accent);outline-offset:1px}
 ${button}:focus-visible{outline:2px solid var(--text);outline-offset:2px;clip-path:none}`);
  }
  if (atlas.Surfaces) {
    styles.push(`${surface}{${sets.Surfaces[atlas.Surfaces]}}`);
    // Fixed menus and media overlays must stay relative to the window.
    if (atlas.Surfaces === 'Frost')
      styles.push(
        '#app :is(.workspace-navigation,.sidebar-shell #sidebar,.pane-content > section:not(.design-workspace),.pane-content > div,.workflow-mode-panel > section){backdrop-filter:none}',
      );
  }
  if (atlas.Motion && !reduced) {
    const tone = ['Sweep', 'Round over'].includes(atlas.Motion)
      ? 'background-color:var(--accent-dim);color:var(--accent)'
      : atlas.Motion === 'Bloom'
        ? 'background:var(--bg-card)'
        : '';
    styles.push(`@media(prefers-reduced-motion:no-preference){
 ${button}{transition:transform .3s,box-shadow .3s,letter-spacing .3s,border-radius .3s,background-color .3s}
 ${button}:is(:hover,:focus-visible){${sets.Motion[atlas.Motion]};${tone}}}`);
  }
  return styles.join('\n');
}
