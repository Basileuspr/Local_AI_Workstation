export function Inferencemonitor(root) {
  const num = root.querySelector('#num');
  const plot = root.querySelector('#plot');

  function show(i) {
    let a = [
      [16, 21, 26, 19, 25, 30, 28, 32, 26, 31, 36, 34],
      [3, 4, 6, 6, 7, 7, 8, 7, 7, 7, 8, 8],
      [120, 95, 90, 100, 105, 78, 82, 80, 75, 90, 71, 68],
    ][i];
    num.textContent = a.at(-1);
    plot.innerHTML =
      '<div class="bars">' +
      a.map((v) => '<i title="' + v + '" style="height:' + (v / Math.max(...a)) * 100 + '%"></i>').join('') +
      '</div>';
    root.querySelectorAll('[data-set]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.set == i));
  }
  root.querySelectorAll('[data-set]').forEach((b) => (b.onclick = () => show(b.dataset.set)));
  show(0);
}
export function Renderqueue(root) {
  root.querySelectorAll('.pause').forEach(
    (b) =>
      (b.onclick = () => {
        b.textContent = b.textContent == 'Pause' ? 'Resume' : 'Pause';
        b.closest('article').style.borderStyle = b.textContent == 'Resume' ? 'dashed' : 'solid';
      }),
  );
  root.querySelectorAll('.first').forEach(
    (b) =>
      (b.onclick = () => {
        root.querySelector('article').before(b.closest('article'));
        b.focus();
      }),
  );
}
export function Colorgrading(root) {
  const grade = root.querySelector('#grade');
  const wipe = root.querySelector('#wipe');
  const look = root.querySelector('#look');
  wipe.oninput = () => (grade.style.width = wipe.value + '%');
  look.onchange = () => (grade.style.filter = look.value);
  look.onchange();
}
export function Promptbuilder(root) {
  const subject = root.querySelector('#subject');
  const lock = root.querySelector('#lock');
  const seed = root.querySelector('#seed');
  const result = root.querySelector('#result');

  function compose() {
    result.textContent = [
      subject.value,
      ...Array.from(root.querySelectorAll('[aria-pressed=true]'), (b) => b.textContent),
    ].join(', ');
  }
  root.querySelectorAll('button').forEach(
    (b) =>
      (b.onclick = () => {
        b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') != 'true');
        compose();
      }),
  );
  subject.oninput = compose;
  lock.onchange = () => (seed.disabled = !lock.checked);
  compose();
}
export function Modelshelf(root) {
  const cap = root.querySelector('#cap');
  const budget = root.querySelector('#budget');
  const msg = root.querySelector('#msg');

  budget.oninput = () => {
    cap.value = budget.value;
    msg.textContent = '';
    root.querySelectorAll('article').forEach((a) => {
      a.hidden = +a.dataset.size > +budget.value;
      a.querySelector('button').onclick = () =>
        (msg.textContent = 'Selected ' + a.querySelector('h2').textContent);
    });
  };
  budget.oninput();
}
export function Researchnotebook(root) {
  const view = root.querySelector('#view');
  const summary = root.querySelector('#summary');
  const notes = root.querySelector('#notes');
  view.onclick = () => {
    notes.hidden = !notes.hidden;
    summary.hidden = !notes.hidden;
    view.textContent = notes.hidden ? 'Show notes' : 'Show summary';
  };
}
export function Conversation(root) {
  const log = root.querySelector('#log');

  root.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    let t = root.querySelector('textarea');
    for (let s of [
      t.value,
      root.querySelector('select').selectedIndex
        ? '① Group filters   ② Soften borders   ③ Keep one main action'
        : 'Group related controls under one heading.',
    ]) {
      let a = root.ownerDocument.createElement('article');
      a.textContent = s;
      log.append(a);
    }
    t.value = '';
    t.focus();
  };
}
export function Runtimepreferences(root) {
  const size = root.querySelector('#size');
  const ctx = root.querySelector('#ctx');
  const check = root.querySelector('#check');
  const estimate = root.querySelector('#estimate');
  ctx.oninput = () => {
    size.value = 2 ** ctx.value;
    estimate.textContent = '';
  };
  check.onclick = () => (estimate.textContent = size.value / 8192 + ' GiB at 128 KiB per token');
}
export function Commandfinder(root) {
  const query = root.querySelector('#query');
  const commands = root.querySelector('#commands');
  const chosen = root.querySelector('#chosen');

  let items = Array.from(commands.children);
  items.forEach((b) => (b.onclick = () => (chosen.textContent = 'Preview · ' + b.textContent)));
  query.oninput = () => {
    items.forEach((b) => (b.hidden = !b.textContent.toLowerCase().includes(query.value.toLowerCase())));
    chosen.textContent = items.every((b) => b.hidden) ? 'No commands found' : '';
  };
  query.onkeydown = (e) => {
    if (e.key == 'Enter') items.find((b) => !b.hidden)?.click();
  };
}
export function Audiotimeline(root) {
  const wave = root.querySelector('#wave');
  const scrub = root.querySelector('#scrub');
  const timecode = root.querySelector('#timecode');
  const cue = root.querySelector('#cue');
  const marks = root.querySelector('#marks');

  scrub.oninput = () => {
    timecode.value = scrub.value + ' / 60 s';
    root.querySelectorAll('i').forEach((b, i) => (b.style.opacity = i / 64 < scrub.value / 60 ? 1 : 0.28));
  };
  scrub.oninput();
  cue.onclick = () => {
    let b = root.ownerDocument.createElement('button'),
      s = scrub.value;
    b.textContent = s + ' s';
    b.onclick = () => {
      scrub.value = s;
      scrub.oninput();
    };
    marks.append(b);
  };
}
export function Favorite(root) {
  const button = root.querySelector('.sample');
  button.onclick = () => {
    const saved = button.getAttribute('aria-pressed') === 'true';
    button.setAttribute('aria-pressed', !saved);
    button.textContent = saved ? '✦ Favorite' : '✓ Saved';
  };
}
