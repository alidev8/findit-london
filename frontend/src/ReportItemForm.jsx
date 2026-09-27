import { useState } from 'react';
import FormLayout from './Formlayout.jsx';
import {
  TextField, TextArea, SelectField, TagInput, FileUpload,
  SubmitButton, SuccessBanner, FieldRow,
} from './FormFields.jsx';
import { apiPost } from './Api';
import {
  CATEGORIES, COLOUR_SUGGESTIONS, LOCATION_OPTIONS, todayUK, isUkPostcode, normalisePostcode,
} from './uk';

const MAX_FILES = 10;
const MAX_BYTES = 5 * 1024 * 1024;

const COPY = {
  lost: {
    heading: 'What did you lose?',
    sub: 'The more detail you add, the easier it is to match. Think colour, brand, where you last had it and when.',
    namePh: 'e.g. Black leather wallet',
    wherePh: 'e.g. Northern line, Camden Town station',
    whereLabel: 'Where did you lose it?',
    dateLabel: 'Date lost',
    descPh: 'Anything distinctive — scratches, stickers, what was inside…',
    success: "Your report is live. We'll notify you as soon as there's a likely match.",
  },
  found: {
    heading: 'What did you find?',
    sub: 'A few details and a clear photo are usually enough for us to spot the owner. Keep one detail back so the owner can prove it is theirs.',
    namePh: 'e.g. Apple AirPods Pro case',
    wherePh: 'e.g. Bench outside Southwark station',
    whereLabel: 'Where did you find it?',
    dateLabel: 'Date found',
    descPh: 'Condition, marks, what is inside — keep one detail secret so the owner can prove it is theirs.',
    success: "Thank you! If anyone has reported this as lost, we'll let them know.",
  },
};

const blank = (type) => ({
  item_name: '', category: '', brand: '', size: '', serial_number: '',
  date: '', time: '', location: '', city: '', postcode: '', description: '',
  reward: '', storage: '', type,
});

