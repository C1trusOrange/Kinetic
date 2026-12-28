// Inline SVG art for the UI: weapon silhouettes, HUD glyphs, the KINETIC logo, movement-tip
// diagrams and procedural map card art. Everything is generated in code (no external assets).

import { mulberry32 } from '../core/utils.js';
import { hashString, mixHex, luminance } from './dom.js';

const ico = (vb, body, cls = '') =>
  `<svg class="ico ${cls}" viewBox="${vb}" fill="currentColor" aria-hidden="true">${body}</svg>`;

// ------------------------------------------------------------------------------------ weapons
// Side silhouettes, muzzle pointing right, viewBox 0 0 80 28.
/** Side silhouettes traced from the weapon models (muzzle right); one even-odd path per gun. */
const traced = d => `<path fill-rule="evenodd" d="${d}"/>`;

const WEAPON_BODY = {
  pistol: traced('M56 .2L57.4 .5L59 3.3L59 5.8L58.3 7.1L52.6 7.1L52.6 8.9L51.6 9.1L50.7 10L40.7 11.1L39.9 15L37 16.2L33.7 15.2L32.5 19.2L31.6 24.6'
    + 'L31.8 25.9L30.9 26.5L30.5 27.8L24.4 26.2L24 24.6L26.9 16.9L27.9 12.3L24.5 9.6L23.3 7.2L22 7.4L21 6.4L21 2.6L21.9 1.7L32.7 2'
    + 'L33.6 1L34.6 1L34.8 1.4L55.3 1.4zM39.1 11.3L37.8 11.7L38.1 14.4L39 14zM35.7 11.7L34.8 11.8L34.2 13.9L36.7 14.9L36.1 13.7'
    + 'L36.1 11.8z'),
  glock: traced('M28 .2L48.3 .2L50.3 .8L50.9 1.8L53.8 1.3L54.7 2.5L54.7 4.4L53.8 5.6L52.2 5.4L51.5 6.2L50.2 6.2L50.1 7.2L49.2 8.5L44.8 9.5'
    + 'L44.3 13.7L41.2 15L38.1 14.1L36.9 17.9L35.9 24L36.1 25L37.2 26.1L34.7 27.8L31.7 27.1L29.5 25.9L29.2 25.3L29.7 24.5L28.7 24.4'
    + 'L28.3 23.9L31.1 16L32.1 11.4L29.4 9.3L27 6.2L25.8 5.7L25.3 4.6L25.3 1.7L27 .4zM43.6 9.7L42.2 9.9L42 11.6L42.5 13.1L43.4 12.7z'
    + 'M39.8 10.3L39.3 10.4L38.5 12.9L41.1 13.7L40.3 12L40.3 10.3z'),
  rifle: traced('M41.8 1.8L42.4 2.1L42.5 5.8L44.1 5.9L45.2 6.7L45.5 6.3L59.5 6.3L60.4 6.8L69.7 6.5L69.9 7.3L71.5 7.3L79.1 6.3L79.3 10.1L69.9 9.5'
    + 'L69.7 10.2L60.4 9.9L59.5 11.1L45.5 11.1L45.2 10.7L44.5 11.5L43 11.9L42.8 12.5L40.9 12.5L38.2 13.3L40 23L39.7 24.4L40.5 24.7'
    + 'L40.1 25.9L36.4 25.2L35.7 24.6L34.1 16.3L33 17L30.1 25.8L29.2 26.2L25.6 25L25.4 24.2L30 13.8L26.7 13.9L21.6 11.9L20.7 10.8'
    + 'L13.4 12L1.6 15.7L.7 15.1L1.2 6.5L1.9 5.6L10.6 6.8L20.7 6.8L21.1 6.1L22.9 5.5L41.4 5.8z'),
  shotgun: traced('M75.6 5L76.3 5L76.9 6.1L79.3 5.9L79.3 9.3L70.7 9.1L71.2 10.4L70.5 11.6L56.9 11.5L56.7 12.2L55.8 12.4L44.8 12.4L44.1 12.2'
    + 'L43.9 11.5L34.7 11.9L34.5 13.6L32.2 14.7L30.1 23.6L29.6 24.1L25.3 22.9L28.6 13L28.9 12.6L29.7 12.7L29.6 11.8L24.2 11.3L21.5 10.5'
    + 'L14 11.8L7.3 14.1L6.2 13.7L1.9 14.8L1.2 15.5L.7 15.3L1.2 7.2L20 6.8L30.5 5.5L42.3 6.2L42.5 5.8L74.4 5.8z'),
  sniper: traced('M27.1 4.2L28.3 4.2L28.5 4.9L37.4 4.7L37.6 7.8L33.3 7.8L33.3 9.5L75 10.1L77.7 9.4L79.3 10.4L79.3 11.7L77.5 12.6L75.2 12L54.2 12.1'
    + 'L52.7 12.4L51.6 14.5L49.1 14.2L33.9 14.6L33.7 16.7L33 17.5L29.9 17.7L29.4 17.2L29.3 16L28.2 16.3L26.2 23.4L25.4 23.8L22.3 22.7'
    + 'L25.2 15L24 15.4L20.4 15.2L1.3 16.7L.7 16.1L1.1 8.9L2.1 8.2L2.8 8.5L6.6 7.7L9.3 7.7L12.7 7.8L14.6 8.5L15.5 9.6L22.1 9.5L22.1 7.8'
    + 'L16.3 7.8L16 5.2L26.9 4.9zM23.7 7.9L23.6 9.5L31.8 9.5L31.8 7.9zM4 10.3L3.4 14.6L20.8 13.5L19.2 12.2L17.6 12.3L17.1 11.4z'
    + 'M24.1 12.6L24.2 13L29.2 13L29.2 12.6z'),
  smg: traced('M40.6 .3L41.3 .6L41 4L40.3 3.6zM29.6 4.1L46.2 4.1L46.4 5L46.9 5.1L59.8 6.7L70.5 7.1L74.4 6.5L74.6 10.7L68.4 10.4L59.2 10.8'
    + 'L59 23.9L58.4 25.2L57.2 25.4L55 25.2L54.4 23.9L54.4 11.4L51.1 11.7L48.5 13.8L46.7 13.8L48.5 26.8L45.6 27.4L44.4 27.2L44.5 25'
    + 'L43.2 14.2L42.1 13.9L41.8 16L39.2 17.1L36.2 27.4L35.3 27.8L30.5 26.2L35.2 14.1L31.1 13.9L30.2 12.7L25.4 12.2L24.2 12.7L23.7 11.6'
    + 'L8.5 11.8L7.5 12.5L7.2 16.9L7.8 17.7L7.7 18.4L6.3 19.1L5.4 18.2L6 16.6L6.5 12.2L6.2 10.8L6.7 9.9L8 9.7L8.7 10.6L23.7 10.3'
    + 'L23.9 5.3L24.3 4.9L29.4 4.6zM40.8 13.9L39.7 14L39.8 15.6L40.7 15.4z'),
  rail: traced('M33.8 5.3L34.4 5.5L34.5 8.7L48.6 8.7L49.3 7.8L51.2 7.9L51.8 8.7L56.7 8.7L57.4 7.8L58.2 7.7L58.7 8.1L59.3 7.8L59.9 8.7L64.8 8.7'
    + 'L65.5 7.8L66.3 7.7L66.8 8.1L67.4 7.8L68.1 8.7L72.9 8.7L73.6 7.8L74.2 8.1L74.7 7.7L75.5 7.8L76.2 8.7L78.9 8.4L79.2 9.6L77.8 9.8'
    + 'L77.8 10.6L79 10.6L79.3 11.5L78.8 12.1L76.2 11.7L75.5 12.6L74.7 12.7L73.6 12.6L72.9 11.7L68.1 11.7L67.4 12.6L66.6 12.7L65.5 12.6'
    + 'L64.8 11.7L59.9 11.7L59.3 12.6L58.7 12.3L58.5 12.7L57.4 12.6L56.7 11.7L51.8 11.7L51.2 12.6L50.6 12.3L50.4 12.7L49.3 12.6'
    + 'L48.3 11.7L48.1 13.9L35.9 13.9L35.7 13.3L32.5 13.9L32.6 19.5L28.8 19.7L28.8 15.5L28 15.7L25.9 22.5L24.9 22.7L22.7 22.1L22.3 21.4'
    + 'L25.2 14.1L21.5 13.5L12.1 13.8L2.8 13.2L2.6 15.8L.9 16.2L.9 9L2.9 9L2.8 12.1L3.2 12.2L17.7 12.7L14.1 12.6L13 11.2L14 9.4L21.2 9'
    + 'L21.5 10.6L22.1 9.9L24.8 8.7L33.5 8.9z'),
  rocket: traced('M36.9 1.4L37.5 1.6L37.8 5.8L49.4 5.8L49.6 4.5L51.3 4.5L51.5 5.8L66.3 5.5L66.8 6.5L72.8 7L78.8 9.6L79.2 10.2L72.7 12.9L67 13.3'
    + 'L66.3 14.7L65.7 14.3L52.1 14.3L52.1 25.1L51.9 25.8L51 26.2L49.2 26L48.7 24.9L48.9 14.3L34.8 14.3L33.5 16.5L33.3 18.2L31.4 19'
    + 'L30.5 18.9L28.8 26.2L28 26.7L24.2 25.6L27.1 16.8L24.5 16.7L22.8 14.3L21.6 14.3L21.2 15.5L12.4 15.6L11.9 14.3L9.5 14.3L9.3 13.9'
    + 'L5.6 13.5L.9 15.2L.7 4.6L1.2 4.4L3.3 5.7L5.5 6.3L14.5 5.8L14.7 4.5L16.4 4.5L16.6 5.8L23.3 5.8L23.9 4.6L25.7 4.6L26.4 5.8'
    + 'L35.7 5.8L35.7 4.7L36.7 4.5z'),
  arc: traced('M31.1 .9L31.7 1.2L31.8 6.1L33.3 6.2L35.4 7.8L35.4 12.6L32.5 14.6L35.9 14.8L36.3 16.1L40 16.3L40 12.1L39.5 11.9L39.5 11.3'
    + 'L35.8 11.3L35.6 9.6L39.5 9.4L39.5 8.8L40 8.6L40.2 4L40.9 4.5L40.9 8.6L41.8 8.6L41.8 4.5L42.1 4L42.7 4.2L42.7 8.6L43.2 8.8'
    + 'L43.2 9.4L49.6 9.4L51.7 7.8L53.4 8.9L55.4 8L57 8.9L59.2 8.2L60.7 9L62.8 8.4L63.7 9L64.9 8.7L65.1 9.4L69.8 9.5L70.6 7.7L72.7 6.8'
    + 'L74.8 7.9L75.4 9.6L79 9.7L79.3 10.7L75.4 11L74.9 12.6L72.8 13.8L70.5 12.9L69.8 11.1L65.1 11.3L64.9 11.9L63.8 11.6L62.9 12.2'
    + 'L60.8 11.6L59.1 12.5L57.1 11.7L55.3 12.7L53.3 11.8L51.4 12.9L49.3 17L48.1 17.4L48.5 25.9L47 27.1L44.9 25.8L45.3 17.8L41.4 18.1'
    + 'L36 17.7L36 23.2L32.1 23.4L31.9 16.1L31.5 16L31 18.5L29.1 19.2L28.3 19L26.5 26.7L25.3 27.1L21.7 26L24.8 16.9L22 16.7L20.3 14.1'
    + 'L17.6 14.6L17.4 14.1L14.1 14.1L13 13.1L12.7 14.3L11.8 14.3L11.6 13.9L3.3 13.9L2 12.3L1.9 11.5L.9 11.1L.7 10.1L1.9 9.1L1.9 8.3'
    + 'L3.3 6.4L4.4 6.4L4.6 6.8L11.6 6.8L11.8 6.4L12.7 6.4L13 7.3L13.2 5.8L30.7 6.2zM43.3 11.3L42.7 12.1L42.7 16.5L45.4 16.2L45.8 15.6'
    + 'L48.3 15.8L50.2 12.1L49.6 11.3zM41 12.1L40.8 16.4L41.9 16.5L41.8 12.1z'),
  gale: traced('M33.8 .2L34.4 .4L34.6 5L44.5 5L45 4.5L46 5L46.8 4.7L46.9 .8L47.6 .5L48 4.7L48.8 4.9L48.8 7.3L61.2 6.2L65.4 4.9L70.9 1L71.3 1.6'
    + 'L71.1 19.8L70.3 19.7L70.2 18.5L64.8 15.3L60.5 14.3L48.5 13.4L52 16.9L53.3 16.7L54.4 17.7L54.4 19.4L53.3 20.3L51.6 20L51 18.1'
    + 'L47.2 14.5L44.9 16.5L38.4 16.5L39.5 18.4L39.5 24.5L39.1 26.3L37 27.4L35 26.3L34.6 24.6L34.6 18.4L35.8 16.5L33.6 16.5L33.2 18.1'
    + 'L31.1 18.8L30.1 18.6L27.8 27.7L23 26.8L22.7 25.9L23.1 25.7L26.1 16.4L23.9 16.4L23.2 16L22.8 15L21.1 14.9L18.3 14.8L17.7 15.9'
    + 'L16.4 15.9L16.2 14.6L11.4 13.7L10.9 15.9L8.9 15.9L8.7 9.9L10.9 9.7L11.1 12.3L16.2 13.4L15.9 11.5L15 11L14.9 10.3L15.9 9.4'
    + 'L16.2 8.4L16.4 5.1L17.7 5.1L19.9 6.5L21.9 5.4L24.5 6.5L27.2 4.5L28 4.9L28 4.1L28.5 3.7L32.1 3.6L32.9 4.1L32.9 5L33.5 5z'),
  drum: traced('M38.8 .3L39.4 .5L39.2 4.2L38.6 4zM37.1 4.8L44.5 5.2L47.7 6.2L48.5 5.4L67.3 5.4L68.2 6L68.4 7L76.4 6.1L76.6 10.7L68.2 10.1'
    + 'L67.2 10.8L63.5 10.8L63.5 12.5L62.8 12.7L62.6 13.4L47.8 13.4L47.6 12.3L46.6 12.8L42.9 12.9L44.8 14.4L45.9 18.5L44.8 21.8'
    + 'L41.5 24.3L37.4 24.3L34.2 21.9L33 18.4L33.6 15.7L33 16.2L30.3 27.4L29.4 27.8L25.1 26.8L24.7 26.1L25.2 25.6L28.8 14.3L30 14.2'
    + 'L29.9 13.1L26.6 13.2L22.5 12.6L21.1 11.2L15.4 12.2L6.3 14.8L5.3 15.8L4.1 15.8L3.4 15.1L4 6.8L4.7 6.1L22.8 6.5L28.1 5zM31.2 13.1'
    + 'L31.2 14.6L32.5 14.9L32 13.1zM42.4 14L42.3 14.9L41.5 15.4L40.7 16.9L41.1 17.7L40.7 19.3L42.3 21.3L42.3 22.1L43.8 20.9L42.9 21.1'
    + 'L42 19.5L42.9 18.4L44.5 18.9L44.7 18.3L44.5 17.3L42.9 17.8L42 16.7L42.9 15.1L43.8 15.3zM36.5 14.1L35.2 15L36.7 15.7L36.7 17.2'
    + 'L36.1 17.6L38 17.6L38.5 16.7L39.8 16.5L40.3 15.7L37.5 15.6zM36.3 18.6L36.7 18.9L36.7 20.5L35.2 21.2L36.5 22.1L37.3 20.7L38.8 21'
    + 'L39 22.8L38.6 23.1L40.4 23.1L39.7 22.2L40.5 20.9L39.9 19.7L38.4 19.4L38 18.6z'),
  // Kestrel: recurve bow drawn on its side, string and a nocked arrow
  bow:
    '<path d="M6 13h66v1.6H6z"/><path d="M72 11.4l6 2.4-6 2.4z"/><path d="M6 11.6l4 2.2-4 2.2z"/>'
    + '<path d="M36 2c-5 0-7 2-6.4 4.6l1 5h4l.6-4.4C35.6 5.8 37 4.6 40 4.4z"/><path d="M36 26c-5 0-7-2-6.4-4.6l1-5h4l.6 4.4c.4 1.4 1.8 2.6 4.8 2.8z"/>'
    + '<path d="M29.8 11.6h6v4.8h-6z"/><path d="M39.6 4.2l-14 9.8 14 9.8-.6.8-15-10.6 15-10.6z"/>',
  // Ion Blade: sabre with a knuckle bow (left) and a curved blade (right)
  sword:
    '<path d="M2 11.8h15v3.6H2z"/><path d="M17 8.4h2.6v10.4H17z"/><path d="M17.6 17.4C14 21.6 6 21.4 2.6 15h2.2c3 4 8.6 4.2 11.4 1.2z"/>'
    + '<path d="M19.6 11.6C40 13.6 60 11.6 78.6 5.4 62 15.8 40 17.8 19.6 15.8z"/>',
};

