// أيقونات Life OS: ستايل خاص — خط حبر واضح + شكل لبني مُزاح (duotone offset).
// كل أيقونة 24×24. الـ fill اللبني بيعطي الهوية، والخط بياخد لون العنصر (currentColor).
const S = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const SKY = 'fill="var(--sky-tint)" stroke="none"';

export const ICON = {
  today: S(`<rect x="7" y="9" width="13" height="7" ${SKY}/><path d="M3 18h18"/><path d="M6.5 18a5.5 5.5 0 0 1 11 0"/><path d="M12 6V3.5M5.6 9.6 4 8M18.4 9.6 20 8"/>`),
  tasks: S(`<rect x="9" y="5" width="12" height="5" ${SKY}/><path d="M4 6.5l1.6 1.6L8.5 5"/><path d="M11 7h9M11 12h9M11 17h9"/><path d="M4.5 12h2M4.5 17h2"/>`),
  mic: S(`<rect x="10" y="4" width="7" height="11" ${SKY}/><rect x="8.5" y="3" width="7" height="11" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>`),
  workout: S(`<rect x="9" y="9" width="10" height="7" ${SKY}/><path d="M2.5 12h19M5.5 8v8M8.5 6.5v11M15.5 6.5v11M18.5 8v8"/>`),
  more: S(`<rect x="12" y="12" width="9" height="9" ${SKY}/><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>`),
  gear: S(`<rect x="11" y="11" width="9" height="9" ${SKY}/><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>`),
  plus: S(`<path d="M12 5v14M5 12h14"/>`),
  close: S(`<path d="M6 6l12 12M18 6 6 18"/>`),
  back: S(`<path d="M9 5l7 7-7 7"/>`),
  play: S(`<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>`),
  pause: S(`<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>`),
  next: S(`<path d="M15 6l-6 6 6 6"/>`),
  prev: S(`<path d="M9 6l6 6-6 6"/>`),
  check: S(`<path d="M5 12.5l4.5 4.5L19 7.5"/>`),
  water: S(`<path d="M8 13a5 5 0 0 0 10 0c0-3-5-8-5-8" ${SKY}/><path d="M12 3.5S6.5 9.5 6.5 13.5a5.5 5.5 0 0 0 11 0C17.5 9.5 12 3.5 12 3.5z"/>`),
  moon: S(`<rect x="11" y="10" width="9" height="9" ${SKY}/><path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"/>`),
  sunrise: S(`<rect x="7" y="12" width="12" height="6" ${SKY}/><path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v6M9 7l3-3 3 3"/>`),
  flame: S(`<path d="M9 21c-2-1-3-3-3-5.5C6 11 11 9 11 4c3 2 7 6 7 11 0 3-2 5.5-4 6" ${SKY}/><path d="M12 21c-3 0-5-2-5-5 0-4 4-6 4-11 3 2.5 6 6 6 10.5 0 3-2 5.5-5 5.5z"/>`),
  target: S(`<rect x="12" y="12" width="8" height="8" ${SKY}/><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12l7-7M16 5h3v3"/>`),
  chart: S(`<rect x="13" y="8" width="4" height="12" fill="var(--sky-tint)" stroke="none"/><path d="M4 20h16M6 20v-6M11 20V9M16 20V5"/>`),
  wallet: S(`<rect x="12" y="10" width="9" height="7" ${SKY}/><path d="M3.5 6.5h15v13h-15z"/><path d="M3.5 6.5 15 3.5v3M14 12.5h4.5"/>`),
  beads: S(`<circle cx="12" cy="5" r="2" ${SKY}/><circle cx="12" cy="5" r="2"/><circle cx="6" cy="9" r="2"/><circle cx="18" cy="9" r="2"/><circle cx="7.5" cy="15.5" r="2"/><circle cx="16.5" cy="15.5" r="2"/><path d="M12 17.5V21"/>`),
  spark: S(`<rect x="11" y="11" width="9" height="9" ${SKY}/><path d="M11 3v5M11 14v5M3 11h5M14 11h5M6 6l2.5 2.5M13.5 13.5 16 16M6 16l2.5-2.5M13.5 8.5 16 6"/>`),
  bed: S(`<rect x="10" y="9" width="11" height="5" ${SKY}/><path d="M3 18v-11M3 14h18v4M7 11.5a1.5 1.5 0 1 0 0-.01M10 11h11v3"/>`),
  food: S(`<rect x="11" y="10" width="9" height="9" ${SKY}/><path d="M7 3v7a2 2 0 0 0 4 0V3M9 10v11M16 3c-2 2-2 6 0 8v10"/>`),
  timer: S(`<rect x="12" y="11" width="8" height="8" ${SKY}/><circle cx="12" cy="13" r="7.5"/><path d="M12 13V9M9.5 2.5h5"/>`),
  trash: S(`<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>`),
  send: S(`<path d="M20 12H5M10 6l-6 6 6 6"/>`),
  sound: S(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" ${SKY}/><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>`),
  keyboard: S(`<rect x="5" y="9" width="16" height="9" rx="2" ${SKY}/><rect x="3" y="6.5" width="18" height="11" rx="2.5"/><path d="M7 10.5h.01M10 10.5h.01M13 10.5h.01M16 10.5h.01M8 14h8"/>`),
  mute: S(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/>`),
  info: S(`<circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 7.5v.5"/>`),
};