export default function ReportItemForm({ type, onBack, onSwitch, onDone }) {
  const t = COPY[type];
  const [form, setForm]       = useState(blank(type));
  const [colors, setColors]   = useState([]);
  const [images, setImages]   = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [created, setCreated] = useState(null);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const validate = () => {
    if (!form.item_name.trim()) return 'Please say what the item is.';
    if (!form.category) return 'Please choose a category.';
    if (!form.date) return `Please enter the ${type === 'lost' ? 'date you lost it' : 'date you found it'}.`;
    if (form.date > todayUK()) return 'The date cannot be in the future.';
    if (!form.location.trim()) return 'Please say where — a street, station or venue.';
    if (!form.city) return 'Please choose the London borough (or UK city).';
    if (form.postcode && !isUkPostcode(form.postcode)) return 'That postcode does not look right — try something like SW1A 1AA.';
    if (type === 'found' && !form.storage.trim()) return 'Please say where the item is now (e.g. with you, or handed to station staff).';
    if (form.reward && !/^\d{1,5}(\.\d{1,2})?$/.test(form.reward.trim())) return 'Enter the reward as a number of pounds, e.g. 20.';
    if (images.length > MAX_FILES) return `You can add up to ${MAX_FILES} photos.`;
    const big = images.find((f) => f.size > MAX_BYTES);
    if (big) return `"${big.name}" is bigger than 5 MB. Please choose a smaller photo.`;
    const bad = images.find((f) => !/^image\/(jpeg|png|webp|gif)$/.test(f.type));
    if (bad) return `"${bad.name}" is not a supported image (JPG, PNG, WebP or GIF).`;
    return '';
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setError('');
    setLoading(true);

    const fd = new FormData();
    fd.append('item_name', form.item_name.trim());
    fd.append('category', form.category);
    fd.append(type === 'lost' ? 'lost_date' : 'found_date', form.date);
    if (form.time) fd.append(type === 'lost' ? 'lost_time' : 'found_time', form.time);
    fd.append('location', form.location.trim());
    fd.append('city', form.city);
    if (form.postcode) fd.append('postcode', normalisePostcode(form.postcode));
    ['brand', 'size', 'serial_number', 'description'].forEach((k) => { if (form[k].trim()) fd.append(k, form[k].trim()); });
    if (type === 'lost' && form.reward) fd.append('reward_offered', form.reward.trim());
    if (type === 'found') fd.append('current_storage_location', form.storage.trim());
    fd.append('colors', JSON.stringify(colors));
    images.forEach((file) => fd.append('images', file));

    try {
      const data = await apiPost(`/items/${type}`, fd);
      setCreated(data.id);
      setForm(blank(type));
      setColors([]);
      setImages([]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const toggle = {
    active: type === 'lost' ? 'I lost it' : 'I found it',
    options: [
      { label: 'I lost it',  onClick: type === 'lost' ? () => {} : onSwitch },
      { label: 'I found it', onClick: type === 'found' ? () => {} : onSwitch },
    ],
  };

  if (created) {
    return (
      <FormLayout onBack={onBack} heading="Report submitted" subheading="Here’s what you can do next." toggle={toggle}>
        <SuccessBanner>{t.success}</SuccessBanner>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
          <button type="button" className="btn btn-found" onClick={() => onDone?.(type, created)}>View your report</button>
          <button type="button" className="nav-btn nav-btn-ghost" onClick={() => setCreated(null)}>Report another item</button>
          <button type="button" className="nav-btn nav-btn-ghost" onClick={onBack}>Go to my dashboard</button>
        </div>
      </FormLayout>
    );
  }

  return (
    <FormLayout onBack={onBack} heading={t.heading} subheading={t.sub} toggle={toggle}>
      <form onSubmit={onSubmit} noValidate>
        {error && <div className="alert alert--error" role="alert">{error}</div>}

        <TextField label="What is it?" name="item_name" value={form.item_name} onChange={onChange}
          placeholder={t.namePh} required maxLength={200} />

        <SelectField label="Category" name="category" value={form.category} onChange={onChange}
          options={CATEGORIES} placeholder="Choose the closest category" required />

        <FieldRow>
          <TextField label={t.dateLabel} name="date" type="date" value={form.date} onChange={onChange}
            required max={todayUK()} />
          <TextField label="Time (roughly)" name="time" type="time" value={form.time} onChange={onChange} />
        </FieldRow>

        <TextField label={t.whereLabel} name="location" value={form.location} onChange={onChange}
          placeholder={t.wherePh} required maxLength={200} />

        <FieldRow>
          <SelectField label="Borough / city" name="city" value={form.city} onChange={onChange}
            options={LOCATION_OPTIONS} placeholder="Choose a London borough" required />
          <TextField label="Postcode (optional)" name="postcode" value={form.postcode} onChange={onChange}
            placeholder="e.g. NW1 7BY" maxLength={8} autoComplete="postal-code"
            hint="Helps us match nearby reports" />
        </FieldRow>

        {type === 'found' && (
          <TextField label="Where is it now?" name="storage" value={form.storage} onChange={onChange}
            placeholder="e.g. With me, or handed to staff at King's Cross ticket office" required maxLength={300} />
        )}

        <FieldRow>
          <TextField label="Brand" name="brand" value={form.brand} onChange={onChange} placeholder="Optional" maxLength={100} />
          <TextField label="Size / model" name="size" value={form.size} onChange={onChange} placeholder="Optional" maxLength={50} />
        </FieldRow>

        <TextField label="Serial number" name="serial_number" value={form.serial_number} onChange={onChange}
          placeholder={type === 'lost' ? 'If it has one (phones, laptops, bikes)' : 'If visible'} maxLength={100} />

        <TagInput label="Colours" name="colors" values={colors} onChange={setColors}
          placeholder="Type a colour and press Enter" suggestions={COLOUR_SUGGESTIONS} />

        <TextArea label="Description" name="description" value={form.description} onChange={onChange}
          placeholder={t.descPh} rows={4} maxLength={2000} />

        {type === 'lost' && (
          <TextField label="Reward (optional)" name="reward" value={form.reward} onChange={onChange}
            placeholder="e.g. 20" prefix="£" inputMode="decimal" maxLength={8}
            hint="Any reward is agreed directly between you and the finder." />
        )}

        <FileUpload label="Photos (optional)" name="images" files={images} onChange={setImages} multiple
          accept="image/jpeg,image/png,image/webp,image/gif" />

        <SubmitButton loading={loading}>{type === 'lost' ? 'Post lost item' : 'Post found item'}</SubmitButton>
      </form>
    </FormLayout>
  );
}
