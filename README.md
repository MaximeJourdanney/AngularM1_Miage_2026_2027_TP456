# PRO Beat, Tempo & Practice

**Studio Cloud Audio & Réseau Social pour Musiciens** — Mini-projet Web M1 MIAGE (Angular 22 + Express 5 + MongoDB Atlas).

PRO Beat, Tempo & Practice transforme le prototype initial de gestion de fichiers audio en une véritable application studio sombre permettant d'importer des backing tracks, de travailler ses morceaux grâce à un lecteur global persistant, et de partager ses créations en public ou en privé avec son réseau d'amis.

---

## 🎬 Vidéo de démonstration

> **[▶️ Regarder la vidéo de démonstration du projet](LIEN_VERS_LA_VIDEO_ICI)**  
> *(Remplacer `LIEN_VERS_LA_VIDEO_ICI` par le lien YouTube / Loom / Drive / PeerTube avant le dépôt final.)*

---

## ✨ Points les plus originaux

- **Ergonomie « Studio DAW » en thème sombre** : barre latérale fixe, barre de recherche globale persistante dans le header, cartes aérées avec pochettes générées automatiquement à partir du titre et boutons d'action alignés.
- **Lecteur audio global persistant (Bottom Dock)** : la lecture continue sans coupure lors de la navigation entre *Ma Bibliothèque*, *Découvrir*, *Amis & Activité* et *Mon Profil*, avec :
  - **Mode Boucle** pour répéter un passage en continu,
  - **Contrôle du tempo (`0.75x`, `1.0x`, `1.25x`)** pour ralentir ou accélérer un morceau à l'entraînement,
  - **Favoris isolés par utilisateur** (`localStorage` cloisonné par `userId`) et **téléchargement sécurisé** via flux Blob authentifié.
- **Upload Drag & Drop & édition fluide** : glisser-déposer avec barre de progression en temps réel (`%`), choix immédiat de la visibilité (*Privé* / *Public*), filtres rapides (*Tous*, *Privés*, *Publics*, *Favoris*) et **renommage en ligne** des morceaux.
- **Partage privé ciblé & révocation instantanée** : partage en 1 clic depuis la liste d'amis (ou par email), affichage des destinataires avec nom/email (jamais d'IDs bruts exposés) et révocation immédiate de l'accès.
- **Réseau social & profils personnalisés** : envoi/acceptation/refus d'invitations, fil d'activité récente des amis, **photo de profil** (ajout et suppression) visible directement chez les amis, et **suppression complète du compte** avec nettoyage des fichiers et partages associés.
- **Rétro-compatibilité & isolation TP1–TP3** : toutes les routes et comportements initiaux restent intacts ; les nouvelles données sociales et d'activité sont isolées dans des collections MongoDB dédiées (`tp4_friendships`, `tp4_activities`).

---

## 🛠️ Stack technique

| Couche | Technologies |
| --- | --- |
| **Frontend** | Angular 22 (standalone components, Signals, Reactive Forms), TypeScript, Vitest + happy-dom |
| **Backend** | Node.js (ESM), Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `node --test` |
| **Base de données** | MongoDB Atlas + stockage local sécurisé des pistes audio et avatars |

---

## 📁 Structure du dépôt

```text
├── backend/
│   ├── src/
│   │   ├── app.js              # API Express (auth, users/avatars, tracks TP1-TP3 + montage TP4)
│   │   ├── server.js           # Connexion MongoDB Atlas & démarrage serveur
│   │   ├── models/             # User, Track (visibility + sharedWith), Friendship, Activity
│   │   └── routes/tp4.js       # Routes TP4 (public, search, share, amis, activité, DELETE /users/me)
│   └── test/                   # Tests unitaires backend (api.test.js, tp4.step1.test.js, tp4.step2.test.js)
├── frontend-starter/
│   └── src/app/
│       ├── components/         # App Shell + Dock, TracksPage, ExplorePage, FriendsPage, ProfilePage, Auth
│       └── shared/             # Services (Auth, Track, Friends, AudioPlayer), Guards, Intercepteurs & Tests
├── REPORT.md                   # Rapport technique détaillé (architecture, choix, résultats des tests)
└── README.md                   # Présentation du projet
```

---

## 🚀 Lancer le projet en local

### 1. Backend
```bash
cd backend
cp .env.example .env   # Configurer MONGODB_URI, JWT_SECRET et PORT=3000
npm install
npm start
```
L'API démarre sur `http://localhost:3000` (vérification : `GET /api/health`).

### 2. Frontend Angular
```bash
cd frontend-starter
npm install
npm start
```
L'application est accessible sur `http://localhost:4200` (proxy configuré vers `http://localhost:3000/api`).

---

## 🧪 Tests unitaires & Build

- **Backend** (`cd backend; npm test`) : **15 / 15 tests réussis** (schémas, isolation des collections, routes TP1–TP3 & TP4, gestion des amis, activité et suppression de compte).
- **Frontend** (`cd frontend-starter; npm test`) : **15 / 15 tests réussis** sur 5 suites Vitest (`auth.service`, `auth.interceptor`, `track.service`, `friends.service`, `audio-player.service`).
- **Build production** (`cd frontend-starter; npm run build`) : compilation complète sans erreur dans `dist/gpc`.

Pour plus de détails sur le découpage technique et la démarche d'isolation, consulter [REPORT.md](./REPORT.md).
