const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 10000,
  pingTimeout: 5000,
  transports: ["websocket"]
});

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public", {
  maxAge: 0,
  etag: false
}));

let lastKills      = 0;
let lastHS         = 0;
let lastDeaths     = 0;
let lastAssists    = 0;
let lastMoney      = null;
let lastHasArmor   = null;
let lastBombState  = null;
let killsAtLastDeath = 0;
let awardedStreaks  = new Set();
let multiKillTimer  = null;
let multiKillCount  = 0;
let lastWeaponType  = "default";
let lastAmmo        = null;

const STREAKS = {
  5:  "BLOODTHIRSTY",
  10: "MERCILESS",
  15: "RUTHLESS",
  20: "RELENTLESS",
  25: "NUCLEAR",
  30: "UNSTOPPABLE"
};

const VIDEO_STREAKS = {
  5:  "predator.mp4",
  7:  "harrier.mp4",
  11: "ac130.mp4"
};

const MULTI_KILLS = {
  2: "doublekill",
  3: "triplekill",
  4: "furykill",
  5: "frenzykill",
  6: "superkill",
  7: "megakill",
  8: "ultrakill"
};

const WEAPON_TYPES = {
  sniper: ["weapon_awp", "weapon_ssg08", "weapon_g3sg1", "weapon_scar20"],
  pistol: ["weapon_glock", "weapon_usp_silencer", "weapon_p250", "weapon_deagle",
           "weapon_p2000", "weapon_tec9", "weapon_fiveseven", "weapon_cz75a",
           "weapon_revolver", "weapon_elite"],
  knife:  ["weapon_knife", "weapon_knife_t", "weapon_bayonet", "weapon_knife_flip",
           "weapon_knife_gut", "weapon_knife_karambit", "weapon_knife_m9_bayonet",
           "weapon_knife_tactical", "weapon_knife_falchion", "weapon_knife_survival_bowie",
           "weapon_knife_butterfly", "weapon_knife_push", "weapon_knife_cord",
           "weapon_knife_canis", "weapon_knife_ursus", "weapon_knife_gypsy_jackknife",
           "weapon_knife_outdoor", "weapon_knife_css", "weapon_knife_stiletto",
           "weapon_knife_widowmaker", "weapon_knife_skeleton"],
  smg:    ["weapon_mp9", "weapon_mac10", "weapon_mp7", "weapon_mp5sd",
           "weapon_ump45", "weapon_p90", "weapon_bizon"],
  heavy:  ["weapon_nova", "weapon_xm1014", "weapon_mag7", "weapon_sawedoff",
           "weapon_m249", "weapon_negev"],
  rifle:  ["weapon_ak47", "weapon_m4a1", "weapon_m4a1_silencer", "weapon_famas",
           "weapon_galil", "weapon_sg556", "weapon_aug"]
};

function getWeaponType(name) {
  for (const [type, list] of Object.entries(WEAPON_TYPES)) {
    if (list.includes(name)) return type;
  }
  return "default";
}

function resetStreak(kills) {
  killsAtLastDeath = kills;
  awardedStreaks.clear();
  multiKillCount = 0;
  clearTimeout(multiKillTimer);
  multiKillTimer = null;
  io.emit("death");
}

function checkStreak(streak) {
  if (STREAKS[streak] && !awardedStreaks.has(streak)) {
    awardedStreaks.add(streak);
    io.emit("streak", { name: STREAKS[streak], streak, sound: "/sfx/badge.mp3" });
  }
}

function emitNetanyahu(event) {
  io.emit("netanyahu", { event });
}

