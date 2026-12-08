const $ = (id) => document.getElementById(id);
const dateInput = $("matchDate");
const matchesNode = $("matches");
const summaryNode = $("matchSummary");
let allMatches = [];

function localDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Ouagadougou", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
  return parts;
}
function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
}
function formatTime(value) {
  if (!value) return "Heure inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Ouagadougou", hour: "2-digit", minute: "2-digit"
  }).format(new Date(value));
}
function statusLabel(match) {
  if (match.status === "NS" || match.status === "TBD") return "À venir";
  if (["FT","AET","PEN"].includes(match.status)) return "Terminé";
  if (match.elapsed) return `En direct · ${match.elapsed}'`;
  return match.statusLong || match.status || "Statut inconnu";
}
async function checkHealth() {
  try {
    const r = await fetch("/api/health");
    const d = await r.json();
    $("apiStatus").textContent = d.providerConfigured ? "Source connectée" : "Clé API à configurer";
    $("apiStatus").className = `status-pill ${d.providerConfigured ? "status-ok" : "status-bad"}`;
  } catch {
    $("apiStatus").textContent = "Serveur indisponible";
    $("apiStatus").className = "status-pill status-bad";
  }
}
async function loadMatches() {
  const date = dateInput.value;
  matchesNode.innerHTML = '<div class="empty-state">Chargement des rencontres…</div>';
  summaryNode.textContent = "Interrogation de la source de données…";
  $("refreshBtn").disabled = true;
  try {
    const response = await fetch(`/api/matches?date=${encodeURIComponent(date)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Impossible de charger les matchs.");
    allMatches = data.matches || [];
    renderMatches();
    summaryNode.textContent = `${data.count} rencontre(s) trouvée(s) · Source : ${data.provider}${data.cached ? " · cache" : ""}`;
  } catch (error) {
    allMatches = [];
    matchesNode.innerHTML = `<div class="empty-state">${safe(error.message)}<br><br>Configure la clé API-Football dans les variables d'environnement du serveur.</div>`;
    summaryNode.textContent = "Chargement impossible";
  } finally {
    $("refreshBtn").disabled = false;
  }
}
function renderMatches() {
  const term = $("searchInput").value.trim().toLowerCase();
  const filtered = allMatches.filter(m =>
    `${m.home} ${m.away} ${m.league} ${m.country}`.toLowerCase().includes(term)
  );
  if (!filtered.length) {
    matchesNode.innerHTML = '<div class="empty-state">Aucun match correspondant pour cette date et cette recherche.</div>';
    return;
  }
  matchesNode.innerHTML = filtered.map(m => `
    <article class="match-card">
      <div>
        <div class="league">${safe(m.country)} · ${safe(m.league)}</div>
        <div class="teams">${safe(m.home)} <span class="versus">VS</span> ${safe(m.away)}</div>
        <div class="match-meta">${safe(formatTime(m.date))} · ${safe(statusLabel(m))}${m.status === "FT" ? ` · Score ${safe(m.goalsHome)}-${safe(m.goalsAway)}` : ""}</div>
      </div>
      <button class="button button-primary" data-analyze="${Number(m.id)}">Analyser</button>
    </article>
  `).join("");
}
function probability(value) {
  if (!value) return "Non disponible";
  return String(value);
}
function renderAnalysis(data) {
  const p = data.prediction;
  const odds = data.odds || [];
  $("analysisTitle").textContent = `Analyse du match #${data.fixtureId}`;
  const predictionHtml = p ? `
    <div class="data-card">
      <h3>Prédiction du fournisseur</h3>
      <p><strong>Conseil :</strong> ${safe(p.advice || "Non fourni")}</p>
      <p><strong>Équipe favorite :</strong> ${safe(p.winner || "Non déterminée")}</p>
      <p><strong>Double chance :</strong> ${safe(p.winOrDraw || "Non disponible")}</p>
      <p><strong>Over / Under :</strong> ${safe(p.underOver || "Non disponible")}</p>
    </div>
    <div class="data-card">
      <h3>Pourcentages 1X2 fournis</h3>
      <p>Domicile : <strong>${safe(probability(p.percentages.home))}</strong></p>
      <p>Nul : <strong>${safe(probability(p.percentages.draw))}</strong></p>
      <p>Extérieur : <strong>${safe(probability(p.percentages.away))}</strong></p>
      <p class="muted small">Ces valeurs sont celles du fournisseur, pas une garantie.</p>
    </div>` : `<div class="data-card"><h3>Prédiction</h3><p>Aucune prédiction disponible pour ce match.</p></div>`;
  const marketHtml = odds.length ? odds.map(group => `
    <div class="market">
      <div class="market-title">${safe(group.market)} <span class="muted">· ${safe(group.bookmaker)}</span></div>
      <div class="market-values">${(group.values || []).map(v =>
        `<span class="odd-chip">${safe(v.label)} : <strong>${safe(v.odd)}</strong>${v.handicap ? ` (${safe(v.handicap)})` : ""}</span>`
      ).join("")}</div>
    </div>`).join("") : '<p>Aucune cote prématch retournée par la source pour cette rencontre.</p>';
  const warnings = (data.warnings || []).map(w => `<div class="warning">${safe(w)}</div>`).join("");
  $("analysisContent").innerHTML = `
    <div class="analysis-grid">${predictionHtml}</div>
    <div class="data-card" style="margin-top:12px"><h3>Marchés et cotes disponibles dans la source</h3>${marketHtml}</div>
    ${warnings}
    <div class="warning">Pas de sélection automatique : il faut vérifier les données, la cote actuelle, les absences et la valeur attendue avant toute conclusion.</div>`;
}
async function analyzeMatch(id, button) {
  button.disabled = true;
  button.textContent = "Analyse…";
  $("analysisContent").innerHTML = '<div class="empty-state">Récupération des données du match…</div>';
  $("analysisTitle").textContent = "Analyse en cours";
  $("analysisPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  try {
    const response = await fetch(`/api/analyze/${id}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Analyse indisponible.");
    renderAnalysis(data);
  } catch (error) {
    $("analysisContent").innerHTML = `<div class="empty-state">${safe(error.message)}</div>`;
  } finally {
    button.disabled = false;
    button.textContent = "Analyser";
  }
}
matchesNode.addEventListener("click", event => {
  const button = event.target.closest("[data-analyze]");
  if (button) analyzeMatch(button.dataset.analyze, button);
});
$("refreshBtn").addEventListener("click", loadMatches);
dateInput.addEventListener("change", loadMatches);
$("searchInput").addEventListener("input", renderMatches);
$("year").textContent = new Date().getFullYear();
dateInput.value = localDate();
checkHealth();
loadMatches();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