const EXTRA_BODY = {
  grenade:
    '<circle cx="40" cy="16" r="8.4"/><path d="M36.5 4.6h7V8.6h-7z"/><path d="M43.5 5.4h8l1.4 3.2-9.4 1.2z"/>'
    + '<circle cx="34" cy="6" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  melee:
    '<path d="M6 13.4L48 6.6l24 6.6-24 7.4z"/><path d="M6 12.4h4v3.6H6z"/><path d="M0 11.4h6v5.6H0z"/>',
  fall: '<path d="M34 3h12v11h9L40 27 25 14h9z"/>',
  ringout: '<path d="M34 3h12v11h9L40 27 25 14h9z"/>',
  splat:
    '<path d="M40 2l3.6 7.6 8-4-2.4 8.4 8.6 .6-6.4 5.6 5.6 6.4-8.4-1.4-1 8.6-5.6-6.6-5.6 6.6-1-8.6-8.4 1.4 5.6-6.4-6.4-5.6 8.6-.6-2.4-8.4 8 4z"/>',
  vortex: '<circle cx="40" cy="14" r="4.2"/><path d="M40 1.6a12.4 12.4 0 0 1 12.4 12.4h-3.6A8.8 8.8 0 0 0 40 5.2z"/><path d="M40 26.4A12.4 12.4 0 0 1 27.6 14h3.6a8.8 8.8 0 0 0 8.8 8.8z"/>',
  static: '<path d="M44 1L31 15.6h7.6L36 27l13-16h-7.6z"/>',
  kinetic: '<circle cx="40" cy="14" r="5"/><path d="M40 1.6l3.6 5.2h-7.2zM40 26.4l-3.6-5.2h7.2zM27.6 14l5.2-3.6v7.2zM52.4 14l-5.2 3.6v-7.2z"/>',
  smoke: '<path d="M31 23a6 6 0 0 1-.8-11.8A8 8 0 0 1 46 9.8 6.4 6.4 0 0 1 47.4 23z"/>',
  explosion:
    '<path d="M40 1l4.6 8.6 9.6-3.4-3.4 9.6L60 20l-10 2.4 2 9.6-10-5-10 5 2-9.6L20 20l9.2-4.2-3.4-9.6 9.6 3.4z" transform="scale(.86) translate(6 -1)"/>',
  slam: '<path d="M35 1h10v11h7L40 22 28 12h7zM14 24h52v3H14z"/>',
  unknown: '<path d="M30 4h20v20H30z"/>',
};

