
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc, updateDoc, FieldValue, deleteField } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { PriceOverrideData } from '@/lib/types';
import { 
  format, 
  parse, 
  getYear, 
  getMonth, 
  startOfMonth, 
  addMonths, 
  subMonths, 
  isBefore, 
  startOfToday, 
  isValid, // Ensure isValid is imported
  eachDayOfInterval
} from 'date-fns';
import type { DateRange } from "react-day-picker";
import { Loader2, ChevronLeft, ChevronRight, DollarSign, Tag } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface PriceOverrideCalendarProps {
  accommodationId: string;
  ownerId: string;
  basePricePerNight: number;
}

export function PriceOverrideCalendar({ accommodationId, ownerId, basePricePerNight }: PriceOverrideCalendarProps) {
  const { toast } = useToast();
  const today = startOfToday();

  const [currentDisplayMonth, setCurrentDisplayMonth] = useState<Date>(startOfMonth(today));
  const [selectedRange, setSelectedRange] = useState<DateRange | undefined>(undefined);
  const [priceAdjustments, setPriceAdjustments] = useState<Record<string, number>>({}); // Stores "YYYY-MM-DD": adjustmentAmount
  const [adjustmentInput, setAdjustmentInput] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  const fetchPriceOverrides = useCallback(async (monthToFetch: Date) => {
    if (!accommodationId || !ownerId) return;
    setIsLoading(true);
    
    const year = getYear(monthToFetch);
    const month = getMonth(monthToFetch) + 1; // 1-12
    const docId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;
    
    const newAdjustments: Record<string, number> = {};

    try {
      const docSnap = await getDoc(doc(db, 'priceOverrides', docId));
      if (docSnap.exists()) {
        const data = docSnap.data() as PriceOverrideData;
        if (data.priceAdjustments) {
          Object.entries(data.priceAdjustments).forEach(([dayOfMonth, adjustment]) => {
            const fullDateStr = `${data.year}-${String(data.month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
            if (isValid(parse(fullDateStr, 'yyyy-MM-dd', new Date()))) {
              newAdjustments[fullDateStr] = adjustment;
            }
          });
        }
      }
      setPriceAdjustments(newAdjustments);
    } catch (error) {
      console.error("Error fetching price overrides:", error);
      toast({ title: "Error", description: "Could not load price override data.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [accommodationId, ownerId, toast]);

  useEffect(() => {
    fetchPriceOverrides(currentDisplayMonth);
  }, [currentDisplayMonth, fetchPriceOverrides]);

  const handlePriceOperation = async (remove: boolean = false) => {
    if (!selectedRange || !selectedRange.from) {
      toast({ title: "No date range selected", description: "Please select a start and end date.", variant: "default" });
      return;
    }
    const adjustmentAmount = parseInt(adjustmentInput, 10);
    if (!remove && isNaN(adjustmentAmount)) {
        toast({ title: "Invalid Amount", description: "Please enter a valid number for the price adjustment.", variant: "destructive" });
        return;
    }
    if (!ownerId) {
        toast({ title: "Error", description: "Owner ID is missing.", variant: "destructive" });
        return;
    }
    setIsLoading(true);

    const rangeStart = selectedRange.from;
    const rangeEnd = selectedRange.to || selectedRange.from;

    const datesToProcess = eachDayOfInterval({ start: rangeStart, end: rangeEnd });
    const updatesByMonthDoc: Record<string, { year: number, month: number, adjustmentsToApply: Record<string, any> }> = {};

    datesToProcess.forEach(date => {
      const y = getYear(date);
      const m = getMonth(date) + 1;
      const dStr = format(date, "dd");
      const monthDocId = `${accommodationId}_${y}-${String(m).padStart(2, '0')}`;

      if (!updatesByMonthDoc[monthDocId]) {
        updatesByMonthDoc[monthDocId] = { year: y, month: m, adjustmentsToApply: {} };
      }
      if (remove) {
        updatesByMonthDoc[monthDocId].adjustmentsToApply[`priceAdjustments.${dStr}`] = deleteField();
      } else {
        updatesByMonthDoc[monthDocId].adjustmentsToApply[`priceAdjustments.${dStr}`] = adjustmentAmount;
      }
    });

    try {
      for (const [docId, { year, month, adjustmentsToApply }] of Object.entries(updatesByMonthDoc)) {
        const priceOverrideDocRef = doc(db, 'priceOverrides', docId);
        const docSnap = await getDoc(priceOverrideDocRef);

        if (docSnap.exists()) {
          await updateDoc(priceOverrideDocRef, adjustmentsToApply);
        } else if (!remove) { 
          const adjustmentsToSet: Record<string, number> = {};
          Object.entries(adjustmentsToApply).forEach(([path, value]) => {
            const dayKey = path.split('.')[1];
            if (value !== deleteField()) {
                 adjustmentsToSet[dayKey] = value as number;
            }
          });
          if (Object.keys(adjustmentsToSet).length > 0) {
            await setDoc(priceOverrideDocRef, {
              accommodationId,
              ownerId,
              year,
              month,
              priceAdjustments: adjustmentsToSet,
            });
          }
        }
      }
      const actionText = remove ? "removed" : `set to ${adjustmentAmount >= 0 ? '+' : ''}${adjustmentAmount}`;
      toast({ title: "Success", description: `Price adjustments for selected dates have been ${actionText}.` });
      setSelectedRange(undefined);
      setAdjustmentInput("");
      await fetchPriceOverrides(currentDisplayMonth);
    } catch (error) {
      console.error("Error updating price overrides:", error);
      toast({ title: "Error", description: "Could not update price overrides.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };
  
  const isSameDayPredicate = (date1: Date, date2: Date | undefined): boolean => {
    if (!date2) return false;
    return date1.getFullYear() === date2.getFullYear() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getDate() === date2.getDate();
  };

  const dayContent = (day: Date) => {
    if (!isValid(day)) {
      console.warn("Invalid date passed to dayContent in PriceOverrideCalendar:", day);
      return <div className="relative w-full h-full flex items-center justify-center p-0.5 text-destructive">!</div>;
    }
    const formattedDay = format(day, "yyyy-MM-DD");
    const adjustment = priceAdjustments[formattedDay];
    const isSelected = selectedRange?.from && (
      isSameDayPredicate(day, selectedRange.from) ||
      (selectedRange.to && day > selectedRange.from && day < selectedRange.to) ||
      isSameDayPredicate(day, selectedRange.to)
    );
    
    let bgColorClass = "";
    if (adjustment !== undefined) {
        bgColorClass = adjustment > 0 ? "bg-green-200/70 dark:bg-green-700/70" : "bg-red-200/70 dark:bg-red-700/70";
    }
    if (isSelected) {
        // More specific selected styling: blue if no adjustment, green/red tint if there IS an adjustment
        if (adjustment === undefined) {
            bgColorClass = "bg-blue-200/70 dark:bg-blue-700/70";
        } else {
            bgColorClass = adjustment > 0 ? "bg-green-300/80 dark:bg-green-600/80" : "bg-red-300/80 dark:bg-red-600/80";
        }
    }
    
    return (
      <div className={cn("relative w-full h-full flex flex-col items-center justify-center p-0.5", isBefore(day, today) && "opacity-60")}>
        <span className={cn("absolute inset-0 opacity-70 z-0", bgColorClass, isSelected && "ring-1 ring-primary ring-inset")}></span>
        <span className="relative z-10 text-xs">{format(day, "d")}</span>
        {adjustment !== undefined && (
            <span className={cn(
                "relative z-10 text-[0.6rem] leading-tight font-medium",
                adjustment > 0 ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300"
            )}>
                {adjustment > 0 ? `+${adjustment}` : adjustment}
            </span>
        )}
      </div>
    );
  };

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl">Set Price Adjustments</CardTitle>
        <CardDescription>
          Select a date range, enter a price adjustment (e.g., 20 for +$20, -15 for -$15), and apply. 
          The base price for this accommodation is ${basePricePerNight}/night.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-6">
        <div className="flex items-center justify-center gap-2 w-full max-w-md">
          <Button variant="outline" size="icon" onClick={() => setCurrentDisplayMonth(subMonths(currentDisplayMonth, 1))} disabled={isLoading}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-lg font-semibold w-40 text-center">
            {format(currentDisplayMonth, "MMMM yyyy")}
          </span>
          <Button variant="outline" size="icon" onClick={() => setCurrentDisplayMonth(addMonths(currentDisplayMonth, 1))} disabled={isLoading}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {isLoading && !Object.keys(priceAdjustments).length && ( // Show loader only if no adjustments are loaded yet
          <div className="flex items-center justify-center py-10 h-full w-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="ml-3 text-muted-foreground">Loading pricing rules...</p>
          </div>
        )}
        
        <Calendar
          month={currentDisplayMonth}
          onMonthChange={setCurrentDisplayMonth}
          mode="range"
          selected={selectedRange}
          onSelect={setSelectedRange}
          disabled={(date) => isBefore(date, today)}
          components={{ DayContent: dayContent }}
          numberOfMonths={1}
          className="rounded-md border shadow-md p-4"
        />
        

        <div className="w-full max-w-md space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label htmlFor="start-date-price-display" className="text-sm font-medium">Selected Start Date</Label>
                    <Input 
                        id="start-date-price-display" 
                        readOnly 
                        value={selectedRange?.from ? format(selectedRange.from, "PPP") : "Not selected"}
                        className="mt-1 bg-muted/30"
                    />
                </div>
                <div>
                    <Label htmlFor="end-date-price-display" className="text-sm font-medium">Selected End Date</Label>
                    <Input 
                        id="end-date-price-display" 
                        readOnly 
                        value={selectedRange?.to ? format(selectedRange.to, "PPP") : (selectedRange?.from ? format(selectedRange.from, "PPP") : "Not selected")}
                        className="mt-1 bg-muted/30"
                    />
                </div>
            </div>
            <div>
                <Label htmlFor="price-adjustment-amount" className="text-sm font-medium">Price Adjustment Amount ($)</Label>
                <div className="relative mt-1">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        id="price-adjustment-amount"
                        type="number"
                        placeholder="e.g., 20 or -10"
                        value={adjustmentInput}
                        onChange={(e) => setAdjustmentInput(e.target.value)}
                        className="pl-9"
                        disabled={isLoading}
                    />
                </div>
                 <p className="text-xs text-muted-foreground mt-1">Enter a positive value to increase the price, negative to decrease.</p>
            </div>
           <div className="flex gap-4">
            <Button 
                onClick={() => handlePriceOperation(false)} 
                disabled={isLoading || !selectedRange?.from || adjustmentInput.trim() === ""}
                className="w-full bg-primary hover:bg-primary/90 flex items-center"
            >
                {isLoading ? <Loader2 className="animate-spin mr-2"/> : <Tag className="mr-2 h-4 w-4" />}
                Apply Adjustment
            </Button>
            <Button 
                onClick={() => handlePriceOperation(true)} 
                disabled={isLoading || !selectedRange?.from}
                variant="outline"
                className="w-full"
            >
                {isLoading && <Loader2 className="animate-spin mr-2"/>}
                Remove Adjustment
            </Button>
           </div>
        </div>
      </CardContent>
    </Card>
  );
}
