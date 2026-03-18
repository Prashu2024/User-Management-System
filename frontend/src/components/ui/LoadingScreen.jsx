import React from 'react';

export default function LoadingScreen() {
  return (
    <div style={{
      height: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-base)', gap: 16,
    }}>
      <span style={{ fontSize: 36, color: 'var(--accent-primary)', filter: 'drop-shadow(0 0 12px var(--accent-primary))' }}>
        ⬡
      </span>
      <div style={{
        width: 160, height: 2, background: 'var(--bg-elevated)',
        borderRadius: 2, overflow: 'hidden',
      }}>
        <div style={{
          height: '100%', width: '40%',
          background: 'var(--accent-primary)',
          borderRadius: 2,
          animation: 'shimmer 1.2s ease infinite',
        }} />
      </div>
    </div>
  );
}