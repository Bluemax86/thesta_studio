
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

// import {onRequest} from "firebase-functions/v2/https";
// import * as logger from "firebase-functions/logger";

// Initialize the Firebase Admin SDK.
// This will automatically use the Firebase project's service account
// when deployed to Firebase.
admin.initializeApp();

/**
 * Sets a custom user claim for 'role' whenever a user's profile document
 * in Firestore is created or updated.
 */
export const setUserRoleClaimOnProfileUpdate = functions.firestore
  .document("profiles/{userId}")
  .onWrite(async (change, context) => {
    const userId = context.params.userId;
    const newProfileData = change.after.exists ? change.after.data() : null;
    const oldProfileData = change.before.exists ? change.before.data() : null;

    // If the document is being created or updated
    if (newProfileData) {
      const newRole = newProfileData.role;
      const oldRole = oldProfileData ? oldProfileData.role : null;

      // If role hasn't changed, no need to update claims
      if (newRole === oldRole) {
        console.log(`User ${userId}: Role '${newRole}' unchanged. No claim update needed.`);
        return null;
      }

      try {
        const userRecord = await admin.auth().getUser(userId);
        const currentClaims = userRecord.customClaims || {};

        if (currentClaims.role === newRole) {
          console.log(`User ${userId}: Already has claim 'role: ${newRole}'. No update needed.`);
          return null;
        }

        console.log(`User ${userId}: Setting custom claim 'role: ${newRole}'. Old role: '${oldRole || 'none'}'.`);
        await admin.auth().setCustomUserClaims(userId, { ...currentClaims, role: newRole });
        console.log(`User ${userId}: Successfully set 'role: ${newRole}' claim.`);
        // Note: For the new claim to take effect immediately on the client,
        // the user might need to re-authenticate or their ID token refreshed.
        // You can prompt active users to sign out and sign back in,
        // or force a token refresh client-side using auth.currentUser.getIdToken(true).
      } catch (error) {
        console.error(`User ${userId}: Error setting custom claims for role '${newRole}':`, error);
      }
    } else if (oldProfileData) {
      // Profile was deleted. Consider if claims should be removed or handled.
      // For example, to remove all custom claims:
      // await admin.auth().setCustomUserClaims(userId, null);
      console.log(`User ${userId}: Profile deleted. Current claims:`, (await admin.auth().getUser(userId)).customClaims);
      // If you want to remove the 'role' claim specifically upon profile deletion:
      // try {
      //   const userRecord = await admin.auth().getUser(userId);
      //   const currentClaims = userRecord.customClaims || {};
      //   if (currentClaims.role) {
      //     delete currentClaims.role;
      //     await admin.auth().setCustomUserClaims(userId, currentClaims);
      //     console.log(`User ${userId}: 'role' claim removed due to profile deletion.`);
      //   }
      // } catch (error) {
      //   console.error(`User ${userId}: Error removing 'role' claim on profile deletion:`, error);
      // }
    }
    return null;
  });

// Example of another function (not used by current app logic but for illustration):
// export const helloWorld = functions.https.onRequest((request, response) => {
//   functions.logger.info("Hello logs!", {structuredData: true});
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
      
// You would need to deploy this function using the Firebase CLI:
// firebase deploy --only functions
