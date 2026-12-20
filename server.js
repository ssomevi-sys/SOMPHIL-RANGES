// Token server for SOMPHIL BEAUTY RANGES live sessions (LiveKit).
// It never streams video. It only hands out short-lived passes.
import express from "express";
import cors from "cors";
import { AccessToken } from "livekit-server-sdk";

const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET, HOST_KEY } = process.env;
if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET || !HOST_KEY) {
  console.error("Set LIVEKIT_API_KEY, LIVEKIT_API_SECRET and HOST_KEY first.");
  process.exit(1);
}
const ROOM = process.env.LIVEKIT_ROOM || "somphil-live";
const app = express();
app.use(cors({ origin: process.env.SITE_ORIGIN || "*" })); // set SITE_ORIGIN to your shop address
app.use(express.json({ limit: "2kb" }));

// simple limit: 30 passes per minute per visitor address
const hits = new Map();
setInterval(() => hits.clear(), 60_000);

app.post("/token", async (req, res) => {
  const ip = req.ip;
  hits.set(ip, (hits.get(ip) || 0) + 1);
  if (hits.get(ip) > 30) return res.status(429).json({ error: "slow down" });

  const { role, name, identity, hostKey } = req.body || {};
  const isHost = role === "host";
  if (isHost && hostKey !== HOST_KEY) return res.status(401).json({ error: "bad host key" });

  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: String(identity || "guest-" + Math.random().toString(36).slice(2)).slice(0, 64),
    name: String(name || "Guest").slice(0, 40),
    ttl: "4h",
  });
  at.addGrant({
    room: ROOM,
    roomJoin: true,
    canSubscribe: true,
    canPublish: isHost,        // only the host can send video and audio
    canPublishData: true,      // everyone can chat
    roomAdmin: isHost,
  });
  res.json({ token: await at.toJwt() });
});

app.listen(process.env.PORT || 3000, () => console.log("Token server running"));
