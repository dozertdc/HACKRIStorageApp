# EZ-Storage

A responsive React app for discovering and listing community storage spaces near Rhode Island campuses.

## Development

```bash
npm install
npm run dev
```

The development command runs both the Vite UI and API server. The UI uses `http://localhost:5173` and proxies `/api` to `http://127.0.0.1:3001`.

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/register`
- `POST /api/auth/verify-email`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `GET /api/listings`
- `POST /api/listings` (authenticated)
- `PATCH /api/listings/:id/favorite` (authenticated)
- `POST /api/bookings` (authenticated)
- `GET /api/bookings` (authenticated)
- `POST /api/bookings/:id/payment-intent` (authenticated)
- `POST /api/bookings/:id/confirm-payment` (authenticated)
- `POST /api/bookings/:id/confirm` (host authenticated)
- `POST /api/bookings/:id/cancel` (host or renter authenticated)

Set `SESSION_SECRET` to a long random value in production.

SQLite data is stored in `data/ez-storage.sqlite`.

## Production

```bash
npm ci
npm run build
SESSION_SECRET='replace-with-a-long-random-value' npm start
```

The Docker image serves the built UI and API on port 3001.

## Production build

```bash
npm run build
npm run preview
```

Listings and favorites are stored in browser local storage. Authentication and booking flows are demo interactions and are intended to be replaced by a real API.
