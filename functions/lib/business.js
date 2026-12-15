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
exports.updateBusinessTypeInBusinesses = exports.deleteBusinessVideo = exports.deleteBusiness = exports.unclaimBusiness = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin = __importStar(require("firebase-admin"));
// Ensure Firebase Admin is initialized
if (admin.apps.length === 0) {
    admin.initializeApp();
}
const db = admin.firestore();
const storage = admin.storage();
/**
 * Callable function to unclaim a business.
 * This function finds the first superuser and reassigns the business to them,
 * marking it as unclaimed.
 */
exports.unclaimBusiness = (0, https_1.onCall)({ cors: true }, async (request) => {
    var _a;
    const { businessId } = request.data;
    const uid = (_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'You must be logged in to perform this action.');
    }
    if (!businessId) {
        throw new https_1.HttpsError('invalid-argument', 'The function must be called with a "businessId".');
    }
    try {
        const businessRef = db.collection('businesses').doc(businessId);
        const businessDoc = await businessRef.get();
        if (!businessDoc.exists) {
            throw new https_1.HttpsError('not-found', 'The specified business does not exist.');
        }
        const businessData = businessDoc.data();
        if ((businessData === null || businessData === void 0 ? void 0 : businessData.ownerId) !== uid) {
            throw new https_1.HttpsError('permission-denied', 'You do not have permission to unclaim this business.');
        }
        // Find a superuser to assign the business back to
        const superuserQuery = db.collection('profiles').where('role', '==', 'superuser').limit(1);
        const superuserSnapshot = await superuserQuery.get();
        if (superuserSnapshot.empty) {
            throw new https_1.HttpsError('failed-precondition', 'No superuser found to reassign the business to.');
        }
        const superuserId = superuserSnapshot.docs[0].id;
        // Update the business to be unclaimed and owned by the superuser
        await businessRef.update({
            ownerId: superuserId,
            claimed: false,
            lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        });
        return { success: true, message: `Business ${businessId} successfully unclaimed.` };
    }
    catch (error) {
        console.error("Error unclaiming business:", error);
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'An unexpected error occurred while unclaiming the business.');
    }
});
/**
 * Callable function to delete a business, its data, and its images from storage.
 */
exports.deleteBusiness = (0, https_1.onCall)({ cors: true }, async (request) => {
    var _a, _b;
    const { businessId } = request.data;
    const uid = (_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'You must be logged in to perform this action.');
    }
    if (!businessId) {
        throw new https_1.HttpsError('invalid-argument', 'The function must be called with a "businessId".');
    }
    try {
        const businessRef = db.collection('businesses').doc(businessId);
        const businessDoc = await businessRef.get();
        if (!businessDoc.exists) {
            throw new https_1.HttpsError('not-found', 'The specified business does not exist.');
        }
        const businessData = businessDoc.data();
        const userIsOwner = (businessData === null || businessData === void 0 ? void 0 : businessData.ownerId) === uid;
        const userIsSuperuser = ((_b = (await admin.auth().getUser(uid)).customClaims) === null || _b === void 0 ? void 0 : _b.role) === 'superuser';
        if (!userIsOwner && !userIsSuperuser) {
            throw new https_1.HttpsError('permission-denied', 'You do not have permission to delete this business.');
        }
        // Delete images from Firebase Storage
        const imageUrls = businessData === null || businessData === void 0 ? void 0 : businessData.imageUrls;
        if (imageUrls && imageUrls.length > 0) {
            const bucket = storage.bucket();
            for (const url of imageUrls) {
                if (url.includes('firebasestorage.googleapis.com')) {
                    try {
                        const filePath = decodeURIComponent(url.split('/o/')[1].split('?')[0]);
                        await bucket.file(filePath).delete();
                    }
                    catch (storageError) {
                        // Log error but don't block deletion if an image isn't found
                        console.warn(`Could not delete image at ${url}:`, storageError.message);
                    }
                }
            }
        }
        // Also check claim requests collection
        const claimRequestRef = db.collection('toBeClaimed').doc(businessId);
        const claimRequestDoc = await claimRequestRef.get();
        if (claimRequestDoc.exists) {
            await claimRequestRef.delete();
        }
        // Delete the business document from Firestore
        await businessRef.delete();
        return { success: true, message: `Business ${businessId} and its assets were successfully deleted.` };
    }
    catch (error) {
        console.error("Error deleting business:", error);
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'An unexpected error occurred while deleting the business.');
    }
});
/**
 * Callable function to delete a business's promotional video. (V2)
 */