/** Weapon side-silhouette icon (any weapon id incl. grenade / melee / fall / explosion). */
export function weaponIcon(id, cls = '') {
  const body = WEAPON_BODY[id] || EXTRA_BODY[id] || EXTRA_BODY.unknown;
  return ico('0 0 80 28', body, 'w-ico ' + cls);
}

// ------------------------------------------------------------------------------------ hud glyphs
export const ICON = {
  health: ico('0 0 24 24', '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>'),
  armor: ico('0 0 24 24', '<path d="M12 1.6l9.4 3.2v6.6c0 5.2-3.8 9.3-9.4 11-5.6-1.7-9.4-5.8-9.4-11V4.8z"/>'),
  ammo: ico('0 0 24 24', '<path d="M3 21V9l2.4-3L7.8 9v12zM10 21V6l2.4-4L14.8 6v15zM17 21V9l2.4-3L21.8 9v12z" transform="translate(-.4 0)"/>'),
  grenade: ico('0 0 24 24', '<circle cx="11.6" cy="14" r="7.4"/><path d="M9 2.4h5.4v3H9z"/><path d="M14.6 3.4h6l1 2.6-7 .8z"/>'),
  grenadeVortex: ico('0 0 24 24', '<circle cx="12" cy="12" r="2.6"/><path d="M12 2.4a9.6 9.6 0 0 1 9.6 9.6h-2.8A6.8 6.8 0 0 0 12 5.2z"/><path d="M12 21.6A9.6 9.6 0 0 1 2.4 12h2.8a6.8 6.8 0 0 0 6.8 6.8z"/><path d="M12 7.2a4.8 4.8 0 0 1 4.8 4.8h-2.2A2.6 2.6 0 0 0 12 9.4z"/>'),
  grenadeStatic: ico('0 0 24 24', '<path d="M13.8 1.6L5 13.4h5.6L9.2 22.4l9.8-12.6h-5.8z"/>'),
  grenadeKinetic: ico('0 0 24 24', '<circle cx="12" cy="12" r="3.6"/><path d="M12 1.8l2.8 4.2H9.2zM12 22.2L9.2 18h5.6zM1.8 12L6 9.2v5.6zM22.2 12L18 14.8V9.2z"/>'),
  grenadeSmoke: ico('0 0 24 24', '<path d="M7 19a4.3 4.3 0 0 1-.6-8.5A5.6 5.6 0 0 1 17.2 9.4 4.7 4.7 0 0 1 17.6 19z"/>'),
  grapple: ico('0 0 24 24',
    '<path d="M4 20l7.4-7.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>'
    + '<path d="M12.4 2.6l9 9-3.4.8-1.4 3.4-3.4-1.2-1.6 1.6-1.8-1.8 1.6-1.6-1.2-3.4 3.4-1.4z"/>'),
  skull: ico('0 0 24 24',
    '<path d="M12 2C7 2 4 5.4 4 9.6c0 2.6 1.2 4.4 3 5.6V19h2v-2h2v2h2v-2h2v2h2v-3.8c1.8-1.2 3-3 3-5.6C20 5.4 17 2 12 2zm-3.4 8.2a1.9 1.9 0 110 3.8 1.9 1.9 0 010-3.8zm6.8 0a1.9 1.9 0 110 3.8 1.9 1.9 0 010-3.8z"/>'),
  head: ico('0 0 24 24', '<path d="M12 2l3 6.6 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21.2l1.5-7L2 9.4l7-.8z"/>'),
  check: ico('0 0 24 24', '<path d="M9.2 16.4L4.8 12l-1.8 1.8 6.2 6.2L21 8.2 19.2 6.4z"/>'),
  arrow: ico('0 0 24 24', '<path d="M8 4l10 8-10 8V4z"/>'),
  back: ico('0 0 24 24', '<path d="M16 4L6 12l10 8v-4l-5-4 5-4z"/>'),
  bolt: ico('0 0 24 24', '<path d="M13.6 1L4.4 13.4h6L9.6 23l10-13H13z"/>'),
  crown: ico('0 0 24 24', '<path d="M2 8l5 4 5-8 5 8 5-4-2 12H4z"/>'),
  bot: ico('0 0 24 24', '<path d="M11 2h2v3h5a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h5zM8 9a1.6 1.6 0 100 3.2A1.6 1.6 0 008 9zm8 0a1.6 1.6 0 100 3.2A1.6 1.6 0 0016 9zM9 15h6v1.6H9zM10 20h4v2h-4z"/>'),
  crosshair: ico('0 0 24 24',
    '<path d="M11 1.5h2v7h-2zM11 15.5h2v7h-2zM1.5 11h7v2h-7zM15.5 11h7v2h-7z"/><circle cx="12" cy="12" r="1.7"/>'
    + '<circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".55"/>'),
};

