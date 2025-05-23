
/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

// For TypeScript
import * as admin from 'firebase-admin';

// import {onRequest} from "firebase-functions/v2/https";
// import * as logger from "firebase-functions/logger";

// Initialize the Firebase Admin SDK.
// This will automatically use the Firebase project's service account
// when deployed to Firebase.
admin.initializeApp();

// Start writing functions
// https://firebase.google.com/docs/functions/typescript

// Example:
// export const helloWorld = onRequest((request, response) => {
//   logger.info("Hello logs!", {structuredData: true});
//   response.send("Hello from Firebase!");
// });

// Note: Setting custom user claims (like assigning an 'admin' role)
// should be done within a specific function, typically triggered by an event
// (e.g., a new user signing up and being marked as admin in Firestore)
// or as a callable function invoked by an authorized user.
// The line "admin.auth().setCustomUserClaims(userId, { role: 'admin' });"
// was removed from here because 'userId' was undefined and claims should not
// be set globally.
//
// If you need to set custom claims, we can create a dedicated function for it.
// For example, a callable function or a Firestore trigger.
