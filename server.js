/**
 * Hash Resturent - simple backend API (Express + MongoDB)
 * - Serves the static website
 * - Stores menu products in MongoDB
 * - Stores "Stay connected" contacts in MongoDB
 */
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const crypto = require("crypto");
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = Number(process.env.PORT || 8000);
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/hash_resturent";
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
const geminiClient = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;
const GEMINI_MODEL = "gemini-helium";

/* -----------------------------
   Admin session security
----------------------------- */
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || "").trim();
const SESSION_SECRET = (process.env.SESSION_SECRET || "").trim() || crypto.randomBytes(32).toString("hex");
const SESSION_COOKIE = "hash_admin_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const LOGIN_WINDOW_MS = 15 * 60 * 1000;    // 15 minutes
const LOGIN_MAX_ATTEMPTS = 5;
const loginAttempts = new Map();

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  String(cookieHeader).split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  });
  return out;
}

function timingSafeMatch(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function createSessionToken() {
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `${exp}.${nonce}`;
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now() || !nonce || !sig) return false;
  const payload = `${expStr}.${nonce}`;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return timingSafeMatch(sig, expected);
}

function isAdminAuthenticated(req) {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE]);
}

function setSessionCookie(req, res, token) {
  const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Strict",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isSecure) attrs.push("Secure");
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0`);
}

function requireAdmin(req, res, next) {
  if (!isAdminAuthenticated(req)) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  next();
}

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, remaining: LOGIN_MAX_ATTEMPTS };
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, remaining: LOGIN_MAX_ATTEMPTS - entry.count };
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

app.use(express.json({ limit: "200kb" }));

// Block sensitive server/config files from static hosting
const BLOCKED_FILES = new Set([
  "/.env",
  "/.env.example",
  "/.gitignore",
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/MONGODB_SETUP.md",
  "/README.md"
]);
app.use((req, res, next) => {
  const pathname = decodeURIComponent(req.path || "").toLowerCase();
  if (BLOCKED_FILES.has(pathname) || pathname.startsWith("/.env")) {
    return res.status(404).send("Not found");
  }
  if (pathname === "/admin.html" && !isAdminAuthenticated(req)) {
    return res.redirect("/hashdecode?next=admin.html");
  }
  if (pathname === "/admin.js" && !isAdminAuthenticated(req)) {
    return res.status(401).send("Unauthorized");
  }
  next();
});

app.get("/hashdecode", (req, res) => {
  if (isAdminAuthenticated(req)) {
    return res.redirect("/admin.html");
  }
  res.sendFile(path.join(__dirname, "admin-login.html"));
});

app.use(express.static(__dirname));

/* -----------------------------
   Models
----------------------------- */
const productSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true }, // stable ID used by frontend/cart
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: ["desi", "fast"], required: true },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, default: "", trim: true, maxlength: 1000 },
    desc: { type: String, default: "", trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

const contactSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["email", "phone"], required: true },
    value: { type: String, required: true, trim: true, maxlength: 120 },
    valueKey: { type: String, required: true, unique: true, index: true }, // normalized for dedupe
    source: { type: String, default: "website", trim: true, maxlength: 60 },
  },
  { timestamps: true }
);

const dealSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    tag: { type: String, default: "Special deal", trim: true, maxlength: 60 },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, default: 0, min: 0 },
    includes: { type: String, default: "", trim: true, maxlength: 300 },
    desc: { type: String, default: "", trim: true, maxlength: 500 },
    image: { type: String, default: "", trim: true, maxlength: 1000 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const appSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

const Product = mongoose.model("Product", productSchema);
const Contact = mongoose.model("Contact", contactSchema);
const Deal = mongoose.model("Deal", dealSchema);
const AppSetting = mongoose.model("AppSetting", appSettingSchema);

/* -----------------------------
   Defaults / helpers
----------------------------- */
const defaultProducts = [
  { key: "d1", name: "Chicken Biryani", category: "desi", price: 350, image: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80", desc: "Aromatic basmati rice cooked with tender chicken and traditional spices." },
  { key: "d2", name: "Chicken Karahi (Half)", category: "desi", price: 950, image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80", desc: "Fresh tomato-based karahi with ginger, green chilies, and rich desi spices." },
  { key: "d3", name: "Chicken Seekh Kabab", category: "desi", price: 480, image: "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80", desc: "Juicy, spiced minced chicken kababs grilled to perfection (4 pcs)." },
  { key: "d4", name: "Chicken Shawarma", category: "desi", price: 320, image: "https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=800&q=80", desc: "Tender marinated chicken wrapped with fresh veggies and creamy sauce." },
  { key: "d5", name: "Chicken Tikka (Leg)", category: "desi", price: 450, image: "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80", desc: "Smoky, spicy chicken tikka leg piece served with chutney and salad." },
  { key: "f1", name: "Zinger Burger", category: "fast", price: 450, image: "https://images.unsplash.com/photo-1615297928064-24977384d0da?auto=format&fit=crop&w=800&q=80", desc: "Crispy fried chicken fillet with mayo, lettuce, and a soft sesame bun." },
  { key: "f2", name: "Beef Burger", category: "fast", price: 550, image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80", desc: "Juicy beef patty with cheese, fresh lettuce, tomato, and house sauce." },
  { key: "f3", name: "Chicken Cheese Pizza", category: "fast", price: 999, image: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80", desc: "Loaded with chicken, melted cheese, and a flavorful pizza sauce (small)." },
  { key: "f4", name: "Club Sandwich", category: "fast", price: 650, image: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=80", desc: "Triple-layer sandwich with chicken, egg, lettuce, and fries on the side." },
  { key: "f5", name: "Crispy Fries", category: "fast", price: 250, image: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=800&q=80", desc: "Golden, crispy fries seasoned with salt and served hot." }
];

const defaultDeals = [
  {
    key: "deal1",
    title: "Desi Duo Deal",
    tag: "Combo Deal",
    price: 899,
    originalPrice: 1300,
    includes: "Chicken Biryani + Chicken Karahi (Half) + 2 Drinks",
    desc: "Two desi favorites in one shareable spread, fresh from the kitchen.",
    image: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80",
    active: true
  },
  {
    key: "deal2",
    title: "Burger & Fries Combo",
    tag: "Fast Food Deal",
    price: 599,
    originalPrice: 700,
    includes: "Zinger Burger + Crispy Fries + Soft Drink",
    desc: "The classic crunchy combo, ready for a quick and satisfying meal.",
    image: "https://images.unsplash.com/photo-1615297928064-24977384d0da?auto=format&fit=crop&w=800&q=80",
    active: true
  },
  {
    key: "deal3",
    title: "Family Feast",
    tag: "Family Deal",
    price: 1999,
    originalPrice: 2720,
    includes: "2x Chicken Biryani, 1x Karahi (Half), 4x Seekh Kabab, 2x Fries",
    desc: "A full table of Hash favorites made to be shared with everyone.",
    image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80",
    active: true
  },
  {
    key: "deal4",
    title: "Late Night Craving",
    tag: "Limited Time",
    price: 749,
    originalPrice: 1020,
    includes: "Chicken Shawarma + Club Sandwich + Crispy Fries",
    desc: "A little bit of everything for those late-night hunger pangs.",
    image: "https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=800&q=80",
    active: true
  }
];

function uid(prefix = "p") {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function toClientProduct(doc) {
  return {
    id: doc.key,
    name: doc.name,
    category: doc.category,
    price: doc.price,
    image: doc.image || "",
    desc: doc.desc || ""
  };
}

function toClientDeal(doc) {
  return {
    id: doc.key,
    title: doc.title,
    tag: doc.tag || "Special deal",
    price: doc.price,
    originalPrice: doc.originalPrice || 0,
    includes: doc.includes || "",
    desc: doc.desc || "",
    image: doc.image || "",
    active: doc.active !== false
  };
}

function cleanString(v, max = 500) {
  return String(v == null ? "" : v).trim().slice(0, max);
}

function normalizeProductInput(body, { partial = false } = {}) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body || {}, k);

  if (!partial || has("name")) {
    const name = cleanString(body.name, 120);
    if (!name) return { error: "Product name is required." };
    out.name = name;
  }

  if (!partial || has("category")) {
    const category = body.category === "fast" ? "fast" : body.category === "desi" ? "desi" : "";
    if (!category) return { error: "Category must be 'desi' or 'fast'." };
    out.category = category;
  }

  if (!partial || has("price")) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) return { error: "Price must be a valid non-negative number." };
    out.price = Math.round(price);
  }

  if (!partial || has("image")) out.image = cleanString(body.image, 1000);
  if (!partial || has("desc")) out.desc = cleanString(body.desc, 500);

  return { value: out };
}

function normalizeDealInput(body, { partial = false } = {}) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body || {}, k);

  if (!partial || has("title")) {
    const title = cleanString(body.title, 120);
    if (!title) return { error: "Deal title is required." };
    out.title = title;
  }

  if (!partial || has("tag")) {
    const tag = cleanString(body.tag, 60) || "Special deal";
    out.tag = tag;
  }

  if (!partial || has("price")) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) return { error: "Deal price must be a valid non-negative number." };
    out.price = Math.round(price);
  }

  if (!partial || has("originalPrice")) {
    const originalPrice = Number(body.originalPrice || 0);
    if (!Number.isFinite(originalPrice) || originalPrice < 0) return { error: "Original price must be a valid non-negative number." };
    out.originalPrice = Math.round(originalPrice);
  }

  if (!partial || has("includes")) out.includes = cleanString(body.includes, 300);
  if (!partial || has("desc")) out.desc = cleanString(body.desc, 500);
  if (!partial || has("image")) out.image = cleanString(body.image, 1000);
  if (!partial || has("active")) out.active = body.active !== false && body.active !== "false";

  return { value: out };
}

function normalizeContact(valueRaw) {
  const value = cleanString(valueRaw, 120);
  if (!value) return { error: "Email or phone number is required." };

  const email = value.toLowerCase();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (emailOk) {
    return { value: { type: "email", value: email, valueKey: "email:" + email } };
  }

  const phoneTrimmed = value.replace(/\s+/g, " ").trim();
  const phoneOk = /^[+]?[0-9\s-]{7,20}$/.test(phoneTrimmed);
  const digits = phoneTrimmed.replace(/\D/g, "");
  if (phoneOk && digits.length >= 7 && digits.length <= 15) {
    return { value: { type: "phone", value: phoneTrimmed, valueKey: "phone:" + digits } };
  }

  return { error: "Please enter a valid email or phone number." };
}

async function ensureSeedProducts() {
  const count = await Product.countDocuments();
  if (count === 0) {
    await Product.insertMany(defaultProducts);
    console.log("Seeded default menu products.");
  }
}

async function ensureSeedDeals() {
  const seeded = await AppSetting.findOne({ key: "deals_seeded" }).lean();
  if (seeded) return;
  const count = await Deal.countDocuments();
  if (count === 0) {
    await Deal.insertMany(defaultDeals);
    console.log("Seeded default deals.");
  }
  await AppSetting.updateOne(
    { key: "deals_seeded" },
    { $set: { value: true } },
    { upsert: true }
  );
}

/* -----------------------------
   API
----------------------------- */
app.get("/api/health", async (_req, res) => {
  const dbState = mongoose.connection.readyState; // 1 connected
  res.json({ ok: true, dbConnected: dbState === 1, dbState, aiConfigured: Boolean(geminiClient) });
});

async function getMenuContext() {
  if (mongoose.connection.readyState === 1) {
    try {
      const [products, deals] = await Promise.all([
        Product.find().sort({ createdAt: 1, _id: 1 }).lean(),
        Deal.find({ active: { $ne: false } }).sort({ createdAt: 1, _id: 1 }).lean()
      ]);
      return {
        products: products.length ? products.map(toClientProduct) : defaultProducts.map((p) => ({ ...p, id: p.key })),
        deals: deals.length ? deals.map(toClientDeal) : defaultDeals.map((d) => ({ ...d, id: d.key }))
      };
    } catch (err) {
      console.warn("Falling back to default menu for assistant:", err.message);
    }
  }
  return {
    products: defaultProducts.map((p) => ({ ...p, id: p.key })),
    deals: defaultDeals.filter((d) => d.active !== false).map((d) => ({ ...d, id: d.key }))
  };
}

function parseAssistantJson(rawText) {
  const text = String(rawText || "").trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === "object" && typeof parsed.reply === "string") {
      return {
        reply: parsed.reply.trim(),
        recommendedIds: Array.isArray(parsed.recommendedIds) ? parsed.recommendedIds.map(String) : []
      };
    }
  } catch (_err) {
    /* fall back to plain text */
  }
  return { reply: text || "Sorry, I could not generate a reply right now.", recommendedIds: [] };
}

app.post("/api/assistant", async (req, res) => {
  if (!geminiClient) {
    return res.status(503).json({
      error: "AI helper is not configured yet. Add GEMINI_API_KEY to your .env file and restart the server.",
      configured: false
    });
  }

  const message = cleanString(req.body && req.body.message, 500);
  if (!message) {
    return res.status(400).json({ error: "Please enter a message for Hash Helper." });
  }

  const previousInteractionId = cleanString(req.body && req.body.previousInteractionId, 200);

  try {
    const { products, deals } = await getMenuContext();
    const productById = new Map(products.map((p) => [p.id, p]));

    const menuLines = products
      .map((p) => `- [${p.id}] ${p.name} (${p.category}, Rs. ${p.price}): ${p.desc}`)
      .join("\n");
    const dealLines = deals
      .map((d) => `- ${d.title} (Rs. ${d.price}${d.originalPrice ? `, was Rs. ${d.originalPrice}` : ""}): ${d.includes || d.desc}`)
      .join("\n");

    const systemInstruction = [
      "You are Hash Helper, the friendly AI menu concierge for Hash Resturent (Main Boulevard, Lahore).",
      "Help guests pick desi and fast food dishes, stay within their budget in PKR (Rs.), find deals, or answer questions about the menu.",
      "Only recommend items that exist in the menu below. Keep replies warm, concise (1 to 3 short sentences), and easy to scan.",
      "Respond ONLY with valid JSON (no markdown fences) in this exact shape:",
      '{"reply": "your helpful response", "recommendedIds": ["id1", "id2"]}',
      "Include up to 3 exact item IDs from the Menu list in recommendedIds when suggesting specific dishes; otherwise use [].",
      "",
      "Menu:",
      menuLines,
      "",
      "Active Deals:",
      dealLines || "- None right now."
    ].join("\n");

    const interaction = await geminiClient.interactions.create({
      model: GEMINI_MODEL,
      input: message,
      system_instruction: systemInstruction,
      ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
      generation_config: {
        max_output_tokens: 400
      }
    });

    const parsed = parseAssistantJson(interaction.output_text);
    const seen = new Set();
    const recommendations = parsed.recommendedIds
      .filter((id) => {
        if (!productById.has(id) || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .slice(0, 3)
      .map((id) => productById.get(id));

    res.json({
      reply: parsed.reply,
      recommendations,
      interactionId: interaction.id || null
    });
  } catch (err) {
    console.error("POST /api/assistant failed:", err);
    res.status(502).json({ error: "Hash Helper ran into an issue. Please try again in a moment." });
  }
});

/* -----------------------------
   Admin Auth API
----------------------------- */
app.get("/api/admin/session", (req, res) => {
  res.json({
    authenticated: isAdminAuthenticated(req),
    configured: Boolean(ADMIN_PASSWORD)
  });
});

app.post("/api/admin/login", (req, res) => {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({
      error: "Admin password is not configured. Set ADMIN_PASSWORD in .env and restart the server.",
      configured: false
    });
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Try again in ${rate.retryAfterSec}s.`
    });
  }

  const supplied = String((req.body && req.body.password) || "");
  if (!supplied || !timingSafeMatch(supplied, ADMIN_PASSWORD)) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: "Incorrect password. Please try again." });
  }

  loginAttempts.delete(ip);
  const token = createSessionToken();
  setSessionCookie(req, res, token);
  res.json({ ok: true, authenticated: true });
});

