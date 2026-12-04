from flask import Flask, render_template, request, jsonify, session
from werkzeug.security import generate_password_hash, check_password_hash
import sqlite3, os, math, random, secrets, re

app = Flask(__name__)
DB = os.path.join(os.path.dirname(__file__), "rides.db")

# Session secret: from the environment, else generated once and kept in a local file.
def load_secret():
    if os.environ.get("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    path = os.path.join(os.path.dirname(__file__), ".secret_key")
    if not os.path.exists(path):
        with open(path, "w") as f:
            f.write(secrets.token_hex(32))
    return open(path).read().strip()
app.secret_key = load_secret()
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")

WAITING = "Waiting for Captain"
ASSIGNED = "Captain Assigned"
CANCELLED = "Cancelled"
ASSIGN_AFTER_SECONDS = 15   # demo: a captain "accepts" after this long

CAPTAINS = [
    ("Ravi Kumar", "TN 01 AB 1234"), ("Senthil Murugan", "TN 07 CD 5821"),
    ("Arun Prakash", "TN 09 EF 4410"), ("Karthik Raja", "TN 02 GH 7765"),
    ("Mohammed Imran", "TN 11 JK 3092"),
]

NEW_COLUMNS = {
    "pickup_lat": "REAL", "pickup_lng": "REAL", "drop_lat": "REAL", "drop_lng": "REAL",
    "distance_km": "REAL", "user_id": "INTEGER", "captain": "TEXT", "plate": "TEXT", "otp": "TEXT",
}

def init_db():
    with sqlite3.connect(DB) as c:
        c.execute("""CREATE TABLE IF NOT EXISTS rides(
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, pickup TEXT, dropoff TEXT,
            cab TEXT, fare REAL, status TEXT DEFAULT 'Booked', created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)""")
        c.execute("""CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)""")
        c.execute("UPDATE rides SET status='Waiting for Captain' WHERE status='Looking for Captain'")  # keep status wording consistent
        # add new columns to an existing rides.db without losing old bookings
        have = {r[1] for r in c.execute("PRAGMA table_info(rides)")}
        for col, typ in NEW_COLUMNS.items():
            if col not in have:
                c.execute(f"ALTER TABLE rides ADD COLUMN {col} {typ}")
init_db()

def num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None

def haversine(lat1, lng1, lat2, lng2):
    r = 6371
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))

def distance_km(d):
    """Use the road distance from the browser if sane, else straight line x 1.3, else a text-length guess."""
    pl, pg, dl, dg = (num(d.get(k)) for k in ("pickup_lat", "pickup_lng", "drop_lat", "drop_lng"))
    if None not in (pl, pg, dl, dg):
        straight = haversine(pl, pg, dl, dg)
        road = num(d.get("distance_km"))
        if road is not None and straight * 0.9 <= road <= max(straight * 4, 5):
            return max(2, road)
        return max(2, straight * 1.3)
    return max(3, abs(len(d.get("pickup", "")) - len(d.get("dropoff", ""))) * 1.7 + 5)

# base fare (Rs) and per-km rate (Rs) for each vehicle
VEHICLES = {
    "Bike":  (25, 8),
    "Auto":  (30, 11),
    "Mini":  (45, 14),
    "Sedan": (45, 18),
    "SUV":   (45, 24),
}

def estimate(d):
    base, rate = VEHICLES.get(d.get("cab"), VEHICLES["Mini"])
    return base + distance_km(d) * rate

def current_user():
    uid = session.get("uid")
    if not uid:
        return None
    with sqlite3.connect(DB) as c:
        c.row_factory = sqlite3.Row
        return c.execute("SELECT id,name,phone FROM users WHERE id=?", (uid,)).fetchone()

def login_required_json():
    return jsonify(error="Please log in first."), 401

@app.post("/register")
def register():
    d = request.get_json(silent=True) or {}
    name, phone, pw = (d.get("name") or "").strip(), re.sub(r"\D", "", d.get("phone") or ""), d.get("password") or ""
    if len(name) < 2: return jsonify(error="Please enter your name."), 400
    if len(phone) != 10: return jsonify(error="Enter a 10-digit mobile number."), 400
    if len(pw) < 6: return jsonify(error="Password must be at least 6 characters."), 400
    try:
        with sqlite3.connect(DB) as c:
            cur = c.execute("INSERT INTO users(name,phone,password_hash) VALUES(?,?,?)",
                            (name, phone, generate_password_hash(pw)))
            uid = cur.lastrowid
    except sqlite3.IntegrityError:
        return jsonify(error="This mobile number is already registered. Please log in."), 409
    session.clear(); session["uid"] = uid
    return jsonify(user=dict(id=uid, name=name, phone=phone))