// ------------------------------------------------------------------------------------ logo
/**
 * The KINETIC wordmark: set in the UI's condensed face (Barlow Condensed ExtraBold Italic, style.css) with a slim
 * accent rule.
 * @param {string} [cls] extra css class
 */
let logoUid = 0;
export function logoSVG(cls = '') {
  const uid = 'lg' + (++logoUid);   // unique ids: url(#id) fails inside a display:none twin
  return `<svg class="k-logo ${cls}" viewBox="0 0 330 84" aria-label="KINETIC">
    <defs>
      <linearGradient id="${uid}-trail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9a3c" stop-opacity="0"/><stop offset="1" stop-color="#ff9a3c"/></linearGradient>
    </defs>
    <text class="lg-word" x="4" y="68">KINETIC</text>
    <path class="lg-trail" style="stroke:url(#${uid}-trail)" d="M0 76H150L158 71H330" />
  </svg>`;
}

// ------------------------------------------------------------------------------------ tip diagrams
const TIP = {
  slide:
    '<path d="M6 46H90" opacity=".5"/><rect x="42" y="33" width="30" height="11" rx="5.5"/><path d="M10 34h22M18 39h16M6 29h14" opacity=".7"/><path d="M78 40l8 0-4-4M86 40l-4 4" opacity=".9"/>',
  wallrun:
    '<path d="M76 4V52" stroke-width="5" opacity=".5"/><path d="M14 46C34 40 52 30 68 12" stroke-dasharray="4 4"/><path d="M62 10l8 0 0 8" /><rect x="52" y="12" width="9" height="16" rx="4.5" transform="rotate(28 56 20)"/>',
  walljump:
    '<path d="M18 4V52" stroke-width="5" opacity=".5"/><path d="M26 44C26 30 28 20 30 14" stroke-dasharray="4 4"/><path d="M34 12C44 10 56 18 68 34" /><path d="M62 30l8 5-9 3"/>',
  doublejump:
    '<path d="M6 48H90" opacity=".5"/><path d="M14 48C20 24 34 24 40 46" /><path d="M40 46C46 12 66 12 74 44" stroke-dasharray="4 3"/><circle cx="40" cy="46" r="4"/><path d="M68 40l6 5 2-8"/>',
  grapple:
    '<path d="M6 50H90" opacity=".5"/><path d="M78 6l8 8-4 3-4-2-3 3-3-3 3-3-2-4z" fill="currentColor"/><path d="M76 16L28 40" stroke-dasharray="3 3"/><rect x="18" y="34" width="10" height="16" rx="5"/><path d="M28 24C40 44 62 40 74 26" opacity=".6"/>',
  rocket:
    '<path d="M6 50H90" opacity=".5"/><path d="M48 50l-9-5 5-2-7-6 8 2 3-8 3 8 8-2-6 6 5 2z" fill="currentColor" opacity=".9"/><path d="M48 32V8"/><path d="M42 14l6-8 6 8"/>',
  mantle:
    '<path d="M6 50H50V26H90" opacity=".5"/><path d="M28 48C30 30 40 20 52 20" stroke-dasharray="4 4"/><path d="M52 14l8 6-8 6"/><rect x="18" y="32" width="9" height="16" rx="4.5"/>',
  smg:
    '<path d="M6 50H90" opacity=".5"/><path d="M8 34h18M4 40h16M10 28h12" opacity=".7"/><rect x="30" y="30" width="10" height="16" rx="5"/><path d="M42 36h26v6H42z" fill="currentColor" opacity=".9"/><path d="M72 36h16M72 40h14M72 32l14-3" stroke-dasharray="3 2"/>',
  rail:
    '<path d="M6 50H90" opacity=".5"/><rect x="10" y="30" width="9" height="16" rx="4.5"/><circle cx="34" cy="38" r="7" opacity=".7"/><circle cx="34" cy="38" r="2.6" fill="currentColor"/><path d="M42 38H92" stroke-width="3"/><rect x="58" y="24" width="8" height="28" rx="4" opacity=".6"/><rect x="76" y="24" width="8" height="28" rx="4" opacity=".6"/>',
  gale:
    '<path d="M6 50H90" opacity=".5"/><rect x="38" y="16" width="20" height="11" rx="2.5"/><path d="M42 30L30 46M48 31V47M54 30L66 46" stroke-dasharray="3 3"/><path d="M48 12V3M43 8l5-5 5 5"/>',
  grenades:
    '<circle cx="26" cy="32" r="12"/><path d="M20 14h12v6H20z" fill="currentColor"/><path d="M42 32h10M48 27l5 5-5 5" opacity=".7"/><circle cx="72" cy="32" r="4" fill="currentColor"/><path d="M72 18a14 14 0 0114 14M72 46a14 14 0 01-14-14" opacity=".8"/>',
  cook:
    '<circle cx="34" cy="32" r="14"/><path d="M28 14h12v6H28z" fill="currentColor"/><path d="M46 20l12 4" /><path d="M64 10a20 20 0 010 44" stroke-dasharray="3 3" opacity=".8"/><path d="M70 30v4M70 32h-6" />',
};

