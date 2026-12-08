import danielSvg from './avatar-daniel.svg';
import defaultSvg from './avatar-default.svg';
import elenaSvg from './avatar-elena.svg';
import hannahSvg from './avatar-hannah.svg';
import marcusSvg from './avatar-marcus.svg';
import priyaSvg from './avatar-priya.svg';
import sofiaSvg from './avatar-sofia.svg';

export const AVATAR_MAP = {
  '/avatars/daniel.svg': danielSvg,
  '/avatar-daniel.svg': danielSvg,
  '/avatars/default.svg': defaultSvg,
  '/avatar-default.svg': defaultSvg,
  '/avatars/elena.svg': elenaSvg,
  '/avatar-elena.svg': elenaSvg,
  '/avatars/hannah.svg': hannahSvg,
  '/avatar-hannah.svg': hannahSvg,
  '/avatars/marcus.svg': marcusSvg,
  '/avatar-marcus.svg': marcusSvg,
  '/avatars/priya.svg': priyaSvg,
  '/avatar-priya.svg': priyaSvg,
  '/avatars/sofia.svg': sofiaSvg,
  '/avatar-sofia.svg': sofiaSvg,
};

export const AVATAR_PRESETS = [
  { label: 'Elena', url: '/avatar-elena.svg' },
  { label: 'Priya', url: '/avatar-priya.svg' },
  { label: 'Marcus', url: '/avatar-marcus.svg' },
  { label: 'Sofia', url: '/avatar-sofia.svg' },
  { label: 'Daniel', url: '/avatar-daniel.svg' },
  { label: 'Hannah', url: '/avatar-hannah.svg' },
  { label: 'Classic', url: '/avatar-default.svg' },
];

export function resolveAvatar(url) {
  if (!url) return defaultSvg;
  return AVATAR_MAP[url] || url;
}
