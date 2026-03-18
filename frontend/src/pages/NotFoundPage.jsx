import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div style={{
      height: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-base)', gap: 16, textAlign: 'center', padding: 24,
    }}>
      <span style={{ fontSize: 64, color: 'var(--accent-primary)', filter: 'drop-shadow(0 0 20px var(--accent-primary))' }}>404</span>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)' }}>
        Page not found
      </h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
        The page you're looking for doesn't exist.
      </p>
      <Link to="/dashboard" style={{
        marginTop: 8, padding: '10px 22px', background: 'var(--accent-primary)',
        color: 'var(--text-inverse)', borderRadius: 8, fontSize: 14, fontWeight: 600,
      }}>
        Back to dashboard
      </Link>
    </div>
  );
}