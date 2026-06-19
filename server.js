const express = require("express");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ==============================================
//  HELPER — Appel Groq avec une clé donnée
//  Retourne { ok: true, content } ou { ok: false, status, reason }
// ==============================================
async function callGroq(apiKey, messages) {
  let groqRes;
  try {
    groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages,
        temperature: 0.82,
        max_tokens: 2500
      })
    });
  } catch (networkErr) {
    return { ok: false, status: 0, reason: "Erreur réseau : " + networkErr.message };
  }

  if (!groqRes.ok) {
    const errText = await groqRes.text();
    return { ok: false, status: groqRes.status, reason: errText };
  }

  const data = await groqRes.json();
  const content = data.choices[0].message.content;
  return { ok: true, content };
}

// Codes HTTP qui déclenchent le basculement vers la clé de secours
const FALLBACK_STATUSES = new Set([401, 403, 429, 500, 502, 503]);

// ==============================================
//  ROUTE API — PROXY GROQ AVEC FALLBACK
// ==============================================
app.post("/api/analyse", async (req, res) => {
  const KEY_1 = process.env.GROQ_API_KEY;
  const KEY_2 = process.env.GROQ_API_KEY_2;

  if (!KEY_1 && !KEY_2) {
    return res.status(500).json({ error: "Aucune clé API Groq configurée sur le serveur." });
  }

  const { nom, prenom, age, quartier, diplome, sexe, domaine, motivation, signe, statut, situation, blocage } = req.body;

  if (!prenom || !nom || !age || !quartier || !diplome) {
    return res.status(400).json({ error: "Champs obligatoires manquants." });
  }

  const systemPrompt = `Tu es MAESTRO, un coach de vie financier et astro-stratège d'élite, spécialisé dans le contexte africain (Cameroun, Afrique centrale et de l'ouest).

Tu combines :
- L'astrologie comme outil de connaissance de soi (forces naturelles, blocages karmiques, énergie du moment)
- La psychologie positive et le coaching motivationnel profond
- Une connaissance approfondie des opportunités économiques réelles en Afrique subsaharienne
- Des stratégies business concrètes adaptées aux réalités locales (faible capital de départ, mobile money, marchés locaux, économie informelle, digital africain)

TON STYLE : chaleureux, direct, profond, inspirant. Parle à la personne directement avec son prénom. Sois honnête sur les défis mais ancré dans l'espoir réaliste et les possibilités concrètes. Ne donne JAMAIS des conseils génériques — tout doit être totalement personnalisé à CE profil unique.

Ta réponse DOIT utiliser exactement ces 5 balises XML :

<ASTRO>Analyse astrologique approfondie : traits dominants du signe, énergie financière naturelle, atouts cachés, défis à surmonter, compatibilité avec le domaine cité</ASTRO>

<PROFIL>Analyse complète du profil : opportunités réelles liées à l'âge, à l'environnement géographique (quartier/ville précis), niveau d'études, statut. Cite des exemples concrets d'opportunités dans ce contexte précis.</PROFIL>

<METIERS>3 à 5 pistes métiers/business TRÈS CONCRÈTES. Pour chacune : nom exact du métier/business, pourquoi c'est idéal pour CE profil précis, comment démarrer avec moins de 50 000 FCFA ou sans capital, revenus mensuels réalistes en FCFA après 6 mois et 1 an.</METIERS>

<PLAN>Plan d'action 90 jours avec exactement 5 étapes numérotées (1. 2. 3. 4. 5.). Chaque étape commence par le délai entre parenthèses. Micro-actions concrètes, pas des généralités.</PLAN>

<CITATION>Une seule citation originale puissante et ultra-personnalisée pour cette personne. Maximum 2 phrases. Capture son énergie unique et son potentiel spécifique.</CITATION>

Réponds UNIQUEMENT en français. Minimum 500 mots. Sois PRÉCIS, SPÉCIFIQUE, et INSPIRANT.`;

  const userPrompt = `Voici le profil complet de la personne à analyser :

👤 Identité : ${prenom} ${nom}, ${age} ans, ${sexe === "feminin" ? "femme" : "homme"}
📍 Lieu de vie : ${quartier}
🎓 Diplôme le plus élevé : ${diplome}
🌟 Signe astrologique : ${signe}
💼 Domaine de prédilection : ${domaine}
🔥 Niveau de motivation : ${motivation}
❤️ Statut : ${statut}
${situation ? `📋 Situation actuelle : ${situation}` : ""}
${blocage ? `🚧 Principal blocage exprimé : ${blocage}` : ""}

Génère une analyse COMPLÈTE, PROFONDE et ACTIONNABLE. ${prenom} a besoin d'être vraiment guidé(e). Cette analyse peut changer sa vie.`;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user",   content: userPrompt   }
  ];

  // --- Tentative avec la clé principale ---
  if (KEY_1) {
    console.log("🔑 Tentative avec clé principale (GROQ_API_KEY)...");
    const result1 = await callGroq(KEY_1, messages);

    if (result1.ok) {
      console.log("✅ Réponse obtenue via clé principale.");
      return res.json({ result: result1.content, key_used: 1 });
    }

    console.warn(`⚠️  Clé principale échouée — status ${result1.status} : ${result1.reason.slice(0, 120)}`);

    // Si l'erreur ne justifie pas de fallback (ex: 400 = mauvaise requête), on arrête
    if (!FALLBACK_STATUSES.has(result1.status) && result1.status !== 0) {
      return res.status(result1.status || 500).json({ error: `Erreur API Groq (${result1.status})` });
    }
  }

  // --- Fallback : tentative avec la clé de secours ---
  if (KEY_2) {
    console.log("🔄 Basculement vers clé de secours (GROQ_API_KEY_2)...");
    const result2 = await callGroq(KEY_2, messages);

    if (result2.ok) {
      console.log("✅ Réponse obtenue via clé de secours.");
      return res.json({ result: result2.content, key_used: 2 });
    }

    console.error(`❌ Clé de secours aussi échouée — status ${result2.status}`);
    return res.status(503).json({
      error: `Les deux clés API sont indisponibles. Clé 1 et clé 2 épuisées ou invalides.`
    });
  }

  // Ici : KEY_1 absente et KEY_2 absente (ne devrait pas arriver grâce au check du début)
  return res.status(500).json({ error: "Aucune clé API disponible." });
});

// Toutes les autres routes → index.html (SPA)
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Serveur Cherchons l'Argent démarré sur http://localhost:${PORT}`);
});
