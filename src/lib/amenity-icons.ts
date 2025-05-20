
import type { Amenity } from './types';
import { Leaf, Waves, Wifi, ParkingCircle, Sun, Mountain, CookingPot, Refrigerator, Tv, Coffee, LucideIcon, ThermometerSun, Utensils, ShowerHead, Lamp, Sofa,树, PawPrint, Snowflake } from 'lucide-react';

// Comprehensive map of amenity names to Lucide icons
export const amenityIconMap: Record<string, LucideIcon> = {
  'WiFi': Wifi,
  'Beach Access': Waves,
  'Eco-Friendly': Leaf,
  'Private Balcony': Sun, // Using Sun as a generic outdoor/view icon
  'Kitchenette': CookingPot,
  'Full Kitchen': Utensils,
  'Forest Trails': Mountain,
  'Parking': ParkingCircle,
  'Refrigerator': Refrigerator,
  'Lagoon Access': Waves,
  'Sun Deck': Sun,
  'TV': Tv,
  'Coffee Maker': Coffee,
  'Mountain View': Mountain,
  'Fireplace': ThermometerSun, // More specific for warmth
  'Jacuzzi': ShowerHead, // Or Waves, depending on context
  'Air Conditioning': Snowflake,
  'Heating': ThermometerSun,
  'Washer': Lamp, // Placeholder, consider a more specific icon if available or custom
  'Dryer': Lamp, // Placeholder
  'Workspace': Sofa, // Placeholder for a desk/work area
  'Pool': Waves,
  'Hot Tub': ThermometerSun, // Placeholder, could be Waves too
  'Pet Friendly': PawPrint,
  // Add more mappings as needed
};

export function mapStoredAmenities(storedAmenities: Array<{ name: string }>): Amenity[] {
  return storedAmenities.map(sa => {
    const icon = amenityIconMap[sa.name] || Leaf; // Default to Leaf icon if no specific match
    return { name: sa.name, icon };
  });
}
