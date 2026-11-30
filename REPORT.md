# Rapport de mini-projet TP4 — PRO Beat, Tempo & Practice

## 1. Objectif & cadrage

Ce mini-projet étend le prototype initial (TP1–TP3 : authentification JWT, profil, upload/streaming/suppression de backing tracks audio) vers une application web studio sombre complète (**PRO Beat, Tempo & Practice**) dédiée au partage audio et aux musiciens :
- Fichiers **publics** recherchables par tous et section **« Fichiers publics récemment ajoutés »**.
- Fichiers **privés** partageables avec des utilisateurs/amis, avec **révocation** de partage.
- **Barre de recherche** globale (*search files*) accessible depuis la barre supérieure et la page Découvrir.
- **Gestion des amis** (inviter, accepter, supprimer/annuler) et **fil d'activité récente** des amis.
- **Fonctionnalités studio additionnelles** : lecteur audio global persistant en bas d'écran, boucle (`Loop`), réglage de vitesse (`0.75x`, `1.0x`, `1.25x`), favoris locaux isolés par utilisateur, téléchargement sécurisé, zone d'upload Drag & Drop, filtres rapides, renommage en ligne des pistes, partage 1-clic avec affichage nom/email des destinataires, gestion de photo de profil (upload/suppression) visible par les amis, et suppression complète de compte.

---

## 2. Préservation et isolation par rapport aux TP1–TP3

Afin de garantir que les fonctionnalités et données des TP1–TP3 restent intactes pour l'évaluation :
1. **Configuration `.env` et routes TP1–TP3 préservées** : toutes les routes existantes (`/api/health`, `/api/auth/register`, `/api/auth/login`, `/api/users/me`, `GET/POST /api/tracks`, `GET /api/tracks/:id/audio`, `DELETE /api/tracks/:id`) gardent exactement leurs contrats et statuts HTTP.
2. **Extension rétro-compatible du modèle `Track`** (`backend/src/models/Track.js`) :
   - Ajout de `visibility` (`"private"` | `"public"`, valeur par défaut `"private"`).
   - Ajout de `sharedWith` (tableau d'`ObjectId`, valeur par défaut `[]`).
   - Les pistes existantes (TP1–TP3) restent privées par défaut et inaccessibles aux autres utilisateurs.
3. **Collections MongoDB isolées** :
   - `tp4_friendships` (`backend/src/models/Friendship.js`) pour les relations d'amitié et invitations.
   - `tp4_activities` (`backend/src/models/Activity.js`) pour le fil d'activité récente.
4. **Routeur dédié** (`backend/src/routes/tp4.js`) monté avant `/api/tracks/:id/*` dans `backend/src/app.js`.

---

## 3. Choix techniques & architecture

### Backend (Node.js / Express 5 / Mongoose 9)
- **Visibilité & partage** (`backend/src/routes/tp4.js`) :
  - `GET /api/tracks/public` : liste paginée des pistes publiques triées par `createdAt: -1`.
  - `GET /api/tracks/shared` : liste paginée des pistes privées partagées avec l'utilisateur connecté.
  - `GET /api/tracks/search?q=...` : recherche insensible à la casse (avec échappement regex `escapeRegex`) sur `title` et `originalName`, limitée aux pistes accessibles (propriétaire, publiques, ou partagées avec soi).
  - `PATCH /api/tracks/:id/visibility` : bascule `public` / `private` réservée au propriétaire.
  - `PATCH /api/tracks/:id/title` : renommage du titre d'une piste par son propriétaire.
  - `POST /api/tracks/:id/share` : partage d'une piste par `email` ou `userId` (avec blocage de l'auto-partage) et exposition de `sharedUsers` (`id`, `name`, `email`).
  - `DELETE /api/tracks/:id/share/:userId` : révocation d'un partage.
  - `GET /api/tracks/:id/audio` (`backend/src/app.js`) : autorise le téléchargement/streaming pour le propriétaire, les pistes publiques ou les destinataires du partage.
