import { useEffect, useRef, useState } from 'react';
import './FormFields.css';

/*
  FindIt FormFields
  Underlined inputs styled like the SignUp screenshot.
  Every field forwards `value`/`onChange` so it stays controlled
  from the parent form component.
*/

/* Text input */
export const TextField = ({ label, name, value, onChange, placeholder, type = 'text', required, hint, prefix, ...rest }) => {
  const input = (
    <input
      id={name}
      name={name}
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      className={`ffield__input ${type === 'date' ? 'ffield__input--date' : ''}`}
      {...rest}
    />
  );
  return (
    <div className="ffield">
      <label htmlFor={name} className="ffield__label">
        {label}{required && <span className="ffield__req"> *</span>}
      </label>
      {prefix ? <div className="ffield__prefix-wrap"><span className="ffield__prefix">{prefix}</span>{input}</div> : input}
      {hint && <div className="ffield__hint">{hint}</div>}
    </div>
  );
};
/* Textarea */
export const TextArea = ({ label, name, value, onChange, placeholder, rows = 4, required, hint, ...rest }) => (
  <div className="ffield">
    <label htmlFor={name} className="ffield__label">
      {label}{required && <span className="ffield__req"> *</span>}
    </label>
    <textarea
      id={name}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      required={required}
      className="ffield__input ffield__textarea"
      {...rest}
    />
    {hint && <div className="ffield__hint">{hint}</div>}
  </div>
);

/* Select dropdown */
export const SelectField = ({ label, name, value, onChange, options, placeholder, required, hint }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const selected = options.find((o) => (o.value ?? o) === value);
  const displayLabel = selected?.label ?? (value || placeholder || 'Select an option');

  const pick = (optionValue) => {
    onChange({ target: { name, value: optionValue } });
    setOpen(false);
  };

  return (
    <div className="ffield" ref={wrapRef}>
      <label id={`${name}-label`} htmlFor={name} className="ffield__label">
        {label}{required && <span className="ffield__req"> *</span>}
      </label>

      <div className={`ffield__select-wrap ${open ? 'is-open' : ''}`}>
        <button
          id={name}
          type="button"
          className="ffield__select-btn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${name}-label ${name}`}
          onClick={() => setOpen((o) => !o)}
        >
          <span className={`ffield__select-value ${!value ? 'is-placeholder' : ''}`}>
            {displayLabel}
          </span>
          <svg className="ffield__select-arrow" viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {open && (
          <div className="ffield__select-menu" role="listbox" aria-label={label}>
            {placeholder && (
              <button
                type="button"
                className="ffield__select-option is-placeholder"
                onClick={() => pick('')}
              >
                {placeholder}
              </button>
            )}
            {options.map((o) => {
              const optionValue = o.value ?? o;
              const optionLabel = o.label ?? o;
              const isActive = optionValue === value;

              return (
                <button
                  key={optionValue}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  className={`ffield__select-option ${isActive ? 'is-active' : ''}`}
                  onClick={() => pick(optionValue)}
                >
                  <span>{optionLabel}</span>
                  {isActive && (
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
                      <path d="M5 12l4 4 10-10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {hint && <div className="ffield__hint">{hint}</div>}
    </div>
  );
};

/* Tag / chip input for multi-value fields such as colours */
export const TagInput = ({ label, name, values = [], onChange, placeholder, suggestions = [] }) => {
  const [draft, setDraft] = useState('');

  const add = (val) => {
    const v = (val || draft).trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setDraft('');
  };
  const remove = (val) => onChange(values.filter((v) => v !== val));

  return (
    <div className="ffield">
      <label htmlFor={name} className="ffield__label">{label}</label>
      <div className="ffield__taginput">
        {values.map((v) => (
          <span key={v} className="ffield__tag">
            {v}
            <button type="button" onClick={() => remove(v)} aria-label={`Remove ${v}`}>×</button>
          </span>
        ))}
        <input
          id={name}
          type="text"
          value={draft}
          placeholder={values.length ? '' : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            } else if (e.key === 'Backspace' && !draft && values.length) {
              remove(values[values.length - 1]);
            }
          }}
          onBlur={() => draft && add()}
          className="ffield__taginput-input"
        />
      </div>

      {suggestions.length > 0 && (
        <div className="ffield__suggestions">
          {suggestions.filter((s) => !values.includes(s)).map((s) => (
            <button
              key={s}
              type="button"
              className="ffield__suggestion"
              onClick={() => add(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* Image upload */
export const FileUpload = ({ label, name, files = [], onChange, multiple = true, accept = 'image/*' }) => {
  const inputRef = useRef(null);

  const pick = (e) => {
    const picked = Array.from(e.target.files || []);
    onChange(multiple ? [...files, ...picked] : picked);
    e.target.value = '';
  };
  const remove = (idx) => onChange(files.filter((_, i) => i !== idx));

  return (
    <div className="ffield">
      <label className="ffield__label">{label}</label>
      <div className="ffield__upload">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="ffield__upload-btn"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"
                  stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{files.length ? 'Add more photos' : 'Add photos (JPG or PNG, up to 5 MB each)'}</span>
        </button>
        <input
          ref={inputRef}
          id={name}
          type="file"
          multiple={multiple}
          accept={accept}
          onChange={pick}
          style={{ display: 'none' }}
        />

        {files.length > 0 && (
          <ul className="ffield__upload-list">
            {files.map((f, i) => (
              <li key={i} className="ffield__upload-item">
                <span className="ffield__upload-name">{f.name}</span>
                <button type="button" onClick={() => remove(i)} aria-label="Remove">×</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

/* Submit button (coral pill, full width) */
export const SubmitButton = ({ children, loading, disabled }) => (
  <button
    type="submit"
    className="ffield__submit"
    disabled={loading || disabled}
  >
    {loading ? 'Sending…' : children}
  </button>
);

/* Form-wide success banner */
export const SuccessBanner = ({ children }) => (
  <div className="ffield__success" role="status">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
      <path d="M5 12l5 5 9-11" stroke="currentColor" strokeWidth="2.4"
            strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <span>{children}</span>
  </div>
);

/* Two-column row helper (for date + time, etc.) */
export const FieldRow = ({ children }) => (
  <div className="ffield__row">{children}</div>
);
