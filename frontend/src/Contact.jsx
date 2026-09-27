import { useState, useRef, useEffect } from 'react';
import SimpleNav from './Simplenav';
import './Contact.css';
import { apiFetch, apiPost } from './Api';
import { isEmail } from './uk';

const SUBJECTS = [
  'General enquiry',
  'Help with a claim',
  'Account or sign-in problem',
  'Report inappropriate content',
  'Partnerships (councils, venues, transport)',
  'Something else',
];

const FAQS = [
  {
    q: 'I lost something on a bus, the Tube or a train. Should I post here?',
    a: 'Yes — post it here so other Londoners can spot it, and also check the Transport for London (TfL) Lost Property Office or the train operator’s lost property service, as items handed to staff usually go there.',
  },
  {
    q: 'How does matching work?',
    a: 'Every new report is compared with open reports of the opposite kind — category, colours, words in the description, brand, serial number, borough, postcode area and dates. Our moderators review the best suggestions and confirm real matches.',
  },
  {
    q: 'How do you check that someone really owns an item?',
    a: 'When you claim an item you describe something only the owner would know. A moderator compares it with the listing and photos before approving. Only then do we share contact details between the two people.',
  },
  {
    q: 'Where should we meet to hand an item over?',
    a: 'Somewhere public, busy and well lit — a staffed station, a café or a library. Never share your home address. You can also hand items to a police station front desk if you prefer.',
  },
  {
    q: 'Something was stolen, not lost. What should I do?',
    a: 'Report thefts to the police: call 101 (non-emergency) or 999 if a crime is in progress. You can still post the item here in case it turns up.',
  },
  {
    q: 'Is FindIt free? What about rewards?',
    a: 'FindIt is free to use. If an owner offers a reward (in pounds), it is agreed directly between the owner and the finder — we never take a cut.',
  },
];

/**
 * Props (all optional):
 *   onHome, onHowItWorks, onCommunity, onContact,
 *   onSignUp, onDashboard, onLogout, user
 */
