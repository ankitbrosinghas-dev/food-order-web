# Cafe Chai Terminal

## Project Structure

```text
cafe-chai-terminal/
|-- index.html              Customer ordering page
|-- server.js               Shared order server with PostgreSQL support
|-- package.json            Start script
|-- admin/
|   |-- login.html          Admin login
|   `-- dashboard.html      Admin panel
|-- css/
|   |-- style.css
|   `-- admin.css
`-- js/
    |-- menu-data.js        Menu items and prices
    |-- storage.js          Shared API storage with localStorage fallback
    |-- security.js         Login and session auth
    |-- main.js             Customer page logic
    `-- admin.js            Admin dashboard logic
```

## Run For Phone Orders

Phone orders will only appear on the admin screen when both devices use the same server URL.

Install Node.js first if `npm` is not available on your computer.

1. Start the server:

```bash
npm start
```

2. Open admin on the computer:

```text
http://localhost:3000/admin/login.html
```

3. Find your computer's Wi-Fi IP address.

On Windows:

```powershell
ipconfig
```

Look for the IPv4 address under your Wi-Fi adapter, for example `192.168.1.25`.

4. On the phone, open:

```text
http://YOUR-COMPUTER-IP:3000/
```

Example:

```text
http://192.168.1.25:3000/
```

The phone and computer must be on the same Wi-Fi network. If the phone cannot open the page, allow Node.js through Windows Firewall.

## Run With ngrok

Do not expose VS Code Live Server with ngrok for live orders. Live Server only serves static files, so phone orders stay inside the phone browser and cannot reach the admin panel.

Expose the Node server instead:

1. Start the shared order server:

```bash
npm start
```

2. In another terminal, start ngrok on the same port:

```bash
ngrok http 3000
```

3. Open the ngrok forwarding URL on the phone:

```text
https://YOUR-NGROK-URL.ngrok-free.app/
```

4. Open admin from the same server, either:

```text
http://localhost:3000/admin/login.html
```

or:

```text
https://YOUR-NGROK-URL.ngrok-free.app/admin/login.html
```

Both pages must come from the app served by `server.js`, because that is what provides `/api/orders`.

## Make It Public For Every Phone

To collect orders from every phone, every customer page and every admin page must use the same public backend.

### Best Simple Setup

Deploy this whole project as one Node app on a hosting service that supports Node.js.

Use:

```bash
npm start
```

The public app URL will serve:

```text
https://your-public-domain.com/
https://your-public-domain.com/admin/login.html
https://your-public-domain.com/api/orders
```

When the website and API are on the same domain, leave `js/config.js` unchanged.

Important: for real public use, connect PostgreSQL using `DATABASE_URL`. If `DATABASE_URL` is not set, the app uses `data/orders.json`, which is good for local testing and simple demos but not ideal for public hosting.

## Database Setup

The server supports PostgreSQL automatically.

1. Create a PostgreSQL database from any provider, for example Render PostgreSQL, Supabase, Neon, Railway, or a local PostgreSQL install.

2. Copy the database connection string. It usually looks like:

```text
postgresql://USER:PASSWORD@HOST:PORT/DATABASE
```

3. Install dependencies:

```bash
npm install
```

4. Start the app with `DATABASE_URL`.

On PowerShell:

```powershell
$env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE"
npm start
```

On a public host, add this environment variable:

```text
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
```

The server creates the `orders` table and token sequence automatically on first start.

For local JSON testing, leave `DATABASE_URL` unset.

### Separate Website And Backend

Use this when your frontend is hosted on a static host and your order API is hosted somewhere else.

1. Deploy `server.js` publicly as the backend.

Example backend:

```text
https://chai-orders-api.example.com
```

2. Set `js/config.js` in the frontend:

```js
window.CCT_API_BASE = 'https://chai-orders-api.example.com/api/orders';
```

3. Upload the frontend files to your public website host.

Now every phone posts orders to the same API, and the admin panel reads the same API.

## Fallback Mode

You can still open `index.html` directly or use VS Code Live Server, but orders will be stored only in that browser's `localStorage`. That mode is fine for testing on one device, but phone orders will not show on another device.

## Default Admin Credentials

| Field | Value |
| --- | --- |
| Username | `admin` |
| Password | `chai@2026` |

Change these from Admin Panel -> Settings.

## Order Flow

1. Customer adds items and confirms the order.
2. The order is saved to the shared server when running with `npm start`.
3. Admin sees the order under Live orders.
4. Admin marks it accepted, ready, completed, or cancelled.
5. The customer ticket status updates automatically.

Order data is saved in PostgreSQL when `DATABASE_URL` is set. Otherwise it is saved in `data/orders.json`.
