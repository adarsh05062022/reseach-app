// Compatibility shim — the app now uses Supabase instead of Dexie.
// Components still import PALETTE / randomColor / uid / now from here;
// this file re-exports them from the canonical location so no component
// imports need changing.
export { uid, now, PALETTE, randomColor } from '@/lib/utils';
