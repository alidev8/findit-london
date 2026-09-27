import { useEffect, useState } from 'react';
import SimpleNav from './Simplenav';
import { apiGet } from './Api';
import './Community.css';

const TIPS = [
  {
    tag: 'If you find something',
    title: 'Post it, then keep it safe',
    text: 'Take a clear photo, post it here with the borough and nearest landmark, and keep one detail back so the real owner can prove it’s theirs.',
  },
  {
    tag: 'On public transport',
    title: 'Hand it to staff too',
    text: 'Items found on buses, the Tube or trains are best handed to staff, who pass them to the lost property office. Post it here as well so the owner knows where to look.',
  },
  {
    tag: 'If you lose something',
    title: 'Add every detail you can',
    text: 'Colour, brand, serial number, the station or street and roughly when. Add a postcode if you know it — it helps us match reports nearby.',
  },
  {
    tag: 'Meeting up',
    title: 'Keep handovers safe',
    text: 'Meet somewhere public and busy — a staffed station, café or library. Never share your home address, and never pay to get an item back beyond an agreed reward.',
  },
];

const Community = ({ onSignUp, onBrowse, ...navProps }) => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    apiGet('/items/stats').then(setStats).catch(() => setStats(null));
  }, []);

  const STATS = [
    { value: stats?.reports ?? '—',  label: stats?.reports === 1 ? 'Item reported' : 'Items reported' },
    { value: stats?.matches ?? '—',  label: stats?.matches === 1 ? 'Match made' : 'Matches made' },
    { value: stats?.reunited ?? '—', label: stats?.reunited === 1 ? 'Item returned' : 'Items returned' },
    { value: stats?.areas ?? '—',    label: stats?.areas === 1 ? 'Area covered' : 'Areas covered' },
  ];

  return (
    <div className="findit-page comm">
      <SimpleNav active="Community" {...navProps} onSignUp={onSignUp} />

      <section className="comm__hero">
        <div className="comm__hero-inner">
          <span className="findit-eyebrow findit-rise">The FindIt community</span>
          <h1 className="findit-heading comm__hero-title findit-rise">
            Londoners helping each other <em>get things back.</em>
          </h1>
          <p className="findit-lead comm__hero-lead findit-rise">
            Every reunion starts with someone taking a minute to post what they found. Here’s how the
            community is doing — live from our database — and how you can help.
          </p>
        </div>

        <div className="comm__stats">
          {STATS.map((s, i) => (
            <div key={s.label} className="comm__stat" style={{ animationDelay: `${0.1 + i * 0.08}s` }}>
              <span className="comm__stat-value">{s.value}</span>
              <span className="comm__stat-label">{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="findit-section comm__reunions">
        <div className="findit-container">
          <div className="comm__sec-head">
            <span className="findit-eyebrow">Good practice</span>
            <h2 className="findit-heading comm__hero-title">
              How to <em>help it get home.</em>
            </h2>
          </div>

          <div className="comm__cards">
            {TIPS.map((t) => (
              <article key={t.title} className="comm__card">
                <div className="comm__card-top">
                  <span className="comm__card-tag">{t.tag}</span>
                </div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 600, margin: '0.9rem 0 0.5rem' }}>{t.title}</h3>
                <p className="comm__card-quote">{t.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="comm__cta">
        <div className="comm__cta-inner">
          <h2 className="comm__cta-title">
            Be part of the <em>next reunion.</em>
          </h2>
          <p className="comm__cta-text">
            Lost something, or found something that isn’t yours? It takes about a minute to post.
          </p>
          <div className="comm__cta-buttons">
            {!navProps.user && <button className="btn btn-found" onClick={onSignUp}>Create a free account</button>}
            <button className="btn btn-lost" onClick={onBrowse}>Browse items</button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Community;
