import React from 'react';
import { format } from 'date-fns';
import { Facebook, Globe, Mail, MapPin, MessageSquare, Phone } from 'lucide-react';
import * as z from 'zod';
import type { Business, BusinessContactInfo, HoursOfOperation } from '@/lib/types';

export const contactIconMap: Record<string, React.ElementType> = {
  email: Mail,
  phone: Phone,
  whatsapp: MessageSquare,
  facebook: Facebook,
  website: Globe,
  coordinates: MapPin,
};

export const contactTypeOptions = [
  { value: 'phone', label: 'Phone' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'website', label: 'Website' },
  { value: 'coordinates', label: 'Coordinates' },
] as const;

export const manualContactTypeOptions = contactTypeOptions.filter(
  (opt) => opt.value !== 'coordinates'
);

export const dailyHoursSchema = z.object({
  enabled: z.boolean().default(false),
  start: z.string(),
  end: z.string(),
});

export const hoursModeSchema = z.enum([
  'daily',
  'appointment',
  'open_door',
  'variable',
  'closed',
  'checkIn',
]);

export const defaultHours: HoursOfOperation = {
  mode: 'daily',
  days: {
    monday: { enabled: true, start: '09:00', end: '17:00' },
    tuesday: { enabled: true, start: '09:00', end: '17:00' },
    wednesday: { enabled: true, start: '09:00', end: '17:00' },
    thursday: { enabled: true, start: '09:00', end: '17:00' },
    friday: { enabled: true, start: '09:00', end: '17:00' },
    saturday: { enabled: false, start: '10:00', end: '14:00' },
    sunday: { enabled: false, start: '10:00', end: '14:00' },
  },
  checkInTime: '15:00',
};

export const availableVoices = ['Kore', 'Charon', 'Fenrir', 'Puck', 'Zephyr'] as const;

export function renderContactInfo(
  contact: BusinessContactInfo,
  options?: { hideCoordinates?: boolean; iconClassName?: string; textClassName?: string }
) {
  if (!contact || typeof contact.type !== 'string' || typeof contact.value !== 'string') {
    return null;
  }

  const type = contact.type.toLowerCase();
  if (options?.hideCoordinates && type === 'coordinates') {
    return null;
  }

  const Icon = contactIconMap[type] || Globe;
  let link = contact.value;
  if (type === 'email') {
    link = `mailto:${contact.value}`;
  } else if (type === 'phone') {
    link = `tel:${contact.value}`;
  } else if (type === 'whatsapp') {
    link = `https://wa.me/${contact.value.replace(/[^0-9]/g, '')}`;
  } else if (type === 'facebook' && !contact.value.startsWith('http')) {
    link = `https://facebook.com/${contact.value}`;
  } else if (type === 'coordinates') {
    link = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.value)}`;
  } else if (!contact.value.startsWith('http')) {
    link = `https://${contact.value}`;
  }

  return (
    <div
      key={`${contact.type}-${contact.value}`}
      className={options?.textClassName ?? 'flex items-center text-muted-foreground'}
    >
      <Icon className={options?.iconClassName ?? 'w-4 h-4 mr-2 flex-shrink-0'} />
      <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline break-all">
        {contact.value}
      </a>
    </div>
  );
}

function formatTime24to12(time: string): string {
  const [h, m] = time.split(':');
  const date = new Date();
  date.setHours(parseInt(h, 10), parseInt(m, 10));
  return format(date, 'h:mm a');
}

export function formatHours(
  hours?: HoursOfOperation,
  variant: 'today' | 'summary' = 'today'
): string {
  if (!hours) return 'Not available';

  switch (hours.mode) {
    case 'appointment':
      return 'By Appointment Only';
    case 'open_door':
      return 'Open if door is open';
    case 'variable':
      return 'Variable Hours';
    case 'closed':
      return variant === 'today' ? 'Closed Today' : 'Closed';
    case 'daily': {
      if (variant === 'today') {
        const today = new Date().toLocaleString('en-US', { weekday: 'long' }).toLowerCase();
        const todayHours = hours.days[today as keyof typeof hours.days];
        if (!todayHours || !todayHours.enabled) {
          return 'Closed Today';
        }
        return `${formatTime24to12(todayHours.start)} - ${formatTime24to12(todayHours.end)}`;
      }
      const enabledDays = Object.entries(hours.days).filter(([, day]) => day.enabled);
      if (enabledDays.length === 0) return 'Closed';
      const firstEnabledDay = enabledDays[0][1];
      return `${formatTime24to12(firstEnabledDay.start)} - ${formatTime24to12(firstEnabledDay.end)}`;
    }
    default:
      return 'Not available';
  }
}

