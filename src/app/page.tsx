
import { AppHeader } from "@/components/layout/AppHeader";
import { LocationTiles } from "@/components/landing/LocationTiles";
import Image from "next/image";

export default async function LandingPage() {
  const bannerImageUrl = "https://firebasestorage.googleapis.com/v0/b/thesta-bfc2c.firebasestorage.app/o/places%2Fhome_image.png?alt=media&token=49cf4bef-82c4-49a2-aa3a-f7bad7b3d617";

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow">
        <div className="relative h-96 w-full">
          <Image
            src={bannerImageUrl}
            alt="Tropical island beach"
            fill
            style={{ objectFit: "cover" }}
            className="brightness-75"
            data-ai-hint="island beach aerial"
            priority
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white p-4 bg-black/30">
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight drop-shadow-lg">
              Explore Island Life
            </h1>
            <p className="mt-4 max-w-2xl text-lg md:text-xl drop-shadow-md">
              Discover local businesses, dining, tours, and activities across your favorite island destinations.
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-12">
          <h2 className="text-3xl font-bold text-center mb-2">Explore Our Destinations</h2>
          <p className="text-center text-muted-foreground mb-8">Click a destination to explore what's happening.</p>
          <LocationTiles />
        </div>
      </main>
    </div>
  );
}