app.post("/api/admin/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// Protect database-backed routes while still serving the static website.
app.use("/api", (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: "Database is not connected yet." });
  }
  next();
});

app.get("/api/products", async (_req, res) => {
  try {
    const docs = await Product.find().sort({ createdAt: 1, _id: 1 }).lean();
    res.json(docs.map(toClientProduct));
  } catch (err) {
    console.error("GET /api/products failed:", err);
    res.status(500).json({ error: "Failed to load products." });
  }
});

app.post("/api/products", requireAdmin, async (req, res) => {
  try {
    const parsed = normalizeProductInput(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const doc = await Product.create({
      key: uid(),
      ...parsed.value
    });
    res.status(201).json(toClientProduct(doc));
  } catch (err) {
    console.error("POST /api/products failed:", err);
    res.status(500).json({ error: "Failed to create product." });
  }
});

app.put("/api/products/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 80);
    const parsed = normalizeProductInput(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const doc = await Product.findOneAndUpdate(
      { key: id },
      { $set: parsed.value },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: "Product not found." });
    res.json(toClientProduct(doc));
  } catch (err) {
    console.error("PUT /api/products/:id failed:", err);
    res.status(500).json({ error: "Failed to update product." });
  }
});

app.patch("/api/products/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 80);
    const parsed = normalizeProductInput(req.body || {}, { partial: true });
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: "No valid fields to update." });

    const doc = await Product.findOneAndUpdate(
      { key: id },
      { $set: parsed.value },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: "Product not found." });
    res.json(toClientProduct(doc));
  } catch (err) {
    console.error("PATCH /api/products/:id failed:", err);
    res.status(500).json({ error: "Failed to update product." });
  }
});

