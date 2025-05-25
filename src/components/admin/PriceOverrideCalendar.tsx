
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import type { DayContentProps, DateRange } from "react-day-picker";
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc, updateDoc, deleteField, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { PriceOverrideData, PriceAdjustment, PriceAdjustmentType } from '@/lib/types';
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
  isValid,
  eachDayOfInterval,
  isSameDay
} from 'date-fns';
import { Loader2, ChevronLeft, ChevronRight, DollarSign, Percent, Tag } from 'lucide-react';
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
  const [priceAdjustments, setPriceAdjustments] = useState<Record<string, PriceAdjustment>>({}); // Stores "yyyy-MM-dd": PriceAdjustment object
  const [adjustmentInput, setAdjustmentInput] = useState<string>("");
  const [adjustmentType, setAdjustmentType] = useState<PriceAdjustmentType>("fixed");
  const [isLoading, setIsLoading] = useState(false);

  const fetchPriceOverrides = useCallback(async (monthToFetch: Date) => {
    if (!accommodationId || !ownerId) return;
    setIsLoading(true);
    
    const year = getYear(monthToFetch);
    const month = getMonth(monthToFetch) + 1; 
    const docId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;
    
    const newAdjustments: Record<string, PriceAdjustment> = {};

    try {
      const docSnap = await getDoc(doc(db, 'priceOverrides', docId));
      if (docSnap.exists()) {
        const data = docSnap.data() as PriceOverrideData;
        if (data.priceAdjustments) {
          Object.entries(data.priceAdjustments).forEach(([dayOfMonth, adjustmentObj]) => {
            const fullDateStr = `${data.year}-${String(data.month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
            if (isValid(parse(fullDateStr, 'yyyy-MM-dd', new Date()))) {
              newAdjustments[fullDateStr] = adjustmentObj;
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
    const adjustmentValue = parseFloat(adjustmentInput); // Use parseFloat for percentages too
    if (!remove && (isNaN(adjustmentValue) || adjustmentInput.trim() === "")) {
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
        updatesByMonthDoc[monthDocId].adjustmentsToApply[`priceAdjustments.${dStr}`] = {
          type: adjustmentType,
          value: adjustmentValue,
        };
      }
    });

    try {
      const batch = writeBatch(db);
      for (const [docId, { year, month, adjustmentsToApply }] of Object.entries(updatesByMonthDoc)) {
        const priceOverrideDocRef = doc(db, 'priceOverrides', docId);
        const docSnap = await getDoc(priceOverrideDocRef); 

        if (docSnap.exists()) {
          batch.update(priceOverrideDocRef, adjustmentsToApply);
        } else if (!remove) { 
          const adjustmentsToSet: Record<string, PriceAdjustment> = {};
          Object.entries(adjustmentsToApply).forEach(([path, value]) => {
            const dayKey = path.split('.')[1];
            if (value !== deleteField()) {
                 adjustmentsToSet[dayKey] = value as PriceAdjustment;
            }
          });
          if (Object.keys(adjustmentsToSet).length > 0) {
            batch.set(priceOverrideDocRef, {
              accommodationId,
              ownerId,
              year,
              month,
              priceAdjustments: adjustmentsToSet,
            });
          }
        }
      }
      await batch.commit();
      const actionText = remove ? "removed" : `set with type '${adjustmentType}' and value '${adjustmentValue}'`;
      toast({ title: "Success", description: `Price adjustments for selected dates have been ${actionText}.` });
      setSelectedRange(undefined);
      setAdjustmentInput("");
      // setAdjustmentType("fixed"); // Optionally reset type
      await fetchPriceOverrides(currentDisplayMonth);
    } catch (error) {
      console.error("Error updating price overrides:", error);
      toast({ title: "Error", description: "Could not update price overrides.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };
  
  const dayIsSelected = (day: Date): boolean => {
    if (!selectedRange?.from) return false;
    if (selectedRange.to) {
      return !isBefore(day, selectedRange.from) && !isBefore(selectedRange.to, day);
    }
    return isSameDay(day, selectedRange.from);
  };

  const dayContent = (props: DayContentProps) => {
    const { date: day } = props; 

    if (!isValid(day)) {
      console.warn("Invalid date passed to dayContent in PriceOverrideCalendar:", day);
      return <div className="relative w-full h-full flex items-center justify-center p-0.5 text-destructive">!</div>;
    }
    
    const formattedDayString = format(day, "yyyy-MM-dd");
    const adjustment = priceAdjustments[formattedDayString];
    const isPast = isBefore(day, today);
    
    let dayStatusStyle = "";
    let textStyle = "";
    let adjustmentText = "";

    if (adjustment) {
      if (adjustment.type === "fixed") {
        adjustmentText = adjustment.value > 0 ? `+$${adjustment.value}` : `-$${Math.abs(adjustment.value)}`;
        dayStatusStyle = adjustment.value > 0 ? "bg-green-200/70 dark:bg-green-700/70" : "bg-red-200/70 dark:bg-red-700/70";
        textStyle = adjustment.value > 0 ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300";
      } else if (adjustment.type === "percentage") {
        adjustmentText = `${adjustment.value > 0 ? '+' : ''}${adjustment.value}%`;
        dayStatusStyle = adjustment.value > 0 ? "bg-blue-200/70 dark:bg-blue-700/70" : "bg-orange-200/70 dark:bg-orange-700/70";
        textStyle = adjustment.value > 0 ? "text-blue-700 dark:text-blue-300" : "text-orange-700 dark:text-orange-300";
      }
    }

    if (dayIsSelected(day)) {
      if (!adjustment) {
        dayStatusStyle = "bg-primary/20";
      } else if (adjustment.type === "fixed") {
        dayStatusStyle = adjustment.value > 0 ? "bg-green-300/80 dark:bg-green-600/80" : "bg-red-300/80 dark:bg-red-600/80";
        textStyle = adjustment.value > 0 ? "text-green-800 dark:text-green-200" : "text-red-800 dark:text-red-200";
      } else if (adjustment.type === "percentage") {
        dayStatusStyle = adjustment.value > 0 ? "bg-blue-300/80 dark:bg-blue-600/80" : "bg-orange-300/80 dark:bg-orange-600/80";
        textStyle = adjustment.value > 0 ? "text-blue-800 dark:text-blue-200" : "text-orange-800 dark:text-orange-200";
      }
    }
    
    return (
      <div className={cn(
        "relative w-full h-full flex flex-col items-center justify-center p-0.5 rounded-sm text-center", 
        isPast && "opacity-60 cursor-not-allowed",
        dayStatusStyle,
        dayIsSelected(day) && "ring-1 ring-primary ring-inset"
        )}
      >
        <span className={cn("relative z-10 text-xs", textStyle)}>{format(day, "d")}</span>
        {adjustmentText && (
            <span className={cn(
                "relative z-10 text-[0.6rem] leading-tight font-medium",
                textStyle
            )}>
                {adjustmentText}
            </span>
        )}
      </div>
    );
  };

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardDescription>
          Select a date range, choose adjustment type, enter value, and apply.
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

        {isLoading && !Object.keys(priceAdjustments).length && ( 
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
                <Label className="text-sm font-medium">Adjustment Type</Label>
                <RadioGroup
                    value={adjustmentType}
                    onValueChange={(value) => setAdjustmentType(value as PriceAdjustmentType)}
                    className="flex gap-4 mt-1"
                    disabled={isLoading}
                >
                    <div className="flex items-center space-x-2">
                        <RadioGroupItem value="fixed" id="fixed-type" />
                        <Label htmlFor="fixed-type" className="font-normal">Fixed Amount</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                        <RadioGroupItem value="percentage" id="percentage-type" />
                        <Label htmlFor="percentage-type" className="font-normal">Percentage</Label>
                    </div>
                </RadioGroup>
            </div>

            <div>
                <Label htmlFor="price-adjustment-value" className="text-sm font-medium">Price Adjustment</Label>
                <div className="relative mt-1">
                    {adjustmentType === 'fixed' ? (
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    ) : (
                        <Percent className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    )}
                    <Input 
                        id="price-adjustment-value"
                        type="number"
                        placeholder={adjustmentType === 'fixed' ? "e.g., 20 or -10" : "e.g., 10 or -5"}
                        value={adjustmentInput}
                        onChange={(e) => setAdjustmentInput(e.target.value)}
                        className="pl-9"
                        disabled={isLoading}
                    />
                </div>
                 <p className="text-xs text-muted-foreground mt-1">
                    {adjustmentType === 'fixed' 
                        ? "Enter a positive value to increase price, negative to decrease (e.g., 20 for +$20)."
                        : "Enter a positive value to increase price, negative to decrease (e.g., 10 for +10%, -5 for -5%)."}
                 </p>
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
