import './Formlayout.css';

/**
 * Two-column layout shared by the lost and found report forms.
 */
const FormLayout = ({ leftPanel, heading, subheading, toggle, onBack, children }) => {
  return (
    <div className="flayout">
      {/* BACK button */}
      <button
        type="button"
        className="flayout__back"
        onClick={onBack}
        aria-label="Go back"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back
      </button>

      <div className="flayout__card">
        <section className="flayout__right">
          {toggle && (
            <div className="flayout__toggle" role="tablist">
              {toggle.options.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`flayout__toggle-pill ${
                    toggle.active === opt.label ? 'is-active' : ''
                  }`}
                  role="tab"
                  aria-selected={toggle.active === opt.label}
                  onClick={() => opt.onClick?.()}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <h1 className="flayout__heading">{heading}</h1>
          {subheading && <p className="flayout__sub">{subheading}</p>}

          {children}
        </section>
      </div>
    </div>
  );
};

export default FormLayout;