app.delete("/api/products/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 80);
    const doc = await Product.findOneAndDelete({ key: id });
    if (!doc) return res.status(404).json({ error: "Product not found." });
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/products/:id failed:", err);
    res.status(500).json({ error: "Failed to delete product." });
  }
});

app.post("/api/products/reset-defaults", requireAdmin, async (_req, res) => {
  try {
    await Product.deleteMany({});
    await Product.insertMany(defaultProducts);
    const docs = await Product.find().sort({ createdAt: 1, _id: 1 }).lean();
    res.json(docs.map(toClientProduct));
  } catch (err) {
    console.error("POST /api/products/reset-defaults failed:", err);
    res.status(500).json({ error: "Failed to reset products." });
  }
});

/* -----------------------------
   Deals API
----------------------------- */
app.get("/api/deals", async (_req, res) => {
  try {
    const docs = await Deal.find().sort({ createdAt: 1, _id: 1 }).lean();
    res.json(docs.map(toClientDeal));
  } catch (err) {
    console.error("GET /api/deals failed:", err);
    res.status(500).json({ error: "Failed to load deals." });
  }
});

app.post("/api/deals", requireAdmin, async (req, res) => {
  try {
    const parsed = normalizeDealInput(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const doc = await Deal.create({
      key: uid("deal_"),
      ...parsed.value
    });
    res.status(201).json(toClientDeal(doc));
  } catch (err) {
    console.error("POST /api/deals failed:", err);
    res.status(500).json({ error: "Failed to create deal." });
  }
});

app.put("/api/deals/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 80);
    const parsed = normalizeDealInput(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const doc = await Deal.findOneAndUpdate(
      { key: id },
      { $set: parsed.value },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: "Deal not found." });
    res.json(toClientDeal(doc));
  } catch (err) {
    console.error("PUT /api/deals/:id failed:", err);
    res.status(500).json({ error: "Failed to update deal." });
  }
});

