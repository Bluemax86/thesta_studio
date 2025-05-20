import type { Accommodation } from './types';
import { Leaf, Waves, Wifi, Users, ParkingCircle, Sun, Mountain, CookingPot, Refrigerator, Tv, Coffee } from 'lucide-react';

export const mockAccommodations: Accommodation[] = [
  {
    id: '1',
    name: 'Sunset Serenity Villa',
    type: 'Villa',
    location: 'West Beach',
    pricePerNight: 250,
    rating: 4.8,
    reviewsCount: 120,
    maxGuests: 4,
    description: 'Luxurious villa with stunning ocean views and private balcony.',
    longDescription: 'Indulge in the ultimate coastal getaway at Sunset Serenity Villa. This exquisite villa offers panoramic ocean views, a spacious private balcony perfect for watching sunsets, and direct beach access. Inside, you\'ll find modern amenities, a fully equipped kitchen, and elegantly appointed bedrooms. Ideal for couples or small families seeking a tranquil escape.',
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=beach villa',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=ocean view',
      'https://placehold.co/600x400.png?data-ai-hint=villa interior',
      'https://placehold.co/600x400.png?data-ai-hint=sunset beach',
    ],
    amenities: [
      { name: 'WiFi', icon: Wifi },
      { name: '4 Guests', icon: Users },
      { name: 'Beach Access', icon: Waves },
      { name: 'Eco-Friendly', icon: Leaf },
      { name: 'Private Balcony', icon: Sun },
      { name: 'Kitchenette', icon: CookingPot },
    ],
    availability: [ {startDate: "2025-01-01", endDate: "2025-12-31"}]
  },
  {
    id: '2',
    name: 'Eco Harmony Cabin',
    type: 'Cabin',
    location: 'Redwood Forest',
    pricePerNight: 150,
    rating: 4.5,
    reviewsCount: 85,
    maxGuests: 2,
    description: 'Cozy and sustainable cabin nestled in the heart of the forest.',
    longDescription: 'Escape to nature in our Eco Harmony Cabin. Built with sustainable materials and powered by solar energy, this cozy cabin offers a unique retreat. Enjoy hiking trails right from your doorstep, listen to the sounds of the forest, and unwind in a peaceful, eco-conscious environment. Features a comfortable queen bed, kitchenette, and a charming porch.',
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=forest cabin',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=cabin interior',
      'https://placehold.co/600x400.png?data-ai-hint=redwood trail',
    ],
    amenities: [
      { name: 'WiFi', icon: Wifi },
      { name: '2 Guests', icon: Users },
      { name: 'Eco-Friendly', icon: Leaf },
      { name: 'Forest Trails', icon: Mountain },
      { name: 'Parking', icon: ParkingCircle },
      { name: 'Refrigerator', icon: Refrigerator },
    ],
     availability: [ {startDate: "2025-03-01", endDate: "2025-10-31"}]
  },
  {
    id: '3',
    name: 'Lagoon Breeze Bungalow',
    type: 'Bungalow',
    location: 'Coral Lagoon',
    pricePerNight: 180,
    rating: 4.6,
    reviewsCount: 95,
    maxGuests: 3,
    description: 'Charming overwater bungalow with direct lagoon access.',
    longDescription: 'Experience the magic of staying above the crystal-clear waters of Coral Lagoon. Our Lagoon Breeze Bungalow offers direct access to snorkeling and swimming, a private deck with sun loungers, and breathtaking views. The interior is thoughtfully designed with local crafts and provides a comfortable and romantic setting.',
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=overwater bungalow',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=lagoon view',
      'https://placehold.co/600x400.png?data-ai-hint=bungalow interior',
      'https://placehold.co/600x400.png?data-ai-hint=tropical water',
    ],
    amenities: [
      { name: 'WiFi', icon: Wifi },
      { name: '3 Guests', icon: Users },
      { name: 'Lagoon Access', icon: Waves },
      { name: 'Sun Deck', icon: Sun },
      { name: 'TV', icon: Tv},
      { name: 'Coffee Maker', icon: Coffee}
    ],
    availability: [ {startDate: "2025-02-15", endDate: "2025-11-30"}]
  },
   {
    id: '4',
    name: 'Mountain View Retreat',
    type: 'Suite',
    location: 'Whispering Pines',
    pricePerNight: 220,
    rating: 4.9,
    reviewsCount: 150,
    maxGuests: 2,
    description: 'Elegant suite offering panoramic mountain views and fireplace.',
    longDescription: 'Find peace and tranquility at our Mountain View Retreat. This luxurious suite features large windows framing stunning mountain vistas, a cozy fireplace, and a private jacuzzi tub. Perfect for a romantic getaway or a solo trip to reconnect with nature. Enjoy the crisp mountain air and nearby hiking opportunities.',
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=mountain suite',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=suite interior',
      'https://placehold.co/600x400.png?data-ai-hint=alpine view',
    ],
    amenities: [
      { name: 'WiFi', icon: Wifi },
      { name: '2 Guests', icon: Users },
      { name: 'Mountain View', icon: Mountain },
      { name: 'Fireplace', icon: Sun }, // Using Sun as a proxy for warmth/fireplace
      { name: 'Jacuzzi', icon: Waves }, // Using Waves as a proxy for water/jacuzzi
      { name: 'Eco-Friendly', icon: Leaf }
    ],
    availability: [ {startDate: "2025-01-01", endDate: "2025-12-31"}]
  }
];

// Removed the generic loop that added hints, as they are now specific per accommodation.
// mockAccommodations.forEach(acc => {
//   acc.thumbnailImage = `${acc.thumbnailImage}?data-ai-hint=resort exterior`;
//   acc.images = acc.images.map((img, index) => `${img}?data-ai-hint=resort ${index % 2 === 0 ? 'interior' : 'view'}`);
// });
