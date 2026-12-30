# Jarvis

Application IA Jarvis : interface de chat sombre avec sphère de particules, agent Mistral, connecteur GitHub et validations humaines pour les actions.

## Développement

```bash
cd jarvis
export PATH="$HOME/.mistral/bin:$HOME/.bun/bin:$PATH"
bun run install-all
mistral dev --no-open
```

La page locale est servie par la gateway Mistral Apps.

## Vérifications

```bash
cd jarvis
bun run check
bash tools/uv.sh run --all-packages pytest apps/api/tests/test_chat.py apps/agent/tests
```

## Déploiement

Après avoir poussé le code sur GitHub et configuré les secrets dans Mistral Studio :

```bash
cd jarvis
mistral deploy --name jarvis --yes
```

## Version mobile gratuite avec GitHub Pages

La page `index.html` à la racine est une version autonome de Jarvis pour téléphone. Elle utilise la reconnaissance vocale et la synthèse vocale du navigateur. Elle peut donner la météo avec Open-Meteo, ouvrir des itinéraires avec Google Maps et répondre à des questions avec Groq en utilisant le modèle `openai/gpt-oss-20b`. **La clé Groq est obligatoire : sans elle, Jarvis est bloqué.** Ouvre le sommaire **☰**, puis **Clé API Groq (obligatoire)**, colle ta clé et clique sur **Activer**. La clé est enregistrée dans le stockage local de ce navigateur, n’est pas affichée et n’est pas commitée. Efface les données du site pour la supprimer. Cette option est moins sûre qu’un secret serveur. Le sommaire est un tiroir latéral à gauche avec un thème bleu, ouvert avec le bouton **☰** et refermé avec **×** ou en touchant l’arrière-plan. Il propose plusieurs boutons : **Météo**, **Informations d’aujourd’hui** et **Carte interactive**. L’en-tête affiche **« version 37 »**, incrémentée à chaque mise à jour, et le noyau central 3D est une sphère filaire animée avec anneaux orbitaux, particules et cœur lumineux. Chaque option du sommaire ouvre une sous-page dans Jarvis avec une interface type application mobile : barre du haut, bouton retour et contenu en cartes. La carte interactive s’affiche dans cette sous-page via OpenStreetMap. Les actualités s’affichent comme un article de presse avec les titres en direct via Google Actualités. Le bouton rouge **shutdown**, placé statiquement au-dessus du noyau, simule une pause des systèmes pendant 10 secondes. L’application Mistral existante reste dans `jarvis/`.

La version 26 ajoute **Caméra 3D** dans le sommaire : activation de la caméra avec permission, vidéo en direct et objets 3D en overlay. La vidéo reste sur l’appareil, sans enregistrement ni envoi.

La version 27 permet de déplacer l’objet 3D de la caméra avec un doigt et de le zoomer ou le tourner avec deux doigts, avec un bouton **Recentrer**.

La version 28 retire **Flashcards**, **Date** et **Notes hors ligne** du sommaire et des commandes vocales personnalisées.

La version 29 ajoute **Messages** dans le sommaire : messages enregistrés localement dans Jarvis et boutons pour préparer un message dans **SMS**, **WhatsApp** ou **e-mail**. Jarvis n’envoie rien automatiquement ; l’appareil ou l’application externe demande la confirmation.

La version 30 optimise la vitesse de Jarvis : animations 3D et caméra allégées, moins de calculs graphiques et rendu principal suspendu lorsqu’une sous-page ou l’arrière-plan est actif.

La version 31 améliore la fiabilité et l’accessibilité : requêtes réseau avec délai maximal, menu fermable avec Échap et retour du focus, images asynchrones, cache statique hors ligne via `sw.js` et contrôle automatique de l’application mobile dans la CI. Le service worker ne met pas en cache les API ni la clé Groq.

La version 32 ajoute **Casque 3D** dans le sommaire : approximation interactive inspirée de la vidéo, rotation au doigt, zoom, finitions, rendus solide/filaire/X-ray et bouton **Démontrer**. Il ne s’agit pas du modèle exact du casque et aucune connexion réelle n’est simulée.

La version 33 rapproche l’expérience de la vidéo : écran **Casque 3D** avec panneau **Coque / Millésime / Visuels** et bouton **Démonstre-le**, thème **Holographique** pour les nouveaux profils, et **Briefing du jour** avec actualités, météo accessible et raccourcis réels. Les actions ouvrent les services ; aucune connexion ou automatisation n’est simulée. La reproduction reste une approximation, pas le modèle ou le code source original.

La version 34 applique un style **néon bleu holographique** au sommaire et à Jarvis : panneaux anguleux, lueurs cyan, grille technologue et libellés sans guillemets. Les fonctionnalités restent inchangées.

La version 35 refond le menu avec **recherche et groupes**, ajoute **Mémoire** (informations locales utilisées dans les réponses Groq), supprime **Casque 3D** et permet d’importer une **photo ou une image dans Caméra 3D**. Les imports restent sur l’appareil et ne sont ni enregistrés ni envoyés.

La version 36 rend l’import visible avec un bouton **Importer une image** dans **Caméra 3D**, qui ouvre directement la galerie ou les fichiers du téléphone.

La version 37 place ce bouton **en haut de Caméra 3D** et force le rechargement du JavaScript pour éviter que les téléphones conservent l’ancienne version en cache.

La version 24 rend le menu plus futuriste avec une grille néon, des boutons lumineux et un effet verre.

La version 23 donne à Jarvis un style plus futuriste avec une grille néon, des panneaux façon verre et des titres high-tech.

Le digicode de verrouillage a été retiré. La clé API Groq reste obligatoire et se règle dans **☰ → Clé API Groq (obligatoire)**.

La version 19 ajoute dans le sommaire **☰** les flashcards, les thèmes du noyau 3D, les notes hors ligne, les commandes vocales personnalisées, les actualités par catégorie, les mini-jeux, le compte à rebours, la recherche d’images Openverse et le résumé de texte avec Groq.

Pour ajouter Jarvis à l’écran d’accueil du téléphone, utilise le menu du navigateur et choisis **« Ajouter à l’écran d’accueil »** sur Android, ou **Partager → « Sur l’écran d’accueil »** sur iPhone. Le fichier `manifest.webmanifest`, le service worker `sw.js` et les icônes `icon-192.png` et `icon-512.png` définissent le raccourci et le cache statique hors ligne. L’icône ouvre Jarvis dans la page ; le micro reste à autoriser dans Jarvis.

Pour la publier gratuitement :

1. Fusionne la pull request dans `main`.
2. Ouvre **Settings → Pages** du dépôt GitHub.
3. Choisis **Deploy from a branch**, puis **main / (root)** et **Save**.
4. Ouvre l’adresse affichée par GitHub, généralement `https://pielenzo10-ship-it.github.io/Jarvis/`.

La dictée vocale dépend du navigateur. Chrome sur Android est le choix le plus fiable ; sur iPhone, utilise le champ de texte si le micro n’est pas disponible.
