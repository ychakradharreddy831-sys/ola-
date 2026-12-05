#  Ola Smart Cab – Online Cab Booking System

A full-stack, web-based cab booking application developed using **Python Flask, HTML, CSS, JavaScript and SQLite**. The application allows customers to register, log in, select a cab, choose pickup and drop locations, estimate fares and book rides through an interactive map interface.

##  Project Overview

Ola Smart Cab is an educational cab-booking prototype designed to demonstrate the basic functionality of an online taxi booking platform.

Users can select different vehicle types, calculate estimated fares based on travel distance, book rides and view their ride history. The application also includes a rule-based customer assistance chatbot and simulated captain assignment.

##  Features

- **User Registration and Login:** Create an account and securely log in using a mobile number and password.
- **Cab Selection:** Choose from Bike, Auto, Mini, Sedan and SUV.
- **Interactive Map:** Select pickup and drop locations using Leaflet and OpenStreetMap.
- **Location Search:** Search for locations using OpenStreetMap Nominatim.
- **Current Location:** Use the browser's location feature to identify the pickup point.
- **Route and Distance Calculation:** Calculate road routes and travel distances using OSRM.
- **Fare Estimation:** Estimate cab fares based on vehicle type and travel distance.
- **Ride Booking:** Book a cab after logging in.
- **Captain Assignment:** Simulate captain assignment after approximately 15 seconds.
- **Ride Tracking:** View the ride status and simulated captain details.
- **Ride Cancellation:** Cancel an active demo booking.
- **Ride History:** View previous bookings associated with the logged-in account.
- **Customer Assistant:** Rule-based chatbot for basic booking and fare-related questions.
- **Responsive Design:** Interface designed for desktop and mobile screens.

##  Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Webpage structure |
| CSS3 | Styling and responsive design |
| JavaScript | Frontend functionality |
| Python | Backend programming |
| Flask | Backend web framework |
| SQLite | Database management |
| Leaflet.js | Interactive maps |
| OpenStreetMap | Map data and tiles |
| Nominatim API | Location search |
| OSRM API | Route and distance calculation |

##  Project Structure

```text
OlaSmartCab-Flask-Project/
│
├── app.py
│
├── requirements.txt
│
├── README.md
│
├── rides.db              # Created automatically
│
├── .secret_key           # Generated automatically
│
├── static/
│   ├── app.js
│   └── style.css
│
└── templates/
    └── index.html
```

##  Installation and Setup

### Step 1: Install Python

Install Python 3.10 or above.

Check the installed version:

```bash
python --version
```

### Step 2: Extract the Project

Extract the downloaded project ZIP file and open the project folder in VS Code or another code editor.

### Step 3: Install Dependencies

Open the terminal inside the project directory and run:

```bash
python -m pip install -r requirements.txt
```

### Step 4: Run the Application

Execute:

```bash
python app.py
```

### Step 5: Open in Browser

Open the following URL:

```text
http://127.0.0.1:5000
```

The Ola Smart Cab application will now be available locally.

##  Available Cab Types

| Vehicle | Base Fare (₹) | Per KM (₹) |
|---|---:|---:|
| Bike | 25 | 8 |
| Auto | 30 | 11 |
| Mini | 45 | 14 |
| Sedan | 45 | 18 |
| SUV | 45 | 24 |

**Fare Calculation:**

```text
Estimated Fare = Base Fare + (Distance × Per KM Rate)
```

The fare is a demonstration estimate and not a real Ola fare.

##  Database

The application uses SQLite for storing user and ride information.

### Users Table
- User ID
- Name
- Mobile Number
- Password Hash
- Account Creation Date

### Rides Table
- Ride ID
- Customer Name
- Mobile Number
- Pickup Location
- Drop Location
- Vehicle Type
- Estimated Fare
- Ride Status
- Pickup and Drop Coordinates
- Distance
- Captain Details

##  Security

- Passwords are stored using password hashing.
- Flask sessions manage user authentication.
- Ride history is restricted to the logged-in customer.
- A secret key is generated automatically for session management.

For production deployment, configure a secure `SECRET_KEY` environment variable.

##  AI Integration

The current project includes a **rule-based customer assistance chatbot** that responds to predefined keywords related to cab booking, vehicle selection, fare estimation and ride cancellation.

It does not currently use an external AI model such as ChatGPT or Gemini.

##  Project Limitations

This project is developed for educational and demonstration purposes.

- Captain assignment is simulated.
- OTP generation is simulated.
- Car movement is simulated.
- No real payment gateway is integrated.
- No actual driver dispatch or SMS service is connected.
- Internet access is required for map tiles, location search and routing services.

##  Future Enhancements

- Integrate an AI-powered chatbot using Gemini or OpenAI.
- Add online payment integration.
- Implement real-time driver tracking.
- Add driver registration and login.
- Implement actual ride acceptance and dispatch.
- Add email and SMS notifications.
- Deploy the application to a cloud platform.

##  Project Classification

- **Project Domain:** Full Stack Web Development
- **Project Type:** Web-Based Application
- **Project Title:** Ola Smart Cab – Online Cab Booking System
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Python Flask
- **Database:** SQLite

##  Developed By

**Project:** Ola Smart Cab – Online Cab Booking System

**Purpose:** Academic / Educational Project

---

*This project is an independent educational prototype and is not affiliated with or endorsed by Ola.*
