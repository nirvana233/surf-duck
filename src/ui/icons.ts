const icons = {
  infinity:
    '<path d="M12 12c-2.6-4-4.3-5.6-6.6-5.6a5.6 5.6 0 0 0 0 11.2C11 17.6 13 6.4 18.6 6.4a5.6 5.6 0 0 1 0 11.2C16.3 17.6 14.6 16 12 12Z" stroke-width="3.8" fill="none" transform="translate(2,2) scale(.833)"/>',
  sound:
    '<path d="M3 9q0-1 1-1h3l5-4q1.2-.8 1.2.8v14.4q0 1.6-1.2.8l-5-4H4q-1 0-1-1Z"/><path d="M16.6 8.5c2 2.2 2 4.8 0 7M19.4 5.5q6 6.5 0 13" fill="none" stroke-width="2.4"/>',
  silent:
    '<path d="M3 9q0-1 1-1h3l5-4q1.2-.8 1.2.8v14.4q0 1.6-1.2.8l-5-4H4q-1 0-1-1Z"/><path d="m17 9 5 6m0-6-5 6" fill="none" stroke-width="2.6"/>',
  settings:
    '<path fill-rule="evenodd" d="M9.7 1h4.6l.8 2.8 1.85.8 2.46-1.5 3.05 3.3L21 9l.5 1.4 2.3.7v3l-2.5 1-.8 1.8 1.2 2.4-3.15 2.8-2.48-1.47-1.63.59L13.9 24H9.4l-.75-2.7-1.8-.8-2.48 1.3-2.94-3.1 1.45-2.56-.64-1.65L0 13.7V10l2.55-.94.77-1.62-1.33-2.63 3.18-2.58 2.43 1.5 1.46-.53ZM12 7.6a4.65 4.65 0 1 0 0 9.3 4.65 4.65 0 0 0 0-9.3Z" stroke="none"/>',
  play: '<path d="M4.5 4.3c0-2.2 1.9-3.2 3.8-2.1l12.5 7.5q2.8 2.3 0 4.5L8.3 21.7c-1.9 1.1-3.8.1-3.8-2.1Z"/>',
  pause:
    '<rect x="5" y="3.5" width="5.4" height="17" rx="1.75"/><rect x="14" y="3.5" width="5.4" height="17" rx="1.75"/>',
  right: '<path d="m8.5 5 7 7-7 7" fill="none" stroke-width="4"/>',
  left: '<path d="m15.5 5-7 7 7 7" fill="none" stroke-width="4"/>',
  close: '<path d="m5.5 5.5 13 13m0-13-13 13" fill="none" stroke-width="4.2"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 11V7.5a5 5 0 0 1 10 0V11" fill="none" stroke-width="3"/><path d="M12 15v2.5" stroke="#76a6cc" stroke-width="2.8"/>',
  check: '<path fill="none" d="m3.5 12.5 5.3 5.3 11.8-12" stroke-width="4.3"/>',
  star: '<path d="M11 2.2q1-2 2 0l2.5 5.4 6 .7q2 .2.5 1.9l-4.4 4.2 1.2 6q.3 2-1.7 1l-5.1-3-5.1 3q-2 1-1.7-1l1.2-6L2 10.2Q.5 8.5 2.5 8.3l6-.7Z"/>',
  bolt: '<path d="M12 1.7h7l-5.2 8h5.5L8.6 22.4l2.6-9H5Z" stroke-width="2.5"/>',
  home: '<path d="M1.6 11.2 11.3 2q.7-.7 1.4 0l9.7 9.2q1.1 1.4-.6 1.4H20v7.9q0 1.4-1.4 1.4H15v-7H9v7H5.4Q4 22 4 20.5v-7.9H2.2q-1.7 0-.6-1.4Z"/>',
  redo: '<path d="M4 10a8.3 8.3 0 1 1 .9 6M4 4v6h6" fill="none" stroke-width="3.4"/>',
  share: '<path d="M4 13v6q0 2 2 2h12q2 0 2-2v-6M12 15V3m-5 5 5-5 5 5" fill="none" stroke-width="2.9"/>',
  flag: '<path d="M4 22V2q4.2-2 8 0t8 0v11q-4 2-8 0t-8 0" stroke-width="2"/>',
  music:
    '<path d="M9 16V6l11-3v11M9 9l11-3" fill="none" stroke-width="2.7"/><ellipse cx="6" cy="17.7" rx="3.8" ry="3.1"/><ellipse cx="17.2" cy="15" rx="3.8" ry="3.1"/>',
  hand: '<path d="M9.3 14.4V4a1.6 1.6 0 1 1 3.2 0v6.1l1.2-.4q1.7-.4 2.3 1l1-.2q1.6-.2 2.2 1l1 .2q1.6.4 1.5 2.6l-.9 4.8q-.4 2.1-2.1 2.3H12q-1.5 0-2.3-1.1l-5.2-6.5q-1.3-2.4 1.5-2.6Z"/>',
}
export type Icon = keyof typeof icons
export function icon(name: Icon) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">' +
    icons[name] +
    '</svg>'
  )
}
export function paintIcons(parent: ParentNode) {
  parent
    .querySelectorAll<HTMLElement>('[data-icon]')
    .forEach((n) => (n.innerHTML = icon(n.dataset.icon as Icon)))
}
