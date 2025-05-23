
'use server'; // Not strictly necessary for a script but good practice if parts are reused.

import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase'; // Using relative path for script context

/**
 * Populates the availability for a given accommodation and month with all days set to "available".
 * If the document for that month already exists, it will be overwritten.
 *
 * @param accommodationId The ID of the accommodation.
 * @param ownerId The UID of the admin user who owns this accommodation and availability.
 * @param year The year (e.g., 2025).
 * @param month The month (1 for January, 12 for December).
 */
export async function seedMonthlyAvailability(
  accommodationId: string,
  ownerId: string, // New parameter
  year: number,
  month: number
): Promise<void> {
  if (!accommodationId || !ownerId || !year || !month) {
    console.error('Accommodation ID, Owner ID, year, and month must be provided.');
    return;
  }
  if (month < 1 || month > 12) {
    console.error('Invalid month. Must be between 1 and 12.');
    return;
  }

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
      ownerId: ownerId, // Store the ownerId
      year: year,
      month: month,
      days: daysMap,
    });
    console.log(`Successfully seeded/updated availability for ${accommodationId} (owner: ${ownerId}) for ${year}-${String(month).padStart(2, '0')}. All ${daysInMonth} days set to "available".`);
  } catch (error) {
    console.error(`Error seeding availability for ${accommodationId} for ${year}-${String(month).padStart(2, '0')}:`, error);
  }
}

// --- Example Usage ---
// async function runSeedScript() {
//   const accommodationsToSeed = [
//     { accId: "YOUR_ACCOMMODATION_ID_1", owner: "ADMIN_USER_UID_1" },
//     { accId: "ANOTHER_ACCOMMODATION_ID_2", owner: "ADMIN_USER_UID_2" }
//   ];
//   const yearToSeed = 2025;
//
//   console.log("Starting availability seeding script...");
//
//   for (const item of accommodationsToSeed) {
//     if (!item.accId || item.accId.startsWith("YOUR_") || !item.owner || item.owner.startsWith("ADMIN_")) {
//       console.warn(\`Skipping invalid accommodation/owner ID: \${item.accId} / \${item.owner}\`);
//       continue;
//     }
//     for (let m = 1; m <= 12; m++) {
//       console.log(\`Seeding for \${item.accId}, Owner: \${item.owner}, Year: \${yearToSeed}, Month: \${m}\`);
//       await seedMonthlyAvailability(item.accId, item.owner, yearToSeed, m);
//     }
//   }
//   console.log("Availability seeding script finished.");
// }
//
// runSeedScript().catch(console.error);
