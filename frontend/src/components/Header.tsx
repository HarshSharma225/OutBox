'use client';

import React, { useEffect, useState } from 'react';
import { UserProfile, SlackStatusResponse } from '../lib/types';
import { fetchSlackStatus } from '../lib/api';

interface HeaderProps {
  user: UserProfile | null;
  onLogin: () => void;
  onLogout: () => void;
  onOpenSlackModal: () => void;
}

export default function Header({ user, onLogin, onLogout, onOpenSlackModal }: HeaderProps) {
  const [slackStatus, setSlackStatus] = useState<SlackStatusResponse | null>(null);

  useEffect(() => {
    fetchSlackStatus()
      .then((data) => setSlackStatus(data))
      .catch(() => setSlackStatus(null));
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        {/* Left: Brand Logo & Title */}
        <div className="flex items-center space-x-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-600 to-emerald-400 font-bold text-white shadow-sm">
            RI
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-lg font-bold tracking-tight text-slate-900">ReachInbox</span>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                Scheduler
              </span>
            </div>
            <p className="text-xs text-slate-500">Persistent Job Queue & Rate Limiter</p>
          </div>
        </div>

        {/* Right: Actions, Slack status, Queue link & User Profile */}
        <div className="flex items-center space-x-3 sm:space-x-4">
          {/* Live BullMQ Dashboard link */}
          <a
            href="http://localhost:4000/admin/queues"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center space-x-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:flex"
            title="Open live BullMQ UI"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
            </span>
            <span>BullMQ Dashboard</span>
          </a>

          {/* Slack Integration status button */}
          <button
            onClick={onOpenSlackModal}
            className={`flex items-center space-x-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              slackStatus?.connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <svg className="h-3.5 w-3.5 text-current" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 15a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 2 2v-2H7zm0-1a2 2 0 1 1 2-2v2H7zm-1-2a2 2 0 1 1-2 2h2v-2zm9-6a2 2 0 1 1 2 2h-2V6zm-1 0a2 2 0 1 1-2-2v2h2zm0 1a2 2 0 1 1-2 2v-2h2zm1 2a2 2 0 1 1 2-2h-2v2zm-6 9a2 2 0 1 1-2 2v-2h2zm0-1a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 2 2v-2h-2zm2-1a2 2 0 1 1-2-2h2v2zm6-9a2 2 0 1 1 2-2v2h-2zm0 1a2 2 0 1 1 2 2h-2v-2zm-1 0a2 2 0 1 1-2-2v2h2zm-2 1a2 2 0 1 1 2 2h-2v-2z" />
            </svg>
            <span>{slackStatus?.connected ? 'Slack Connected' : 'Connect Slack'}</span>
          </button>

          {/* User Profile / Google Login */}
          {user ? (
            <div className="flex items-center space-x-3 border-l border-slate-200 pl-3">
              <img
                src={user.avatar || 'https://lh3.googleusercontent.com/a/default-user'}
                alt={user.name}
                className="h-8 w-8 rounded-full border border-slate-200 object-cover shadow-sm"
              />
              <div className="hidden text-left md:block">
                <div className="text-xs font-semibold text-slate-900">{user.name}</div>
                <div className="text-[11px] text-slate-500">{user.email}</div>
              </div>
              <button
                onClick={onLogout}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Logout
              </button>
            </div>
          ) : (
            <button
              onClick={onLogin}
              className="flex items-center space-x-2 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-slate-800"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Sign in with Google</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
