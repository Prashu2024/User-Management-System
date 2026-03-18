import { useState, useCallback } from 'react';

let listeners = [];
let toastId = 0;

export function useToast() {
  const toast = useCallback(({ type = 'info', message, duration = 4000 }) => {
    const id = ++toastId;
    listeners.forEach(fn => fn({ id, type, message, duration }));
  }, []);
  return { toast };
}

export function useToastStore() {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((t) => {
    setToasts(prev => [...prev, t]);
    setTimeout(() => {
      setToasts(prev => prev.filter(x => x.id !== t.id));
    }, t.duration);
  }, []);

  // Subscribe
  useState(() => {
    listeners.push(addToast);
    return () => { listeners = listeners.filter(fn => fn !== addToast); };
  });

  const dismiss = useCallback((id) => {
    setToasts(prev => prev.filter(x => x.id !== id));
  }, []);

  return { toasts, dismiss };
}