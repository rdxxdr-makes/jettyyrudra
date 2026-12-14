const paths = {
  bell: '<path d="M18.5 10a6.5 6.5 0 1 0-13 0c0 5-2.5 5-2.5 7h18c0-2-2.5-2-2.5-7ZM10 20a2.6 2.6 0 0 0 4 0M12 2v1"/>',
  ring: '<path d="M18 10a6 6 0 0 0-12 0c0 5-2.5 5-2.5 7h17C20.5 15 18 15 18 10Zm-8 10q2 2 4 0M2 8q0-3 3-5m14 0q3 2 3 5"/>',
  settings:
    '<path d="M9.4 4.4 10 2h4l.6 2.4 2 .9 2.3-1.2 2.9 3-1.3 2.1.8 2 .7.2v2l-2.1.9-.8 2.1 1 2-2.9 2.6-2.2-1-1.5.6-.6 1.4h-3l-.8-2-1.8-.7-2 1L2.5 17l1.2-1.9-.8-1.7L2 13v-2l1.8-1 .7-2L3 6l2.6-2.3L8 5z"/><circle cx="12" cy="12" r="3.5"/>',
  tune: '<path d="M4 7h4m4 0h8M4 17h8m4 0h4"/><circle cx="10" cy="7" r="2.5"/><circle cx="14" cy="17" r="2.5"/>',
  laptop:
    '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 18h20v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3Zm13-.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5"/>',
  water:
    '<path fill="#57b9ff" stroke="#259bfa" d="M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12Z"/><path stroke="white" d="M8.5 14q0 2 2 3"/>',
  cup: '<path stroke="#b8632b" d="M17 9h2a3 3 0 0 1 0 6h-2"/><path fill="#ffc478" stroke="#c4763a" d="M3 8h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5Z"/><path d="M6 2v2m4-2v2m4-2v2" stroke="#c4763a"/>',
  stretch:
    '<g stroke="#9268de" stroke-width="2.3"><circle cx="12" cy="5" r="2.4" fill="#b99af6"/><path d="M4 6q8 9 16 0m-8 5v4m-5 6 5-6 5 6"/></g>',
  play: '<path fill="currentColor" d="M7 4.5a1 1 0 0 1 1.5-.8L20 11.1q1 .9 0 1.8L8.5 20.3a1 1 0 0 1-1.5-.8Z"/>',
  pause: '<path stroke-width="3.5" d="M8 5v14m8-14v14"/>',
  repeat: '<path d="m15 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h12M9 22l-4-4 4-4m12-1v1a4 4 0 0 1-4 4H5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  mini: '<rect x="2" y="4" width="20" height="16" rx="3"/><rect x="11" y="11" width="8" height="6" rx="1" fill="currentColor" stroke="none"/>',
  done: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  edit: '<path d="m4 16 12-12q2-2 4 0t0 4L8 20l-5 1Zm10-10 4 4"/>',
  delete: '<path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 2 1h8q2 0 2-1l1-14m-9 4v7m4-7v7"/>',
  arrow: '<path d="M5 19 19 5M6 5h13v13"/>',
  shield: '<path d="M12 2Q7 5 4 5v6q0 7 8 11 8-4 8-11V5q-3 0-8-3Zm-3.5 9.5 2.5 2.6 5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export function icon(name, size = 19) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    paths[name] +
    '</svg>'
  );
}
export function fillIcons(scope = document) {
  for (const el of scope.querySelectorAll('[data-icon]'))
    el.innerHTML = icon(el.dataset.icon, el.dataset.size || 19);
}
