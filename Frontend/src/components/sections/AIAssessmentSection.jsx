// Homepage offer: free AI automation assessment, with online booking
import React from 'react';
import { Link } from 'react-router-dom';
import { FaArrowRight, FaCalendarCheck, FaCommentDots, FaFileInvoiceDollar, FaRobot } from 'react-icons/fa';
import BookingScheduler from '../booking/BookingScheduler';

const EXAMPLES = [
  { icon: <FaCommentDots />, title: 'Missed call?', text: 'A text goes out automatically.' },
  { icon: <FaCalendarCheck />, title: 'New inquiry?', text: 'They get a reply and can book online.' },
  { icon: <FaFileInvoiceDollar />, title: 'Quote sent?', text: 'The follow-up happens on its own.' }
];

const scrollToBooking = (e) => {
  const el = document.getElementById('book-assessment');
  if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
};

const AIAssessmentSection = () => (
  <section aria-labelledby="ai-assessment-heading" className="py-16 bg-[#18264A] text-white">
    <div className="container mx-auto px-4">
      <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
        <div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/15 text-emerald-300 text-xs font-bold uppercase tracking-[0.18em]">
            <FaRobot /> Free AI Automation Assessment
          </span>
          <h2 id="ai-assessment-heading" className="text-3xl lg:text-4xl font-bold mt-4 mb-4">
            Stop losing customers while you're busy working
          </h2>
          <p className="text-lg text-white/85 mb-8 leading-relaxed">
            Find out which calls, inquiries and follow-ups your business could handle automatically. It's free, with no obligation.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href="#book-assessment"
              onClick={scrollToBooking}
              className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-emerald-500 hover:bg-emerald-400 text-[#0b1530] font-bold rounded-xl transition-colors shadow-lg"
            >
              <FaCalendarCheck /> Book a Free Call
            </a>
            <Link
              to="/free-ai-assessment"
              className="inline-flex items-center justify-center gap-2 px-6 py-4 border border-white/30 hover:bg-white/10 text-white font-semibold rounded-xl transition-colors"
            >
              Or have us contact you <FaArrowRight />
            </Link>
          </div>
        </div>
        <ul className="space-y-4">
          {EXAMPLES.map(({ icon, title, text }) => (
            <li key={title} className="flex items-center gap-4 bg-white/10 border border-white/15 rounded-xl p-5">
              <span className="text-2xl text-emerald-300 shrink-0">{icon}</span>
              <div>
                <p className="font-bold">{title}</p>
                <p className="text-white/80">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div id="book-assessment" className="max-w-3xl mx-auto mt-12" style={{ scrollMarginTop: '96px' }}>
        <BookingScheduler title="Pick a time for your free 30-minute assessment call" />
      </div>
    </div>
  </section>
);

export default AIAssessmentSection;
