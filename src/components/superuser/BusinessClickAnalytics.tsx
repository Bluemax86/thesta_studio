
"use client";

import { useEffect, useState, useMemo } from 'react';
import { collection, onSnapshot, query, where, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Business } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, Legend, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import { Loader2, Activity, BarChart2 } from 'lucide-react';
import { format, subDays, startOfDay, parseISO } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


interface BusinessClick {
    businessId: string;
    clickedAt: Timestamp;
}

interface ClickStats {
    byType: { [key: string]: number };
    byDay: { [key: string]: number };
}

export function BusinessClickAnalytics() {
  const [stats, setStats] = useState<ClickStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dateRange, setDateRange] = useState<number>(30);

  useEffect(() => {
    setIsLoading(true);
    const startDate = startOfDay(subDays(new Date(), dateRange - 1));
    
    const clicksQuery = query(
        collection(db, 'businessAnalytics'), 
        where('clickedAt', '>=', startDate)
    );
    
    const businessesQuery = query(collection(db, 'businesses'));

    let clicksUnsubscribe: (() => void) | null = null;
    let businessesUnsubscribe: (() => void) | null = null;

    let clicksData: BusinessClick[] | null = null;
    let businessesData: Business[] | null = null;
    
    const processData = () => {
        if (clicksData === null || businessesData === null) return;

        const businessMap = new Map(businessesData.map(b => [b.id, b]));
        const byType: { [key: string]: number } = {};
        const byDay: { [key: string]: number } = {};
        
        for (let i = 0; i < dateRange; i++) {
            const day = format(subDays(new Date(), i), 'yyyy-MM-dd');
            byDay[day] = 0;
        }

        clicksData.forEach(click => {
            // Clicks by day
            const dayKey = format(click.clickedAt.toDate(), 'yyyy-MM-dd');
            if (dayKey in byDay) {
                byDay[dayKey] = (byDay[dayKey] || 0) + 1;
            }

            // Clicks by type
            const business = businessMap.get(click.businessId);
            if (business && Array.isArray(business.type)) {
                business.type.forEach(t => {
                    const typeCapitalized = t.charAt(0).toUpperCase() + t.slice(1);
                    byType[typeCapitalized] = (byType[typeCapitalized] || 0) + 1;
                });
            }
        });
        
        setStats({ byType, byDay });
        setIsLoading(false);
    };

    clicksUnsubscribe = onSnapshot(clicksQuery, (snapshot) => {
        clicksData = snapshot.docs.map(doc => doc.data() as BusinessClick);
        processData();
    }, (error) => {
        console.error("Error fetching click analytics: ", error);
        setIsLoading(false);
    });
    
    businessesUnsubscribe = onSnapshot(businessesQuery, (snapshot) => {
        businessesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Business);
        processData();
    }, (error) => {
        console.error("Error fetching businesses for analytics: ", error);
        setIsLoading(false);
    });

    return () => {
      if (clicksUnsubscribe) clicksUnsubscribe();
      if (businessesUnsubscribe) businessesUnsubscribe();
    };
  }, [dateRange]);

  const typeChartData = useMemo(() => {
    if (!stats) return [];
    return Object.entries(stats.byType)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10); // Top 10
  }, [stats]);
  
  const timeChartData = useMemo(() => {
    if (!stats) return [];
    return Object.entries(stats.byDay)
        .map(([date, clicks]) => ({ date, clicks }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [stats]);

  if (isLoading) {
    return (
        <Card className="mb-12">
            <CardHeader>
                <CardTitle className="flex items-center"><Activity className="mr-3 h-6 w-6" />Business Click Analytics</CardTitle>
                <CardDescription>Clicks over the last {dateRange} days.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-center h-64">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="ml-4 text-muted-foreground">Loading click data...</p>
            </CardContent>
        </Card>
    );
  }
  
  if (!stats) {
    return null; // Or some error state
  }

  return (
    <Card className="mb-12 shadow-lg">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
                <CardTitle className="flex items-center"><Activity className="mr-3 h-6 w-6" />Business Click Analytics</CardTitle>
                <CardDescription>User engagement with business listings over the last {dateRange} days.</CardDescription>
            </div>
            <div className="w-full sm:w-auto">
                <Select
                    value={String(dateRange)}
                    onValueChange={(value) => setDateRange(Number(value))}
                >
                    <SelectTrigger className="w-full sm:w-[180px]">
                        <SelectValue placeholder="Select date range" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="30">Last 30 days</SelectItem>
                        <SelectItem value="60">Last 60 days</SelectItem>
                        <SelectItem value="90">Last 90 days</SelectItem>
                        <SelectItem value="120">Last 120 days</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-10">
        <div>
          <h3 className="text-lg font-semibold mb-4 flex items-center"><BarChart2 className="mr-2 h-5 w-5 text-primary" />Top 10 Clicked Business Types</h3>
          {typeChartData.length > 0 ? (
            <ChartContainer config={{ count: { label: 'Clicks', color: 'hsl(var(--accent))' } }} className="h-[300px] w-full">
              <BarChart data={typeChartData} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} tickMargin={10} axisLine={false} style={{ fontSize: '12px' }} />
                <YAxis allowDecimals={false} />
                <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} content={<ChartTooltipContent />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={4} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-muted-foreground text-center py-10">No click data found for business types in the last {dateRange} days.</p>
          )}
        </div>
        
        <div>
            <h3 className="text-lg font-semibold mb-4 flex items-center"><Activity className="mr-2 h-5 w-5 text-primary"/>Clicks Over Time</h3>
            {timeChartData.length > 0 ? (
                <ChartContainer config={{ clicks: { label: 'Clicks', color: 'hsl(var(--primary))' } }} className="h-[300px] w-full">
                    <LineChart data={timeChartData} accessibilityLayer>
                        <CartesianGrid vertical={false} />
                        <XAxis
                            dataKey="date"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            tickFormatter={(value) => format(parseISO(value), 'MMM d')}
                            style={{ fontSize: '12px' }}
                        />
                        <YAxis allowDecimals={false} />
                        <Tooltip content={<ChartTooltipContent />} />
                        <Legend />
                        <Line type="monotone" dataKey="clicks" stroke="var(--color-clicks)" strokeWidth={2} dot={false} />
                    </LineChart>
                </ChartContainer>
            ) : (
                 <p className="text-muted-foreground text-center py-10">No click data found for the last {dateRange} days.</p>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
