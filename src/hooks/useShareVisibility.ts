import { useSyncExternalStore } from 'react';

const KEY = 'cahaya_tahfiz_hide_share_quick_action';
const EVENT = 'cahaya:share-visibility';
const subscribe = (notify: () => void) => {
  window.addEventListener('storage', notify);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(EVENT, notify);
  };
};
const getHidden = () => {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
};

// Quiet by default; one preference covers page, card and desktop sharing actions.
export function useShareVisibility() {
  const hidden = useSyncExternalStore(subscribe, getHidden, () => true);
  const setHidden = (value: boolean) => {
    try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { return; }
    window.dispatchEvent(new Event(EVENT));
  };
  return [hidden, setHidden] as const;
}
