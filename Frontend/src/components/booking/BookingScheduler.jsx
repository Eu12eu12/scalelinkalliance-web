// Book a Free AI Automation Assessment call: pick a day, pick a time, add details.
// Times come from /api/bookings/availability and are shown in the visitor's own time zone.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FaCalendarCheck, FaChevronLeft, FaClock, FaPhoneAlt, FaCheckCircle } from 'react-icons/fa';

const visitorTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
const tzLabel = (() => {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date());
    return p.find(x => x.type === 'timeZoneName')?.value || visitorTz;
  } catch { return visitorTz; }
})();
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const fullFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const localDayKey = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayParts = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    weekday: date.toLocaleDateString(undefined, { weekday: 'short' }),
    day: date.getDate(),
    month: date.toLocaleDateString(undefined, { month: 'short' }),
    long: date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  };
};
const googleCalUrl = (startIso, minutes) => {
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const s = new Date(startIso); const e = new Date(s.getTime() + minutes * 60000);
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: 'Free AI Automation Assessment call: ScaleLink Alliance',
    dates: `${f(s)}/${f(e)}`, details: 'ScaleLink Alliance will call you at the number you gave.'
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
};

const inputCls = 'w-full px-4 py-3 rounded-lg border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#18264A]/30 focus:border-[#18264A]';

