"use strict";
/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */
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
exports.setUserRoleClaimOnProfileUpdate = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const admin = __importStar(require("firebase-admin"));
// Initialize the Firebase Admin SDK.
// This will automatically use the Firebase project's service account
// when deployed to Firebase, provided the Cloud Functions service account
// has the necessary permissions.
if (admin.apps.length === 0) {
    admin.initializeApp();
}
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
            // Note: For the new claim to take effect immediately on the client,
            // the user might need to re-authenticate or their ID token refreshed.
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
// Example of another function (not used by current app logic but for illustration):
// export const helloWorld = functions.https.onRequest((request, response) => {
//   functions.logger.info("Hello logs!", {structuredData: true});
//   response.send("Hello from Firebase!");
// });
// You would need to deploy this function using the Firebase CLI:
// firebase deploy --only functions
//# sourceMappingURL=index.js.map