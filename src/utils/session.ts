const NAME_KEY = 'greenbaize_player_name';
const TOKEN_KEY = 'greenbaize_player_token';

export function getSavedPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}

export function getOrCreatePlayerToken(): string {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = crypto.randomUUID();
      localStorage.setItem(TOKEN_KEY, token);
    }
    return token;
  } catch {
    return crypto.randomUUID();
  }
}

export function formatChips(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}
