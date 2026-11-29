import mongoose from "mongoose";
import { createApp } from "./app.js";
import { User } from "./models/User.js";

// Le port et l'URI viennent de l'environnement du backend, jamais d'Angular.
const port = process.env.PORT || 3000;
const uri = process.env.MONGODB_URI;

if (!uri) {
  const error = new Error("MONGODB_URI manque dans backend/.env");
  console.error("[startup] Configuration MongoDB absente", error);
  throw error;
}

try {
  // `await` suspend le démarrage jusqu'à la connexion effective à MongoDB.
  // Le `then` rend le succès visible dans les logs.
  await mongoose.connect(uri).then(() => {
    console.log("[startup] Connecté à MongoDB Atlas");
    console.log(
      "[startup] La base guitar-practice-cloud est prête à recevoir des données",
    );
    console.log(`[startup] Vérification : http://localhost:${port}/api/health`);
  });
} catch (error) {
  // Ne pas démarrer une API qui ne peut pas accéder à sa base de données.
  console.error("[startup] Échec de connexion à MongoDB", error);
  throw error;
}

try {
  const demoAccounts = [
    { name: "Demo", email: "demo@example.com", password: "Demo1234!" },
    { name: "Alice", email: "alice@example.com", password: "Alice1234!" },
  ];

  for (const account of demoAccounts) {
    const exists = await User.exists({ email: account.email });
    if (!exists) {
      const created = await User.create(account);
      console.log(`[startup] Compte de démonstration créé (${account.email}) : ${created.id}`);
    } else {
      console.log(`[startup] Compte de démonstration déjà présent : ${account.email}`);
    }
  }
} catch (error) {
  console.error("[startup] Impossible de préparer le compte de démonstration", error);
  throw error;
}

const server = createApp().listen(port, () => {
  console.log(`PRO Beat, Tempo & Practice API: http://localhost:${port}/api/health`);
});

// Le callback `error` couvre notamment un port déjà utilisé.
server.on("error", (error) => {
  console.error(`[startup] Impossible d'écouter sur le port ${port}`, error);
});
