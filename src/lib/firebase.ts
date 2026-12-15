// src/lib/firebase.ts
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getAuth, type Auth } from 'firebase/auth';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

// IMPORTANT: To point this app to a different Firebase project,
// you MUST update the environment variables in your .env file (or your hosting environment).
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};


let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;
let analytics: Analytics | undefined;


if (!getApps().length) {
  if (!firebaseConfig.apiKey) {
    console.error("Firebase configuration is missing or incomplete. Firebase services will be disabled. Please check your environment variables.");
  }
  console.log("[FirebaseLib] Initializing new Firebase app.");
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
  console.log("[FirebaseLib] Re-using existing Firebase app.");
}

auth = getAuth(app);
db = getFirestore(app);
storage = getStorage(app);

if (typeof window !== 'undefined') {
    isSupported().then(supported => {
        if (supported && firebaseConfig.measurementId) {
            analytics = getAnalytics(app);
            console.log("[FirebaseLib] Analytics initialized.");
        } else {
            console.log("[FirebaseLib] Analytics not supported or no measurementId.");
        }
    });
}

export { app, db, auth, storage, analytics };
