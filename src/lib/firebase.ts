
// src/lib/firebase.ts
import { initializeApp, getApps, getApp, type FirebaseOptions } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Check if essential config values are present
if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId) {
  console.error(
    'Firebase Initialization Error: Essential environment variables (e.g., NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID) are missing or undefined. ' +
    'Please ensure your .env file is correctly set up with all necessary Firebase project credentials, and that the Next.js development server has been fully restarted after any changes to the .env file. ' +
    'Current apiKey state: ' + (firebaseConfig.apiKey ? 'Loaded' : 'Missing') +
    ', authDomain state: ' + (firebaseConfig.authDomain ? 'Loaded' : 'Missing') +
    ', projectId state: ' + (firebaseConfig.projectId ? 'Loaded' : 'Missing')
  );
  // This log helps diagnose if .env variables aren't being picked up.
  // The app might still attempt to initialize Firebase, which will likely lead to further Firebase-specific errors.
}


// Initialize Firebase
let app;
if (!getApps().length) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

const db = getFirestore(app);
const auth = getAuth(app); // This is where auth/configuration-not-found can occur if config is bad
let analytics: Analytics | undefined;

if (typeof window !== 'undefined') {
  isSupported().then((supported) => {
    if (supported && firebaseConfig.measurementId) {
      analytics = getAnalytics(app);
    } else if (supported && !firebaseConfig.measurementId) {
      // This is not an error, just a warning as measurementId is optional
      console.warn("Firebase Analytics: measurementId is missing in firebaseConfig. Firebase Analytics will not be initialized.");
    }
  });
}

export { app, db, auth, analytics };