app.patch("/api/deals/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 80);
    const parsed = normalizeDealInput(req.body || {}, { partial: true });
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    if (!Object.keys(parsed.value).length) return res.status(400).json({ error: "No valid fields to update." });

    const doc = await Deal.findOneAndUpdate(
      { key: id },
      { $set: parsed.value },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: "Deal not found." });
    res.json(toClientDeal(doc));
  } catch (err) {
    console.error("PATCH /api/deals/:id failed:", err);
    res.status(500).json({ error: "Failed to update deal." });
  }
});

app.delete("/api/deals/:id", requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 80);
    const doc = await Deal.findOneAndDelete({ key: id });
    if (!doc) return res.status(404).json({ error: "Deal not found." });
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/deals/:id failed:", err);
    res.status(500).json({ error: "Failed to delete deal." });
  }
});

app.post("/api/deals/reset-defaults", requireAdmin, async (_req, res) => {
  try {
    await Deal.deleteMany({});
    await Deal.insertMany(defaultDeals);
    await AppSetting.updateOne(
      { key: "deals_seeded" },
      { $set: { value: true } },
      { upsert: true }
    );
    const docs = await Deal.find().sort({ createdAt: 1, _id: 1 }).lean();
    res.json(docs.map(toClientDeal));
  } catch (err) {
    console.error("POST /api/deals/reset-defaults failed:", err);
    res.status(500).json({ error: "Failed to reset deals." });
  }
});

