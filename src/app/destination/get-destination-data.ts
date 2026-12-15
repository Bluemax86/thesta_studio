'use server';

import { collection, getDocs, query, where, doc, getDoc, orderBy, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Business, Place } from '@/lib/types';

function serializeFirestoreValue(value: unknown): unknown {
    if (value === null || value === undefined || typeof value !== 'object') {
        return value;
    }
    if (value instanceof Timestamp || (typeof (value as { toDate?: unknown }).toDate === 'function')) {
        return (value as Timestamp).toDate().toISOString();
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (Array.isArray(value)) {
        return value.map(serializeFirestoreValue);
    }
    const plain: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        plain[k] = serializeFirestoreValue(v);
    }
    return plain;
}

export async function getDestinationData(destinationName: string) {
    if (!destinationName) {
        throw new Error("Destination name is required.");
    }

    try {
        // Fetch business types to get color map
        const businessTypeDocRef = doc(db, 'systemVariables', 'businessType');
        const businessTypeDocSnap = await getDoc(businessTypeDocRef);
        const newColorMap = new Map<string, string>();
        const businessTypes: Array<{ name: string; pinColor?: string }> = [];
        if (businessTypeDocSnap.exists()) {
            const data = businessTypeDocSnap.data();
            if (Array.isArray(data.type)) {
                data.type.forEach((t: { name: string; pinColor?: string }) => {
                    if (t?.name) {
                        businessTypes.push({ name: t.name, pinColor: t.pinColor });
                        if (t.pinColor) {
                            newColorMap.set(t.name.toLowerCase(), t.pinColor);
                        }
                    }
                });
            }
        }

        // Fetch place details (exact match first, then case-insensitive fallback)
        const placesQuery = query(collection(db, 'places'), where('place', '==', destinationName));
        const placesSnapshot = await getDocs(placesQuery);
        let place: Place | null = null;
        if (!placesSnapshot.empty) {
            place = serializeFirestoreValue({ id: placesSnapshot.docs[0].id, ...placesSnapshot.docs[0].data() }) as Place;
        } else {
            const allPlacesSnap = await getDocs(collection(db, 'places'));
            const normalizedTarget = destinationName.trim().toLowerCase();
            const matchedDoc = allPlacesSnap.docs.find((d) => {
                const name = (d.data().place as string | undefined)?.trim().toLowerCase();
                return name === normalizedTarget;
            });
            if (matchedDoc) {
                place = serializeFirestoreValue({ id: matchedDoc.id, ...matchedDoc.data() }) as Place;
            }
        }

        // Fetch active businesses and assign pin colors
        const businessesRef = collection(db, 'businesses');
        const q = place 
            ? query(businessesRef, where('placeId', '==', place.id), orderBy('name'))
            : query(businessesRef, where('name', '==', '___non_existent___')); // Return empty if no place
        const querySnapshot = await getDocs(q);
        const fetchedBusinesses: Business[] = [];
        querySnapshot.forEach((docSnap) => {
            const rawData = docSnap.data();
            if (rawData.active === false) {
                return;
            }
            const businessData = serializeFirestoreValue({ id: docSnap.id, ...rawData }) as Business;
            const firstType = businessData.type?.[0]?.toLowerCase();
            const pinColor = firstType ? newColorMap.get(firstType) : undefined;
            fetchedBusinesses.push({ ...businessData, pinColor });
        });

        // The data returned from a server action must be serializable
        // We can't return a Map, so we just use it to build the business objects.
        return { businesses: fetchedBusinesses, place, businessTypes };

    } catch (error) {
        console.error("Error fetching destination data:", error);
        // It's better to throw the error so the client can handle it
        throw new Error("Failed to fetch destination data.");
    }
}
