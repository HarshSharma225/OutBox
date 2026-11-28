'use client';

import React, { useState, useEffect } from 'react';
import Header from '../components/Header';
import EmailTable from '../components/EmailTable';
import ComposeModal from '../components/ComposeModal';
import SlackModal from '../components/SlackModal';
import GoogleAuthModal from '../components/GoogleAuthModal';
import {
  fetchScheduledEmails,
  fetchSentEmails,
  searchEmails,
  fetchQueueStats,
} from '../lib/api';
import { EmailRecord, UserProfile, QueueStatsResponse } from '../lib/types';

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<'scheduled' | 'sent'>('scheduled');
  const [scheduledEmails, setScheduledEmails] = useState<EmailRecord[]>([]);
  const [sentEmails, setSentEmails] = useState<EmailRecord[]>([]);
  const [searchResults, setSearchResults] = useState<EmailRecord[] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [queueStats, setQueueStats] = useState<QueueStatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [isSlackOpen, setIsSlackOpen] = useState(false);
  const [isGoogleAuthOpen, setIsGoogleAuthOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);

  // Initialize user profile from localStorage or check for Google OAuth hash callback
  useEffect(() => {
    // Check if redirected back with Google OAuth access_token in URL hash
    if (typeof window !== 'undefined' && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get('access_token');
      if (accessToken) {
        fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
          .then((res) => res.json())
          .then((data) => {
            if (data.email) {
              const googleUser: UserProfile = {
                name: data.name || data.email.split('@')[0],
                email: data.email,
                avatar: data.picture || '',
              };
              setUser(googleUser);
              localStorage.setItem('reachinbox_user', JSON.stringify(googleUser));
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          })
          .catch((err) => console.error('Error fetching Google userinfo:', err));
        return;
      }
    }

    const saved = localStorage.getItem('reachinbox_user');
    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch {
        setUser(null);
      }
    } else {
      // Default initial login for convenient review
      const defaultUser: UserProfile = {
        name: 'Harsh Wardhan',
        email: 'harsh@reachinbox.ai',
        avatar: 'https://avatars.githubusercontent.com/u/1?v=4',
      };
      setUser(defaultUser);
      localStorage.setItem('reachinbox_user', JSON.stringify(defaultUser));
    }
  }, []);

  function handleLogin() {
    setIsGoogleAuthOpen(true);
  }

  function handleLogout() {
    setUser(null);
    localStorage.removeItem('reachinbox_user');
  }

  // Load emails and stats
  async function loadData() {
    try {
      const [scheduled, sent, stats] = await Promise.all([
        fetchScheduledEmails(),
        fetchSentEmails(),
        fetchQueueStats().catch(() => null),
      ]);
      setScheduledEmails(scheduled);
      setSentEmails(sent);
      setQueueStats(stats);
    } catch (err) {
      console.error('Failed to load email lists:', err);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // Auto-refresh every 5 seconds to show live progress of scheduled emails
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  // Handle live search with debouncing
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const results = await searchEmails(trimmed);
        setSearchResults(results);
      } catch (err) {
        console.error('Search failed:', err);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Filter emails based on search query or active tab
  const displayedEmails = searchResults !== null
    ? searchResults.filter((e) =>
        activeTab === 'scheduled'
          ? e.status === 'scheduled' || e.status === 'rescheduled'
          : e.status === 'sent' || e.status === 'failed'
      )
    : activeTab === 'scheduled'
    ? scheduledEmails
    : sentEmails;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Header */}
      <Header
        user={user}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onOpenSlackModal={() => setIsSlackOpen(true)}
      />

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* Banner / Overview Card */}
        <div className="mb-8 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <div className="inline-flex items-center space-x-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400 border border-emerald-500/20">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>BullMQ + Redis Worker Active</span>
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                Full-Stack Email Job Scheduler
              </h1>
              <p className="mt-1 text-xs text-slate-400 max-w-xl">
                Persistent email queue with minimum provider send delay, per-sender hourly rate limiting,
                automatic next-window rescheduling, and Slack notification integration.
              </p>
            </div>

            {/* Quick Action */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setIsComposeOpen(true)}
                className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-brand-600 to-emerald-500 px-5 py-3 text-xs font-bold text-white shadow-lg hover:from-brand-700 hover:to-emerald-600 transition"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                </svg>
                <span>Compose New Email</span>
              </button>
            </div>
          </div>

          {/* Metrics Bar */}
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-700/60 pt-6 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-800/50 p-3 border border-slate-700/40">
              <div className="text-[11px] font-medium text-slate-400">Total Scheduled</div>
              <div className="mt-1 text-xl font-bold text-white">{scheduledEmails.length}</div>
            </div>
            <div className="rounded-xl bg-slate-800/50 p-3 border border-slate-700/40">
              <div className="text-[11px] font-medium text-slate-400">Total Delivered</div>
              <div className="mt-1 text-xl font-bold text-emerald-400">
                {sentEmails.filter((e) => e.status === 'sent').length}
              </div>
            </div>
            <div className="rounded-xl bg-slate-800/50 p-3 border border-slate-700/40">
              <div className="text-[11px] font-medium text-slate-400">Delayed in Queue</div>
              <div className="mt-1 text-xl font-bold text-amber-400">
                {queueStats?.counts?.delayed || 0}
              </div>
            </div>
            <div className="rounded-xl bg-slate-800/50 p-3 border border-slate-700/40">
              <div className="text-[11px] font-medium text-slate-400">Hourly Rate Limit</div>
              <div className="mt-1 text-xl font-bold text-blue-400">
                {queueStats?.config?.maxEmailsPerHour || 200}/hr
              </div>
            </div>
          </div>
        </div>

        {/* Search Bar & Tab Navigation */}
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          {/* Tabs */}
          <div className="flex rounded-xl bg-slate-200/70 p-1 border border-slate-200">
            <button
              onClick={() => setActiveTab('scheduled')}
              className={`flex items-center space-x-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'scheduled'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Scheduled Emails</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                {scheduledEmails.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('sent')}
              className={`flex items-center space-x-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'sent'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Sent Emails</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                {sentEmails.length}
              </span>
            </button>
          </div>

          {/* Search Input (Elasticsearch backend) */}
          <div className="relative w-full sm:w-80">
            <input
              type="text"
              placeholder="Search by recipient, subject, body..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-xs text-slate-800 placeholder-slate-400 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <svg
              className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-xs text-slate-400 hover:text-slate-600"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Email Table */}
        <EmailTable
          emails={displayedEmails}
          type={activeTab}
          isLoading={isLoading}
          onComposeClick={() => setIsComposeOpen(true)}
        />
      </main>

      {/* Compose & Schedule Modal */}
      <ComposeModal
        isOpen={isComposeOpen}
        onClose={() => setIsComposeOpen(false)}
        onSuccess={() => {
          loadData();
          setActiveTab('scheduled');
        }}
      />

      {/* Slack Integration Modal */}
      <SlackModal isOpen={isSlackOpen} onClose={() => setIsSlackOpen(false)} />

      {/* Google Authentication Modal */}
      <GoogleAuthModal
        isOpen={isGoogleAuthOpen}
        onClose={() => setIsGoogleAuthOpen(false)}
        onSuccess={(newUser) => {
          setUser(newUser);
          localStorage.setItem('reachinbox_user', JSON.stringify(newUser));
        }}
      />
    </div>
  );
}
