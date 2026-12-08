const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_FOOTBALL_KEY || "";
const API_BASE = "https://v3.football.api-sports.io";
const TIMEZONE = process.env.APP_TIMEZONE || "Africa/Ouagadougou";

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      manifestSrc: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(__dirname, "public")));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Trop de demandes. Attends une minute puis réessaie." }
});
app.use("/api/", apiLimiter);

const cache = new Map();
const CACHE_TTL = 3 * 60 * 1000;

function cacheGet(key) {
  const item = cache.get(key);
  if (!item || Date.now() > item.until) {
    cache.delete(key);
    return null;
  }
  return item.value;
}
function cacheSet(key, value, ttl = CACHE_TTL) {
  cache.set(key, { value, until: Date.now() + ttl });
}

async function footballApi(endpoint) {
  if (!API_KEY) {
    const error = new Error("Clé API-Football manquante. Ajoute API_FOOTBALL_KEY dans les variables d'environnement de Render.");
    error.status = 503;
    throw error;
  }
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: { "x-apisports-key": API_KEY }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.errors && Object.keys(data.errors).length)) {
    const details = data.errors ? JSON.stringify(data.errors) : `HTTP ${response.status}`;
    const error = new Error(`Le fournisseur de données a répondu : ${details}`);
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  return data;
}

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "");
}

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    app: "FABRICE AI PRONOSTICS",
    providerConfigured: Boolean(API_KEY),
    timezone: TIMEZONE
  });
});

app.get("/api/matches", async (req, res) => {
  const date = req.query.date;
  if (!validDate(date)) {
    return res.status(400).json({ error: "Date invalide. Format attendu : AAAA-MM-JJ." });
  }
  const cacheKey = `matches:${date}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const data = await footballApi(`/fixtures?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(TIMEZONE)}`);
    const matches = (data.response || []).map(item => ({
      id: item.fixture?.id,
      date: item.fixture?.date,
      status: item.fixture?.status?.short,
      statusLong: item.fixture?.status?.long,
      elapsed: item.fixture?.status?.elapsed,
      venue: item.fixture?.venue?.name || "",
      league: item.league?.name || "Compétition",
      country: item.league?.country || "",
      leagueLogo: item.league?.logo || "",
      home: item.teams?.home?.name || "Équipe domicile",
      away: item.teams?.away?.name || "Équipe extérieur",
      homeLogo: item.teams?.home?.logo || "",
      awayLogo: item.teams?.away?.logo || "",
      goalsHome: item.goals?.home,
      goalsAway: item.goals?.away
    }));
    const result = {
      date,
      count: matches.length,
      matches,
      provider: "API-Football",
      note: "La couverture dépend de la compétition et de l'abonnement du fournisseur."
    };
    cacheSet(cacheKey, result, 2 * 60 * 1000);
    res.json(result);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

function flattenOdds(response) {
  const rows = [];
  for (const fixture of response || []) {
    for (const bookmaker of fixture.bookmakers || []) {
      for (const bet of bookmaker.bets || []) {
        rows.push({
          bookmaker: bookmaker.name,
          market: bet.name,
          values: (bet.values || []).map(v => ({
            label: v.value,
            odd: v.odd,
            handicap: v.handicap || null
          }))
        });
      }
    }
  }
  return rows;
}

function getPredictionSummary(predictionResponse) {
  const item = predictionResponse?.[0];
  if (!item) return null;
  const p = item.predictions || {};
  const percent = p.percent || {};
  return {
    advice: p.advice || null,
    winner: p.winner?.name || null,
    winnerComment: p.winner?.comment || null,
    winOrDraw: p.win_or_draw || null,
    underOver: p.under_over || null,
    goalsHome: p.goals?.home || null,
    goalsAway: p.goals?.away || null,
    percentages: {
      home: percent.home || null,
      draw: percent.draw || null,
      away: percent.away || null
    },
    comparison: item.comparison || null,
    teams: item.teams || null
  };
}

app.get("/api/analyze/:fixtureId", async (req, res) => {
  const fixtureId = Number(req.params.fixtureId);
  if (!Number.isInteger(fixtureId) || fixtureId <= 0) {
    return res.status(400).json({ error: "Identifiant de match invalide." });
  }
  const cacheKey = `analysis:${fixtureId}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const [predictionsResult, oddsResult] = await Promise.allSettled([
      footballApi(`/predictions?fixture=${fixtureId}`),
      footballApi(`/odds?fixture=${fixtureId}`)
    ]);
    const prediction = predictionsResult.status === "fulfilled"
      ? getPredictionSummary(predictionsResult.value.response)
      : null;
    const odds = oddsResult.status === "fulfilled"
      ? flattenOdds(oddsResult.value.response)
      : [];

    const result = {
      fixtureId,
      prediction,
      odds,
      availability: {
        predictions: predictionsResult.status === "fulfilled" && Boolean(prediction),
        odds: oddsResult.status === "fulfilled" && odds.length > 0
      },
      warnings: [
        !prediction ? "Aucune prédiction fournisseur disponible pour ce match." : null,
        odds.length === 0 ? "Aucune cote prématch disponible dans la source pour ce match." : null,
        "Les marchés affichés sont ceux retournés par le fournisseur, pas nécessairement tous les marchés 1xBet."
      ].filter(Boolean),
      provider: "API-Football"
    };
    cacheSet(cacheKey, result, 5 * 60 * 1000);
    res.json(result);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`FABRICE AI PRONOSTICS écoute sur le port ${PORT}`);
});
