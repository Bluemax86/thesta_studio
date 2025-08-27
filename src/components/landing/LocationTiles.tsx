
import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Place } from "@/lib/types";

async function getPlaces(): Promise<Place[]> {
  if (!db) {
    console.error("Firestore database is not available.");
    return [];
  }
  try {
    const placesRef = collection(db, "places");
    const q = query(placesRef, orderBy("place"));
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      console.log("No places found in the collection.");
      return [];
    }

    const places: Place[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      places.push({
        id: doc.id,
        place: data.place,
        imageUrl: data.imageUrl,
      });
    });
    return places;
  } catch (error) {
    console.error("Error fetching places from Firestore:", error);
    return [];
  }
}


export async function LocationTiles() {
  const locations = await getPlaces();

  if (locations.length === 0) {
    return (
      <div className="text-center text-muted-foreground">
        <p>No destinations are currently available. Please check back later.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {locations.map((location) => (
        <Link key={location.id} href={`/destination/${encodeURIComponent(location.place.replace(/\s+/g, '-'))}`} passHref>
          <Card className="overflow-hidden group cursor-pointer transform transition-transform duration-300 hover:scale-105 hover:shadow-xl">
            <div className="relative h-60 w-full">
              <Image
                src={location.imageUrl}
                alt={`Image of ${location.place}`}
                fill
                style={{ objectFit: 'cover' }}
                className="group-hover:opacity-90 transition-opacity"
                data-ai-hint="destination landscape"
                unoptimized={location.imageUrl.includes('firebasestorage.googleapis.com')}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <h3 className="absolute bottom-4 left-4 text-2xl font-bold text-white drop-shadow-md">
                {location.place}
              </h3>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
