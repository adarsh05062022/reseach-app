// Shared utilities (moved here from src/db/db.ts so they no longer depend on Dexie).

export function uid(): string {
  return crypto.randomUUID();
}

export function now(): string {
  return new Date().toISOString();
}

export const PALETTE = [
  '#3563ff',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#6366f1',
  '#14b8a6',
  '#64748b',
];

export function randomColor(): string {
  return PALETTE[Math.floor(Math.random() * PALETTE.length)];
}
