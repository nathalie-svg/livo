export interface DemoAccount {
  email: string;
  password: string;
  complexId: string;
  label: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'admin@livo.com', password: 'livo1234', complexId: 'c1000000-0000-0000-0000-000000000001', label: 'Los Altos del Bosque' },
  { email: 'admin1@livo.com', password: '1234livo', complexId: 'c2000000-0000-0000-0000-000000000002', label: 'Conjunto nuevo' },
];

export function findAccount(email: string, password: string): DemoAccount | null {
  return DEMO_ACCOUNTS.find((a) => a.email === email && a.password === password) ?? null;
}
