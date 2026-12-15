
"use client";

import { useEffect, useState, useMemo } from 'react';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Business } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, LabelList } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import { Loader2, Building, Link2, Unlink } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface BusinessStats {
  total: number;
  claimed: number;
  unclaimed: number;
  byType: { [key: string]: number };
}

export function SystemAnalytics() {
  const [stats, setStats] = useState<BusinessStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const q = query(collection(db, 'businesses'));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const businesses = querySnapshot.docs.map(doc => doc.data() as Business);
      
      const total = businesses.length;
      const claimed = businesses.filter(b => b.claimed).length;
      const byType: { [key: string]: number } = {};

      businesses.forEach(business => {
        business.type.forEach(t => {
          const typeCapitalized = t.charAt(0).toUpperCase() + t.slice(1);
          byType[typeCapitalized] = (byType[typeCapitalized] || 0) + 1;
        });
      });

      setStats({
        total,
        claimed,
        unclaimed: total - claimed,
        byType,
      });
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching business analytics: ", error);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const chartData = useMemo(() => {
    if (!stats) return [];
    return Object.entries(stats.byType)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [stats]);

  const handleBarClick = (data: any) => {
    if (data && data.name) {
      const typeSlug = data.name.toLowerCase().replace(/\s+/g, '-');
      router.push(`/superuser/business-type/${encodeURIComponent(typeSlug)}`);
    }
  };

  if (isLoading) {
    return (
        <Card className="mb-12">
            <CardHeader>
                <CardTitle>System Analytics</CardTitle>
                <CardDescription>An overview of all business listings in the directory.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-center h-48">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
                <p className="ml-4 text-muted-foreground">Loading analytics...</p>
            </CardContent>
        </Card>
    );
  }

  if (!stats) {
    return (
        <Card className="mb-12">
             <CardHeader>
                <CardTitle>System Analytics</CardTitle>
                <CardDescription>An overview of all business listings in the directory.</CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-destructive">Could not load business analytics data.</p>
            </CardContent>
        </Card>
    );
  }

  return (
    <Card className="mb-12 shadow-lg">
        <CardHeader>
            <CardTitle>System Analytics</CardTitle>
            <CardDescription>An overview of all business listings in the directory.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Total Businesses</CardTitle>
                        <Building className="h-5 w-5 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold">{stats.total}</div>
                    </CardContent>
                </Card>
                <Card>
                     <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Claimed</CardTitle>
                        <Link2 className="h-5 w-5 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold">{stats.claimed}</div>
                        <p className="text-xs text-muted-foreground">
                            {stats.total > 0 ? `${((stats.claimed / stats.total) * 100).toFixed(1)}%` : '0%'} of total
                        </p>
                    </CardContent>
                </Card>
                 <Card>
                     <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Unclaimed</CardTitle>
                        <Unlink className="h-5 w-5 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold">{stats.unclaimed}</div>
                         <p className="text-xs text-muted-foreground">
                            {stats.total > 0 ? `${((stats.unclaimed / stats.total) * 100).toFixed(1)}%` : '0%'} of total
                        </p>
                    </CardContent>
                </Card>
            </div>
            
            <h3 className="text-lg font-semibold mb-4">Business Types Distribution</h3>
            {chartData.length > 0 ? (
                 <div style={{ height: `${Math.max(250, chartData.length * 35)}px` }}>
                    <ChartContainer
                        config={{
                            count: {
                                label: 'Count',
                                color: 'hsl(var(--primary))',
                            },
                        }}
                    >
                    <BarChart
                        data={chartData}
                        margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                        layout="vertical"
                        onClick={(props) => handleBarClick(props?.activePayload?.[0]?.payload)}
                    >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <YAxis 
                            dataKey="name" 
                            type="category"
                            tickLine={false}
                            axisLine={false}
                            width={120}
                            style={{fontSize: '12px'}}
                            interval={0}
                        />
                        <XAxis dataKey="count" type="number" hide />
                        <Tooltip 
                            cursor={{ fill: 'hsl(var(--muted))' }}
                            content={<ChartTooltipContent />}
                        />
                        <Bar dataKey="count" fill="var(--color-count)" radius={4} className="cursor-pointer">
                            <LabelList dataKey="count" position="right" offset={8} className="fill-foreground" fontSize={12} />
                        </Bar>
                    </BarChart>
                    </ChartContainer>
                </div>
            ) : (
                <p className="text-muted-foreground">No business type data to display.</p>
            )}

        </CardContent>
    </Card>
  );
}
