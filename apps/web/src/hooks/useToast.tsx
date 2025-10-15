'use client';

import { useState, useCallback } from 'react';
import type { ToastProps } from '@/components/ui/Toast';

interface ToastItem extends ToastProps {
  id: string;
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((toast: Omit<ToastProps, 'onClose'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newToast: ToastItem = {
      ...toast,
      id,
      onClose: () => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      },
    };

    setToasts((prev) => [...prev, newToast]);

    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setToasts([]);
  }, []);

  // Convenience methods
  const success = useCallback(
    (message: string, options?: Partial<ToastProps>) => {
      return addToast({ ...options, message, variant: 'success' });
    },
    [addToast]
  );

  const error = useCallback(
    (message: string, options?: Partial<ToastProps>) => {
      return addToast({ ...options, message, variant: 'error' });
    },
    [addToast]
  );

  const info = useCallback(
    (message: string, options?: Partial<ToastProps>) => {
      return addToast({ ...options, message, variant: 'info' });
    },
    [addToast]
  );

  const warning = useCallback(
    (message: string, options?: Partial<ToastProps>) => {
      return addToast({ ...options, message, variant: 'warning' });
    },
    [addToast]
  );

  return {
    toasts,
    addToast,
    removeToast,
    clearAll,
    success,
    error,
    info,
    warning,
  };
}
