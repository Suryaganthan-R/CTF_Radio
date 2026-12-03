export const C = {
  void: '#05030A', ink: '#0B0814', surface: '#120E1F', raised: '#1A1430', line: '#2A2146', lineSoft: '#1E1736',
  purple: '#A855F7', violet: '#7C3AED', blue: '#38BDF8', green: '#39FF88', lime: '#C6FF3D', pink: '#F472B6', red: '#FF4D6D', amber: '#FBBF24',
  text: '#F4F1FF', soft: '#C9C3E0', mute: '#8B84A8',
} as const;
export const GRAD = { primary: ['#7C3AED', '#A855F7'] as const, live: ['#16A34A', '#39FF88'] as const, hero: ['#1A1033', '#0B0814'] as const, border: ['#A855F7', '#38BDF8', '#39FF88'] as const };
export const CATEGORY_META = {
  web: { label: 'Web', full: 'Web Exploitation', color: '#38BDF8', icon: 'globe-outline' },
  crypto: { label: 'Crypto', full: 'Cryptography', color: '#A855F7', icon: 'key-outline' },
  reverse: { label: 'Rev', full: 'Reverse Engineering', color: '#F472B6', icon: 'construct-outline' },
  pwn: { label: 'Pwn', full: 'Binary Exploitation', color: '#FF4D6D', icon: 'bug-outline' },
  forensics: { label: 'Forensics', full: 'Digital Forensics', color: '#FBBF24', icon: 'search-outline' },
  osint: { label: 'OSINT', full: 'OSINT', color: '#39FF88', icon: 'eye-outline' },
  misc: { label: 'Misc', full: 'Miscellaneous', color: '#C9C3E0', icon: 'shapes-outline' },
  hardware: { label: 'HW/IoT', full: 'Hardware and IoT', color: '#C6FF3D', icon: 'hardware-chip-outline' },
} as const;
export type CategoryKey = keyof typeof CATEGORY_META;
export const CATEGORY_KEYS = Object.keys(CATEGORY_META) as CategoryKey[];