@app.post("/login")
def login():
    d = request.get_json(silent=True) or {}
    phone, pw = re.sub(r"\D", "", d.get("phone") or ""), d.get("password") or ""
    with sqlite3.connect(DB) as c:
        c.row_factory = sqlite3.Row
        u = c.execute("SELECT * FROM users WHERE phone=?", (phone,)).fetchone()
    if not u or not check_password_hash(u["password_hash"], pw):
        return jsonify(error="Wrong mobile number or password."), 401
    session.clear(); session["uid"] = u["id"]
    return jsonify(user=dict(id=u["id"], name=u["name"], phone=u["phone"]))

@app.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.get("/me")
def me():
    u = current_user()
    return jsonify(user=dict(u) if u else None)

@app.route("/")
def home():
    return render_template("index.html")

@app.post("/book")
def book():
    u = current_user()
    if not u: return login_required_json()
    d = request.get_json(silent=True) or {}
    d["name"], d["phone"] = u["name"], u["phone"]      # always use the logged-in customer's details
    required = ("name", "phone", "pickup", "dropoff", "cab")
    if not all(d.get(k) for k in required):
        return jsonify(error="Please complete all fields."), 400
    if d["cab"] not in VEHICLES:
        return jsonify(error="Please choose a valid vehicle."), 400
    km = distance_km(d)
    fare = estimate(d)
    with sqlite3.connect(DB) as c:
        cur = c.execute(
            """INSERT INTO rides(name,phone,pickup,dropoff,cab,fare,status,
               pickup_lat,pickup_lng,drop_lat,drop_lng,distance_km,user_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (d["name"], d["phone"], d["pickup"], d["dropoff"], d["cab"], fare, WAITING,
             num(d.get("pickup_lat")), num(d.get("pickup_lng")),
             num(d.get("drop_lat")), num(d.get("drop_lng")), km, u["id"]))
        rid = cur.lastrowid
    return jsonify(id=rid, fare=round(fare, 2), status=WAITING, message="Your demo ride is booked!")

@app.get("/ride/<int:rid>")
def ride_status(rid):
    """Polled by the browser. After a short delay the demo 'assigns' a captain."""
    u = current_user()
    if not u: return login_required_json()
    with sqlite3.connect(DB) as c:
        c.row_factory = sqlite3.Row
        row = c.execute("""SELECT *, CAST(strftime('%s','now') AS INTEGER) - CAST(strftime('%s',created) AS INTEGER) AS age
                           FROM rides WHERE id=?""", (rid,)).fetchone()
        if not row or row["user_id"] != u["id"]:
            return jsonify(error="Ride not found."), 404
        if row["status"] == WAITING and row["age"] >= ASSIGN_AFTER_SECONDS:
            name, plate = random.choice(CAPTAINS)
            c.execute("UPDATE rides SET status=?, captain=?, plate=?, otp=? WHERE id=?",
                      (ASSIGNED, name, plate, f"{random.randint(0, 9999):04d}", rid))
            row = c.execute("SELECT *, ? AS age FROM rides WHERE id=?", (row["age"], rid)).fetchone()
    out = dict(row)
    out.pop("phone", None)
    return jsonify(out)

@app.post("/ride/<int:rid>/cancel")
def cancel_ride(rid):
    u = current_user()
    if not u: return login_required_json()
    with sqlite3.connect(DB) as c:
        c.execute("UPDATE rides SET status=? WHERE id=? AND user_id=? AND status IN (?,?,'Booked')",
                  (CANCELLED, rid, u["id"], WAITING, ASSIGNED))
    return jsonify(id=rid, status=CANCELLED)

@app.get("/rides")
def rides():
    u = current_user()
    if not u: return login_required_json()
    with sqlite3.connect(DB) as c:
        c.row_factory = sqlite3.Row
        rows = c.execute("SELECT * FROM rides WHERE user_id=? ORDER BY id DESC LIMIT 30", (u["id"],)).fetchall()
    out = [dict(r) for r in rows]
    for r in out: r.pop("phone", None)
    return jsonify(out)

@app.post("/estimate")
def estimate_route():
    d = request.get_json(silent=True) or {}
    return jsonify(fare=round(estimate(d), 2))

@app.post("/assistant")
def assistant():
    q = (request.get_json(silent=True) or {}).get("message", "").lower()
    if "fare" in q or "price" in q: a = "Pick your pickup and drop on the map (or type them), choose a vehicle (bike, auto, mini, sedan or SUV) and you'll see a demo fare estimate."
    elif "cancel" in q: a = "While you're waiting for a captain you can press 'Cancel ride' on the booking panel."
    elif "bike" in q or "auto" in q or "vehicle" in q: a = "You can choose Bike, Auto, Mini, Sedan or SUV. Bike and Auto are the cheapest options for short trips."
    elif "captain" in q or "driver" in q or "wait" in q: a = "After you book, you'll see 'Waiting for captain' while we search for a nearby captain. In this demo one is assigned after a few seconds."
    elif "ola" in q: a = "Ola is a mobility platform. This project demonstrates cab selection, map-based locations, estimated fares and booking records."
    else: a = "I can help with cab types, demo fare estimates and how to book. Try asking: “How is fare estimated?”"
    return jsonify(reply=a)

if __name__ == "__main__":
    app.run(debug=True)
