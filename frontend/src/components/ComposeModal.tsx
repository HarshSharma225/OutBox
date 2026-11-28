'use client';

import React, { useState } from 'react';
import { scheduleEmailsApi } from '../lib/api';

interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ComposeModal({ isOpen, onClose, onSuccess }: ComposeModalProps) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [recipientsText, setRecipientsText] = useState('');
  const [detectedEmails, setDetectedEmails] = useState<string[]>([]);
  const [sendOption, setSendOption] = useState<'immediate' | 'future'>('immediate');
  const [futureTime, setFutureTime] = useState('');
  const [delaySeconds, setDelaySeconds] = useState(2);
  const [hourlyLimit, setHourlyLimit] = useState(200);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Extract email addresses from raw text using regex
  function extractEmails(text: string): string[] {
    const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const matches = text.match(emailRegex) || [];
    // Deduplicate
    return Array.from(new Set(matches.map((e) => e.toLowerCase().trim())));
  }

  // Handle CSV or TXT lead file upload
  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const found = extractEmails(content);
        setDetectedEmails(found);
        setRecipientsText(found.join('\n'));
      }
    };
    reader.readAsText(file);
  }

  // Handle manual typing in recipients textarea
  function handleManualRecipientsChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const text = e.target.value;
    setRecipientsText(text);
    const found = extractEmails(text);
    setDetectedEmails(found);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const emailList = detectedEmails.length > 0 ? detectedEmails : extractEmails(recipientsText);
    if (emailList.length === 0) {
      setError('Please add at least one valid recipient email address.');
      return;
    }

    if (!subject.trim()) {
      setError('Subject cannot be empty.');
      return;
    }

    if (!body.trim()) {
      setError('Email body cannot be empty.');
      return;
    }

    let calculatedStartTime = new Date().toISOString();
    if (sendOption === 'future' && futureTime) {
      const selected = new Date(futureTime);
      if (isNaN(selected.getTime())) {
        setError('Please select a valid future date and time.');
        return;
      }
      calculatedStartTime = selected.toISOString();
    }

    setIsSubmitting(true);
    try {
      await scheduleEmailsApi({
        recipients: emailList,
        subject: subject.trim(),
        body: body.trim(),
        startTime: calculatedStartTime,
        delayBetweenEmails: Number(delaySeconds),
        hourlyLimit: Number(hourlyLimit),
      });

      // Reset form
      setSubject('');
      setBody('');
      setRecipientsText('');
      setDetectedEmails([]);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to schedule emails');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Compose & Schedule Outreach</h2>
            <p className="text-xs text-slate-500">
              Set up your campaign with smart staggered delays and hourly rate protection.
            </p>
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

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Lead List Upload & Manual Input */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Recipients / Lead List
            </label>

            {/* CSV File Upload Banner */}
            <div className="mt-1.5 flex items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
              <div className="flex items-center space-x-3">
                <svg className="h-6 w-6 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <div>
                  <div className="text-xs font-medium text-slate-800">Upload CSV or TXT lead file</div>
                  <div className="text-[11px] text-slate-500">Auto-detects and extracts valid email addresses</div>
                </div>
              </div>
              <label className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm border border-slate-200 hover:bg-slate-50">
                Browse File
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Detected Emails Count Badge */}
            {detectedEmails.length > 0 && (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                <span className="font-semibold">
                  Detected {detectedEmails.length} valid lead {detectedEmails.length === 1 ? 'email' : 'emails'}
                </span>
                <span className="text-[11px] text-emerald-600">Ready to schedule</span>
              </div>
            )}

            {/* Manual input fallback */}
            <textarea
              rows={3}
              placeholder="Or paste emails here (separated by comma, space, or newline)..."
              value={recipientsText}
              onChange={handleManualRecipientsChange}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Email Subject
            </label>
            <input
              type="text"
              placeholder="e.g. Quick question about scaling outreach with ReachInbox"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Body */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Email Body
            </label>
            <textarea
              rows={5}
              placeholder="Write your email copy here..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Timing & Delay Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Start Time Option */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                When to Start
              </label>
              <div className="mt-1.5 flex rounded-xl border border-slate-200 p-1">
                <button
                  type="button"
                  onClick={() => setSendOption('immediate')}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                    sendOption === 'immediate'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Start Now
                </button>
                <button
                  type="button"
                  onClick={() => setSendOption('future')}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                    sendOption === 'future'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Schedule Later
                </button>
              </div>

              {sendOption === 'future' && (
                <input
                  type="datetime-local"
                  value={futureTime}
                  onChange={(e) => setFutureTime(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              )}
            </div>

            {/* Delay & Hourly Limit */}
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Delay Between Sends
                  </label>
                  <span className="text-xs font-bold text-slate-800">{delaySeconds}s</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="30"
                  value={delaySeconds}
                  onChange={(e) => setDelaySeconds(Number(e.target.value))}
                  className="mt-2 w-full accent-brand-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>1s</span>
                  <span>15s</span>
                  <span>30s</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Hourly Limit (emails / hr)
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={hourlyLimit}
                  onChange={(e) => setHourlyLimit(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end space-x-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-brand-600 to-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-md hover:from-brand-700 hover:to-emerald-700 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <svg className="h-4 w-4 animate-spin text-white" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>Scheduling...</span>
                </>
              ) : (
                <span>Schedule Campaign</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
