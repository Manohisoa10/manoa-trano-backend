require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const app = require("./src/config/server");
const { testConnection } = require("./src/config/db");
const { auth } = require("./src/middleware/authMiddleware");

const PORT = process.env.PORT || 3001;

app.use("/api/auth", require("./src/routes/authRoutes"));
app.use("/api/properties", require("./src/routes/propertyRoutes"));
app.use("/api/users", require("./src/routes/userRoutes"));
app.use("/api/payments", require("./src/routes/paymentRoutes"));
app.use("/api/algo", require("./src/routes/algorithmRoutes"));
app.use("/api/conversations", require("./src/routes/conversationRoutes"));
app.use("/api/messages", require("./src/routes/messageRoutes"));

const tileCtrl = require("./src/controllers/tileController");
app.get("/api/tiles/osm/:z/:x/:y", tileCtrl.serveOsmTile);
app.get("/api/tiles/sat/:z/:y/:x", tileCtrl.serveSatTile);
app.post("/api/tiles/precache", tileCtrl.precacheMdg);

const upload = require("./src/middleware/upload");
app.post("/api/upload", auth, (req, res) => {
  upload.single("file")(req, res, (err) => {
    if (err)
      return res.status(400).json({ error: err.message || "Upload failed" });
    if (!req.file)
      return res.status(400).json({ error: "Aucun fichier fourni" });
    res.json({
      url: "/uploads/" + req.file.filename,
      name: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });
  });
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", db: "mysql", timestamp: new Date().toISOString() });
});

app.post("/api/ai/chat", async (req, res) => {
  try {
    const apiKey = process.env.GROQ_API_KEY || process.env.AI_API_KEY;
    if (!apiKey) {
      return res
        .status(503)
        .json({ error: "Service IA non configuré sur le serveur" });
    }

    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const messages = history
      .filter(
        (m) => m && typeof m.content === "string" && typeof m.role === "string",
      )
      .slice(-20);

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
          messages,
          max_tokens: 600,
        }),
      },
    );

    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      return res
        .status(502)
        .json({ error: data?.error?.message || "Réponse IA invalide" });
    }

    const reply = data?.choices?.[0]?.message?.content;
    if (!reply) {
      return res.status(502).json({ error: "Réponse IA vide" });
    }

    res.json({ reply });
  } catch (e) {
    res.status(500).json({ error: e.message || "Erreur serveur IA" });
  }
});

app.get("/api/map", (req, res) => {
  res.send(`<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=5,user-scalable=yes">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
*{margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden}
#map{width:100%;height:100%}
.leaflet-control-zoom a{background:#fff;color:#333}
</style>
</head><body><div id="map"></div><script>
var map=L.map('map',{center:[-18.895,47.526],zoom:13,zoomControl:true,fadeAnimation:false,zoomAnimation:false});
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'OSM'}).addTo(map);
window.addPins=function(pins){try{for(var i=0;i<pins.length;i++)L.marker([pins[i].lat,pins[i].lng]).addTo(map).bindPopup('<b>'+pins[i].t+'</b><br/>'+pins[i].p)}catch(e){}};
</script></body></html>`);
});

/* Nominatim proxy (évite CORS depuis le navigateur) */
const https = require("https");
function nominatimProxy(url, res) {
  https
    .get(url, { headers: { "User-Agent": "MANOA-TRANO/1.0" } }, (proxyRes) => {
      let data = "";
      proxyRes.on("data", (c) => (data += c));
      proxyRes.on("end", () => {
        try {
          res.json(JSON.parse(data));
        } catch (e) {
          res.status(502).json({ error: "Invalid response from Nominatim" });
        }
      });
    })
    .on("error", (e) => res.status(502).json({ error: e.message }));
}
app.get("/api/geocode/reverse", (req, res) => {
  if (!req.query.lat || !req.query.lng)
    return res.status(400).json({ error: "lat and lng required" });
  nominatimProxy(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${req.query.lat}&lon=${req.query.lng}&accept-language=fr`,
    res,
  );
});
app.get("/api/geocode/search", (req, res) => {
  if (!req.query.q) return res.status(400).json({ error: "q required" });
  nominatimProxy(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(req.query.q + " Madagascar")}&limit=5&accept-language=fr`,
    res,
  );
});

