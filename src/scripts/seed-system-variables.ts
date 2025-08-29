
'use server';

import { collection, getDocs, doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase'; // Adjust path as necessary

interface BusinessTypeSource {
  id: string;
  title: string;
  // other fields like 'color' might exist but are not needed for this script
}

interface SystemVariableType {
  name: string;
  synonyms: string[];
}

/**
 * Reads the 'businessTypes' collection and creates a single document
 * in 'systemVariables' called 'businessType' which contains a transformed
 * array of business type data.
 *
 * This is intended as a one-time seeding script.
 */
export async function seedBusinessTypesToSystemVariables(): Promise<void> {
  console.log('Starting to seed business types to system variables...');

  if (!db) {
    console.error('Firestore database is not available.');
    throw new Error('Firestore not initialized');
  }

  try {
    // 1. Fetch all documents from the businessTypes collection
    const businessTypesRef = collection(db, 'businessTypes');
    const querySnapshot = await getDocs(businessTypesRef);

    if (querySnapshot.empty) {
      console.log('No documents found in businessTypes collection. Exiting.');
      return;
    }

    const transformedTypes: SystemVariableType[] = [];

    // 2. Transform each document
    querySnapshot.forEach((docSnapshot) => {
      const docData = docSnapshot.data();
      const sourceType: BusinessTypeSource = {
        id: docSnapshot.id,
        title: docData.title || '',
      };

      console.log(`Processing businessType: ${sourceType.id}`);

      // Split the comma-and-space-separated title string into an array of synonyms
      const synonyms = sourceType.title.split(/,\s*/).filter(s => s.trim() !== '');

      transformedTypes.push({
        name: sourceType.id,
        synonyms: synonyms,
      });
    });

    // 3. Create the new document in systemVariables
    const systemVariablesDocRef = doc(db, 'systemVariables', 'businessType');

    await setDoc(systemVariablesDocRef, {
      type: transformedTypes,
    });

    console.log('Successfully seeded business types into systemVariables/businessType document.');
    console.log('Data written:', JSON.stringify({ type: transformedTypes }, null, 2));

  } catch (error) {
    console.error('Error during seeding process:', error);
    throw error;
  }
}

// To run this script, you could expose it via an API route or a simple runner file.
// Example of how to call it:
//
// async function runSeed() {
//   try {
//     await seedBusinessTypesToSystemVariables();
//   } catch (e) {
//     console.error("Seeding script failed:", e);
//   }
// }
//
// runSeed();
