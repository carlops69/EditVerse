import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2 } from 'lucide-react';

interface LoaderState {
  isLoading: boolean;
  message?: string;
  progress?: number;
}

interface LoaderContextType {
  showLoader: (message?: string, progress?: number) => void;
  hideLoader: () => void;
  updateProgress: (progress: number, message?: string) => void;
}

const LoaderContext = createContext<LoaderContextType | null>(null);

export function LoaderProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LoaderState>({
    isLoading: false,
    message: undefined,
    progress: undefined,
  });

  const showLoader = useCallback((message?: string, progress?: number) => {
    setState({ isLoading: true, message, progress });
  }, []);

  const hideLoader = useCallback(() => {
    setState({ isLoading: false, message: undefined, progress: undefined });
  }, []);

  const updateProgress = useCallback((progress: number, message?: string) => {
    setState((prev) => ({ 
      ...prev, 
      progress: Math.max(0, Math.min(100, progress)),
      message: message || prev.message,
    }));
  }, []);

  return (
    <LoaderContext.Provider value={{ showLoader, hideLoader, updateProgress }}>
      {children}
      <GlobalLoader state={state} />
    </LoaderContext.Provider>
  );
}

export function useLoader() {
  const context = useContext(LoaderContext);
  if (!context) {
    throw new Error('useLoader must be used within a LoaderProvider');
  }
  return context;
}

function GlobalLoader({ state }: { state: LoaderState }) {
  if (!state.isLoading) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        role="alertdialog"
        aria-modal="true"
        aria-label="Cargando"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="bg-white dark:bg-dark-card rounded-2xl shadow-2xl p-8 min-w-[320px] max-w-md text-center"
        >
          <div className="relative w-16 h-16 mx-auto mb-6">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-0 border-4 border-primary-200 dark:border-primary-800 rounded-full border-t-primary-600"
            />
            {state.progress !== undefined && (
              <motion.div
                className="absolute inset-0 flex items-center justify-center"
              >
                <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                  {Math.round(state.progress)}%
                </span>
              </motion.div>
            )}
          </div>
          
          <p className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
            {state.message || 'Cargando...'}
          </p>
          
          {state.progress !== undefined && (
            <div className="mt-4">
              <div className="progress-bar">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${state.progress}%` }}
                  className="progress-fill"
                />
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function Loader({ children }: { children: ReactNode }) {
  return <LoaderProvider>{children}</LoaderProvider>;
}