exports.deleteBusinessVideo = (0, https_1.onCall)({ cors: true }, async (request) => {
    var _a, _b;
    const { businessId } = request.data;
    const uid = (_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'You must be logged in to perform this action.');
    }
    if (!businessId) {
        throw new https_1.HttpsError('invalid-argument', 'The function must be called with a "businessId".');
    }
    try {
        const businessRef = db.collection('businesses').doc(businessId);
        const businessDoc = await businessRef.get();
        if (!businessDoc.exists) {
            throw new https_1.HttpsError('not-found', 'The specified business does not exist.');
        }
        const businessData = businessDoc.data();
        const userIsOwner = businessData.ownerId === uid;
        const userIsSuperuser = ((_b = (await admin.auth().getUser(uid)).customClaims) === null || _b === void 0 ? void 0 : _b.role) === 'superuser';
        if (!userIsOwner && !userIsSuperuser) {
            throw new https_1.HttpsError('permission-denied', 'You do not have permission to modify this business.');
        }
        const videoUrl = businessData.videoUrl;
        if (videoUrl && videoUrl.includes('firebasestorage.googleapis.com')) {
            try {
                const bucket = storage.bucket();
                const filePath = decodeURIComponent(videoUrl.split('/o/')[1].split('?')[0]);
                await bucket.file(filePath).delete();
            }
            catch (storageError) {
                console.warn(`Could not delete video at ${videoUrl}:`, storageError.message);
            }
        }
        await businessRef.update({
            videoUrl: admin.firestore.FieldValue.delete()
        });
        return { success: true, message: `Video for business ${businessId} was successfully deleted.` };
    }
    catch (error) {
        console.error("Error deleting business video:", error);
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'An unexpected error occurred while deleting the video.');
    }
});
/**
 * Callable function to update a business type name across all businesses.
 */
exports.updateBusinessTypeInBusinesses = (0, https_1.onCall)({ cors: true }, async (request) => {
    var _a, _b;
    const { oldTypeName, newTypeName } = request.data;
    const uid = (_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid;
    // 1. Authentication and Authorization
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'You must be logged in.');
    }
    const user = await admin.auth().getUser(uid);
    if (((_b = user.customClaims) === null || _b === void 0 ? void 0 : _b.role) !== 'superuser') {
        throw new https_1.HttpsError('permission-denied', 'You must be a superuser to perform this action.');
    }
    // 2. Input Validation
    if (!oldTypeName || !newTypeName) {
        throw new https_1.HttpsError('invalid-argument', 'The function must be called with "oldTypeName" and "newTypeName".');
    }
    try {
        // 3. Query for affected businesses
        const businessesRef = db.collection('businesses');
        const snapshot = await businessesRef.where('type', 'array-contains', oldTypeName).get();
        if (snapshot.empty) {
            return { success: true, message: `No businesses found with type '${oldTypeName}'. No updates needed.` };
        }
        // 4. Perform a batched write to update all found documents
        const batch = db.batch();
        let updateCounter = 0;
        snapshot.forEach(doc => {
            const businessData = doc.data();
            const currentTypes = businessData.type || [];
            // Create a new array with the updated type name
            const newTypes = currentTypes.map(t => (t.toLowerCase() === oldTypeName.toLowerCase() ? newTypeName : t));
            // Check if an update is actually needed (handles case-insensitivity)
            if (JSON.stringify(currentTypes) !== JSON.stringify(newTypes)) {
                batch.update(doc.ref, { type: newTypes });
                updateCounter++;
            }
        });
        await batch.commit();
        return { success: true, message: `Successfully updated ${updateCounter} businesses from '${oldTypeName}' to '${newTypeName}'.` };
    }
    catch (error) {
        console.error("Error updating business types in businesses:", error);
        if (error instanceof https_1.HttpsError) {
            throw error;
        }
        throw new https_1.HttpsError('internal', 'An unexpected error occurred during the batch update.');
    }
});
//# sourceMappingURL=business.js.map