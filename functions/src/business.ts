
import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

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
export const unclaimBusiness = onCall({ cors: true }, async (request) => {
    const { businessId } = request.data;
    const uid = request.auth?.uid;

    if (!uid) {
        throw new HttpsError('unauthenticated', 'You must be logged in to perform this action.');
    }
    if (!businessId) {
        throw new HttpsError('invalid-argument', 'The function must be called with a "businessId".');
    }

    try {
        const businessRef = db.collection('businesses').doc(businessId);
        const businessDoc = await businessRef.get();

        if (!businessDoc.exists) {
            throw new HttpsError('not-found', 'The specified business does not exist.');
        }

        const businessData = businessDoc.data();
        if (businessData?.ownerId !== uid) {
            throw new HttpsError('permission-denied', 'You do not have permission to unclaim this business.');
        }

        // Find a superuser to assign the business back to
        const superuserQuery = db.collection('profiles').where('role', '==', 'superuser').limit(1);
        const superuserSnapshot = await superuserQuery.get();

        if (superuserSnapshot.empty) {
            throw new HttpsError('failed-precondition', 'No superuser found to reassign the business to.');
        }
        const superuserId = superuserSnapshot.docs[0].id;

        // Update the business to be unclaimed and owned by the superuser
        await businessRef.update({
            ownerId: superuserId,
            claimed: false,
            lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        });

        return { success: true, message: `Business ${businessId} successfully unclaimed.` };

    } catch (error) {
        console.error("Error unclaiming business:", error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError('internal', 'An unexpected error occurred while unclaiming the business.');
    }
});


/**
 * Callable function to delete a business, its data, and its images from storage.
 */
export const deleteBusiness = onCall({ cors: true }, async (request) => {
    const { businessId } = request.data;
    const uid = request.auth?.uid;

    if (!uid) {
        throw new HttpsError('unauthenticated', 'You must be logged in to perform this action.');
    }
    if (!businessId) {
        throw new HttpsError('invalid-argument', 'The function must be called with a "businessId".');
    }

    try {
        const businessRef = db.collection('businesses').doc(businessId);
        const businessDoc = await businessRef.get();

        if (!businessDoc.exists) {
            throw new HttpsError('not-found', 'The specified business does not exist.');
        }

        const businessData = businessDoc.data();
        const userIsOwner = businessData?.ownerId === uid;
        const userIsSuperuser = (await admin.auth().getUser(uid)).customClaims?.role === 'superuser';

        if (!userIsOwner && !userIsSuperuser) {
            throw new HttpsError('permission-denied', 'You do not have permission to delete this business.');
        }

        // Delete images from Firebase Storage
        const imageUrls = businessData?.imageUrls as string[] | undefined;
        if (imageUrls && imageUrls.length > 0) {
            const bucket = storage.bucket();
            for (const url of imageUrls) {
                if (url.includes('firebasestorage.googleapis.com')) {
                    try {
                        const filePath = decodeURIComponent(url.split('/o/')[1].split('?')[0]);
                        await bucket.file(filePath).delete();
                    } catch (storageError: any) {
                        // Log error but don't block deletion if an image isn't found
                        console.warn(`Could not delete image at ${url}:`, storageError.message);
                    }
                }
            }
        }
        
        // Also check claim requests collection
        const claimRequestRef = db.collection('toBeClaimed').doc(businessId);
        const claimRequestDoc = await claimRequestRef.get();
        if(claimRequestDoc.exists) {
            await claimRequestRef.delete();
        }

        // Delete the business document from Firestore
        await businessRef.delete();

        return { success: true, message: `Business ${businessId} and its assets were successfully deleted.` };

    } catch (error) {
        console.error("Error deleting business:", error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError('internal', 'An unexpected error occurred while deleting the business.');
    }
});

/**
 * Callable function to delete a business's promotional video. (V2)
 */
export const deleteBusinessVideo = onCall({ cors: true }, async (request) => {
    const { businessId } = request.data;
    const uid = request.auth?.uid;

    if (!uid) {
        throw new HttpsError('unauthenticated', 'You must be logged in to perform this action.');
    }
    if (!businessId) {
        throw new HttpsError('invalid-argument', 'The function must be called with a "businessId".');
    }

    try {
        const businessRef = db.collection('businesses').doc(businessId);
        const businessDoc = await businessRef.get();

        if (!businessDoc.exists) {
            throw new HttpsError('not-found', 'The specified business does not exist.');
        }

        const businessData = businessDoc.data()!;
        const userIsOwner = businessData.ownerId === uid;
        const userIsSuperuser = (await admin.auth().getUser(uid)).customClaims?.role === 'superuser';

        if (!userIsOwner && !userIsSuperuser) {
            throw new HttpsError('permission-denied', 'You do not have permission to modify this business.');
        }
        
        const videoUrl = businessData.videoUrl as string | undefined;

        if (videoUrl && videoUrl.includes('firebasestorage.googleapis.com')) {
            try {
                const bucket = storage.bucket();
                const filePath = decodeURIComponent(videoUrl.split('/o/')[1].split('?')[0]);
                await bucket.file(filePath).delete();
            } catch (storageError: any) {
                 console.warn(`Could not delete video at ${videoUrl}:`, storageError.message);
            }
        }

        await businessRef.update({
            videoUrl: admin.firestore.FieldValue.delete()
        });

        return { success: true, message: `Video for business ${businessId} was successfully deleted.` };

    } catch (error) {
        console.error("Error deleting business video:", error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError('internal', 'An unexpected error occurred while deleting the video.');
    }
});

/**
 * Callable function to update a business type name across all businesses.
 */
export const updateBusinessTypeInBusinesses = onCall({ cors: true }, async (request) => {
    const { oldTypeName, newTypeName } = request.data;
    const uid = request.auth?.uid;
    
    // 1. Authentication and Authorization
    if (!uid) {
        throw new HttpsError('unauthenticated', 'You must be logged in.');
    }
    const user = await admin.auth().getUser(uid);
    if (user.customClaims?.role !== 'superuser') {
        throw new HttpsError('permission-denied', 'You must be a superuser to perform this action.');
    }

    // 2. Input Validation
    if (!oldTypeName || !newTypeName) {
        throw new HttpsError('invalid-argument', 'The function must be called with "oldTypeName" and "newTypeName".');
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
            const currentTypes = businessData.type as string[] || [];
            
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

    } catch (error) {
        console.error("Error updating business types in businesses:", error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError('internal', 'An unexpected error occurred during the batch update.');
    }
});
