'use server';

import { collection, getDocs, query, where, doc, getDoc, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Business, Place } from '@/lib/types';

export async function getDestinationData(destinationName: string) {
    if (!destinationName) {
        throw new Error("Destination name is required.");
    }

    try {
        // Fetch business types to get color map
        const businessTypeDocRef = doc(db, 'systemVariables', 'businessType');
        const businessTypeDocSnap = await getDoc(businessTypeDocRef);
        const newColorMap = new Map<string, string>();
        if (businessTypeDocSnap.exists()) {
            const data = businessTypeDocSnap.data();
            data.type.forEach((t: { name: string; pinColor?: string }) => {
                if (t.pinColor) {
                    newColorMap.set(t.name.toLowerCase(), t.pinColor);
                }
            });
        }

        // Fetch place details
        const placesQuery = query(collection(db, 'places'), where('place', '==', destinationName));
        const placesSnapshot = await getDocs(placesQuery);
        let place: Place | null = null;
        if (!placesSnapshot.empty) {
            place = { id: placesSnapshot.docs[0].id, ...placesSnapshot.docs[0].data() } as Place;
        }

        // Fetch businesses and assign pin colors
        const businessesRef = collection(db, 'businesses');
        const q = place 
            ? query(businessesRef, where('placeId', '==', place.id), orderBy('name'))
            : query(businessesRef, where('name', '==', '___non_existent___')); // Return empty if no place
        const querySnapshot = await getDocs(q);
        const fetchedBusinesses: Business[] = [];
        querySnapshot.forEach((doc) => {
            const businessData = { id: doc.id, ...doc.data() } as Business;
            const firstType = businessData.type?.[0]?.toLowerCase();
            const pinColor = firstType ? newColorMap.get(firstType) : undefined;
            fetchedBusinesses.push({ ...businessData, pinColor });
        });

        // The data returned from a server action must be serializable
        // We can't return a Map, so we just use it to build the business objects.
        return { businesses: fetchedBusinesses, place };

    } catch (error) {
        console.error("Error fetching destination data:", error);
        // It's better to throw the error so the client can handle it
        throw new Error("Failed to fetch destination data.");
    }
}