app.post("/api/contacts", async (req, res) => {
  try {
    const parsed = normalizeContact(req.body && req.body.contact);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const payload = {
      ...parsed.value,
      source: cleanString(req.body.source, 60) || "website"
    };

    const existing = await Contact.findOne({ valueKey: payload.valueKey }).lean();
    if (existing) {
      return res.status(200).json({ ok: true, duplicate: true, message: "You're already connected." });
    }

    await Contact.create(payload);
    res.status(201).json({ ok: true, duplicate: false, message: "Thanks! You are connected." });
  } catch (err) {
    // Handle race-condition duplicate key nicely
    if (err && err.code === 11000) {
      return res.status(200).json({ ok: true, duplicate: true, message: "You're already connected." });
    }
    console.error("POST /api/contacts failed:", err);
    res.status(500).json({ error: "Failed to save contact." });
  }
});

// Helpful dev endpoint (optional) - lists contact count only, not data.
app.get("/api/contacts/count", requireAdmin, async (_req, res) => {
  try {
    const count = await Contact.countDocuments();
    res.json({ count });
  } catch (err) {
    res.status(500).json({ error: "Failed to count contacts." });
  }
});

/* -----------------------------
   Start
----------------------------- */
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  app.listen(PORT, () => {
    console.log(`Hash Resturent server running on http://localhost:${PORT}`);
  });
}

let connectPromise = null;

async function connectAndSeed() {
  if (mongoose.connection.readyState === 1) return;
  if (!connectPromise) {
    connectPromise = mongoose
      .connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
      .then(async () => {
        console.log("Connected to MongoDB");
        await ensureSeedProducts();
        await ensureSeedDeals();
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

// Lazy MongoDB connection for serverless environments (e.g., Vercel)
if (process.env.VERCEL) {
  app.use("/api", async (_req, _res, next) => {
    try {
      await connectAndSeed();
    } catch (err) {
      console.error("MongoDB connection failed:", err.message);
    }
    next();
  });
}

async function start() {
  // Serve the site immediately, even if MongoDB is not available yet.
  listen();

  try {
    await connectAndSeed();
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
    console.log("Site is still available. Set MONGODB_URI in .env (or start local mongod) and restart.");

    // Keep retrying so the app connects automatically when MongoDB becomes available.
    const retryTimer = setInterval(async () => {
      try {
        await connectAndSeed();
        clearInterval(retryTimer);
      } catch (_retryErr) {
        /* quiet retry */
      }
    }, 5000);
  }
}

if (require.main === module) {
  start();
}

module.exports = app;