const BookingScheduler = ({ title = 'Book your free assessment call', compact = false }) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [slotMinutes, setSlotMinutes] = useState(30);
  const [allSlots, setAllSlots] = useState([]);
  const [dayKey, setDayKey] = useState('');
  const [slot, setSlot] = useState('');
  const [form, setForm] = useState({ firstName: '', lastName: '', businessName: '', email: '', phone: '', websiteUrl: '', notes: '', agreeToContact: false, company_website: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const boxRef = useRef(null);
  useEffect(() => {
    if (done) boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [done]);

  const load = () => {
    setLoading(true); setLoadError('');
    return fetch('/api/bookings/availability')
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => {
        setSlotMinutes(data.slotMinutes || 30);
        setAllSlots((data.days || []).flatMap(d => d.slots));
      })
      .catch(() => setLoadError('We couldn’t load the calendar. Please refresh, or request a call with the form instead.'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  // Group by the visitor's local day (a New York slot can fall on another date elsewhere)
  const byDay = useMemo(() => {
    const m = new Map();
    allSlots.forEach(iso => { const k = localDayKey(iso); if (!m.has(k)) m.set(k, []); m.get(k).push(iso); });
    return m;
  }, [allSlots]);
  const dayKeys = [...byDay.keys()].sort();
  useEffect(() => { if (!dayKey || !byDay.has(dayKey)) setDayKey(dayKeys[0] || ''); }, [byDay]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.agreeToContact) { setError('Please tick the box so we can contact you about your call.'); return; }
    setSending(true);
    try {
      const r = await fetch('/api/bookings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, startsAt: slot, timeZone: visitorTz })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) { setDone({ startsAt: slot, token: data.manageToken }); return; }
      if (data.code === 'SLOT_TAKEN' || r.status === 400 && /available/i.test(data.message || '')) {
        setSlot(''); await load();
      }
      setError(data.message || 'Something went wrong. Please try again.');
    } catch {
      setError('Connection problem. Please check your internet and try again.');
    } finally {
      setSending(false);
    }
  };

  const wrap = `bg-white text-gray-900 rounded-2xl shadow-xl border border-gray-100 ${compact ? 'p-5' : 'p-6 md:p-8'}`;

  if (done) {
    return (
      <div className={wrap} role="status" ref={boxRef}>
        <div className="text-center">
          <FaCheckCircle className="text-emerald-500 text-5xl mx-auto mb-4" />
          <h3 className="text-2xl font-bold text-[#18264A] mb-2">You're booked!</h3>
          <p className="text-lg font-semibold mb-1">{fullFmt.format(new Date(done.startsAt))}</p>
          <p className="text-gray-600 mb-6">We'll call you at <strong>{form.phone}</strong>. A confirmation is on its way to <strong>{form.email}</strong>.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a href={googleCalUrl(done.startsAt, slotMinutes)} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#18264A] text-white font-semibold hover:bg-[#22346a]">
              <FaCalendarCheck /> Add to Google Calendar
            </a>
            {done.token && (
              <a href={`/booking/${done.token}`} className="inline-flex items-center justify-center px-5 py-3 rounded-lg border border-gray-300 font-semibold hover:bg-gray-50">
                Reschedule or cancel
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={wrap}>
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h3 className="text-xl md:text-2xl font-bold text-[#18264A]">{title}</h3>
          <p className="text-gray-600 text-sm mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1"><FaClock /> {slotMinutes} minutes</span>
            <span className="inline-flex items-center gap-1"><FaPhoneAlt /> Phone call</span>
            <span>Free, no obligation</span>
          </p>
        </div>
      </div>

      {loading && <p className="text-gray-500 py-8 text-center" aria-live="polite">Loading available times…</p>}
      {!loading && loadError && <p className="text-red-600 py-4">{loadError}</p>}
      {!loading && !loadError && dayKeys.length === 0 && (
        <p className="text-gray-600 py-4">No times are open right now. Please request a call with the form and we'll reach out.</p>
      )}

      {!loading && !loadError && dayKeys.length > 0 && !slot && (
        <>
          <p className="text-sm font-semibold text-gray-700 mb-2">1. Pick a day</p>
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x" role="listbox" aria-label="Available days">
            {dayKeys.map(k => {
              const p = dayParts(k);
              const active = k === dayKey;
              return (
                <button key={k} type="button" role="option" aria-selected={active} onClick={() => setDayKey(k)}
                  className={`snap-start shrink-0 w-[4.5rem] py-2 rounded-xl border text-center transition-colors ${active ? 'bg-[#18264A] border-[#18264A] text-white' : 'border-gray-200 hover:border-[#18264A] text-gray-800'}`}>
                  <span className="block text-xs uppercase tracking-wide opacity-80">{p.weekday}</span>
                  <span className="block text-xl font-bold leading-tight">{p.day}</span>
                  <span className="block text-xs opacity-80">{p.month}</span>
                </button>
              );
            })}
          </div>

          {dayKey && (
            <>
              <p className="text-sm font-semibold text-gray-700 mt-5 mb-2">
                2. Pick a time on {dayParts(dayKey).long} <span className="font-normal text-gray-500">(times in your time zone, {tzLabel})</span>
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {(byDay.get(dayKey) || []).map(iso => (
                  <button key={iso} type="button" onClick={() => { setSlot(iso); setError(''); }}
                    className="py-2.5 rounded-lg border border-emerald-500 text-emerald-700 font-semibold hover:bg-emerald-500 hover:text-white transition-colors">
                    {timeFmt.format(new Date(iso))}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {slot && (
        <form onSubmit={submit} noValidate>
          <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-5">
            <div>
              <p className="text-xs uppercase tracking-wide text-emerald-700 font-bold">Your call</p>
              <p className="font-semibold">{fullFmt.format(new Date(slot))}</p>
            </div>
            <button type="button" onClick={() => setSlot('')} className="inline-flex items-center gap-1 text-sm font-semibold text-[#18264A] underline">
              <FaChevronLeft /> Change
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <input className={inputCls} placeholder="First name *" autoComplete="given-name" required value={form.firstName} onChange={set('firstName')} aria-label="First name" />
            <input className={inputCls} placeholder="Last name *" autoComplete="family-name" required value={form.lastName} onChange={set('lastName')} aria-label="Last name" />
            <input className={`${inputCls} sm:col-span-2`} placeholder="Business name *" autoComplete="organization" required value={form.businessName} onChange={set('businessName')} aria-label="Business name" />
            <input className={inputCls} type="email" placeholder="Email *" autoComplete="email" required value={form.email} onChange={set('email')} aria-label="Email" />
            <input className={inputCls} type="tel" placeholder="Phone we should call *" autoComplete="tel" required value={form.phone} onChange={set('phone')} aria-label="Phone" />
            <input className={`${inputCls} sm:col-span-2`} placeholder="Website (optional)" autoComplete="url" value={form.websiteUrl} onChange={set('websiteUrl')} aria-label="Website" />
            <textarea className={`${inputCls} sm:col-span-2`} rows={2} placeholder="What takes up most of your time? (optional)" value={form.notes} onChange={set('notes')} aria-label="Notes" />
            {/* Spam trap: hidden from people */}
            <input type="text" name="company_website" tabIndex={-1} autoComplete="off" value={form.company_website} onChange={set('company_website')} className="hidden" aria-hidden="true" />
          </div>

          <label className="flex items-start gap-2 mt-4 text-sm text-gray-700">
            <input type="checkbox" checked={form.agreeToContact} onChange={set('agreeToContact')} className="mt-1" />
            <span>I agree to be contacted by ScaleLink Alliance about this call.</span>
          </label>

          {error && <p className="text-red-600 text-sm mt-3" role="alert">{error}</p>}

          <button type="submit" disabled={sending}
            className="mt-5 w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#0b1530] font-bold text-lg transition-colors">
            {sending ? 'Booking…' : 'Confirm my free call'}
          </button>
        </form>
      )}
    </div>
  );
};

export default BookingScheduler;
