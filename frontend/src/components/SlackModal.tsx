'use client';

import React, { useState, useEffect } from 'react';
import {
  fetchSlackStatus,
  connectSlackWebhookApi,
  disconnectSlackApi,
  testSlackAlertApi,
  fetchSlackAuthUrl,
} from '../lib/api';
import { SlackStatusResponse } from '../lib/types';

interface SlackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SlackModal({ isOpen, onClose }: SlackModalProps) {
  const [status, setStatus] = useState<SlackStatusResponse | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadStatus();
    }
  }, [isOpen]);

  async function loadStatus() {
    try {
      const data = await fetchSlackStatus();
      setStatus(data);
    } catch {
      setStatus(null);
    }
  }

  async function handleConnectOAuth() {
    try {
      const url = await fetchSlackAuthUrl();
      if (url) {
        window.location.href = url;
      } else {
        setFeedback({
          type: 'error',
          message: 'Slack OAuth Client ID not configured in backend .env. You can connect directly using a Webhook URL below!',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleConnectWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!webhookUrl.startsWith('https://hooks.slack.com/')) {
      setFeedback({
        type: 'error',
        message: 'Please enter a valid Slack webhook URL (starts with https://hooks.slack.com/)',
      });
      return;
    }

    setIsLoading(true);
    setFeedback(null);
    try {
      await connectSlackWebhookApi(webhookUrl);
      setFeedback({ type: 'success', message: 'Slack connected successfully via Webhook!' });
      setWebhookUrl('');
      await loadStatus();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleTestAlert() {
    setIsLoading(true);
    setFeedback(null);
    try {
      await testSlackAlertApi();
      setFeedback({
        type: 'success',
        message: 'Live test alert sent to your Slack channel! Check your Slack workspace.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDisconnect() {
    setIsLoading(true);
    setFeedback(null);
    try {
      await disconnectSlackApi();
      setFeedback({ type: 'success', message: 'Slack disconnected.' });
      await loadStatus();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsLoading(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#4A154B] text-white">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 15a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 2 2v-2H7zm0-1a2 2 0 1 1 2-2v2H7zm-1-2a2 2 0 1 1-2 2h2v-2zm9-6a2 2 0 1 1 2 2h-2V6zm-1 0a2 2 0 1 1-2-2v2h2zm0 1a2 2 0 1 1-2 2v-2h2zm1 2a2 2 0 1 1 2-2h-2v2zm-6 9a2 2 0 1 1-2 2v-2h2zm0-1a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 2 2v-2h-2zm2-1a2 2 0 1 1-2-2h2v2zm6-9a2 2 0 1 1 2-2v2h-2zm0 1a2 2 0 1 1 2 2h-2v-2zm-1 0a2 2 0 1 1-2-2v2h2zm-2 1a2 2 0 1 1 2 2h-2v-2z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Slack Notifications</h2>
              <p className="text-xs text-slate-500">Real-time alerts whenever a sender reaches hourly rate limits.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-4 rounded-xl border p-3 text-xs ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="mt-5 space-y-6">
          {/* Status Box */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Integration Status</div>
              <div className="mt-1 flex items-center space-x-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    status?.connected ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                <span className="text-sm font-bold text-slate-900">
                  {status?.connected ? 'Connected to Slack' : 'Not Connected'}
                </span>
              </div>
              {status?.connected && status.integration?.channel && (
                <div className="mt-0.5 text-xs text-slate-500">
                  Target channel: <span className="font-medium text-slate-700">#{status.integration.channel}</span>
                </div>
              )}
            </div>

            {status?.connected ? (
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleTestAlert}
                  disabled={isLoading}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-sm hover:bg-slate-50"
                >
                  Send Test Alert
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={isLoading}
                  className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 shadow-sm hover:bg-red-50"
                >
                  Disconnect
                </button>
              </div>
            ) : null}
          </div>

          {!status?.connected && (
            <>
              {/* Option 1: Real OAuth */}
              <div>
                <div className="text-xs font-semibold text-slate-700">Method 1: Slack OAuth Flow</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Connect ReachInbox with your Slack workspace using standard OAuth 2.0 authorization.
                </p>
                <button
                  type="button"
                  onClick={handleConnectOAuth}
                  className="mt-2.5 flex w-full items-center justify-center space-x-2 rounded-xl bg-[#4A154B] py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#3d113e]"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 15a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 2 2v-2H7zm0-1a2 2 0 1 1 2-2v2H7zm-1-2a2 2 0 1 1-2 2h2v-2zm9-6a2 2 0 1 1 2 2h-2V6zm-1 0a2 2 0 1 1-2-2v2h2zm0 1a2 2 0 1 1-2 2v-2h2zm1 2a2 2 0 1 1 2-2h-2v2zm-6 9a2 2 0 1 1-2 2v-2h2zm0-1a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 2 2v-2h-2zm2-1a2 2 0 1 1-2-2h2v2zm6-9a2 2 0 1 1 2-2v2h-2zm0 1a2 2 0 1 1 2 2h-2v-2zm-1 0a2 2 0 1 1-2-2v2h2zm-2 1a2 2 0 1 1 2 2h-2v-2z" />
                  </svg>
                  <span>Authorize with Slack</span>
                </button>
              </div>

              {/* Divider */}
              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-slate-200" />
                <span className="absolute bg-white px-2 text-[10px] uppercase tracking-wider text-slate-400">
                  or connect via webhook
                </span>
              </div>

              {/* Option 2: Direct Webhook */}
              <form onSubmit={handleConnectWebhook}>
                <div className="text-xs font-semibold text-slate-700">Method 2: Incoming Webhook URL</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Paste a webhook URL from your Slack Incoming Webhooks integration for immediate testing.
                </p>
                <div className="mt-2 flex space-x-2">
                  <input
                    type="url"
                    placeholder="https://hooks.slack.com/services/T00/B00/XXXX"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                  <button
                    type="submit"
                    disabled={isLoading || !webhookUrl}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
