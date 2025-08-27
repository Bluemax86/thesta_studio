
import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";

const locations = [
  {
    name: "Caye Caulker",
    image: "https://picsum.photos/seed/caye-caulker/600/400",
    aiHint: "caye caulker belize",
  },
  {
    name: "Ambergris Caye",
    image: "https://picsum.photos/seed/ambergris-caye/600/400",
    aiHint: "ambergris caye belize",
  },
  {
    name: "Caye Chapel",
    image: "https://picsum.photos/seed/caye-chapel/600/400",
    aiHint: "caye chapel belize",
  },
];

export function LocationTiles() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {locations.map((location) => (
        <Link key={location.name} href={`/destination/${encodeURIComponent(location.name.replace(/\s+/g, '-'))}`} passHref>
          <Card className="overflow-hidden group cursor-pointer transform transition-transform duration-300 hover:scale-105 hover:shadow-xl">
            <div className="relative h-60 w-full">
              <Image
                src={location.image}
                alt={`Image of ${location.name}`}
                fill
                style={{ objectFit: 'cover' }}
                className="group-hover:opacity-90 transition-opacity"
                data-ai-hint={location.aiHint}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <h3 className="absolute bottom-4 left-4 text-2xl font-bold text-white drop-shadow-md">
                {location.name}
              </h3>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
