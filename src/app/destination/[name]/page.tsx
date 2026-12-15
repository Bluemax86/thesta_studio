import type { Metadata } from 'next';
import { getDestinationData } from '@/app/destination/get-destination-data';
import {
  DestinationPageClient,
  type DestinationInitialData,
} from './DestinationPageClient';

function formatDestinationName(slug: string): string {
  if (!slug) return '';
  return decodeURIComponent(slug)
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

interface DestinationPageProps {
  params: Promise<{ name: string }>;
  searchParams: Promise<{ business?: string }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: DestinationPageProps): Promise<Metadata> {
  const { name } = await params;
  const { business: businessId } = await searchParams;
  const destinationName = formatDestinationName(name);

  try {
    const data = await getDestinationData(destinationName);
    if (businessId) {
      const matched = data.businesses.find((b) => b.id === businessId);
      if (matched) {
        const previewImage = matched.imageUrls?.[0] || data.place?.imageUrl;
        return {
          title: `${matched.name} — ${destinationName} | Thesta`,
          description: matched.description.slice(0, 160),
          openGraph: {
            title: `${matched.name} — ${destinationName}`,
            description: matched.description.slice(0, 160),
            ...(previewImage ? { images: [previewImage] } : {}),
          },
        };
      }
    }

    const description = `Discover local businesses, dining, tours, and activities in ${destinationName}.`;
    return {
      title: `Explore ${destinationName} | Thesta`,
      description,
      openGraph: {
        title: `Explore ${destinationName} | Thesta`,
        description,
        ...(data.place?.imageUrl ? { images: [data.place.imageUrl] } : {}),
      },
    };
  } catch {
    return {
      title: `Explore ${destinationName} | Thesta`,
      description: `Discover local businesses, dining, tours, and activities in ${destinationName}.`,
    };
  }
}

export default async function DestinationPage({ params }: DestinationPageProps) {
  const { name } = await params;
  const destinationName = formatDestinationName(name);

  let initialData: DestinationInitialData | null = null;
  try {
    initialData = await getDestinationData(destinationName);
  } catch (err) {
    console.warn(`[DestinationPage] Server fetch failed for ${destinationName}:`, err);
  }

  return (
    <DestinationPageClient
      destinationName={destinationName}
      initialData={initialData}
    />
  );
}
