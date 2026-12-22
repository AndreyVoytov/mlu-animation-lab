const paths = {
  link: 'M10 13a5 5 0 0 0 7 .5l3.1-3.1A5 5 0 0 0 13 3.3l-1.9 1.9 M14 11a5 5 0 0 0-7-.5l-3.1 3.1a5 5 0 1 0 7.1 7.1l1.9-1.9',
  group: 'M9 4a3.5 3.5 0 1 0 .01 0M2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M16 4a3.5 3.5 0 0 1 0 7m2 2a5 5 0 0 1 4 5v2',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  back:'M20 12H4m7-7-7 7 7 7',
  close:'M6 6l12 12M6 18 18 6',
  down:'M5 9l7 7 7-7',
  right:'M9 5l7 7-7 7',
  eye:'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hidden:'M3 3l18 18M5.3 5.8C3.2 7.3 2 10 2 12c2.5 5.3 7 8.4 13.6 6.7M9.5 5c6.4-1.6 10.8 2.8 12.5 7l-2.5 3.5M10 10a3 3 0 0 0 4 4',
  bones:'M16 6a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0ZM3 18a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0ZM8 7a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0ZM7 16l2.5-6.5M13 7l3-.5M8 17l10-8.5',
  layers:'m2 8 10-5 10 5-10 5Zm0 4 10 5 10-5M2 16l10 5 10-5',
  crown:'m3 6 5 5 4-7 4 7 5-5-2 11H5L3 6ZM6 20h12',
  minus:'M5 12h14', plus:'M5 12h14M12 5v14',
  flip:'M12 3v3m0 4v4m0 4v3M8 6 2 18h6ZM16 6l6 12h-6Z',
  grid:'M4 4h16v16H4ZM12 4v16M4 12h16',
  expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  undo:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  play:'M6 4Q6 2 8 3l13 8q1.5 1 0 2L8 21Q6 22 6 20Z',
  pause:'M5 4q0-1 1-1h3q1 0 1 1v16q0 1-1 1H6q-1 0-1-1ZM14 4q0-1 1-1h3q1 0 1 1v16q0 1-1 1h-3q-1 0-1-1Z',
  prev:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7-11 7Z',
  loop:'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  idle:'M3 12h3l3-7 5 14 3-7h4',
  walk:'M14 3a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0ZM4 10l4-4 5 2 3 4 4-1M13 8l-3 6 5 2 1 5M10 14l-3 4-5 1',
  attack:'M4 20l5-5m-4-2 6 6m1-3 8-9V3l-4 .5-9 9M3 17l4 4',
  hurt:'M13 2 4 14h7l-1 8 10-12h-7Z',
  death:'M8 20v-3a8 8 0 1 1 8 0v3H8ZM11 18v2m2-2v2M8 11a1 1 0 1 0 2 0 1 1 0 1 0-2 0m6 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  chop:'M5 20 17 4m-7 2 3-3 7 5-4 6-8-6Z',
  mine:'M5 20 17 4M5 5Q15 1 21 15L12 8Z'
}

export function icon(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
}

export function setIcon(button, name, label) {
  button.innerHTML = icon(name)
  button.title = label
  button.setAttribute('aria-label', label)
}
