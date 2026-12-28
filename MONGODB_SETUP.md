# MongoDB setup

The site now uses an Express + MongoDB backend.

## 1. Set the connection string

Edit `.env`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/hash_resturent
PORT=8000
```

### Local MongoDB
Install MongoDB, start `mongod`, then keep the URI above as-is.

### MongoDB Atlas
1. Create a free cluster.
2. Create a database user.
3. Allow your IP under **Network Access**.
4. Copy the Atlas connection string and paste it into `MONGODB_URI` in `.env`.

Example:

```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/hash_resturent?retryWrites=true&w=majority
```

## 2. Run the app

```bash
npm install
npm start
```

Open:

- Website: http://localhost:8000/
- Admin: http://localhost:8000/admin-login.html
- Health check: http://localhost:8000/api/health

When MongoDB is connected, `dbConnected` will be `true`.

## 3. What is stored

- `products` collection: admin-managed menu items (shown on the website)
- `contacts` collection: "Stay connected" signups

Default menu products are seeded automatically when the `products` collection is empty.

## 4. API endpoints

- `GET /api/products`
- `POST /api/products`
- `PUT /api/products/:id`
- `PATCH /api/products/:id`
- `DELETE /api/products/:id`
- `POST /api/products/reset-defaults`
- `POST /api/contacts`

If MongoDB is unavailable, the site still loads and the UI falls back to browser localStorage.
