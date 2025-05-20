
import type { Accommodation } from './types';
// Icons are now mapped in amenity-icons.ts, so not directly imported here for the data structure itself.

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
    title: 'Luxurious villa with stunning ocean views and private balcony.', // formerly description
    description: 'Indulge in the ultimate coastal getaway at Sunset Serenity Villa. This exquisite villa offers panoramic ocean views, a spacious private balcony perfect for watching sunsets, and direct beach access. Inside, you\'ll find modern amenities, a fully equipped kitchen, and elegantly appointed bedrooms. Ideal for couples or small families seeking a tranquil escape.', // formerly longDescription
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=beach villa',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=ocean view',
      'https://placehold.co/600x400.png?data-ai-hint=villa interior',
      'https://placehold.co/600x400.png?data-ai-hint=sunset beach',
    ],
    amenities: [
      { name: 'WiFi' },
      { name: 'Beach Access' },
      { name: 'Eco-Friendly' },
      { name: 'Private Balcony' },
      { name: 'Kitchenette' },
      { name: 'Air Conditioning' },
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
    title: 'Cozy and sustainable cabin nestled in the heart of the forest.', // formerly description
    description: 'Escape to nature in our Eco Harmony Cabin. Built with sustainable materials and powered by solar energy, this cozy cabin offers a unique retreat. Enjoy hiking trails right from your doorstep, listen to the sounds of the forest, and unwind in a peaceful, eco-conscious environment. Features a comfortable queen bed, kitchenette, and a charming porch.', // formerly longDescription
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=forest cabin',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=cabin interior',
      'https://placehold.co/600x400.png?data-ai-hint=redwood trail',
    ],
    amenities: [
      { name: 'WiFi' },
      { name: 'Eco-Friendly' },
      { name: 'Forest Trails' },
      { name: 'Parking' },
      { name: 'Refrigerator' },
      { name: 'Heating' },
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
    title: 'Charming overwater bungalow with direct lagoon access.', // formerly description
    description: 'Experience the magic of staying above the crystal-clear waters of Coral Lagoon. Our Lagoon Breeze Bungalow offers direct access to snorkeling and swimming, a private deck with sun loungers, and breathtaking views. The interior is thoughtfully designed with local crafts and provides a comfortable and romantic setting.', // formerly longDescription
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=overwater bungalow',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=lagoon view',
      'https://placehold.co/600x400.png?data-ai-hint=bungalow interior',
      'https://placehold.co/600x400.png?data-ai-hint=tropical water',
    ],
    amenities: [
      { name: 'WiFi' },
      { name: 'Lagoon Access' },
      { name: 'Sun Deck' },
      { name: 'TV' },
      { name: 'Coffee Maker' },
      { name: 'Air Conditioning' },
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
    title: 'Elegant suite offering panoramic mountain views and fireplace.', // formerly description
    description: 'Find peace and tranquility at our Mountain View Retreat. This luxurious suite features large windows framing stunning mountain vistas, a cozy fireplace, and a private jacuzzi tub. Perfect for a romantic getaway or a solo trip to reconnect with nature. Enjoy the crisp mountain air and nearby hiking opportunities.', // formerly longDescription
    thumbnailImage: 'https://placehold.co/300x200.png?data-ai-hint=mountain suite',
    images: [
      'https://placehold.co/600x400.png?data-ai-hint=suite interior',
      'https://placehold.co/600x400.png?data-ai-hint=alpine view',
    ],
    amenities: [
      { name: 'WiFi' },
      { name: 'Mountain View' },
      { name: 'Fireplace' },
      { name: 'Jacuzzi' },
      { name: 'Eco-Friendly' },
      { name: 'Heating' },
    ],
    availability: [ {startDate: "2025-01-01", endDate: "2025-12-31"}]
  }
];