/* Stub pour check-agents (client-side mock uniquement) */
app.get("/api/users/notifications/check-agents", (req, res) => res.json([]));

/* CAPTCHA — génération et vérification */
const crypto = require("crypto");
const captchas = {};
app.post("/api/auth/captcha", (req, res) => {
  const a = Math.floor(Math.random() * 10) + 1,
    b = Math.floor(Math.random() * 10) + 1;
  const token = crypto.randomBytes(8).toString("hex");
  captchas[token] = a + b;
  setTimeout(() => delete captchas[token], 120000);
  res.json({ token, challenge: `${a} + ${b} = ?` });
});
app.post("/api/auth/captcha/verify", (req, res) => {
  const { token, answer } = req.body || {};
  if (!token || captchas[token] === undefined)
    return res.status(400).json({ error: "Token invalide ou expiré" });
  const valid = Number(answer) === captchas[token];
  delete captchas[token];
  if (!valid) return res.status(400).json({ error: "Réponse incorrecte" });
  res.json({ ok: true });
});

/* Changement de rôle — stocké en mémoire pour l'instant */
const roleChangeRequests = {};
app.post("/api/auth/request-role-change", auth, async (req, res) => {
  const user = req.user;
  if (!user) return res.status(401).json({ error: "Non authentifié" });
  const lastChange = roleChangeRequests[user.id];
  if (lastChange && Date.now() - lastChange < 3 * 24 * 3600 * 1000)
    return res
      .status(400)
      .json({ error: "Changement déjà effectué, réessayez dans 3 jours" });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  roleChangeRequests[user.id] = Date.now();
  /* Ici on enverrait un email — pour l'instant on stocke le code */
  roleChangeRequests[`${user.id}_code`] = code;
  console.log(`[ROLE CHANGE] Code for ${user.email}: ${code}`);
  res.json({ message: "Code de vérification envoyé", debug: code });
});
app.post("/api/auth/confirm-role-change", auth, async (req, res) => {
  const user = req.user;
  const { code, newRole } = req.body || {};
  if (!user) return res.status(401).json({ error: "Non authentifié" });
  const validRoles = ["buyer", "seller", "agent"];
  if (!validRoles.includes(newRole))
    return res.status(400).json({ error: "Rôle invalide" });
  if (roleChangeRequests[`${user.id}_code`] !== code)
    return res.status(400).json({ error: "Code incorrect" });
  delete roleChangeRequests[`${user.id}_code`];
  try {
    const { UserDAO } = require("./src/models");
    await UserDAO.raw("UPDATE users SET user_type=? WHERE id=?", [
      newRole,
      user.id,
    ]);
    const updated = await UserDAO.raw("SELECT * FROM users WHERE id=?", [
      user.id,
    ]);
    res.json({ user: UserDAO.formatUser(updated[0]) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* Client requests — table dédiée */
app.post("/api/client-requests", async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    const { name, email, phone, languages, propertyType, location, budget, message, agentId } =
      req.body || {};
    if (!name || !email) return res.status(400).json({ error: "Nom et email requis" });
    const userId = req.user ? req.user.id : null;
    await UserDAO.raw(
      "INSERT INTO client_requests (user_id, agent_id, name, email, phone, languages, property_type, location, budget, message, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,NOW())",
      [
        userId,
        agentId || null,
        name,
        email || null,
        phone || null,
        languages ? JSON.stringify(languages) : null,
        propertyType || null,
        location || null,
        budget || null,
        message || null,
      ],
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.get("/api/client-requests", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    const rows = await UserDAO.raw(
      "SELECT cr.*, COALESCE(u1.avatar_url, u2.avatar_url) as client_avatar FROM client_requests cr LEFT JOIN users u1 ON cr.user_id = u1.id LEFT JOIN users u2 ON cr.email = u2.email AND cr.email IS NOT NULL AND cr.email != '' WHERE cr.agent_id=? OR cr.agent_id IS NULL ORDER BY cr.created_at DESC",
      [req.user.id]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.post("/api/client-requests/:id/accept", auth, async (req, res) => {
  try {
    const { UserDAO, MessageDAO, NotificationDAO } = require("./src/models");
    const rows = await UserDAO.raw("SELECT * FROM client_requests WHERE id=?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Demande introuvable" });
    const r = rows[0];
    await UserDAO.raw("UPDATE client_requests SET status='accepted' WHERE id=?", [req.params.id]);
    const agentName = req.user.name || "Votre agent";
    const msg = "Bonjour " + (r.name || "Client") + " ! Je suis " + agentName + ", agent immobilier chez MANOA TRANO. Votre demande a été acceptée. Je vous recontacte très bientôt pour discuter de votre projet. N'hésitez pas à m'écrire ici pour toute question. Bienvenue !";
    let clientId = null;
    if (r.email) {
      const clientUser = await UserDAO.raw("SELECT id FROM users WHERE email=?", [r.email]);
      if (clientUser.length) {
        clientId = clientUser[0].id;
      } else {
        const bcrypt = require("bcryptjs");
        const hash = await bcrypt.hash("Welcome123!", 10);
        const colors = ['#3498db', '#2ecc71', '#9b59b6', '#e74c3c', '#f39c12'];
        const newUser = await UserDAO.raw(
          "INSERT INTO users (name, email, password_hash, user_type, avatar_color, created_at) VALUES (?,?,?,?,?,NOW())",
          [r.name || "Client", r.email, hash, "buyer", colors[Math.floor(Math.random() * colors.length)]]
        );
        clientId = newUser.insertId;
      }
    }
    console.log("[ACCEPT] agent:", req.user.id, "client:", clientId, "email:", r.email);
    if (clientId) {
      const msgId = await MessageDAO.send(req.user.id, clientId, msg, null, null, null, null);
      console.log("[ACCEPT] message sent, id:", msgId);
      await NotificationDAO.createForUser(clientId, "Un agent a accepté votre demande !", "success");
    } else {
      console.log("[ACCEPT] no client found, message not sent");
    }
    res.json({ ok: true });
  } catch (e) { console.error("[ACCEPT] error:", e); res.status(500).json({ error: e.message }); }
});
app.post("/api/client-requests/:id/refuse", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    await UserDAO.raw("UPDATE client_requests SET status='refused' WHERE id=?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete("/api/client-requests/:id", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    await UserDAO.raw("DELETE FROM client_requests WHERE id=?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* Group conversations — table dédiée */
app.post("/api/groups", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    const { buyerName, sellerName, buyerId, sellerId, propertyTitle } =
      req.body || {};
    const roomId = `grp_${Date.now()}`;
    const participants = JSON.stringify([
      { id: req.user.id, name: req.user.name, role: "agent" },
      ...(buyerId
        ? [
            {
              id: Number(buyerId),
              name: buyerName || "Acheteur",
              role: "buyer",
            },
          ]
        : [{ name: buyerName || "Acheteur", role: "buyer" }]),
      ...(sellerId
        ? [
            {
              id: Number(sellerId),
              name: sellerName || "Vendeur",
              role: "seller",
            },
          ]
        : [{ name: sellerName || "Vendeur", role: "seller" }]),
    ]);
    await UserDAO.raw(
      "INSERT INTO group_rooms (room_id, agent_id, participants, property_title, created_at) VALUES (?,?,?,?,NOW())",
      [roomId, req.user.id, participants, propertyTitle || null],
    );
    res.json({ roomId, participants: JSON.parse(participants), propertyTitle });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.get("/api/groups", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    const rows = await UserDAO.raw(
      "SELECT * FROM group_rooms WHERE agent_id=? ORDER BY created_at DESC",
      [req.user.id],
    );
    res.json(
      rows.map((r) => ({
        ...r,
        participants:
          typeof r.participants === "string"
            ? JSON.parse(r.participants)
            : r.participants,
      })),
    );
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.get("/api/groups/:roomId", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    const rows = await UserDAO.raw(
      "SELECT * FROM group_rooms WHERE room_id=?",
      [req.params.roomId],
    );
    if (!rows.length)
      return res.status(404).json({ error: "Groupe introuvable" });
    const room = rows[0];
    if (typeof room.participants === "string")
      room.participants = JSON.parse(room.participants);
    const msgs = await UserDAO.raw(
      "SELECT * FROM group_messages WHERE room_id=? ORDER BY created_at ASC",
      [req.params.roomId],
    );
    room.messages = msgs;
    res.json(room);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.post("/api/groups/:roomId", auth, async (req, res) => {
  try {
    const { UserDAO } = require("./src/models");
    const { content, fileUrl, fileType, fileName } = req.body || {};
    if (!content && !fileUrl)
      return res.status(400).json({ error: "Contenu requis" });
    await UserDAO.raw(
      "INSERT INTO group_messages (room_id, sender_id, sender_name, content, file_url, file_type, file_name, created_at) VALUES (?,?,?,?,?,?,?,NOW())",
      [
        req.params.roomId,
        req.user.id,
        req.user.name,
        content || "",
        fileUrl || null,
        fileType || null,
        fileName || null,
      ],
    );
    const rows = await UserDAO.raw(
      "SELECT * FROM group_messages WHERE room_id=? ORDER BY created_at ASC",
      [req.params.roomId],
    );
    res.json({ messages: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const errorHandler = require("./src/middleware/errorMiddleware");
app.use(errorHandler);

/* Socket.IO pour le chat temps réel */
const http = require("http");
const { Server } = require("socket.io");
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});
require("./src/sockets/chatSocket")(io);

const start = async () => {
  await testConnection();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Serveur Node.js + MySQL sur port ${PORT}`);
    console.log(`Sante: http://localhost:${PORT}/api/health`);
    setTimeout(() => {
      const https2 = require("https");
      const http2 = require("http");
      const fs2 = require("fs");
      const path2 = require("path");
      const TILE_CACHE_DIR = path2.join(__dirname, "src", "..", "tile-cache");
      const MDG = { north: -11, south: -21, west: 43, east: 51 };
      function latLngToTile(lat, lng, zoom) {
        const n = Math.pow(2, zoom);
        return { x: Math.floor((lng + 180) / 360 * n), y: Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n) };
      }
      function tilesInBounds(north, south, west, east, zoom) {
        const tl = latLngToTile(north, west, zoom);
        const br = latLngToTile(south, east, zoom);
        const tiles = [];
        for (let x = tl.x; x <= br.x; x++) {
          for (let y = tl.y; y <= br.y; y++) {
            tiles.push({ x, y, z: zoom });
          }
        }
        return tiles;
      }
      let total = 0, cached = 0;
      for (let z = 5; z <= 12; z++) {
        const tiles = tilesInBounds(MDG.north, MDG.south, MDG.west, MDG.east, z);
        for (const t of tiles) {
          const dir = path2.join(TILE_CACHE_DIR, "osm", String(t.z));
          const fpath = path2.join(dir, `${t.x}_${t.y}.png`);
          if (!fs2.existsSync(fpath)) {
            total++;
            const url = `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`;
            (function(u, p, d) {
              if (!fs2.existsSync(d)) fs2.mkdirSync(d, { recursive: true });
              https2.get(u, { headers: { "User-Agent": "MANOA-TRANO/1.0 (contact@manoa.mg)" } }, (res) => {
                const chunks = [];
                res.on("data", c => chunks.push(c));
                res.on("end", () => { fs2.writeFileSync(p, Buffer.concat(chunks)); cached++; });
              }).on("error", () => {});
            })(url, fpath, dir);
          }
        }
      }
      const PROPS = [
        { lat: -18.91699, lng: 47.50317 },
        { lat: -18.1443, lng: 49.3962 },
        { lat: -15.7167, lng: 46.3167 },
        { lat: -21.4500, lng: 47.0950 },
        { lat: -19.8667, lng: 47.0333 },
        { lat: -18.9333, lng: 47.5167 },
        { lat: -25.0333, lng: 46.9833 },
        { lat: -16.1167, lng: 49.8667 },
        { lat: -12.2333, lng: 49.1000 },
        { lat: -23.3500, lng: 43.6667 },
        { lat: -17.8333, lng: 48.4500 },
        { lat: -14.2667, lng: 49.8333 },
        { lat: -20.2833, lng: 44.2833 },
        { lat: -19.8333, lng: 44.5500 },
        { lat: -22.1500, lng: 47.8000 }
      ];
      const RADIUS = 0.08;
      for (const prop of PROPS) {
        for (let z = 13; z <= 15; z++) {
          const tiles = tilesInBounds(prop.lat + RADIUS, prop.lat - RADIUS, prop.lng - RADIUS, prop.lng + RADIUS, z);
          for (const t of tiles) {
            const dir = path2.join(TILE_CACHE_DIR, "osm", String(t.z));
            const fpath = path2.join(dir, `${t.x}_${t.y}.png`);
            if (!fs2.existsSync(fpath)) {
              total++;
              const url = `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`;
              (function(u, p, d) {
                if (!fs2.existsSync(d)) fs2.mkdirSync(d, { recursive: true });
                https2.get(u, { headers: { "User-Agent": "MANOA-TRANO/1.0 (contact@manoa.mg)" } }, (res) => {
                  const chunks = [];
                  res.on("data", c => chunks.push(c));
                  res.on("end", () => { fs2.writeFileSync(p, Buffer.concat(chunks)); cached++; });
                }).on("error", () => {});
              })(url, fpath, dir);
            }
          }
        }
      }
      for (let z = 5; z <= 10; z++) {
        const tiles = tilesInBounds(MDG.north, MDG.south, MDG.west, MDG.east, z);
        for (const t of tiles) {
          const dir = path2.join(TILE_CACHE_DIR, "sat", String(t.z));
          const fpath = path2.join(dir, `${t.x}_${t.y}.png`);
          if (!fs2.existsSync(fpath)) {
            total++;
            const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${t.z}/${t.y}/${t.x}`;
            (function(u, p, d) {
              if (!fs2.existsSync(d)) fs2.mkdirSync(d, { recursive: true });
              https2.get(u, { headers: { "User-Agent": "MANOA-TRANO/1.0 (contact@manoa.mg)" } }, (res) => {
                const chunks = [];
                res.on("data", c => chunks.push(c));
                res.on("end", () => { fs2.writeFileSync(p, Buffer.concat(chunks)); cached++; });
              }).on("error", () => {});
            })(url, fpath, dir);
          }
        }
      }
      for (const prop of PROPS) {
        for (let z = 11; z <= 15; z++) {
          const tiles = tilesInBounds(prop.lat + RADIUS, prop.lat - RADIUS, prop.lng - RADIUS, prop.lng + RADIUS, z);
          for (const t of tiles) {
            const dir = path2.join(TILE_CACHE_DIR, "sat", String(t.z));
            const fpath = path2.join(dir, `${t.x}_${t.y}.png`);
            if (!fs2.existsSync(fpath)) {
              total++;
              const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${t.z}/${t.y}/${t.x}`;
              (function(u, p, d) {
                if (!fs2.existsSync(d)) fs2.mkdirSync(d, { recursive: true });
                https2.get(u, { headers: { "User-Agent": "MANOA-TRANO/1.0 (contact@manoa.mg)" } }, (res) => {
                  const chunks = [];
                  res.on("data", c => chunks.push(c));
                  res.on("end", () => { fs2.writeFileSync(p, Buffer.concat(chunks)); cached++; });
                }).on("error", () => {});
              })(url, fpath, dir);
            }
          }
        }
      }
      if (total > 0) console.log(`Pre-cache Madagascar: ${total} tuiles a telecharger`);
      else console.log("Carte Madagascar deja en cache");
    }, 2000);
  });
};
start();
