
'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Business } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Loader2, Search } from 'lucide-react';
import Image from 'next/image';

function BusinessCard({ business }: { business: Business }) {
    const rawUrl = business.imageUrls && business.imageUrls.length > 0 ? business.imageUrls[0] : null;
    const imageUrl = (rawUrl && rawUrl.startsWith('http')) 
        ? rawUrl 
        : 'https://picsum.photos/600/400';

    return (
        <Card className="overflow-hidden shadow-lg hover:shadow-xl transition-shadow duration-300">
            <div className="relative h-48 w-full">
                <Image 
                    src={imageUrl} 
                    alt={business.name} 
                    fill 
                    style={{ objectFit: 'cover' }} 
                    data-ai-hint="business exterior"
                />
            </div>
            <CardContent className="p-4">
                <h3 className="text-xl font-semibold text-primary-foreground hover:text-primary">{business.name}</h3>
                <p className="text-sm text-muted-foreground mt-1 capitalize">{business.type.join(', ')}</p>
                <p className="text-sm text-muted-foreground mt-2">{business.description}</p>
            </CardContent>
        </Card>
    );
}

const synonymMap: Record<string, string[]> = {
    "hotel": ["resort", "resorts", "accommodations", "accommodation", "lodging", "inn", "motel"],
    "food": ["restaurant", "cafe", "eatery", "dining", "bistro"],
    "bar": ["pub", "lounge", "nightclub"],
    "shop": ["store", "boutique", "market", "gift shop"],
};

// Function to find all related terms for a given search query
const getSearchTerms = (query: string): string[] => {
    const lowercasedQuery = query.toLowerCase();
    const terms = [lowercasedQuery]; // Always include the original query

    for (const key in synonymMap) {
        // If the query is a key or a value in a synonym list
        if (key === lowercasedQuery || synonymMap[key].includes(lowercasedQuery)) {
            terms.push(key, ...synonymMap[key]);
            break; // Stop after finding the first matching group
        }
    }
    // Return a unique set of terms
    return Array.from(new Set(terms));
};


export default function DestinationPage() {
    const params = useParams();
    const destinationName = useMemo(() => {
        const name = params.name as string;
        return name ? name.replace(/-/g, ' ') : '';
    }, [params.name]);

    const [businesses, setBusinesses] = useState<Business[]>([]);
    const [filteredBusinesses, setFilteredBusinesses] = useState<Business[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if (!destinationName) return;

        const fetchBusinesses = async () => {
            setIsLoading(true);
            try {
                const businessesRef = collection(db, 'businesses');
                const q = query(businessesRef, where('place', '==', destinationName));
                const querySnapshot = await getDocs(q);
                const fetchedBusinesses: Business[] = [];
                querySnapshot.forEach((doc) => {
                    fetchedBusinesses.push({ id: doc.id, ...doc.data() } as Business);
                });
                setBusinesses(fetchedBusinesses);
                setFilteredBusinesses(fetchedBusinesses);
            } catch (error) {
                console.error("Error fetching businesses:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchBusinesses();
    }, [destinationName]);

    useEffect(() => {
        if (searchTerm.trim() === '') {
            setFilteredBusinesses(businesses);
            return;
        }

        const searchTerms = getSearchTerms(searchTerm);
        
        const filteredData = businesses.filter(item => {
            const businessText = [
                item.name.toLowerCase(),
                item.description.toLowerCase(),
                ...item.type.map(t => t.toLowerCase())
            ].join(' ');

            // Check if any of the search terms (including synonyms) are present
            return searchTerms.some(term => businessText.includes(term));
        });

        setFilteredBusinesses(filteredData);
    }, [searchTerm, businesses]);

    return (
        <div className="flex flex-col min-h-screen bg-background">
            <AppHeader />
            <main className="flex-grow container mx-auto px-4 py-8">
                <div className="text-center mb-8">
                    <h1 className="text-4xl font-bold tracking-tight">Explore {destinationName}</h1>
                    <p className="mt-2 text-lg text-muted-foreground">Discover the best places to eat, stay, and visit.</p>
                </div>

                <div className="relative mb-8 max-w-2xl mx-auto">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input
                        type="text"
                        placeholder="What are you looking for?"
                        className="pl-10 w-full text-base"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                
                {isLoading ? (
                    <div className="flex justify-center items-center py-10">
                        <Loader2 className="h-12 w-12 animate-spin text-primary" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredBusinesses.length > 0 ? (
                            filteredBusinesses.map(business => (
                                <BusinessCard key={business.id} business={business} />
                            ))
                        ) : (
                            <p className="text-muted-foreground col-span-full text-center">No businesses found matching your search.</p>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
