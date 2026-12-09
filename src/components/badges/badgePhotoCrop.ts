import type { BadgePhotoCrop } from '../../types/student';

export const DEFAULT_BADGE_CROP: BadgePhotoCrop = { zoom: 100, x: 50, y: 50 };

export function isBadgePhotoCrop(value: unknown): value is BadgePhotoCrop {
  if (!value || typeof value !== 'object') return false;
  const crop = value as Partial<BadgePhotoCrop>;
  return Number.isInteger(crop.zoom) && crop.zoom! >= 100 && crop.zoom! <= 300 &&
    Number.isInteger(crop.x) && crop.x! >= 0 && crop.x! <= 100 &&
    Number.isInteger(crop.y) && crop.y! >= 0 && crop.y! <= 100;
}

export function applyBadgePhotoCrop(cell: Element, crop: BadgePhotoCrop): boolean {
  const container = cell.querySelector<HTMLElement>('.badge-photo');
  const image = container?.querySelector<HTMLImageElement>('img');
  if (!container || !image) return false;

  container.style.setProperty('position', 'relative', 'important');
  container.style.setProperty('overflow', 'hidden', 'important');
  const styles: Record<string, string> = {
    position: 'absolute',
    width: `${crop.zoom}%`,
    height: `${crop.zoom}%`,
    'max-width': 'none',
    'max-height': 'none',
    left: `${-(crop.zoom - 100) * crop.x / 100}%`,
    top: `${-(crop.zoom - 100) * crop.y / 100}%`,
    'object-fit': 'cover',
    'object-position': crop.x === 50 && crop.y === 50 ? 'center' : `${crop.x}% ${crop.y}%`,
    transform: 'none',
    display: 'block',
  };
  for (const [property, value] of Object.entries(styles)) image.style.setProperty(property, value, 'important');
  return true;
}
