
'use server'; // Not strictly necessary for a script but good practice if parts are reused.

import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase'; // Using relative path for script context

/**
 * Populates the availability for a given accommodation and month with all days set to "available".
 * If the document for that month already exists, it will be overwritten.
 *
 * @param accommodationId The ID of the accommodation (this should be the auto-generated ID from your 'accommodations' collection).
 * @param year The year (e.g., 2025).
 * @param month The month (1 for January, 12 for December).
 */
export async function seedMonthlyAvailability(
  accommodationId: string,
  year: number,
  month: number
): Promise<void> {
  if (!accommodationId || !year || !month) {
    console.error('Accommodation ID, year, and month must be provided.');
    return;
  }
  if (month < 1 || month > 12) {
    console.error('Invalid month. Must be between 1 and 12.');
    return;
  }

  // Calculate the number of days in the given month and year
  // The '0' as the day in new Date(year, month, 0) gives the last day of the *previous* month.
  // Since JavaScript months are 0-indexed (0=Jan, 11=Dec), 'month' (which is 1-indexed) correctly refers to the target month.
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysMap: { [day: string]: string } = {};

  for (let i = 1; i <= daysInMonth; i++) {
    daysMap[String(i).padStart(2, '0')] = 'available';
  }

  const availabilityDocId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;
  const availabilityRef = doc(db, 'availability', availabilityDocId);

  try {
    await setDoc(availabilityRef, {
      accommodationId: accommodationId,
      year: year,
      month: month,
      days: daysMap,
    });
    console.log(`Successfully seeded/updated availability for ${accommodationId} for ${year}-${String(month).padStart(2, '0')}. All ${daysInMonth} days set to "available".`);
  } catch (error) {
    console.error(`Error seeding availability for ${accommodationId} for ${year}-${String(month).padStart(2, '0')}:`, error);
    // Depending on how you run this, you might want to throw the error
    // throw error;
  }
}

// --- Example Usage ---
// You would typically call this function from another Node.js script or a Firebase Function for setup.
// To run this directly for testing (e.g., using ts-node or after compiling to JS):
//
// import { seedMonthlyAvailability } from './seed-availability'; // Adjust path if needed
//
// async function runSeedScript() {
//   // !!! REPLACE WITH YOUR ACTUAL ACCOMMODATION ID(s) !!!
//   const accommodationIdsToSeed = ["YOUR_ACCOMMODATION_ID_1", "ANOTHER_ACCOMMODATION_ID_2"];
//   const yearToSeed = 2025;
//
//   console.log("Starting availability seeding script...");
//
//   for (const accId of accommodationIdsToSeed) {
//     if (!accId || accId.startsWith("YOUR_")) {
//       console.warn(\`Skipping invalid accommodation ID: \${accId}\`);
//       continue;
//     }
//     // Seed all 12 months for the specified year
//     for (let m = 1; m <= 12; m++) {
//       console.log(\`Seeding for \${accId}, Year: \${yearToSeed}, Month: \${m}\`);
//       await seedMonthlyAvailability(accId, yearToSeed, m);
//     }
//   }
//
//   // Or, to seed a specific month for a specific accommodation:
//   // const specificAccommodationId = "YOUR_ACCOMMODATION_ID_1";
//   // if (specificAccommodationId && !specificAccommodationId.startsWith("YOUR_")) {
//   //   await seedMonthlyAvailability(specificAccommodationId, 2025, 7); // Seed July 2025
//   //   await seedMonthlyAvailability(specificAccommodationId, 2025, 8); // Seed August 2025
//   // } else {
//   //   console.warn("Specific accommodation ID is not set or is a placeholder.");
//   // }
//
//   console.log("Availability seeding script finished.");
// }
//
// // Uncomment and run this function if you want to execute the seeding process.
// // Make sure your Firebase app is initialized and you have permissions.
// // runSeedScript().catch(console.error);
