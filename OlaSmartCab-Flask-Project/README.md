# Ola Smart Cab — student demo
A Flask + SQLite demonstration website featuring cab selection, demo fare estimates, booking records and a rule-based help assistant.

## Run
1. Install Python 3.10+.
2. In this folder run: `python -m pip install -r requirements.txt`
3. Run: `python app.py`
4. Open http://127.0.0.1:5000

## New: maps, locations & waiting for captain
- Real map (Leaflet + OpenStreetMap). Set pickup/drop by **searching**, **tapping the map**, **dragging the pins**, or **Use my current location**.
- Route and distance come from the public OSRM server; the fare uses that distance.
- After booking, the form is replaced by a **"Waiting for captain…"** screen with a radar animation and a Cancel button.
- Demo behaviour: after ~15 seconds (`ASSIGN_AFTER_SECONDS` in `app.py`) a captain is "assigned" and a car marker drives to the pickup point.
- Needs internet in the browser (map tiles, search, routing). Location button works on `localhost` or HTTPS.
- Old `rides.db` files are upgraded automatically.

## New: login panel
- Customers **create an account / log in** with mobile number + password (passwords are hashed, sessions use a signed cookie).
- Booking requires login; name and mobile are filled from the account.
- Ride history and live-ride tracking are private to each customer.
- Logging out clears the live-ride screen. Set a `SECRET_KEY` environment variable in production (otherwise a key is generated in `.secret_key` - don't share or commit that file).

## Vehicles
Bike, Auto, Mini, Sedan and SUV. Fares are set in the `VEHICLES` table in `app.py` (base fare + per-km rate).

## Notes
- This is an educational prototype, not affiliated with Ola.
- The captain, OTP and car movement are simulated; no real driver dispatch, payment or SMS.
- Nominatim/OSRM public servers are for light demo use only; for production use a paid maps provider (Google Maps, Mapbox, etc.).
- To add Gemini, set up an API key on the server and call the model from `/assistant`; never put API keys in browser JavaScript.
