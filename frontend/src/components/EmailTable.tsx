'use client';

import React from 'react';
import { EmailRecord } from '../lib/types';

interface EmailTableProps {
  emails: EmailRecord[];
  type: 'scheduled' | 'sent';
  isLoading: boolean;
  onComposeClick: () => void;
}

export default function EmailTable({ emails, type, isLoading, onComposeClick }: EmailTableProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 shadow-sm">
        <svg className="h-8 w-8 animate-spin text-brand-600" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
        <p className="mt-3 text-xs font-medium text-slate-500">Loading emails from database...</p>
      </div>
    );
  }

  if (emails.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>
        <h3 className="mt-4 text-sm font-semibold text-slate-900">
          {type === 'scheduled' ? 'No scheduled emails yet' : 'No sent emails yet'}
        </h3>
        <p className="mt-1 max-w-sm text-xs text-slate-500">
          {type === 'scheduled'
            ? 'Start by creating your first outreach campaign. Emails will be queued and sent through BullMQ.'
            : 'Once scheduled jobs reach their send time, they will appear here with live Ethereal delivery previews.'}
        </p>
        <button
          onClick={onComposeClick}
          className="mt-5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
        >
          Compose New Email
        </button>
      </div>
    );
  }

  function formatTimestamp(isoString: string | null): string {
    if (!isoString) return '-';
    try {
      const d = new Date(isoString);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return isoString;
    }
  }

  function renderStatusBadge(status: string, errorMessage?: string | null) {
    if (status === 'sent') {
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
          Sent
        </span>
      );
    }
    if (status === 'rescheduled') {
      return (
        <span
          className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
          title={errorMessage || 'Rescheduled to next hour window due to rate limit'}
        >
          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-amber-500"></span>
          Rate Limit Deferred
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span
          className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700"
          title={errorMessage || 'Failed to send'}
        >
          <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-red-500"></span>
          Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
        <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-blue-500"></span>
        Scheduled
      </span>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th scope="col" className="px-6 py-3.5">Recipient</th>
              <th scope="col" className="px-6 py-3.5">Subject & Preview</th>
              <th scope="col" className="px-6 py-3.5">Status</th>
              <th scope="col" className="px-6 py-3.5">
                {type === 'scheduled' ? 'Scheduled For' : 'Sent At'}
              </th>
              {type === 'sent' && (
                <th scope="col" className="px-6 py-3.5 text-right">Ethereal Preview</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {emails.map((email) => (
              <tr key={email.id} className="hover:bg-slate-50/80 transition">
                <td className="whitespace-nowrap px-6 py-4 font-medium text-slate-900">
                  <div className="flex items-center space-x-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                      {email.recipient_email.charAt(0).toUpperCase()}
                    </div>
                    <span>{email.recipient_email}</span>
                  </div>
                </td>
                <td className="max-w-xs truncate px-6 py-4">
                  <div className="font-semibold text-slate-800">{email.subject}</div>
                  <div className="truncate text-slate-400">{email.body}</div>
                </td>
                <td className="whitespace-nowrap px-6 py-4">
                  {renderStatusBadge(email.status, email.error_message)}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-slate-500">
                  {formatTimestamp(type === 'scheduled' ? email.scheduled_time : email.sent_time)}
                </td>
                {type === 'sent' && (
                  <td className="whitespace-nowrap px-6 py-4 text-right">
                    {email.ethereal_preview_url ? (
                      <a
                        href={email.ethereal_preview_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-brand-600 shadow-sm hover:bg-slate-50"
                      >
                        <span>View Email</span>
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                      </a>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
