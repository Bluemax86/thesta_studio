
import { onDocumentWritten, onDocumentCreated } from "firebase-functions/v2/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import type { FirestoreEvent, Change, DocumentSnapshot } from "firebase-functions/v2/firestore";
import type { CallableRequest } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

// Export business functions
export { unclaimBusiness, deleteBusiness, deleteBusinessVideo, updateBusinessTypeInBusinesses } from "./business";

// Export Firestore `mail` collection sender (replaces Trigger Email Firebase Extension)
export { sendQueuedMail } from "./mail";


// Initialize the Firebase Admin SDK.
if (admin.apps.length === 0) {
  admin.initializeApp();
}

/**
 * Callable function to send a comment email to the superuser.
 */
export const sendCommentEmail = onCall({ cors: true }, async (request: CallableRequest) => {
    const { name, comment } = request.data;

    if (!name || !comment) {
      throw new HttpsError('invalid-argument', 'The function must be called with "name" and "comment".');
    }

    try {
      const superuserQuery = admin.firestore().collection('profiles').where('role', '==', 'superuser').limit(1);
      const superuserSnapshot = await superuserQuery.get();

      if (superuserSnapshot.empty) {
        throw new HttpsError('failed-precondition', 'No superuser recipient configured.');
      }
      const superuserProfile = superuserSnapshot.docs[0].data();
      const superuserEmail = superuserProfile.email;

      if (!superuserEmail) {
        throw new HttpsError('failed-precondition', 'Superuser does not have an email address.');
      }

      const mailRef = admin.firestore().collection('mail').doc();
      await mailRef.set({
        to: [superuserEmail],
        message: {
          subject: `New Comment from ${name}`,
          html: `<p>A new comment has been submitted on the website.</p><p><strong>From:</strong> ${name}</p><hr><p><strong>Comment:</strong></p><p style="white-space: pre-wrap;">${comment}</p>`,
        },
      });

      console.log(`Comment email created successfully. From: '${name}'. Sent to ${superuserEmail}.`);
      return { success: true, message: "Comment sent successfully." };

    } catch (error) {
      console.error("Error creating email for comment:", error);
      if (error instanceof HttpsError) {
        throw error;
      }
      throw new HttpsError('internal', 'An unexpected error occurred while sending the comment.');
    }
});


/**
 * Sends an email to a superuser when a new business claim request is created.
 * This function is triggered by the creation of a document in the `toBeClaimed` collection.
 */
export const notifySuperuserOnClaimRequest = onDocumentCreated("toBeClaimed/{claimId}", async (event) => {
  const claimData = event.data?.data();

  if (!claimData) {
    console.log("No data associated with the event. Exiting function.");
    return null;
  }

  const { businessName, userEmail } = claimData;

  try {
    // 1. Find a superuser to email
    const superuserQuery = admin.firestore().collection('profiles').where('role', '==', 'superuser').limit(1);
    const superuserSnapshot = await superuserQuery.get();

    if (superuserSnapshot.empty) {
      console.error("No superuser found to send notification email to. Aborting.");
      return null;
    }
    const superuserProfile = superuserSnapshot.docs[0].data();
    const superuserEmail = superuserProfile.email;

    if (!superuserEmail) {
        console.error(`Superuser ${superuserSnapshot.docs[0].id} does not have an email address. Aborting.`);
        return null;
    }

    // 2. Create the email document in the 'mail' collection
    const mailRef = admin.firestore().collection('mail').doc();
    await mailRef.set({
      to: [superuserEmail],
      message: {
        subject: `New Business Claim Request: ${businessName}`,
        html: `
          <p>A new business claim request has been submitted.</p>
          <ul>
            <li><strong>Business Name:</strong> ${businessName}</li>
            <li><strong>Requested by:</strong> ${userEmail}</li>
          </ul>
          <p>Please log in to the superuser dashboard to review and approve or reject this request.</p>
        `,
      },
    });

    console.log(`Email notification created successfully for claim on '${businessName}'. Sent to ${superuserEmail}.`);
    return { success: true };

  } catch (error) {
    console.error("Error creating email for claim request:", error);
    // We don't throw an HttpsError here as it's not a callable function, but logging the error is crucial.
    return { success: false, error: (error as Error).message };
  }
});


/**
 * Sets a custom user claim for 'role' whenever a user's profile document
 * in Firestore is created or updated using v2 syntax.
 */
export const setUserRoleClaimOnProfileUpdate = onDocumentWritten("profiles/{userId}", async (event: FirestoreEvent<Change<DocumentSnapshot> | undefined, { userId: string }>) => {
  const userId = event.params.userId;
  const newProfileSnapshot = event.data?.after;
  const oldProfileSnapshot = event.data?.before;

  const newProfileData = newProfileSnapshot?.data() as admin.firestore.DocumentData | undefined;
  const oldProfileData = oldProfileSnapshot?.data() as admin.firestore.DocumentData | undefined;

  // If the document is being created or updated
  if (newProfileSnapshot?.exists && newProfileData) {
    const newRole = newProfileData.role;
    const oldRole = oldProfileData ? oldProfileData.role : null;

    // If role hasn't changed, no need to update claims
    if (newRole === oldRole && oldProfileSnapshot?.exists) {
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

      console.log(`User ${userId}: Setting custom claim 'role: ${newRole}'. Old role: '${oldRole || "none"}'.`);
      await admin.auth().setCustomUserClaims(userId, { ...currentClaims, role: newRole });
      console.log(`User ${userId}: Successfully set 'role: ${newRole}' claim.`);
    } catch (error) {
      console.error(`User ${userId}: Error setting custom claims for role '${newRole}':`, error);
    }
  } else if (oldProfileSnapshot?.exists && !newProfileSnapshot?.exists) {
    // Profile was deleted. Consider if claims should be removed or handled.
    console.log(`User ${userId}: Profile deleted. Current claims:`, (await admin.auth().getUser(userId)).customClaims);
    const userRecord = await admin.auth().getUser(userId);
    const currentClaims = userRecord.customClaims || {};
    if (currentClaims.role) {
      delete currentClaims.role;
      try {
        await admin.auth().setCustomUserClaims(userId, currentClaims);
        console.log(`User ${userId}: 'role' claim removed due to profile deletion.`);
      } catch (error) {
        console.error(`User ${userId}: Error removing 'role' claim on profile deletion:`, error);
      }
    }
  }
  return null;
});

/**
 * Records a click event for a business in the `businessAnalytics` collection.
 */
export const recordBusinessClick = onCall({ cors: true }, async (request: CallableRequest) => {
  const { businessId, businessName, placeId, placeName, clickedFrom } = request.data;
  const userId = request.auth?.uid; // This will be undefined for unauthenticated users

  if (!businessId || !businessName || !placeId || !placeName || !clickedFrom) {
    throw new HttpsError('invalid-argument', 'Missing required data fields.');
  }

  // Allow clicks to be recorded even from unauthenticated users
  if (!userId) {
    console.log("Recording anonymous click.");
  }

  try {
    const analyticsRef = admin.firestore().collection('businessAnalytics');
    await analyticsRef.add({
      businessId,
      businessName,
      placeId,
      placeName,
      clickedFrom, // 'map', 'card', or 'list'
      userId: userId || null, // Store null if user is not logged in
      clickedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return { success: true, message: 'Click recorded successfully.' };
  } catch (error) {
    console.error('Error recording business click:', error);
    throw new HttpsError('internal', 'An error occurred while recording the click.');
  }
});
