const express = require("express");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ==============================================
//  ROUTE API — PROXY GROQ (clé cachée serveur)
// ==============================================
app.post("/api/analyse", async (req, res) => {
    const GROQ_API_KEY = process.env.GROQ_API_KEY;

    if (!GROQ_API_KEY) {
        return res.status(500).json({ error: "Clé API Groq non configurée sur le serveur." });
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

    try {
        const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "openai/gpt-oss-120b",
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt }
                ],
                temperature: 0.82,
                max_tokens: 2500
            })
        });

        if (!groqRes.ok) {
            const errText = await groqRes.text();
            console.error("Groq API error:", groqRes.status, errText);
            return res.status(groqRes.status).json({ error: `Erreur API Groq (${groqRes.status})` });
        }

        const data = await groqRes.json();
        const content = data.choices[0].message.content;
        return res.json({ result: content });

    } catch (err) {
        console.error("Erreur serveur:", err);
        return res.status(500).json({ error: "Erreur interne du serveur." });
    }
});

// Toutes les autres routes → index.html (SPA)
app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`✅ Serveur Cherchons l'Argent démarré sur http://localhost:${PORT}`);
});