export interface DemoAccount {
  email: string;
  password: string;
  complexId: string;
  label: string;
}

export const EMPTY_DEMO_COMPLEX_ID = 'c2000000-0000-0000-0000-000000000002';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'admin@livo.com', password: 'livo1234', complexId: 'c1000000-0000-0000-0000-000000000001', label: 'Los Altos del Bosque' },
  { email: 'admin1@livo.com', password: '1234livo',  complexId: EMPTY_DEMO_COMPLEX_ID, label: 'Conjunto nuevo' },
];

const PROFILE_OVERRIDES_KEY = 'livo_profile_overrides';

interface ProfileOverride {
  displayName?: string;
  password?: string;
}

const DEFAULT_DISPLAY_NAMES: Record<string, string> = {
  'admin@livo.com': 'María C. Rodríguez',
  'admin1@livo.com': 'Administrador/a',
};

function readProfileOverrides(): Record<string, ProfileOverride> {
  try {
    const raw = localStorage.getItem(PROFILE_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeProfileOverrides(data: Record<string, ProfileOverride>): void {
  localStorage.setItem(PROFILE_OVERRIDES_KEY, JSON.stringify(data));
}

export function getDisplayName(email: string): string {
  const overrides = readProfileOverrides();
  return overrides[email]?.displayName || DEFAULT_DISPLAY_NAMES[email] || 'Administrador/a';
}

export function setDisplayName(email: string, displayName: string): void {
  const overrides = readProfileOverrides();
  overrides[email] = { ...overrides[email], displayName };
  writeProfileOverrides(overrides);
}

export function setPasswordOverride(email: string, password: string): void {
  const overrides = readProfileOverrides();
  overrides[email] = { ...overrides[email], password };
  writeProfileOverrides(overrides);
}

export function findAccount(email: string, password: string): DemoAccount | null {
  const account = DEMO_ACCOUNTS.find((a) => a.email === email);
  if (!account) return null;
  const overrides = readProfileOverrides();
  const effectivePassword = overrides[email]?.password || account.password;
  return password === effectivePassword ? account : null;
}