const WEEKDAYS: Array<{ key: keyof HoursOfOperation['days']; label: string }> = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

function parseMinutes(hhmm: string): number | null {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function isBusinessOpenNow(
  hours?: HoursOfOperation,
  now: Date = new Date()
): { status: 'open' | 'closed' | 'unknown'; label: string } {
  if (!hours) return { status: 'unknown', label: 'Hours unavailable' };
  if (hours.mode === 'closed') return { status: 'closed', label: 'Closed' };
  if (hours.mode === 'appointment') return { status: 'unknown', label: 'By Appointment' };
  if (hours.mode === 'open_door') return { status: 'unknown', label: 'Open Door' };
  if (hours.mode === 'variable') return { status: 'unknown', label: 'Variable Hours' };
  if (hours.mode !== 'daily' || !hours.days) {
    return { status: 'unknown', label: 'Hours unavailable' };
  }

  const todayKey = now
    .toLocaleString('en-US', { weekday: 'long' })
    .toLowerCase() as keyof HoursOfOperation['days'];
  const todayHours = hours.days[todayKey];
  if (!todayHours || !todayHours.enabled) {
    return { status: 'closed', label: 'Closed Today' };
  }

  const startMins = parseMinutes(todayHours.start);
  const endMins = parseMinutes(todayHours.end);
  if (startMins === null || endMins === null) {
    return { status: 'unknown', label: 'Hours unavailable' };
  }

  const currentMins = now.getHours() * 60 + now.getMinutes();
  const isOpen =
    endMins >= startMins
      ? currentMins >= startMins && currentMins < endMins
      : currentMins >= startMins || currentMins < endMins; // Handles overnight hours (e.g., 17:00 - 02:00)

  return isOpen
    ? { status: 'open', label: 'Open Now' }
    : { status: 'closed', label: 'Closed Now' };
}

export function formatWeeklyHours(
  hours?: HoursOfOperation,
  now: Date = new Date()
): Array<{ day: string; label: string; isToday: boolean }> {
  if (!hours || hours.mode !== 'daily' || !hours.days) return [];

  const todayKey = now
    .toLocaleString('en-US', { weekday: 'long' })
    .toLowerCase() as keyof HoursOfOperation['days'];

  return WEEKDAYS.map(({ key, label }) => {
    const dayHours = hours.days[key];
    return {
      day: label,
      label:
        dayHours && dayHours.enabled
          ? `${formatTime24to12(dayHours.start)} - ${formatTime24to12(dayHours.end)}`
          : 'Closed',
      isToday: key === todayKey,
    };
  });
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export function parseCoordinates(value?: string): Coordinates | null {
  if (!value) return null;
  const parts = value.split(',').map((s) => parseFloat(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return null;
  }
  return { lat: parts[0], lng: parts[1] };
}

export function calculateDistanceKm(from: Coordinates, to: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function getBusinessActionLinks(business: Business) {
  const contacts = business.contactInfo || [];
  const findByType = (t: string) =>
    contacts.find((c) => c?.type?.toLowerCase() === t)?.value?.trim();

  const coordsRaw = findByType('coordinates');
  const coords = parseCoordinates(coordsRaw);
  const phone = findByType('phone');
  const whatsapp = findByType('whatsapp');
  const website = findByType('website');

  return {
    coordinates: coords,
    directionsUrl: coords
      ? `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`
      : undefined,
    phoneHref: phone ? `tel:${phone}` : undefined,
    whatsappHref: whatsapp
      ? `https://wa.me/${whatsapp.replace(/[^0-9]/g, '')}`
      : undefined,
    websiteHref: website
      ? website.startsWith('http')
        ? website
        : `https://${website}`
      : undefined,
  };
}
