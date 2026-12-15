"use client";

import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { collection, getDocs, orderBy, query, where, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Place } from "@/lib/types";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

function LocationSkeleton() {
  return (
    <Card className="overflow-hidden">
      <Skeleton className="h-60 w-full" />
    </Card>
  );
}

export function LocationTiles() {
  const [locations, setLocations] = useState<Place[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function getPlaces() {
      setIsLoading(true);
      setError(null);
      try {
        const placesCollectionRef = collection(db, 'places');
        const q = query(placesCollectionRef, where('active', '==', true), orderBy('place'));
        
        console.log("[LocationTiles] Fetching active places from Firestore...");
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
          console.log("[LocationTiles] No active places found.");
          setLocations([]);
        } else {
          const fetchedPlaces: Place[] = [];
          querySnapshot.forEach((doc) => {
            const data = doc.data();
            fetchedPlaces.push({
              id: doc.id,
              place: data.place,
              imageUrl: data.imageUrl,
              active: data.active,
              coordinates: data.coordinates,
            });
          });
          console.log(`[LocationTiles] Successfully fetched ${fetchedPlaces.length} places.`);
          setLocations(fetchedPlaces);
        }
      } catch (err) {
        console.error("Error fetching places from Firestore:", err);
        setError("Could not load destinations. Please try again later.");
      } finally {
        setIsLoading(false);
      }
    }

    getPlaces();
  }, []);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {[...Array(3)].map((_, i) => (
          <LocationSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center text-destructive-foreground bg-destructive/80 p-4 rounded-md">
        <p>{error}</p>
      </div>
    );
  }
  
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
        <Link key={location.id} href={`/destination/${encodeURIComponent(location.place.toLowerCase().replace(/\s+/g, '-'))}`} passHref>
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