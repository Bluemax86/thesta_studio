/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

// For TypeScript
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

import {onRequest} from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";

// functions/src/index.ts
// Make sure you have firebase-admin and firebase-functions installed in your functions/package.json
// import * as functions from "firebase-functions"; // Already in your file
// import * as admin from "firebase-admin"; // Already in your file
// admin.initializeApp(); // Already in your file, ensure it's called once

export const setUserRoleClaimOnProfileUpdate = functions.firestore
  .document("profiles/{userId}")
  .onWrite(async (change, context) => {
    const userId = context.params.userId;
    const newProfileData = change.after.exists ? change.after.data() : null;
    const oldProfileData = change.before.exists ? change.before.data() : null;

    // If the document is created or the role has changed
    if (!newProfileData) {
      // Profile deleted, perhaps remove claims or handle as needed
      console.log(`Profile for ${userId} deleted. Consider claim cleanup if necessary.`);
      // To remove all custom claims:
      // await admin.auth().setCustomUserClaims(userId, null);
      return null;
    }

    const newRole = newProfileData.role;
    const oldRole = oldProfileData ? oldProfileData.role : null;

    if (newRole === oldRole) {
      console.log(`Role for ${userId} has not changed. No action needed.`);
      return null;
    }

    try {
      const currentClaims = (await admin.auth().getUser(userId)).customClaims;
      if (currentClaims && currentClaims.role === newRole) {
        console.log(`User ${userId} already has claim 'role: ${newRole}'. No update needed.`);
        return null;
      }

      console.log(`Setting custom claim 'role: ${newRole}' for user ${userId}`);
      await admin.auth().setCustomUserClaims(userId, { ...currentClaims, role: newRole });
      console.log(`Successfully set 'role: ${newRole}' claim for user ${userId}.`);
      // Optional: You might want to trigger a client-side token refresh if the user is active.
    } catch (error) {
      console.error(`Error setting custom claims for user ${userId}:`, error);
    }
    return null;
  });
//
// You would need to deploy this function using the Firebase CLI:
// firebase deploy --only functions
