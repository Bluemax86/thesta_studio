"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordBusinessClick = exports.setUserRoleClaimOnProfileUpdate = exports.notifySuperuserOnClaimRequest = exports.sendCommentEmail = exports.sendQueuedMail = exports.updateBusinessTypeInBusinesses = exports.deleteBusinessVideo = exports.deleteBusiness = exports.unclaimBusiness = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin = __importStar(require("firebase-admin"));
// Export business functions
var business_1 = require("./business");
Object.defineProperty(exports, "unclaimBusiness", { enumerable: true, get: function () { return business_1.unclaimBusiness; } });
Object.defineProperty(exports, "deleteBusiness", { enumerable: true, get: function () { return business_1.deleteBusiness; } });
Object.defineProperty(exports, "deleteBusinessVideo", { enumerable: true, get: function () { return business_1.deleteBusinessVideo; } });
Object.defineProperty(exports, "updateBusinessTypeInBusinesses", { enumerable: true, get: function () { return business_1.updateBusinessTypeInBusinesses; } });
// Export Firestore `mail` collection sender (replaces Trigger Email Firebase Extension)
var mail_1 = require("./mail");
Object.defineProperty(exports, "sendQueuedMail", { enumerable: true, get: function () { return mail_1.sendQueuedMail; } });
// Initialize the Firebase Admin SDK.
if (admin.apps.length === 0) {
    admin.initializeApp();
}
/**
 * Callable function to send a comment email to the superuser.
 */
exports.sendCommentEmail = (0, https_1.onCall)({ cors: true }, async (request) => {
    const { name, comment } = request.data;
    if (!name || !comment) {
        throw new https_1.HttpsError('invalid-argument', 'The function must be called with "name" and "comment".');
    }
    try {
        const superuserQuery = admin.firestore().collection('profiles').where('role', '==', 'superuser').limit(1);
        const superuserSnapshot = await superuserQuery.get();
        if (superuserSnapshot.empty) {
            throw new https_1.HttpsError('failed-precondition', 'No superuser recipient configured.');
        }
        const superuserProfile = superuserSnapshot.docs[0].data();
        const superuserEmail = superuserProfile.email;
        if (!superuserEmail) {
            throw new https_1.HttpsError('failed-precondition', 'Superuser does not have an email address.');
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
    }
    catch (error) {
        console.error("Error creating email for comment:", error);
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'An unexpected error occurred while sending the comment.');
    }
});
/**
 * Sends an email to a superuser when a new business claim request is created.
 * This function is triggered by the creation of a document in the `toBeClaimed` collection.
 */
exports.notifySuperuserOnClaimRequest = (0, firestore_1.onDocumentCreated)("toBeClaimed/{claimId}", async (event) => {
    var _a;
    const claimData = (_a = event.data) === null || _a === void 0 ? void 0 : _a.data();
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
    }
    catch (error) {
        console.error("Error creating email for claim request:", error);
        // We don't throw an HttpsError here as it's not a callable function, but logging the error is crucial.
        return { success: false, error: error.message };
    }
});
/**
 * Sets a custom user claim for 'role' whenever a user's profile document
 * in Firestore is created or updated using v2 syntax.
 */
exports.setUserRoleClaimOnProfileUpdate = (0, firestore_1.onDocumentWritten)("profiles/{userId}", async (event) => {
    var _a, _b;
    const userId = event.params.userId;
    const newProfileSnapshot = (_a = event.data) === null || _a === void 0 ? void 0 : _a.after;
    const oldProfileSnapshot = (_b = event.data) === null || _b === void 0 ? void 0 : _b.before;
    const newProfileData = newProfileSnapshot === null || newProfileSnapshot === void 0 ? void 0 : newProfileSnapshot.data();
    const oldProfileData = oldProfileSnapshot === null || oldProfileSnapshot === void 0 ? void 0 : oldProfileSnapshot.data();
    // If the document is being created or updated
    if ((newProfileSnapshot === null || newProfileSnapshot === void 0 ? void 0 : newProfileSnapshot.exists) && newProfileData) {
        const newRole = newProfileData.role;
        const oldRole = oldProfileData ? oldProfileData.role : null;
        // If role hasn't changed, no need to update claims
        if (newRole === oldRole && (oldProfileSnapshot === null || oldProfileSnapshot === void 0 ? void 0 : oldProfileSnapshot.exists)) {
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
            await admin.auth().setCustomUserClaims(userId, Object.assign(Object.assign({}, currentClaims), { role: newRole }));
            console.log(`User ${userId}: Successfully set 'role: ${newRole}' claim.`);
        }
        catch (error) {
            console.error(`User ${userId}: Error setting custom claims for role '${newRole}':`, error);
        }
    }
    else if ((oldProfileSnapshot === null || oldProfileSnapshot === void 0 ? void 0 : oldProfileSnapshot.exists) && !(newProfileSnapshot === null || newProfileSnapshot === void 0 ? void 0 : newProfileSnapshot.exists)) {
        // Profile was deleted. Consider if claims should be removed or handled.
        console.log(`User ${userId}: Profile deleted. Current claims:`, (await admin.auth().getUser(userId)).customClaims);
        const userRecord = await admin.auth().getUser(userId);
        const currentClaims = userRecord.customClaims || {};
        if (currentClaims.role) {
            delete currentClaims.role;
            try {
                await admin.auth().setCustomUserClaims(userId, currentClaims);
                console.log(`User ${userId}: 'role' claim removed due to profile deletion.`);
            }
            catch (error) {
                console.error(`User ${userId}: Error removing 'role' claim on profile deletion:`, error);
            }
        }
    }
    return null;
});
/**
 * Records a click event for a business in the `businessAnalytics` collection.
 */
exports.recordBusinessClick = (0, https_1.onCall)({ cors: true }, async (request) => {
    var _a;
    const { businessId, businessName, placeId, placeName, clickedFrom } = request.data;
    const userId = (_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid; // This will be undefined for unauthenticated users
    if (!businessId || !businessName || !placeId || !placeName || !clickedFrom) {
        throw new https_1.HttpsError('invalid-argument', 'Missing required data fields.');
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
    }
    catch (error) {
        console.error('Error recording business click:', error);
        throw new https_1.HttpsError('internal', 'An error occurred while recording the click.');
    }
});
//# sourceMappingURL=index.js.map