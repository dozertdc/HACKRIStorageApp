import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const startingSpaces = [
  { id: 1, name: '$50 Shed in Kingston, RI', university: 'University of Rhode Island', image: '/img/pictures/shed2.png', favorite: true, type: 'Shed', climate: 'Covered', price: 50 },
  { id: 2, name: '$50 Garage in Providence, RI', university: 'Brown University', image: '/img/pictures/garage2.jpg', favorite: false, type: 'Garage', climate: 'Climate controlled', price: 50 },
  { id: 3, name: '$50 Garage in Newport, RI', university: 'Salve Regina University', image: '/img/pictures/garage3.jpg', favorite: false, type: 'Garage', climate: 'Indoor', price: 50 },
  { id: 4, name: '$50 Shed in Newport, RI', university: 'Salve Regina University', image: '/img/pictures/shed3.jpg', favorite: false, type: 'Shed', climate: 'Outdoor', price: 50 },
  { id: 5, name: '$50 Basement in Kingston, RI', university: 'University of Rhode Island', image: '/img/pictures/basement1.jpg', favorite: true, type: 'Basement', climate: 'Climate controlled', price: 50 },
  { id: 6, name: '$50 Shed in Kingston, RI', university: 'University of Rhode Island', image: '/img/pictures/Shed1.jpg', favorite: true, type: 'Shed', climate: 'Covered', price: 50 },
  { id: 7, name: '$50 Basement in Providence, RI', university: 'Brown University', image: '/img/pictures/basement2.jpg', favorite: false, type: 'Basement', climate: 'Indoor', price: 50 },
  { id: 8, name: '$50 Garage in Providence, RI', university: 'Brown University', image: '/img/pictures/garage1.jpg', favorite: true, type: 'Garage', climate: 'Climate controlled', price: 50 },
  { id: 9, name: '$50 Basement in Kingston, RI', university: 'University of Rhode Island', image: '/img/pictures/basement3.jpg', favorite: false, type: 'Basement', climate: 'Indoor', price: 50 },
];

function Icon({ name, size = 20 }) {
  const paths = {
    home: 'M3 11.5 12 4l9 7.5M5.5 10v9h13v-9M9 19v-5h6v5',
    heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z',
    search: 'M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z',
    user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
    plus: 'M12 5v14M5 12h14',
    arrow: 'M19 12H5M12 19l-7-7 7-7',
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function Login({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const resetToken = new URLSearchParams(window.location.search).get('reset');
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login');

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('verify');
    if (!token) return;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).then(async (response) => {
      const body = await response.json();
      if (response.ok) onSuccess(body);
      else setError(body.error || 'Email verification failed.');
    });
  }, [onSuccess]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (password.length < 8 && mode !== 'forgot') {
      setError('Password must be at least 8 characters.');
      return;
    }
    const endpoint = mode === 'register' ? '/api/auth/register'
      : mode === 'forgot' ? '/api/auth/forgot-password'
      : mode === 'reset' ? '/api/auth/reset-password'
      : '/api/auth/login';
    const body = mode === 'login' || mode === 'register' ? { email, password }
      : mode === 'forgot' ? { email }
      : { token: resetToken, password };
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) { setError(result.error || 'Request failed.'); return; }
    if (mode === 'register') {
      setSuccess('Account created. Check the server log or email delivery service for the verification link.');
      setMode('login');
    } else if (mode === 'forgot') {
      setSuccess(result.message);
    } else if (mode === 'reset') {
      setSuccess('Password updated. You can now sign in.');
      setMode('login');
    } else onSuccess(result);
  };

  const title = mode === 'register' ? 'Create an EZ-Storage account'
    : mode === 'forgot' ? 'Reset your password'
    : mode === 'reset' ? 'Choose a new password'
    : 'Sign in to EZ-Storage';
  return (
    <section className="form-page">
      <form className="form-card" onSubmit={submit}>
        <p className="eyebrow">{mode === 'register' ? 'JOIN EZ-STORAGE' : 'WELCOME BACK'}</p>
        <h1>{title}</h1>
        {error && <p className="form-error" role="alert">{error}</p>}
        {success && <p className="demo-note" role="status">{success}</p>}
        {mode !== 'reset' && <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>}
        {mode !== 'forgot' && <label>{mode === 'reset' ? 'New password' : 'Password'}<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
        <button className="primary-button full" type="submit">{mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Update password' : 'Sign in'}</button>
        {mode === 'login' && <><button type="button" className="secondary-button full" onClick={() => setMode('register')}>Create account</button><button type="button" className="nav-link full" onClick={() => setMode('forgot')}>Forgot password?</button></>}
        {mode !== 'login' && <button type="button" className="nav-link full" onClick={() => setMode('login')}>Back to sign in</button>}
      </form>
    </section>
  );
}

function Booking({ space, onComplete, token }) {
  const [date, setDate] = useState('');
  const [months, setMonths] = useState(1);
  return (
    <section className="form-page">
      <form className="form-card" onSubmit={async (event) => {
        event.preventDefault();
        const bookingResponse = await fetch('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ listingId: space.id, moveIn: date, months }),
        });
        if (!bookingResponse.ok) return;
        const booking = await bookingResponse.json();
        const intentResponse = await fetch(`/api/bookings/${booking.id}/payment-intent`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!intentResponse.ok) return;
        await fetch(`/api/bookings/${booking.id}/confirm-payment`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        onComplete();
      }}>
        <p className="eyebrow">REQUEST A BOOKING</p>
        <h1>{space.name}</h1>
        <label>Move-in date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
        <label>Length<select value={months} onChange={(event) => setMonths(Number(event.target.value))}><option value={1}>1 month</option><option value={3}>3 months</option><option value={6}>6 months</option><option value={12}>12 months</option></select></label>
        <div className="booking-total"><span>Estimated total</span><strong>${space.price * months}</strong></div>
        <button className="primary-button full" type="submit">Send booking request</button>
      </form>
    </section>
  );
}

function ListSpace({ onCreate }) {
  const [name, setName] = useState('');
  const [university, setUniversity] = useState('Brown University');
  const [type, setType] = useState('Garage');
  const [price, setPrice] = useState('50');
  const [imageBase64, setImageBase64] = useState('');
  const [imageError, setImageError] = useState('');
  const selectImage = (event) => {
    const file = event.target.files?.[0];
    setImageError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageBase64(String(reader.result));
    reader.readAsDataURL(file);
  };
  const submit = (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    onCreate({ name: `$${price} ${type} in ${name}`, university, type, climate: 'Indoor', price: Number(price), imageBase64 });
  };
  return (
    <section className="form-page">
      <form className="form-card" onSubmit={submit}>
        <p className="eyebrow">HOST YOUR SPACE</p>
        <h1>List a storage location</h1>
        <label>City or town<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Providence, RI" required /></label>
        <label>Nearby school<select value={university} onChange={(event) => setUniversity(event.target.value)}><option>Brown University</option><option>University of Rhode Island</option><option>Salve Regina University</option></select></label>
        <label>Space type<select value={type} onChange={(event) => setType(event.target.value)}><option>Garage</option><option>Basement</option><option>Shed</option></select></label>
        <label>Monthly price<input type="number" min="1" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
        <label>Photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} /></label>
        {imageError && <p className="form-error" role="alert">{imageError}</p>}
        <button className="primary-button full" type="submit">Publish listing</button>
      </form>
    </section>
  );
}