- **Profil, avatars & suppression de compte** (`backend/src/app.js` & `backend/src/routes/tp4.js`) :
  - `POST /api/users/me/avatar`, `GET /api/users/:id/avatar` & `DELETE /api/users/me/avatar` : gestion de la photo de profil (PNG/JPG/WebP max 2 Mo) stockée dans `data/avatars`.
  - `DELETE /api/users/me` : suppression du compte connecté avec nettoyage complet des pistes, partages, amitiés, activités et fichiers sur disque.
- **Amis & activité** (`backend/src/routes/tp4.js`) :
  - `GET /api/friends` : regroupe `friends` (acceptés), `incoming` (reçues) et `outgoing` (envoyées).
  - `POST /api/friends/request` : envoie une invitation par email/userId, bloque doublons et auto-invitation, et auto-accepte si une demande inverse existe déjà.
  - `POST /api/friends/:id/accept` & `DELETE /api/friends/:id` : acceptation, refus/annulation ou suppression d'ami.
  - `GET /api/friends/activity` : activité récente paginée des amis acceptés.

### Frontend (Angular 22 standalone + Signals — Interface PRO Beat, Tempo & Practice)
- **Architecture Shell** (`app.ts` / `app.html` / `app.css` / `styles.css`) :
  - Barre latérale fixe (navigation + carte utilisateur), barre supérieure avec recherche globale (`?q=...`), et **dock lecteur audio persistant** en bas d'écran (`AudioPlayerService`) avec égaliseur animé, boucle, vitesse (`0.75x`/`1x`/`1.25x`), favoris et téléchargement.
- **Modèles & Services** :
  - `AuthService` (`auth.service.ts`) : `login`, `register`, `profile`, `update`, `uploadAvatar`, `deleteAvatar`, `deleteAccount`, `logout`.
  - `TrackService` (`track.service.ts`) : `list`, `listPublic`, `listShared`, `search`, `uploadWithProgress`, `setVisibility`, `rename`, `share`, `revokeShare`, `audio`, `delete`.
  - `FriendsService` (`friends.service.ts`) : `list`, `request`, `accept`, `remove`, `activity`.
  - `AudioPlayerService` (`audio-player.service.ts`) : lecture globale persistante, boucle, tempo, téléchargement Blob et favoris `localStorage` cloisonnés par `userId`.
- **Pages refondues** :
  - `TracksPageComponent` (`/tracks`) : upload Drag & Drop avec progression %, filtres rapides (`Tous`, `Privés`, `Publics`, `Favoris`), grille aérée à 2 colonnes avec pochettes générées, renommage en ligne, bascule de visibilité, partage 1-clic avec un ami (menu déroulant + email), affichage nom/email des destinataires et révocation.
  - `ExplorePageComponent` (`/explore`) : recherche globale connectée à `?q=`, section *Fichiers publics récemment ajoutés* et *Partagés avec moi*.
  - `FriendsPageComponent` (`/friends`) : invitations par email, gestion des demandes reçues/envoyées, liste d'amis avec avatars et timeline d'activité récente.
  - `ProfilePageComponent` (`/profile`) : édition du nom, téléversement et suppression de photo de profil, et suppression du compte.

---

## 4. Résultats des tests & build

Toutes les vérifications ont été exécutées après la dernière modification :

| Suite / Commande | Périmètre | Résultat |
| --- | --- | --- |
| `cd backend; npm test` | `api.test.js` (TP1–TP3), `tp4.step1.test.js`, `tp4.step2.test.js` | **15 / 15 tests réussis** (0 échec) |
| `cd frontend-starter; npm test` | `auth.service.spec.ts`, `auth.interceptor.spec.ts`, `track.service.spec.ts`, `friends.service.spec.ts`, `audio-player.service.spec.ts` | **15 / 15 tests réussis** (5 fichiers, 0 échec) |
| `cd frontend-starter; npm run build` | Compilation production Angular (`ng build`) | **Build réussi** (`dist/gpc`) |
