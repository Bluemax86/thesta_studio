
// src/lib/firebase.ts
import { initializeApp, getApps, getApp, type FirebaseOptions } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage'; // Added for Firebase Storage
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

const firebaseConfigValues = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// More explicit logging for debugging
console.log("--- Firebase Config Values from process.env (src/lib/firebase.ts) ---");
console.log("Attempting to load Firebase config with values:");
console.log(`API Key: ${firebaseConfigValues.apiKey ? firebaseConfigValues.apiKey.substring(0, 10) + '...' : 'MISSING or empty'}`);
console.log(`Auth Domain: ${firebaseConfigValues.authDomain || 'MISSING or empty'}`);
console.log(`Project ID: ${firebaseConfigValues.projectId || 'MISSING or empty'}`);
if (process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID) {
  console.log(`Measurement ID: ${firebaseConfigValues.measurementId || 'MISSING or empty'}`);
} else {
  console.log("Measurement ID: Not provided in .env (this is optional)");
}
console.log("--- End Firebase Config Values ---");


const firebaseConfig: FirebaseOptions = firebaseConfigValues;

// Initialize Firebase
let app;
if (!getApps().length) {
  if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId) {
    console.error(
      'Firebase Initialization Error: CRITICAL - One or more essential environment variables (apiKey, authDomain, projectId) are effectively missing or undefined in the firebaseConfig object JUST BEFORE initializeApp. ' +
      'Please ensure your .env file is correctly set up with NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, ' +
      'and that the Next.js development server has been fully RESTARTED after any changes. ' +
      `Current values being passed: apiKey: '${firebaseConfig.apiKey}', authDomain: '${firebaseConfig.authDomain}', projectId: '${firebaseConfig.projectId}'`
    );
  }
  try {
    app = initializeApp(firebaseConfig);
    console.log("Firebase app initialization attempted. If no crash, it was successful on the surface.");
  } catch (error) {
    console.error("CRITICAL: Firebase initializeApp crashed:", error);
    console.error("Firebase config that caused crash:", {
        apiKey: firebaseConfig.apiKey ? 'Exists' : 'MISSING',
        authDomain: firebaseConfig.authDomain ? 'Exists' : 'MISSING',
        projectId: firebaseConfig.projectId ? 'Exists' : 'MISSING',
        storageBucket: firebaseConfig.storageBucket ? 'Exists' : 'MISSING',
        messagingSenderId: firebaseConfig.messagingSenderId ? 'Exists' : 'MISSING',
        appId: firebaseConfig.appId ? 'Exists' : 'MISSING',
        measurementId: firebaseConfig.measurementId ? 'Exists' : 'MISSING/Not Provided'
    });
  }
} else {
  app = getApp();
  console.log("Firebase app already initialized, getting existing app.");
}

const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app); // Initialize Firebase Storage

let analytics: Analytics | undefined;

if (typeof window !== 'undefined') {
  isSupported().then((supported) => {
    if (supported) {
      if (firebaseConfig.measurementId) {
        try {
          analytics = getAnalytics(app);
          console.log("Firebase Analytics initialized.");
        } catch (e) {
          console.error("Error initializing Firebase Analytics:", e);
        }
      }
    }
  }).catch(e => {
    console.error("Error checking Firebase Analytics support:", e);
  });
}

export { app, db, auth, storage, analytics }; // Export storage
