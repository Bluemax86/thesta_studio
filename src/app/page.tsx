import { AppHeader } from "@/components/layout/AppHeader";
import { LocationTiles } from "@/components/landing/LocationTiles";
import Image from "next/image";

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow">
        <div className="relative h-96 w-full">
          <Image
            src="https://picsum.photos/1600/900"
            alt="Beautiful tropical resort"
            fill
            style={{ objectFit: "cover" }}
            className="brightness-75"
            data-ai-hint="resort beach aerial"
            priority
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white p-4 bg-black/30">
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight drop-shadow-lg">
              Find Your Slice of Paradise
            </h1>
            <p className="mt-4 max-w-2xl text-lg md:text-xl drop-shadow-md">
              Discover breathtaking eco-resorts in the world's most stunning locations. Your unforgettable escape awaits.
            </p>
          </div>
        </div>

        <div className="container mx-auto px-4 py-12">
          <h2 className="text-3xl font-bold text-center mb-2">Explore Our Destinations</h2>
          <p className="text-center text-muted-foreground mb-8">Click a destination to see available accommodations.</p>
          <LocationTiles />
        </div>
      </main>
    </div>
  );
}