const Contact = (navProps) => {
  const [openFaq, setOpenFaq] = useState(0);
  const [form, setForm]       = useState({ name: '', email: '', subject: SUBJECTS[0], message: '' });
  const [sent, setSent]       = useState(false);
  const selectRef = useRef(null);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError]     = useState('');

  // Report User modal state
  const [reportOpen, setReportOpen]       = useState(false);
  const [reportEmail, setReportEmail]     = useState('');
  const [reportReason, setReportReason]   = useState('fake');
  const [reportDesc, setReportDesc]       = useState('');
  const [reportSending, setReportSending] = useState(false);
  const [reportDone, setReportDone]       = useState(false);
  const [reportError, setReportError]     = useState('');

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) { setError('Please enter your name.'); return; }
    if (!isEmail(form.email)) { setError('Please enter a valid email address.'); return; }
    if (form.message.trim().length < 5) { setError('Please write a short message.'); return; }
    setSending(true);
    try {
      await apiPost('/contact', form);
      setSent(true);
      setTimeout(() => setSent(false), 4500);
      setForm({ name: '', email: '', subject: SUBJECTS[0], message: '' });
    } catch (err) {
      setError(err.message);
    }
    setSending(false);
  };

  useEffect(() => {
    function handleDocClick(e) {
      if (subjectOpen && selectRef.current && !selectRef.current.contains(e.target)) {
        setSubjectOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setSubjectOpen(false);
    }
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [subjectOpen]);

  return (
    <div className="findit-page cnt">
      <SimpleNav active="Contact" {...navProps} />

      {/* Hero */}
      <section className="cnt__hero">
        <div className="cnt__hero-inner">
          <span className="findit-eyebrow findit-rise">Contact us</span>
          <h1 className="findit-heading cnt__hero-title findit-rise">
            Questions about a claim? <em>We’re here to help.</em>
          </h1>
          <p className="findit-lead cnt__hero-lead findit-rise">
            Stuck on a claim, spotted something that doesn’t look right, or want to partner with us in London — send a message and a real person will reply.
          </p>
        </div>
      </section>

      {/* Form + info */}
      <section className="findit-section cnt__main">
        <div className="findit-container cnt__main-grid">

          {/* Message form */}
          <form className="cnt__form" onSubmit={onSubmit} noValidate>
            <h2 className="cnt__form-title">
              <span>Write us a message</span>
            </h2>

            <div className="cnt__field">
              <label htmlFor="name">Your name</label>
              <input
                id="name" name="name" type="text"
                value={form.name} onChange={onChange}
                required placeholder="Sam Taylor"
              />
            </div>

            <div className="cnt__field">
              <label htmlFor="email">Email address</label>
              <input
                id="email" name="email" type="email"
                value={form.email} onChange={onChange}
                required placeholder="you@example.co.uk"
              />
            </div>

            <div className="cnt__field">
              <label htmlFor="subject">Topic</label>
              <div className="cnt__select" ref={selectRef}>
                <button
                  type="button"
                  className="cnt__select-toggle"
                  aria-haspopup="listbox"
                  aria-expanded={subjectOpen}
                  onClick={() => setSubjectOpen((s) => !s)}
                >
                  <span className="cnt__select-value">{form.subject}</span>
                  <span className={`cnt__select-arrow ${subjectOpen ? 'is-open' : ''}`}>▾</span>
                </button>

                {subjectOpen && (
                  <ul className="cnt__select-list" role="listbox">
                    {SUBJECTS.map((s) => (
                      <li
                        key={s}
                        role="option"
                        aria-selected={form.subject === s}
                        className={`cnt__select-item ${form.subject === s ? 'is-selected' : ''}`}
                        onClick={() => { setForm((f) => ({ ...f, subject: s })); setSubjectOpen(false); }}
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="cnt__field">
              <label htmlFor="message">Message</label>
              <textarea
                id="message" name="message" rows="6"
                value={form.message} onChange={onChange}
                required placeholder="How can we help?"
              />
            </div>

            <button type="submit" className="btn btn-found cnt__submit" disabled={sending}>
              {sending ? 'Sending…' : sent ? 'Message sent ✓' : 'Send message'}
            </button>

            {sent && <div className="alert alert--success" style={{ marginTop: 12 }}>Thanks — your message has been sent. We usually reply within one working day.</div>}
            {error && <div className="alert alert--error" style={{ marginTop: 12 }}>{error}</div>}
          </form>

          {/* Contact details */}
          <aside className="cnt__info">
            <div className="cnt__info-block">
              <span className="cnt__info-label">Email</span>
              <span className="cnt__info-value">Use the contact form above</span>
            </div>
            <div className="cnt__info-block">
              <span className="cnt__info-label">Support hours</span>
              <span className="cnt__info-value">Mon – Fri · 9am to 6pm (UK time)</span>
            </div>
            <div className="cnt__info-block">
              <span className="cnt__info-label">Office</span>
              <span className="cnt__info-value">London, United Kingdom</span>
            </div>
            <div className="cnt__info-block">
              <span className="cnt__info-label">Response time</span>
              <span className="cnt__info-value">Within one working day</span>
            </div>

            <div className="cnt__info-divider" />

            <div className="cnt__info-flag">
              <h4>Report a user</h4>
              <p>
                If someone is harassing you, posting fake listings, or violating community rules — report them here.
              </p>
              {navProps.user ? (
                <button
                  className="btn btn-lost cnt__report-btn"
                  onClick={() => setReportOpen(true)}
                  disabled={reportDone}
                >
                  {reportDone ? '✓ Report submitted' : 'Report a user'}
                </button>
              ) : (
                <p style={{ fontSize: 12, color: '#8a9a95', fontStyle: 'italic', marginTop: 8 }}>
                  Please log in to report a user.
                </p>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* Faq */}
      <section className="findit-section cnt__faq">
        <div className="findit-container">
          <div className="cnt__faq-head">
            <span className="findit-eyebrow">Quick answers</span>
            <h2 className="findit-heading">
              Before you write, <em>maybe this helps.</em>
            </h2>
          </div>

          <div className="cnt__faq-list">
            {FAQS.map((f, i) => {
              const open = openFaq === i;
              return (
                <div key={f.q} className={`cnt__faq-item ${open ? 'is-open' : ''}`}>
                  <button
                    className="cnt__faq-q"
                    onClick={() => setOpenFaq(open ? -1 : i)}
                    aria-expanded={open}
                  >
                    <span>{f.q}</span>
                    <span className="cnt__faq-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
                        <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2"
                              strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </span>
                  </button>
                  <div className="cnt__faq-a" role="region">
                    <p>{f.a}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closer */}
      <section className="cnt__closer">
          <div className="cnt__closer-inner">
          <h2 className="cnt__closer-title">
            Lost something today? <em>Post it now — it only takes a minute.</em>
          </h2>
        </div>
      </section>
      {/* Report user modal */}
      {reportOpen && (
        <div className="id-modal-overlay" onClick={() => setReportOpen(false)}>
          <div className="id-modal" onClick={e => e.stopPropagation()}>
            <div className="id-modal-title">Report a user</div>
            <div className="id-modal-sub">
              Enter the email address of the account and tell us what happened. Our moderators will investigate.
            </div>

            <div className="id-modal-field">
              <label className="id-modal-label">User Email</label>
              <input
                type="email"
                value={reportEmail}
                onChange={e => setReportEmail(e.target.value)}
                placeholder="user@example.com"
                style={{
                  width: '100%', border: '1.5px solid #d0ddd6', borderRadius: 12,
                  padding: '12px 14px', fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box',
                }}
              />
            </div>

            <div className="id-modal-field">
              <label className="id-modal-label">Reason</label>
              <select
                value={reportReason}
                onChange={e => setReportReason(e.target.value)}
                className="id-modal-select"
              >
                <option value="fake">Fake / Fraudulent Account</option>
                <option value="spam">Spam</option>
                <option value="inappropriate">Harassment / Inappropriate</option>
                <option value="duplicate">Duplicate Account</option>
              </select>
            </div>

            <div className="id-modal-field">
              <label className="id-modal-label">Describe the issue (required)</label>
              <textarea
                value={reportDesc}
                onChange={e => setReportDesc(e.target.value)}
                placeholder="What did this user do? Provide as much detail as possible..."
                style={{
                  width: '100%', border: '1.5px solid #d0ddd6', borderRadius: 12,
                  padding: '12px 14px', fontSize: 14, fontFamily: 'inherit', minHeight: 100,
                  resize: 'vertical', boxSizing: 'border-box',
                }}
              />
            </div>

            {reportError && <div className="alert alert--error">{reportError}</div>}

            <div className="id-modal-btns">
              <button className="id-modal-cancel" onClick={() => setReportOpen(false)}>
                Cancel
              </button>
              <button
                className="id-modal-submit id-modal-submit--danger"
                disabled={reportSending || !reportDesc.trim() || !reportEmail.trim()}
                onClick={async () => {
                  setReportSending(true);
                  setReportError('');
                  try {
                    // Look up the account by email, then submit the report
                    const { user_id } = await apiFetch(`/user/lookup?email=${encodeURIComponent(reportEmail.trim())}`);
                    await apiPost('/items/report', {
                      entity_type: 'user',
                      entity_id: user_id,
                      reason: reportReason,
                      description: reportDesc,
                    });
                    setReportDone(true);
                    setReportOpen(false);
                    setReportEmail('');
                    setReportDesc('');
                  } catch (err) {
                    setReportError(err.message);
                  }
                  setReportSending(false);
                }}
              >
                {reportSending ? 'Sending…' : 'Submit Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Contact;