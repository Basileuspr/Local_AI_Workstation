export const pages = [
  {
    name: 'Inference monitor',
    category: 'Models',
    tip: 'Switch the metric to compare sample runs.',
    css: '',
    body: `
<div class="row">
<button data-set="0">Tokens / s</button>
<button data-set="1">VRAM · GB</button>
<button data-set="2">Latency · ms</button>
</div>
<div class="grid">
<article>
<small>LAST SAMPLE</small>
<h1 id="num">
</h1>
<div id="plot">
</div>
</article>
<article>
<small>SESSION</small>
<h2>Atlas 8B</h2>
<p>Quantization · Q4</p>
<p>Context · 8,192</p>
<progress value="62" max="100">
</progress>
<p>62% of context used</p>
</article>
</div>`,
  },
  {
    name: 'Render queue',
    category: 'Creation',
    tip: 'Pause a sample job or change its priority.',
    css: '',
    body: `<article>
<div class="row">
<h2>Mountain study</h2>
<span>71%</span>
</div>
<progress value="71" max="100">
</progress>
<div class="row">
<button class="pause">Pause</button>
<button class="first">Prioritize ↑</button>
</div>
</article>
<article>
<div class="row">
<h2>Material tests</h2>
<span>25%</span>
</div>
<progress value="25" max="100">
</progress>
<div class="row">
<button class="pause">Pause</button>
<button class="first">Prioritize ↑</button>
</div>
</article>
<article>
<div class="row">
<h2>Color pass</h2>
<span>0%</span>
</div>
<progress value="0" max="100">
</progress>
<div class="row">
<button class="pause">Pause</button>
<button class="first">Prioritize ↑</button>
</div>
</article>`,
  },
  {
    name: 'Color grading',
    category: 'Creation',
    tip: 'Drag the divider across a procedural landscape.',
    css: '\n.scene{height:310px;position:relative;container-type:inline-size;overflow:hidden;border-radius:var(--ui-radius)}.scene div{position:absolute;inset:0;background:linear-gradient(159deg,transparent 65%,#122740 65%),linear-gradient(23deg,#245470 36%,transparent 36%),linear-gradient(142deg,transparent 52%,#438198 52%),radial-gradient(circle at 68% 33%,#fff7bc 0 9%,transparent 9.2%),linear-gradient(#42488f,#ff9983 55%,#ffe890);background-size:100cqw 100%}#grade{width:46%;border-right:3px solid white}',
    body: `<div class="scene">
<div>
</div>
<div id="grade">
</div>
</div>
<label>Original ↔ Graded <input type="range" id="wipe" value="46">
</label>
<select aria-label="Grade" id="look">
<option value="sepia(.85)">Desert print</option>
<option value="grayscale(1)">Silver</option>
<option value="hue-rotate(135deg)">Infrared</option>
</select>`,
  },
  {
    name: 'Prompt builder',
    category: 'Creation',
    tip: 'Select tags to assemble a prompt and lock the seed.',
    css: '',
    body: `<article>
<label>Subject<input id="subject" value="Observatory on a cliff">
</label>
<div class="row">
<button aria-pressed="false">Blue hour</button>
<button aria-pressed="false">Fog</button>
<button aria-pressed="false">35 mm</button>
<button aria-pressed="false">Gouache</button>
<button aria-pressed="false">Rim light</button>
<button aria-pressed="false">Wide angle</button>
</div>
<label>
<input type="checkbox" id="lock"> Fixed seed</label>
<input aria-label="Seed" type="number" id="seed" value="2718" disabled>
</article>
<article>
<small>COMPOSED PROMPT</small>
<p id="result">
</p>
</article>`,
  },
  {
    name: 'Model shelf',
    category: 'Models',
    tip: 'Filter by memory budget and choose a local model.',
    css: '',
    body: `<label>Available memory · <output id="cap">12</output> GB<input type="range" id="budget" min="4" max="24" value="12">
</label>
<div class="grid">
<article data-size="3">
<small>QUICK CHAT</small>
<h2>Swift 3B</h2>
<p>3 GB</p>
<button>Choose</button>
</article>
<article data-size="6">
<small>GENERAL</small>
<h2>Atlas 8B</h2>
<p>6 GB</p>
<button>Choose</button>
</article>
<article data-size="10">
<small>WRITING</small>
<h2>Quill 14B</h2>
<p>10 GB</p>
<button>Choose</button>
</article>
<article data-size="22">
<small>REASONING</small>
<h2>Peak 32B</h2>
<p>22 GB</p>
<button>Choose</button>
</article>
</div>
<p role="status" id="msg">
</p>`,
  },
  {
    name: 'Research notebook',
    category: 'Chat',
    tip: 'Expand sources and switch between summary and notes.',
    css: '',
    body: `<article>
<h2>How should a queue signal progress?</h2>
<button id="view">Show notes</button>
<p id="summary">Pair a progress bar with a numeric value. Keep the job name visible when paused.</p>
<textarea hidden id="notes" aria-label="Notes">Check the paused state with color disabled.</textarea>
</article>
<details>
<summary>01 / Progress states</summary>
<p>Queued, running, paused, finished and failed each need a text label.</p>
</details>
<details>
<summary>02 / Keyboard navigation</summary>
<p>Return focus to the job after reprioritizing.</p>
</details>`,
  },
  {
    name: 'Conversation',
    category: 'Chat',
    tip: 'Send a local sample message and change the response style.',
    css: '#log article:nth-child(even){background:var(--user-bubble);margin-left:15%}',
    body: `<div id="log" aria-live="polite">
<article>Which detail should we explore?</article>
</div>
<form>
<textarea required aria-label="Message">Show me a calmer layout.</textarea>
<div class="row">
<select aria-label="Style">
<option>Brief</option>
<option>Checklist</option>
</select>
<button class="primary">Send sample ↑</button>
</div>
</form>`,
  },
  {
    name: 'Runtime preferences',
    category: 'Settings',
    tip: 'Adjust context and expand advanced controls.',
    css: '',
    body: `<article>
<label>Context window · <output id="size">8192</output> tokens<input id="ctx" type="range" min="10" max="17" value="13">
</label>
<label>
<input type="checkbox" checked> Stream responses</label>
<label>
<input type="checkbox"> Keep model loaded</label>
</article>
<details>
<summary>Advanced sampling</summary>
<label>Temperature<input type="number" step=".1" min="0" max="2" value="0.7">
</label>
<label>Stop sequence<input placeholder="Optional">
</label>
</details>
<button class="primary" id="check">Estimate KV cache</button>
<p id="estimate">
</p>`,
  },
  {
    name: 'Command finder',
    category: 'Settings',
    tip: 'Search commands and press Enter to preview the first match.',
    css: '#commands button{width:100%;text-align:left;margin:3px 0}',
    body: `<input type="search" id="query" aria-label="Find command" placeholder="Try model or image…">
<article id="commands">
<button>Choose model</button>
<button>Compare models</button>
<button>Open image editor</button>
<button>New image prompt</button>
<button>New conversation</button>
<button>Toggle focus mode</button>
<button>Inspect queue</button>
</article>
<output id="chosen">
</output>`,
  },
  {
    name: 'Audio timeline',
    category: 'Creation',
    tip: 'Scrub a sample waveform or mark a cue point.',
    css: '#wave .bars{align-items:center;gap:2px}',
    body: `<article>
<div id="wave">
<div class="bars">
<i style="height:15%">
</i>
<i style="height:24.17485008628506%">
</i>
<i style="height:50.56148909876271%">
</i>
<i style="height:74.66533258117113%">
</i>
<i style="height:21.868676495925673%">
</i>
<i style="height:94.67690106635638%">
</i>
<i style="height:63.396242995205405%">
</i>
<i style="height:50.59212454574412%">
</i>
<i style="height:65.21225025762661%">
</i>
<i style="height:20.55485387292061%">
</i>
<i style="height:17.91230454788728%">
</i>
<i style="height:32.738537525649534%">
</i>
<i style="height:26.789305268767503%">
</i>
<i style="height:79.03863061161952%">
</i>
<i style="height:50.61563554371075%">
</i>
<i style="height:69.69965779692146%">
</i>
<i style="height:90.5777069943008%">
</i>
<i style="height:16.43325494642693%">
</i>
<i style="height:64.6182544625969%">
</i>
<i style="height:36.95249411761668%">
</i>
<i style="height:17.92531677381001%">
</i>
<i style="height:33.62241943648026%">
</i>
<i style="height:27.687113119822303%">
</i>
<i style="height:63.57137915824271%">
</i>
<i style="height:80.7294520281814%">
</i>
<i style="height:27.733719209948546%">
</i>
<i style="height:94.35817058199144%">
</i>
<i style="height:54.9683604164568%">
</i>
<i style="height:47.37938312476815%">
</i>
<i style="height:48.93759466911172%">
</i>
<i style="height:16.321828719460463%">
</i>
<i style="height:28.420946737657175%">
</i>
<i style="height:45.14573501041384%">
</i>
<i style="height:34.39648936712289%">
</i>
<i style="height:89.47296757892197%">
</i>
<i style="height:47.84762975112405%">
</i>
<i style="height:73.07754920166512%">
</i>
<i style="height:82.48515221513902%">
</i>
<i style="height:17.75460281032036%">
</i>
<i style="height:51.08126720715983%">
</i>
<i style="height:23.798877766973057%">
</i>
<i style="height:20.751037393884513%">
</i>
<i style="height:51.044561162563156%">
</i>
<i style="height:28.436198701694067%">
</i>
<i style="height:74.91677364254593%">
</i>
<i style="height:82.63057627265769%">
</i>
<i style="height:33.14765843340852%">
</i>
<i style="height:89.51471175660863%">
</i>
<i style="height:45.34787893391298%">
</i>
<i style="height:40.85690601998752%">
</i>
<i style="height:31.321311715988713%">
</i>
<i style="height:15.515875069669542%">
</i>
<i style="height:45.187877570008055%">
</i>
<i style="height:54.45233604213417%">
</i>
<i style="height:42.56926562665946%">
</i>
<i style="height:95.80922086802677%">
</i>
<i style="height:42.91872751553103%">
</i>
<i style="height:72.93505317340274%">
</i>
<i style="height:71.1032637850255%">
</i>
<i style="height:20.018886600723345%">
</i>
<i style="height:34.82748982704082%">
</i>
<i style="height:17.943424199748268%">
</i>
<i style="height:31.280130816673754%">
</i>
<i style="height:66.15907451047097%">
</i>
</div>
</div>
<input aria-label="Position" type="range" id="scrub" max="60" value="12">
<div class="row">
<output id="timecode">
</output>
<button id="cue">+ Mark cue</button>
</div>
</article>
<div class="row" id="marks">
</div>`,
  },
];
