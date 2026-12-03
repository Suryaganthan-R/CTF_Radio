export const CATEGORIES = ['web', 'crypto', 'reverse', 'pwn', 'forensics', 'osint', 'misc', 'hardware'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  web: 'Web Exploitation', crypto: 'Cryptography', reverse: 'Reverse Engineering', pwn: 'Binary Exploitation',
  forensics: 'Digital Forensics', osint: 'OSINT', misc: 'Miscellaneous', hardware: 'Hardware and IoT',
};
export const ROLES = ['user', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];
export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'insane'] as const;
