import React, { useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { useElectron } from '../../store';

// Barra superior única: sustituye a la barra nativa de Windows y al menú
// de Electron. La ventana va sin frame; esta barra arrastra la ventana
// (clase titlebar-drag en globals.css) y sus botones no arrastran.
export function TitleBar() {
  const electronAPI = useElectron();
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!electronAPI) return;
    let unsub: (() => void) | undefined;
    const sync = async () => {
      try {
        setIsMaximized(await electronAPI.isMaximized());
      } catch {
        /* sin ventana nativa (navegador) */
      }
    };
    sync();
    unsub = electronAPI.onWindowState?.(() => {
      sync();
    });
    return () => unsub?.();
  }, [electronAPI]);

  const toggleMaximize = () => electronAPI?.maximize();

  return (
    <div
      className="titlebar-drag flex h-10 flex-shrink-0 select-none items-center bg-gray-900 text-gray-300"
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        toggleMaximize();
      }}
    >
      <div className="flex items-center gap-2 pl-3">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-primary-600 text-[10px] font-bold text-white">EV</span>
        <span className="text-xs font-medium tracking-wide">EditVerse</span>
      </div>
      <div className="titlebar-nodrag ml-auto flex h-full items-stretch">
        <button
          onClick={() => electronAPI?.minimize()}
          aria-label="Minimizar"
          title="Minimizar"
          className="flex w-11 items-center justify-center text-gray-300 transition-colors hover:bg-gray-700 hover:text-white"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={toggleMaximize}
          aria-label={isMaximized ? 'Restaurar' : 'Maximizar'}
          title={isMaximized ? 'Restaurar' : 'Maximizar'}
          className="flex w-11 items-center justify-center text-gray-300 transition-colors hover:bg-gray-700 hover:text-white"
        >
          {isMaximized ? <Copy className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => (electronAPI?.requestClose ? electronAPI.requestClose() : electronAPI?.close())}
          aria-label="Cerrar"
          title="Cerrar"
          className="flex w-11 items-center justify-center text-gray-300 transition-colors hover:bg-red-600 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
