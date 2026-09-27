import SimpleNav from './Simplenav';
import './HowItWorks.css';

const STEPS = [
  {
    n: '01',
    title: 'Create a free account',
    desc: 'Sign up with your email. Your dashboard keeps every report, claim and match in one place.',
    tag: 'Takes 30 seconds',
  },
  {
    n: '02',
    title: 'Post what you lost — or found',
    desc: 'Add the category, colours, brand, the borough and nearest street or station, a postcode if you know it, and a photo. The more detail, the better the match.',
    tag: 'London boroughs & UK cities',
  },
  {
    n: '03',
    title: 'We look for matches',
    desc: 'Each report is compared with open reports of the other kind — category, colour, description, brand, serial number, borough, postcode area and dates — and given a match score.',
    tag: 'Automatic matching',
  },
  {
    n: '04',
    title: 'A moderator checks it',
    desc: 'Our team reviews strong matches and any “This is mine” claims. Owners describe something only they would know, so items go to the right person.',
    tag: 'Human review',
  },
  {
    n: '05',
    title: 'You’re put in touch',
    desc: 'Once confirmed, the owner and finder each get the other’s contact details in their notifications and under My Matches.',
    tag: 'Private until confirmed',
  },
  {
    n: '06',
    title: 'Meet safely and hand it over',
    desc: 'Meet somewhere public and busy, then press “Handover complete”. We mark the item as returned and close the reports.',
    tag: 'Safe handover',
  },
];

const PROMISES = [
  { icon: '✦', title: 'Private by default', text: 'Contact details are only shared after a match or claim is confirmed.' },
  { icon: '✦', title: 'Real people check',  text: 'Moderators review matches and claims before anyone is put in touch.' },
  { icon: '✦', title: 'Free to use',        text: 'No fees to post, claim or return. Any reward is agreed between owner and finder.' },
  { icon: '✦', title: 'Safe handovers',     text: 'We recommend public, busy places — and you can report anyone who behaves badly.' },
];

/**
 * Props (all optional — just wire up what you have):
 *   onSignUp, onReportLost, onHome, onHowItWorks, onCommunity, onContact,
 *   onDashboard, onLogout, user
 */
const HowItWorks = ({ onSignUp, onReportLost, ...navProps }) => {
  return (
    <div className="findit-page hiw">
      <SimpleNav active="How It Works" {...navProps} onSignUp={onSignUp} />

      {/* Hero */}
      <section className="hiw__hero">
        <div className="hiw__hero-inner">
          <span className="findit-eyebrow findit-rise">How it works</span>
          <h1 className="findit-heading hiw__hero-title findit-rise">
            From the moment something <em>goes missing</em> to the moment it’s back in your hands.
          </h1>
          <p className="findit-lead hiw__hero-lead findit-rise">
            FindIt London is a simple lost &amp; found for the whole city: post a report, let us look for
            matches, and arrange a safe handover once a moderator has confirmed it.
          </p>
          <div className="hiw__hero-cta findit-rise">
            {!navProps.user && (
              <button className="btn btn-found" onClick={onSignUp}>
                Create a free account
              </button>
            )}
            <button className="btn btn-lost" onClick={onReportLost}>
              Report a lost item
            </button>
          </div>
        </div>
        <div className="hiw__hero-orb" aria-hidden="true" />
      </section>

      {/* Steps timeline */}
      <section className="findit-section hiw__steps">
        <div className="findit-container">
          <div className="hiw__steps-head">
            <span className="findit-eyebrow">The Process</span>
            <h2 className="findit-heading">Six steps. <em>One reunion.</em></h2>
          </div>

          <ol className="hiw__timeline">
            {STEPS.map((s) => (
              <li key={s.n} className="hiw__step">
                <div className="hiw__step-num">
                  <span>{s.n}</span>
                </div>
                <div className="hiw__step-body">
                  <h3 className="hiw__step-title">{s.title}</h3>
                  <p className="hiw__step-desc">{s.desc}</p>
                  <span className="hiw__step-tag">{s.tag}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Promises */}
      <section className="findit-section hiw__promises">
        <div className="findit-container">
          <div className="hiw__promises-head">
            <span className="findit-eyebrow">Our Promises</span>
            <h2 className="findit-heading">What you can <em>count on</em>.</h2>
          </div>

          <div className="hiw__promises-grid">
            {PROMISES.map((p) => (
              <div key={p.title} className="hiw__promise">
                <span className="hiw__promise-icon">{p.icon}</span>
                <h3 className="hiw__promise-title">{p.title}</h3>
                <p className="hiw__promise-text">{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing cta */}
      <section className="hiw__closer">
        <div className="hiw__closer-inner">
          <h2 className="hiw__closer-title">
            Lost something <em>already?</em>
          </h2>
          <p className="hiw__closer-text">
            Post a report in about a minute — someone in London may have already found it.
          </p>
          <button
            className="btn btn-found"
            onClick={onReportLost}
          >
            Report a lost item
          </button>
        </div>
      </section>
    </div>
  );
};

export default HowItWorks;