app.post("/", (req, res) => {
  res.sendStatus(200);

  const player = req.body?.player;
  const round  = req.body?.round;
  if (!player) return;

  const stats = player.match_stats;
  const state = player.state;

  const kills   = stats?.kills   ?? state?.round_kills   ?? 0;
  const hs      = stats?.headshot_kills ?? state?.round_killhs ?? 0;
  const deaths  = stats?.deaths  ?? state?.deaths        ?? 0;
  const assists = stats?.assists ?? state?.round_assists  ?? 0;
  const money   = state?.money   ?? null;
  const armor   = state?.armor   ?? null;

  console.log("GSI:", kills, hs, deaths, assists, "money:", money);

  // =======================
  // WEAPON SWITCHING
  // =======================
  const weapons = player.weapons;
  if (weapons) {
    let activeWeaponObj = null;

    for (const key of Object.keys(weapons)) {
      if (weapons[key].state === "active") {
        activeWeaponObj = weapons[key];
        break;
      }
    }

    if (activeWeaponObj) {
      console.log("ACTIVE:", activeWeaponObj.name, "AMMO:", activeWeaponObj.ammo_clip);

      const weaponType = getWeaponType(activeWeaponObj.name);

if (weaponType !== lastWeaponType) {
  lastWeaponType = weaponType;

  io.emit("crosshair", { type: weaponType });

  const isSniper = weaponType === "sniper";
  io.emit("sniperState", { active: isSniper });

  lastAmmo = null;
}

      lastAmmo = activeWeaponObj.ammo_clip ?? lastAmmo;
    }
  }

  // =======================
  // DEATH
  // =======================
  if (deaths > lastDeaths) {
    resetStreak(kills);
  }

  // =======================
  // KILLS
  // =======================
  if (kills > lastKills) {
    const killsAdded = kills - lastKills;
    const hsAdded    = hs - lastHS;

    for (let i = 0; i < killsAdded; i++) {
      const isHeadshot = i < hsAdded;
      const pts = isHeadshot ? 125 : 100;

      io.emit("kill", {
        points: pts,
        headshot: isHeadshot,
        xp: Math.floor(Math.random() * 2) + 2
      });

      // Flash the scanner on every kill
      io.emit("killflash");

      multiKillCount++;
      clearTimeout(multiKillTimer);

      if (multiKillCount >= 2) {
        const badgeName = MULTI_KILLS[multiKillCount] ?? "killchain";
        io.emit("streak", { name: badgeName });
      }

      multiKillTimer = setTimeout(() => { multiKillCount = 0; }, 2000);
    }

    const currentStreak = kills - killsAtLastDeath;
    checkStreak(currentStreak);

    if (VIDEO_STREAKS[currentStreak]) {
      io.emit("video", { streak: currentStreak, file: VIDEO_STREAKS[currentStreak] });
    }
  }

  // =======================
  // ASSISTS
  // =======================
  if (assists > lastAssists) {
    const assistsAdded = assists - lastAssists;
    for (let i = 0; i < assistsAdded; i++) {
      io.emit("kill", {
        points: 50,
        headshot: false,
        label: "Assist",
        xp: Math.floor(Math.random() * 2) + 2
      });
    }
  }

  // =======================
  // MONEY
  // =======================
  if (money !== null && lastMoney !== null) {
    if (lastMoney >= 300 && money < 300) emitNetanyahu("nomoney");
    if (lastMoney - money > 300) emitNetanyahu("buy");
  }

  // =======================
  // ARMOR
  // =======================
  if (armor !== null && lastHasArmor !== null) {
    if (lastHasArmor === 0 && armor > 0) emitNetanyahu("armor");
  }

  // =======================
  // BOMB
  // =======================
  if (round) {
    const bombState = round.bomb;
    if (bombState && bombState !== lastBombState) {
      if (bombState === "planted")  emitNetanyahu("bombplanted");
      if (bombState === "defused")  emitNetanyahu("bombdefused");
      if (bombState === "exploded") emitNetanyahu("bombexploded");
      lastBombState = bombState;
    }
  }

  // =======================
  // UPDATE TRACKERS
  // =======================
  lastKills    = kills;
  lastHS       = hs;
  lastDeaths   = deaths;
  lastAssists  = assists;
  lastMoney    = money;
  lastHasArmor = armor;
});

io.on("connection", (socket) => {
  console.log("Overlay connected");
  socket.emit("crosshair", { type: lastWeaponType });
});

server.listen(3000, () => {
  console.log("CS2 GSI listening on port 3000");
});