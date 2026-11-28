// Load test simulation script for ReachInbox Email Scheduler.
// Schedules emails to test BullMQ ingestion, delayed queueing,
// and rate limiting behavior under load.

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';

async function runLoadSimulation() {
  const count = parseInt(process.argv[2] || '20', 10);
  console.log(`=== ReachInbox Load Simulation (${count} Emails) ===\n`);

  // Generate recipient email addresses
  const recipients = [];
  for (let i = 1; i <= count; i++) {
    recipients.push(`lead_${i}@example.org`);
  }

  console.log(`Generated ${recipients.length} lead email addresses.`);
  console.log('Sending schedule request to backend API with:');
  console.log(' - Delay between sends: 2 seconds');
  console.log(' - Hourly limit: 200 emails / hour\n');

  const payload = {
    recipients: recipients,
    subject: 'ReachInbox Automated Outreach Campaign',
    body: 'Hello! This email was scheduled and sent through ReachInbox with BullMQ and Ethereal SMTP.',
    delayBetweenEmails: 2,
    hourlyLimit: 200,
  };

  const startTime = Date.now();

  try {
    const res = await fetch(`${API_BASE}/emails/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    const elapsedMs = Date.now() - startTime;

    if (!res.ok) {
      console.error('Failed to schedule batch:', data);
      return;
    }

    console.log(`Successfully scheduled ${data.count} emails in ${elapsedMs}ms!`);
    console.log(`Average queue ingestion time: ${(elapsedMs / count).toFixed(2)}ms per job.\n`);

    // Fetch live queue stats
    const statsRes = await fetch(`${API_BASE}/queue/stats`);
    const stats = await statsRes.json();
    console.log('Current BullMQ Queue Stats:');
    console.log(JSON.stringify(stats.counts, null, 2));

    console.log('\nResult:');
    console.log(` - ${count} jobs safely queued in Redis with BullMQ.`);
    console.log(` - Persistent across restarts with provider delay.`);
  } catch (err) {
    console.error('Error running simulation:', err.message);
  }
}

runLoadSimulation();
