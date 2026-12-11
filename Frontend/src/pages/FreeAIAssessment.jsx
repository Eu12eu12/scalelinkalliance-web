// Frontend/src/pages/FreeAIAssessment.jsx
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FaCheckCircle, FaRobot } from 'react-icons/fa';
import axios from 'axios';
import PhoneInput, { isValidPhoneNumber } from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import BookingScheduler from '../components/booking/BookingScheduler';

const ASSESSMENT_ITEMS = [
  'Missed calls and how quickly you reply',
  'Website inquiries and first responses',
  'Appointment booking and reminders',
  'Quote follow-ups',
  'Keeping customer information in one place',
  'Reconnecting with previous customers'
];

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  businessName: '',
  websiteUrl: '',
  email: '',
  phone: '',
  message: '',
  agreeToContact: false
};

const inputClass = (hasError) =>
  `w-full px-4 py-2.5 border ${hasError ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition outline-none`;

const Field = ({ id, label, required, error, className = '', children }) => (
  <div className={className}>
    <label htmlFor={id} className="block text-sm font-semibold text-gray-700 mb-1.5">
      {label}{' '}
      {required
        ? <span className="text-red-500">*</span>
        : <span className="text-gray-500 text-xs">(optional)</span>}
    </label>
    {children}
    {error && <p id={`${id}-error`} className="text-red-600 text-xs mt-1">{error}</p>}
  </div>
);

