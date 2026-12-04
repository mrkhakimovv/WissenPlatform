import React from 'react';
import { Outlet } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import InstallPrompt from './InstallPrompt';

export function RootLayout() {
  return (
    <div className="flex h-[100dvh] w-full bg-[#09090b] overflow-hidden relative">
      {/* Subtle obsidian-gold ambient lighting */}
      <div className="blob blob-gold" aria-hidden="true" />
      <div className="blob blob-purple" aria-hidden="true" />

      {/* Main app container */}
      <div className="app-container w-full h-[100dvh] relative flex flex-col z-10 overflow-hidden bg-transparent">
        <Outlet />
      </div>

      <InstallPrompt />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#141417',
            color: '#fafafa',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '0.875rem',
            fontSize: '13px',
            fontWeight: '600',
            boxShadow: '0 12px 32px -8px rgba(0, 0, 0, 0.6)',
          },
        }}
      />
    </div>
  );
}