/** Line-art diagram (viewBox 96x56) for a movement tip. */
export function tipDiagram(kind) {
  return `<svg class="tip-svg" viewBox="0 0 96 56" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TIP[kind] || ''}</svg>`;
}

// ------------------------------------------------------------------------------------ map art
/**
 * Procedural card illustration for a map, coloured by def.colors and seeded by def.id.
 * @param {{id:string, colors?:string[]}} def
 */
export function mapPalette(def) {
  const a = (def.colors && def.colors[0]) || '#1d2b4a';
  const b = (def.colors && def.colors[1]) || '#ff9a3c';
  // the brighter colour is the accent (sun, lights, grid); the darker one is the base tone
  return luminance(a) >= luminance(b) ? { base: b, accent: a } : { base: a, accent: b };
}

export function mapArt(def) {
  const { base: c0, accent: c1 } = mapPalette(def);
  const rnd = mulberry32(hashString(def.id || 'map'));
  const gid = 'ma-' + String(def.id || 'x').replace(/[^a-z0-9]/gi, '');
  const skyTop = mixHex(c0, '#000000', 0.3);
  const skyMid = mixHex(c0, c1, 0.28);
  const skyLow = mixHex(c0, c1, 0.82);
  const far = mixHex(mixHex(c0, c1, 0.4), '#000000', 0.55);
  const near = mixHex(c0, '#000000', 0.84);
  const W = 320, H = 200, gy = 150;
  let farS = '', nearS = '', extra = '';
  const style = String(def.id || '');

  const rect = (x, y, w, h, fill, op = 1) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" opacity="${op}"/>`;

  if (style === 'skyline') {
    for (let x = -4; x < W; x += 16 + rnd() * 10) {
      const w = 14 + rnd() * 16, h = 40 + rnd() * 70;
      farS += rect(x, gy - h, w, h, far, 0.9);
    }
    for (let x = -8; x < W; x += 22 + rnd() * 16) {
      const w = 20 + rnd() * 22, h = 60 + rnd() * 80;
      nearS += rect(x, gy - h, w, h + 6, near);
      const cols = Math.floor(w / 6), rows = Math.floor(h / 9);
      for (let cx = 0; cx < cols; cx++) for (let ry = 0; ry < rows; ry++) {
        if (rnd() < 0.24) nearS += rect(x + 3 + cx * 6, gy - h + 5 + ry * 9, 2.6, 3.4, rnd() < 0.7 ? c1 : '#bff4ff', 0.85);
      }
      if (rnd() < 0.5) nearS += rect(x + w / 2 - 0.6, gy - h - 12, 1.2, 12, near);
    }
  } else if (style === 'ruins') {
    for (let x = 0; x < W; x += 20 + rnd() * 18) {
      const h = 24 + rnd() * 34;
      farS += rect(x, gy - h, 14 + rnd() * 10, h, far, 0.85);
    }
    for (let x = 14; x < W - 10; x += 34 + rnd() * 20) {
      const h = 40 + rnd() * 60, w = 9 + rnd() * 4;
      nearS += rect(x, gy - h, w, h + 4, near);
      nearS += rect(x - 3, gy - h - 4, w + 6, 5, near);
      if (rnd() < 0.5) nearS += `<path d="M${x + w} ${gy - h + 6}q22 -22 44 0v${h - 6}h-44z" fill="${near}"/>`;
      if (rnd() < 0.6) nearS += `<path d="M${x + w + 14} ${gy - 30}a8 8 0 0 1 16 0z" fill="${far}"/>`;
    }
  } else if (style === 'foundry') {
    for (let x = 0; x < W; x += 24 + rnd() * 20) {
      const h = 26 + rnd() * 30;
      farS += rect(x, gy - h, 20 + rnd() * 18, h, far, 0.85);
    }
    for (let x = 6; x < W; x += 46 + rnd() * 28) {
      const w = 34 + rnd() * 24, h = 26 + rnd() * 24;
      nearS += rect(x, gy - h, w, h + 4, near);
      nearS += `<path d="M${x} ${gy - h}l${w * 0.25} -12 ${w * 0.25} 12 ${w * 0.25} -12 ${w * 0.25} 12z" fill="${near}"/>`;
      const cx = x + 8 + rnd() * (w - 16), ch = 34 + rnd() * 40;
      nearS += rect(cx, gy - h - ch, 6, ch + 2, near) + rect(cx - 1.5, gy - h - ch - 3, 9, 4, near);
      extra += `<circle cx="${cx + 3}" cy="${gy - h - ch - 8}" r="${5 + rnd() * 4}" fill="${c1}" opacity=".16"/>`;
    }
    nearS += rect(0, gy - 58, W, 3, near, 0.9) + rect(0, gy - 52, W, 1.4, c1, 0.4);
  } else if (style === 'spillway') {
    // peaks behind, the dam across the gorge with its spillway notch, the turbine hall at its foot
    for (let x = -30; x < W + 30; x += 34 + rnd() * 26) {
      const h = 46 + rnd() * 44, w = 60 + rnd() * 50;
      farS += `<path d="M${x.toFixed(1)} ${gy}l${(w / 2).toFixed(1)} ${(-h).toFixed(1)} ${(w / 2).toFixed(1)} ${h.toFixed(1)}z" fill="${far}" opacity=".85"/>`;
    }
    const top = gy - 44, nx = W * (0.64 + rnd() * 0.1);
    nearS += `<path d="M-2 ${gy}V${top}H${(nx - 15).toFixed(1)}V${top + 12}H${(nx + 15).toFixed(1)}V${top}H${W + 2}V${gy}z" fill="${near}"/>`;
    extra += rect(nx - 15, top + 12, 30, gy - top - 12, c1, 0.16);
    for (let x = 14 + rnd() * 10; x < W - 10; x += 34 + rnd() * 12) {
      if (Math.abs(x - nx) > 22) nearS += rect(x, top - 7, 7, 7, near);
    }
    const hx = W * (0.14 + rnd() * 0.08);
    nearS += rect(hx, gy - 30, 84, 30, mixHex(near, c0, 0.25));
    for (let i = 0; i < 7; i++) extra += rect(hx + 6 + i * 11, gy - 23, 5, 8, c1, 0.55);
  } else {
    for (let x = 0; x < W; x += 20 + rnd() * 20) {
      const h = 14 + rnd() * 26;
      farS += rect(x, gy - h, 18 + rnd() * 16, h, far, 0.85);
    }
    for (let x = 8; x < W; x += 34 + rnd() * 24) {
      const w = 22 + rnd() * 28, h = 18 + rnd() * 40;
      nearS += rect(x, gy - h, w, h + 4, near);
      nearS += `<path d="M${x} ${gy - h}h${w}" stroke="${c1}" stroke-width="1.4" opacity=".55"/>`;
    }
    nearS += `<path d="M${W * 0.62} ${gy}l40 -24v24z" fill="${near}"/>`;
  }

  // sun / moon with glow
  const sx = 60 + rnd() * 200, sy = 46 + rnd() * 26, sr = 13 + rnd() * 7;
  const grid = [];
  for (let i = -8; i <= 8; i++) grid.push(`M${160 + i * 6} ${gy}L${160 + i * 46} ${H}`);
  for (let j = 0; j < 5; j++) { const y = gy + 4 + j * j * 2.6 + j * 3; grid.push(`M0 ${y}H${W}`); }

  return `<svg class="map-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${gid}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset=".45" stop-color="${skyMid}"/><stop offset=".75" stop-color="${skyLow}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>
      <radialGradient id="${gid}-hz" cx=".5" cy=".75" r=".6"><stop offset="0" stop-color="${c1}" stop-opacity=".55"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${gid}-sun"><stop offset="0" stop-color="${c1}" stop-opacity=".95"/><stop offset=".35" stop-color="${c1}" stop-opacity=".45"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${gid}-gnd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mixHex(c0, c1, 0.18)}"/><stop offset="1" stop-color="${mixHex(c0, '#000000', 0.78)}"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#${gid}-sky)"/>
    <rect width="${W}" height="${H}" fill="url(#${gid}-hz)"/>
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${(sr * 3.4).toFixed(1)}" fill="url(#${gid}-sun)"/>
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${sr.toFixed(1)}" fill="${c1}" opacity=".92"/>
    ${farS}${nearS}${extra}
    <rect y="${gy}" width="${W}" height="${H - gy}" fill="url(#${gid}-gnd)"/>
    <path d="${grid.join('')}" stroke="${c1}" stroke-width=".8" opacity=".28" fill="none"/>
    <rect y="${gy - 0.5}" width="${W}" height="1.2" fill="${c1}" opacity=".5"/>
  </svg>`;
}