const FreeAIAssessment = () => {
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    document.title = 'Free AI Automation Assessment | ScaleLink Alliance';
    let tag = document.querySelector('meta[name="description"]');
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute('name', 'description');
      document.head.appendChild(tag);
    }
    tag.setAttribute('content', 'Request a free AI automation assessment and see where your business could respond faster, follow up automatically and miss fewer opportunities.');
  }, []);

  const setField = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
    setSubmitError('');
  };

  const handleChange = ({ target: { name, value, type, checked } }) =>
    setField(name, type === 'checkbox' ? checked : value);

  const validate = () => {
    const next = {};
    if (!formData.firstName.trim()) next.firstName = 'First name is required';
    if (!formData.lastName.trim()) next.lastName = 'Last name is required';
    if (!formData.businessName.trim()) next.businessName = 'Business name is required';
    if (!/^\S+@\S+\.\S+$/.test(formData.email.trim())) next.email = 'Please enter a valid email address';
    if (!formData.phone || !isValidPhoneNumber(formData.phone)) next.phone = 'Please enter a valid phone number';
    if (!formData.agreeToContact) next.agreeToContact = 'You must agree to be contacted';
    setErrors(next);
    // Jump to the first problem, which may be off-screen on a phone
    const [firstInvalid] = Object.keys(next);
    const field = firstInvalid && document.getElementById(firstInvalid);
    if (field) {
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: 'center' });
    }
    return !firstInvalid;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setSubmitError('');
    try {
      const { data } = await axios.post('/api/leads/ai-assessment', formData);
      if (!data.success) throw new Error('Request was not saved');
      setSubmitted(true);
      window.scrollTo({ top: 0 });
    } catch (error) {
      console.error('Submission error:', error);
      setSubmitError(error.response?.data?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const textInput = (name, props = {}) => (
    <input
      id={name}
      name={name}
      type="text"
      value={formData[name]}
      onChange={handleChange}
      aria-invalid={Boolean(errors[name])}
      aria-describedby={errors[name] ? `${name}-error` : undefined}
      className={inputClass(errors[name])}
      {...props}
    />
  );

  if (submitted) {
    return (
      <div className="bg-gray-50 py-16 md:py-24">
        <div className="container mx-auto px-4 max-w-2xl">
          <div role="status" className="bg-white rounded-2xl shadow-xl p-8 md:p-10 border border-green-200 text-center">
            <FaCheckCircle className="text-green-500 text-5xl mx-auto mb-6" />
            <h1 className="text-3xl font-bold text-gray-900 mb-3">Request received</h1>
            <p className="text-lg text-gray-600 mb-8">
              Thanks, {formData.firstName}. Our team will contact you to talk through how your business currently handles calls, inquiries and follow-ups.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link to="/services/ai-automation" className="px-6 py-3 bg-[#18264A] text-white font-bold rounded-xl hover:bg-[#101c38] transition">
                Explore AI Automation
              </Link>
              <Link to="/" className="px-6 py-3 border-2 border-gray-300 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 transition">
                Return to Home
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-b from-gray-50 to-white py-12 md:py-20">
      <div className="container mx-auto px-4 max-w-5xl">
        <div className="text-center mb-10 md:mb-12">
          <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-200 px-4 py-1.5 rounded-full text-sm font-semibold mb-4">
            <FaRobot /> Free, with no obligation
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">Free AI Automation Assessment</h1>
          <p className="text-lg md:text-xl text-gray-600 max-w-2xl mx-auto">
            Find out where your business could respond faster, follow up automatically and miss fewer opportunities.
          </p>
        </div>

        <div id="book-assessment" className="max-w-3xl mx-auto mb-12" style={{ scrollMarginTop: '96px' }}>
          <BookingScheduler title="Book your free 30-minute call now" />
          <p className="text-center text-gray-600 mt-4">
            None of these times work? <a href="#request-form" className="text-[#18264A] font-semibold underline">Send a request</a> and we'll find a time with you.
          </p>
        </div>

        <div id="request-form" className="grid md:grid-cols-2 gap-8 md:gap-10 items-start" style={{ scrollMarginTop: '96px' }}>
          <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 border border-gray-100 order-2 md:order-1">
            <h2 className="text-xl font-bold text-gray-900 mb-4">What we'll look at</h2>
            <ul className="space-y-3">
              {ASSESSMENT_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-3 text-gray-700">
                  <FaCheckCircle className="text-emerald-500 mt-1 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-sm text-gray-700">
              We'll show you which of these could be automated in your business and where it makes sense to start.
            </p>
          </div>

          <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 border border-gray-100 order-1 md:order-2">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Request your assessment</h2>

            {submitError && (
              <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{submitError}</div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field id="firstName" label="First name" required error={errors.firstName}>
                  {textInput('firstName', { autoComplete: 'given-name' })}
                </Field>
                <Field id="lastName" label="Last name" required error={errors.lastName}>
                  {textInput('lastName', { autoComplete: 'family-name' })}
                </Field>
                <Field id="businessName" label="Business name" required error={errors.businessName} className="sm:col-span-2">
                  {textInput('businessName', { autoComplete: 'organization' })}
                </Field>
                <Field id="email" label="Email address" required error={errors.email} className="sm:col-span-2">
                  {textInput('email', { type: 'email', autoComplete: 'email' })}
                </Field>
                <Field id="phone" label="Phone number" required error={errors.phone} className="sm:col-span-2">
                  <PhoneInput
                    id="phone"
                    international
                    defaultCountry="US"
                    value={formData.phone}
                    onChange={(value) => setField('phone', value || '')}
                    className="w-full"
                  />
                </Field>
                <Field id="websiteUrl" label="Website" className="sm:col-span-2">
                  {textInput('websiteUrl', { autoComplete: 'url', placeholder: 'yourbusiness.com' })}
                </Field>
                <Field id="message" label="What takes up most of your time?" className="sm:col-span-2">
                  <textarea
                    id="message"
                    name="message"
                    rows="3"
                    value={formData.message}
                    onChange={handleChange}
                    className={`${inputClass(false)} resize-none`}
                    placeholder="For example: missed calls, chasing quotes or booking appointments"
                  />
                </Field>
              </div>

              <label className="flex items-start gap-3 mt-5">
                <input id="agreeToContact" type="checkbox" name="agreeToContact" checked={formData.agreeToContact} onChange={handleChange} className="mt-1 w-4 h-4" />
                <span className="text-sm text-gray-600">
                  I agree to be contacted about my AI automation assessment. <span className="text-red-500">*</span>
                </span>
              </label>
              {errors.agreeToContact && <p className="text-red-600 text-xs mt-1">{errors.agreeToContact}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-6 px-8 py-3.5 bg-[#18264A] text-white font-bold rounded-xl hover:bg-[#101c38] transition-colors shadow-lg disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {loading ? 'Sending...' : 'Get My Free Assessment'}
              </button>
              <p className="text-center text-xs text-gray-500 mt-4">
                See our <Link to="/legal?tab=privacy" className="underline">Privacy Policy</Link> for how we handle your information.
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FreeAIAssessment;
