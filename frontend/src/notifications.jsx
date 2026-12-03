import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const NotificationContext = createContext(null);
let nextToastId = 0;

export function NotificationProvider({ children }) {
  const { pathname } = useLocation();
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const recent = useRef(new Map());
  const previousPath = useRef(pathname);

  const dismiss = useCallback(id => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts(current => current.filter(item => item.id !== id));
  }, []);

  const clear = useCallback(() => {
    timers.current.forEach(timer => clearTimeout(timer));
    timers.current.clear();
    setToasts([]);
  }, []);

  const notify = useCallback((message, type = 'info') => {
    const text = String(message || '').trim();
    if (!text) return;
    const key = `${type}:${text}`;
    const now = Date.now();
    if (now - (recent.current.get(key) || 0) < 800) return;
    recent.current.set(key, now);
    const id = ++nextToastId;
    setToasts(current => [...current, { id, type, message: text }].slice(-4));
    const timeout = type === 'error' ? 6500 : 3800;
    timers.current.set(id, setTimeout(() => dismiss(id), timeout));
  }, [dismiss]);

  useEffect(() => {
    if (previousPath.current !== pathname) clear();
    previousPath.current = pathname;
  }, [pathname, clear]);

  useEffect(() => () => {
    timers.current.forEach(timer => clearTimeout(timer));
    timers.current.clear();
  }, []);

  const icon = type => type === 'success' ? '✓' : type === 'error' ? '!' : type === 'warning' ? '!' : 'i';
  return <NotificationContext.Provider value={{ notify, clear }}>
    {children}
    <div className="toast-viewport" aria-live="polite" aria-relevant="additions text">
      {toasts.map(toast => <div key={toast.id} className={`app-toast toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
        <span className="toast-icon" aria-hidden="true">{icon(toast.type)}</span>
        <span className="toast-message">{toast.message}</span>
        <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>×</button>
      </div>)}
    </div>
  </NotificationContext.Provider>;
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications must be used inside NotificationProvider.');
  return context;
}
