// Offline = marker in notes (can be wiped by editing notes) OR a manual payment
// method, which only the offline-order form ever sets and notes edits never touch
export const OFFLINE_MARKER = '[Offline order]';
export const OFFLINE_METHODS = ['cash', 'upi', 'bank-transfer', 'other'];

export function isOfflineOrder(order: { notes: string | null; paymentMethod: string | null }): boolean {
  return !!order.notes?.startsWith(OFFLINE_MARKER) || OFFLINE_METHODS.includes(order.paymentMethod || '');
}

export function stripOfflineMarker(notes: string | null): string {
  return notes?.startsWith(OFFLINE_MARKER) ? notes.slice(OFFLINE_MARKER.length).trim() : notes || '';
}
