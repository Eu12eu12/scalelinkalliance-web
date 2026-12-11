// /booking/:token: view, cancel or reschedule an assessment call (link from the confirmation email)
import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import BookingScheduler from '../components/booking/BookingScheduler';

const fullFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

const ManageBookingPage = () => {
  const { token } = useParams();
  const [booking, setBooking] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | notfound | rescheduling
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Your assessment call | ScaleLink Alliance';
    const robots = document.createElement('meta');
    robots.name = 'robots'; robots.content = 'noindex';
    document.head.appendChild(robots);
    fetch(`/api/bookings/manage/${encodeURIComponent(token)}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { setBooking(d.booking); setState('ready'); })
      .catch(() => setState('notfound'));
    return () => robots.remove();
  }, [token]);

  const cancel = async (thenReschedule) => {
    setBusy(true); setError('');
    try {
      const r = await fetch(`/api/bookings/manage/${encodeURIComponent(token)}/cancel`, { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      setBooking(d.booking);
      if (thenReschedule) setState('rescheduling');
    } catch (e) {
      setError(e.message || 'Could not cancel. Please contact us.');
    } finally { setBusy(false); }
  };

  const upcoming = booking && booking.status === 'confirmed' && new Date(booking.startsAt) > new Date();

  return (
    <main className="min-h-[70vh] bg-gray-50 py-16">
      <div className="container mx-auto px-4 max-w-2xl">
        {state === 'loading' && <p className="text-center text-gray-500">Loading your booking…</p>}

        {state === 'notfound' && (
          <div className="bg-white rounded-2xl shadow p-8 text-center">
            <h1 className="text-2xl font-bold text-[#18264A] mb-2">We couldn't find that booking</h1>
            <p className="text-gray-600 mb-6">The link may be incomplete. You can book a new time below.</p>
            <BookingScheduler compact />
          </div>
        )}

        {state === 'rescheduling' && (
          <>
            <p className="text-center text-gray-700 mb-4">Your previous time is cancelled. Pick a new one:</p>
            <BookingScheduler title="Pick a new time" />
          </>
        )}

        {state === 'ready' && booking && (
          <div className="bg-white rounded-2xl shadow p-8">
            <p className="text-xs uppercase tracking-[0.18em] font-bold text-emerald-600 mb-2">Free AI Automation Assessment</p>
            <h1 className="text-2xl font-bold text-[#18264A] mb-4">
              {booking.status === 'cancelled' ? 'This call is cancelled' : upcoming ? `Your call, ${booking.firstName}` : 'This call has passed'}
            </h1>
            <p className="text-lg font-semibold">{fullFmt.format(new Date(booking.startsAt))}</p>
            <p className="text-gray-600 mb-6">{booking.durationMinutes}-minute phone call to {booking.phone} · {booking.businessName}</p>

            {error && <p className="text-red-600 mb-4" role="alert">{error}</p>}

            {upcoming && (
              <div className="flex flex-col sm:flex-row gap-3">
                <button disabled={busy} onClick={() => cancel(true)} className="px-5 py-3 rounded-lg bg-[#18264A] text-white font-semibold hover:bg-[#22346a] disabled:opacity-60">
                  Reschedule
                </button>
                <button disabled={busy} onClick={() => cancel(false)} className="px-5 py-3 rounded-lg border border-red-300 text-red-700 font-semibold hover:bg-red-50 disabled:opacity-60">
                  Cancel call
                </button>
              </div>
            )}
            {!upcoming && (
              <button onClick={() => setState('rescheduling')} className="px-5 py-3 rounded-lg bg-[#18264A] text-white font-semibold hover:bg-[#22346a]">
                Book a new time
              </button>
            )}
            <p className="text-sm text-gray-500 mt-8"><Link to="/" className="underline">Back to ScaleLink Alliance</Link></p>
          </div>
        )}
      </div>
    </main>
  );
};

export default ManageBookingPage;
