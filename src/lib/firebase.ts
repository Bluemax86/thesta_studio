
// src/lib/firebase.ts
import { initializeApp, getApps, getApp, type FirebaseOptions, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getAuth, type Auth } from 'firebase/auth';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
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

console.log("--- Firebase Config Values from process.env (src/lib/firebase.ts) ---");
console.log(`Attempting to load Firebase config with values:`);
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

let app: FirebaseApp;
let db: Firestore | undefined;
let auth: Auth | undefined;
let storage: FirebaseStorage | undefined;
let analytics: Analytics | undefined;

try {
  if (!getApps().length) {
    if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId) {
      console.error(
        'Firebase Initialization Error: CRITICAL - One or more essential environment variables (apiKey, authDomain, projectId) are effectively missing or undefined in the firebaseConfig object JUST BEFORE initializeApp. ' +
        'Please ensure your .env file is correctly set up with NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, ' +
        'and that the Next.js development server has been fully RESTARTED after any changes. ' +
        `Current values being passed: apiKey: '${firebaseConfig.apiKey}', authDomain: '${firebaseConfig.authDomain}', projectId: '${firebaseConfig.projectId}'`
      );
    }
    app = initializeApp(firebaseConfig);
    console.log("[FirebaseLib] Firebase app initialization attempted successfully.");
  } else {
    app = getApp();
    console.log("[FirebaseLib] Firebase app already initialized, getting existing app.");
  }
} catch (error) {
    console.error("[FirebaseLib] CRITICAL: Firebase initializeApp crashed:", error);
    console.error("[FirebaseLib] Firebase config that might have caused crash:", {
        apiKey: firebaseConfig.apiKey ? 'Exists' : 'MISSING',
        authDomain: firebaseConfig.authDomain ? 'Exists' : 'MISSING',
        projectId: firebaseConfig.projectId ? 'Exists' : 'MISSING',
        storageBucket: firebaseConfig.storageBucket ? 'Exists' : 'MISSING',
        messagingSenderId: firebaseConfig.messagingSenderId ? 'Exists' : 'MISSING',
        appId: firebaseConfig.appId ? 'Exists' : 'MISSING',
        measurementId: firebaseConfig.measurementId ? 'Exists' : 'MISSING/Not Provided'
    });
    // Ensure app is defined even if initialization fails, to prevent downstream errors from 'app' not being defined
    // Though if initialization fails, other services will also likely fail to initialize.
    if (!app!) { // Using non-null assertion as a fallback if app isn't assigned
        app = {} as FirebaseApp; // Fallback to an empty object typed as FirebaseApp
        console.warn("[FirebaseLib] Firebase app was not initialized due to error, using a fallback empty app object.");
    }
}


console.log("[FirebaseLib] Attempting to initialize Firestore...");
try {
  db = getFirestore(app);
  console.log("[FirebaseLib] Firestore initialized.");
} catch (e) {
  console.error("[FirebaseLib] Error initializing Firestore:", e);
}

console.log("[FirebaseLib] Attempting to initialize Auth...");
try {
  auth = getAuth(app);
  console.log("[FirebaseLib] Auth initialized.");
} catch (e) {
  console.error("[FirebaseLib] Error initializing Auth:", e);
}

console.log("[FirebaseLib] Attempting to initialize Storage...");
try {
  storage = getStorage(app);
  console.log("[FirebaseLib] Storage initialized.");
} catch (e) {
  console.error("[FirebaseLib] Error initializing Storage:", e);
}

if (typeof window !== 'undefined') {
  console.log("[FirebaseLib] Checking Analytics support...");
  isSupported().then((supported) => {
    if (supported) {
      console.log("[FirebaseLib] Analytics supported by browser.");
      if (firebaseConfig.measurementId) {
        console.log("[FirebaseLib] Measurement ID found, attempting to initialize Analytics...");
        try {
          analytics = getAnalytics(app);
          console.log("[FirebaseLib] Firebase Analytics initialized.");
        } catch (e) {
          console.error("[FirebaseLib] Error initializing Firebase Analytics:", e);
        }
      } else {
        console.log("[FirebaseLib] Analytics supported, but no measurementId provided in config.");
      }
    } else {
      console.log("[FirebaseLib] Firebase Analytics not supported by this browser environment.");
    }
  }).catch(e => {
    console.error("[FirebaseLib] Error checking Firebase Analytics support:", e);
  });
} else {
  console.log("[FirebaseLib] Not in browser environment, skipping Analytics initialization.");
}

// Ensure db, auth, storage are exported even if initialization failed,
// so imports don't break, but they might be undefined.
export { app, db, auth, storage, analytics };