function Confirmation({ onDone }) {
  return <section className="form-page"><div className="form-card confirmation"><div className="check">✓</div><p className="eyebrow">REQUEST SENT</p><h1>Your booking request is on its way</h1><p>The host will confirm availability before payment.</p><button className="primary-button full" onClick={onDone}>Browse more spaces</button></div></section>;
}

function Profile({ onLogout }) {
  return <section className="form-page"><div className="form-card profile-card"><p className="eyebrow">YOUR ACCOUNT</p><h1>Member profile</h1><p>Manage your listings and booking requests.</p><button className="secondary-button full" onClick={onLogout}>Sign out</button></div></section>;
}

function App() {
  const [spaces, setSpaces] = useState(startingSpaces);
  const [view, setView] = useState('browse');
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [university, setUniversity] = useState('All schools');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(() => localStorage.getItem('ez-storage-session') === 'active');
  const [token, setToken] = useState(() => localStorage.getItem('ez-storage-token') || '');

  useEffect(() => {
    fetch('/api/listings')
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Listings unavailable')))
      .then(setSpaces)
      .catch(() => {});
  }, []);

  useEffect(() => localStorage.setItem('ez-storage-listings', JSON.stringify(spaces)), [spaces]);

  const universities = useMemo(() => ['All schools', ...new Set(spaces.map((space) => space.university))], [spaces]);
  const visibleSpaces = spaces.filter((space) => {
    const matchesQuery = `${space.name} ${space.university}`.toLowerCase().includes(query.toLowerCase());
    const matchesSchool = university === 'All schools' || space.university === university;
    return matchesQuery && matchesSchool && (!favoritesOnly || space.favorite);
  });

  const toggleFavorite = async (id) => {
    if (token) {
      const response = await fetch(`/api/listings/${id}/favorite`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) {
        const updated = await response.json();
        setSpaces((items) => items.map((item) => item.id === id ? updated : item));
        return;
      }
    }
    setSpaces((items) => items.map((item) => item.id === id ? { ...item, favorite: !item.favorite } : item));
  };
  const openDetail = (space) => { setSelected(space); setView('detail'); };
  const goBrowse = () => { setFavoritesOnly(false); setView('browse'); };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={goBrowse} aria-label="EZ-Storage home"><span className="brand-mark">EZ</span><span>Storage</span></button>
        <div className="desktop-actions">
          <button className="nav-link" onClick={goBrowse}>Explore</button>
          <button className="nav-link" onClick={() => { setFavoritesOnly(true); setView('browse'); }}>Favorites</button>
          <button className="primary-button" onClick={() => setView(isLoggedIn ? 'list' : 'login')}>{isLoggedIn ? 'List a space' : 'Sign in'}</button>
        </div>
      </header>

      <main>
        {view === 'browse' && (
          <>
            <section className="hero"><div><p className="eyebrow">STORAGE, NEAR YOU</p><h1>Find space close to campus.</h1><p>Browse secure garages, basements, and sheds from local hosts.</p></div></section>
            <section className="filters" aria-label="Storage filters">
              <label className="search-box"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or area" /></label>
              <label><span>School</span><select value={university} onChange={(event) => setUniversity(event.target.value)}>{universities.map((school) => <option key={school}>{school}</option>)}</select></label>
            </section>
            <section className="listing-section">
              <div className="section-heading"><div><p className="eyebrow">{favoritesOnly ? 'SAVED SPACES' : 'AVAILABLE NOW'}</p><h2>{favoritesOnly ? 'Your favorites' : 'Spaces near Rhode Island campuses'}</h2></div><span>{visibleSpaces.length} listings</span></div>
              {visibleSpaces.length ? (
                <div className="card-grid">{visibleSpaces.map((space) => (
                  <article className="space-card" key={space.id}>
                    <button className="card-image" onClick={() => openDetail(space)} aria-label={`View ${space.name}`}><img src={space.image} alt="" /></button>
                    <button className={`favorite ${space.favorite ? 'active' : ''}`} onClick={() => toggleFavorite(space.id)} aria-label={space.favorite ? 'Remove from favorites' : 'Add to favorites'}><Icon name="heart" size={18} /></button>
                    <div className="card-content"><p className="card-meta">{space.type} · {space.climate}</p><button className="card-title" onClick={() => openDetail(space)}>{space.name}</button><p>{space.university}</p><button className="card-link" onClick={() => openDetail(space)}>View space <span>→</span></button></div>
                  </article>
                ))}</div>
              ) : <div className="empty-state"><h3>No spaces match</h3><p>Try another search or school.</p></div>}
            </section>
          </>
        )}

        {view === 'detail' && selected && (
          <section className="detail-page">
            <button className="back-button" onClick={goBrowse}><Icon name="arrow" /> Back to listings</button>
            <div className="detail-grid">
              <img className="detail-image" src={selected.image} alt={selected.name} />
              <div className="detail-info"><p className="eyebrow">{selected.type.toUpperCase()} · {selected.climate}</p><h1>{selected.name}</h1><p className="detail-school">Near {selected.university}</p><div className="price-row"><strong>${selected.price}</strong><span>/ month</span></div><button className="primary-button full" onClick={() => setView(isLoggedIn ? 'booking' : 'login')}>Request booking</button><button className={`secondary-button full ${selected.favorite ? 'saved' : ''}`} onClick={() => toggleFavorite(selected.id)}><Icon name="heart" /> {selected.favorite ? 'Saved to favorites' : 'Save to favorites'}</button></div>
            </div>
          </section>
        )}

        {view === 'login' && <Login onSuccess={(auth) => { localStorage.setItem('ez-storage-session', 'active'); localStorage.setItem('ez-storage-token', auth.token); setToken(auth.token); setIsLoggedIn(true); setView('browse'); }} />}
        {view === 'booking' && selected && <Booking space={selected} token={token} onComplete={() => setView('confirmation')} />}
        {view === 'confirmation' && <Confirmation onDone={goBrowse} />}
        {view === 'list' && <ListSpace onCreate={async (listing) => {
          const response = await fetch('/api/listings', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(listing) });
          if (response.ok) {
            const created = await response.json();
            setSpaces((items) => [created, ...items]);
            goBrowse();
          }
        }} />}
        {view === 'profile' && <Profile onLogout={() => { localStorage.removeItem('ez-storage-session'); localStorage.removeItem('ez-storage-token'); setToken(''); setIsLoggedIn(false); setView('browse'); }} />}
      </main>

      <nav className="mobile-nav" aria-label="Primary navigation">
        <button className={view === 'browse' && !favoritesOnly ? 'active' : ''} onClick={goBrowse}><Icon name="home" /><span>Explore</span></button>
        <button className={favoritesOnly ? 'active' : ''} onClick={() => { setFavoritesOnly(true); setView('browse'); }}><Icon name="heart" /><span>Favorites</span></button>
        <button onClick={() => setView(isLoggedIn ? 'list' : 'login')}><Icon name="plus" /><span>List</span></button>
        <button className={view === 'profile' ? 'active' : ''} onClick={() => setView(isLoggedIn ? 'profile' : 'login')}><Icon name="user" /><span>{isLoggedIn ? 'Profile' : 'Sign in'}</span></button>
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
