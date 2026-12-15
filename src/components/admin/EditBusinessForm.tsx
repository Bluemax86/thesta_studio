"use client";
 
import { format } from "date-fns";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";
import * as z from "zod";
import { useState, useEffect, useCallback } from "react";
import { doc, getDoc, updateDoc, collection, query, orderBy, getDocs, serverTimestamp, deleteField } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { db, storage, auth } from "@/lib/firebase";
import type { Business, Place, UserProfile, HoursOfOperation, StagedImageItem } from "@/lib/types";
import { type ParseBusinessInfoOutput } from "@/lib/types";

import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Check, ChevronsUpDown, Trash2, Sparkles, Mic, Voicemail, WandSparkles, Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ImageUploadArea } from "./ImageUploadArea";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Checkbox } from "../ui/checkbox";
import { generateBusinessDescription } from "@/ai/flows/generate-business-description-flow";
import { EnhanceDescriptionDialog } from "./EnhanceDescriptionDialog";
import { VoiceInputDialog } from "./VoiceInputDialog";
import { generateSpeech } from "@/ai/flows/generate-business-audio-flow";
import { playAudio, stopAudio, formatBytes, decode } from "@/ai/utils";


const contactTypeOptions = [
  { value: 'phone', label: 'Phone' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'website', label: 'Website' },
  { value: 'coordinates', label: 'Coordinates' },
];

const manualContactTypeOptions = contactTypeOptions.filter(opt => opt.value !== 'coordinates');

const dailyHoursSchema = z.object({
  enabled: z.boolean().default(false),
  start: z.string(),
  end: z.string(),
});

const hoursModeSchema = z.enum(['daily', 'appointment', 'open_door', 'variable', 'closed', 'checkIn']);

const formSchema = z.object({
  name: z.string().min(3, { message: "Business name must be at least 3 characters." }),
  description: z.string().min(10, { message: "Description must be at least 10 characters." }),
  placeId: z.string().min(1, { message: "Please select a location." }),
  placeName: z.string().optional(),
  types: z.array(z.string()).min(1, { message: "Please select at least one business type." }),
  hoursOfOperation: z.object({
    mode: hoursModeSchema,
    days: z.object({
      monday: dailyHoursSchema,
      tuesday: dailyHoursSchema,
      wednesday: dailyHoursSchema,
      thursday: dailyHoursSchema,
      friday: dailyHoursSchema,
      saturday: dailyHoursSchema,
      sunday: dailyHoursSchema,
    }),
    checkInTime: z.string().optional(),
  }).optional(),
  contactInfo: z.array(z.object({
    type: z.string().min(1, { message: "Type cannot be empty." }),
    value: z.string().min(1, { message: "Value cannot be empty." })
  })).optional(),
  verified: z.boolean().default(false),
});


type EditBusinessFormValues = z.infer<typeof formSchema>;

interface EditBusinessFormProps {
  business: Business;
  onBusinessUpdated: () => void;
  places: Place[];
  userProfile: UserProfile;
}

const defaultHours: HoursOfOperation = {
    mode: 'daily',
    days: {
        monday: { enabled: true, start: '09:00', end: '17:00' },
        tuesday: { enabled: true, start: '09:00', end: '17:00' },
        wednesday: { enabled: true, start: '09:00', end: '17:00' },
        thursday: { enabled: true, start: '09:00', end: '17:00' },
        friday: { enabled: true, start: '09:00', end: '17:00' },
        saturday: { enabled: false, start: '10:00', end: '14:00' },
        sunday: { enabled: false, start: '10:00', end: '14:00' },
    },
    checkInTime: '15:00',
};

export function EditBusinessForm({ business, onBusinessUpdated, places, userProfile }: EditBusinessFormProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  
  const [availableBusinessTypes, setAvailableBusinessTypes] = useState<{ id: string }[]>([]);

  const [popoverOpen, setPopoverOpen] = useState(false);

  const [isEnhanceModalOpen, setIsEnhanceModalOpen] = useState(false);
  const [descriptionToEnhance, setDescriptionToEnhance] = useState<{ original: string; enhanced: string } | null>(null);
  
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [generatedAudioBase64, setGeneratedAudioBase64] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | undefined>(business?.audioUrl);
  const [audioPlayerState, setAudioPlayerState] = useState<'playing' | 'paused' | 'stopped'>('stopped');
  const [selectedVoice, setSelectedVoice] = useState('Kore'); // Default voice
  const availableVoices = ['Kore', 'Charon', 'Fenrir', 'Puck', 'Zephyr'];

  const [stagedImageItems, setStagedImageItems] = useState<StagedImageItem[]>([]);
  const [primaryImageId, setPrimaryImageId] = useState<string | null>(null);


  const form = useForm<EditBusinessFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: business?.name || "",
      description: business?.description || "",
      placeId: business?.placeId || "",
      placeName: business?.placeName || "",
      types: business?.type || [],
      hoursOfOperation: business?.hoursOfOperation || defaultHours,
      contactInfo: business?.contactInfo || [],
      verified: business?.verified || false,
    },
  });

  const { fields: contactFields, append, remove, replace: replaceContactInfo } = useFieldArray({
    control: form.control,
    name: "contactInfo"
  });
  
  const handleCoordinatesChange = useCallback((coords: { lat: number, lng: number }) => {
    const coordsString = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
    const currentContactInfo = form.getValues('contactInfo') || [];
    const existingCoordsIndex = currentContactInfo.findIndex(field => field.type === 'coordinates');

    if (existingCoordsIndex > -1) {
        const updatedContacts = [...currentContactInfo];
        updatedContacts[existingCoordsIndex] = { ...updatedContacts[existingCoordsIndex], value: coordsString };
        replaceContactInfo(updatedContacts);
    } else {
        append({ type: 'coordinates', value: coordsString });
    }
    form.setValue('name', form.getValues().name, { shouldDirty: true });

  }, [append, form, replaceContactInfo]);


  useEffect(() => {
    async function fetchData() {
        try {
            const businessTypeDocRef = doc(db, 'systemVariables', 'businessType');
            const businessTypeDocSnap = await getDoc(businessTypeDocRef);
            if (businessTypeDocSnap.exists()) {
                const data = businessTypeDocSnap.data();
                 const fetchedTypes = data.type
                    .map((t: { name: string; synonyms: string[] }) => ({ id: t.name }))
                    .sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));
                setAvailableBusinessTypes(fetchedTypes);
            }

        } catch (error) {
            console.error("Error fetching form data:", error);
            toast({ title: "Error", description: "Could not load business types.", variant: "destructive" });
        }
    }
    fetchData();
  }, [toast]);
  
  useEffect(() => {
    if (business && places.length > 0) {
        form.reset({
            name: business.name,
            description: business.description,
            placeId: business.placeId,
            placeName: business.placeName,
            types: business.type,
            hoursOfOperation: business.hoursOfOperation || defaultHours,
            contactInfo: business.contactInfo || [],
            verified: business.verified || false,
        });
        replaceContactInfo(business.contactInfo || []);
        setAudioUrl(business.audioUrl);
    }
  }, [business, places, form, replaceContactInfo]);
  
  
  // Helper to convert AM/PM to 24-hour format for the input
  const convertTo24Hour = (time12h: string): string => {
    if (!time12h) return '';
    if (!time12h.includes(' ')) return time12h; // Already in 24hr or invalid
    const [time, modifier] = time12h.split(' ');
    let [hours, minutes] = time.split(':');
    if (hours === '12') hours = '00';
    if (modifier.toUpperCase() === 'PM') hours = (parseInt(hours, 10) + 12).toString();
    return `${hours.padStart(2, '0')}:${minutes}`;
  };

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };
  
  const handleEnhanceDescription = async () => {
    const { name, types, description } = form.getValues();
    if (!name || types.length === 0) {
        toast({
            title: "Missing Information",
            description: "Please provide a Business Name and at least one Type before enhancing the description.",
            variant: "destructive"
        });
        return;
    }
    setIsGeneratingDescription(true);
    try {
        const result = await generateBusinessDescription({
            name,
            types,
            currentDescription: description,
        });
        if (result.description) {
            setDescriptionToEnhance({ original: description, enhanced: result.description });
            setIsEnhanceModalOpen(true);
        } else {
            throw new Error("AI did not return a description.");
        }
    } catch (error) {
        console.error("Error enhancing description:", error);
        toast({ title: "AI Enhancement Error", description: String(error), variant: "destructive" });
    } finally {
        setIsGeneratingDescription(false);
    }
  };

  const handleVoiceDataParsed = (data: ParseBusinessInfoOutput) => {
    let changed = false;
    if (data.name) {
      form.setValue('name', data.name, { shouldDirty: true });
      changed = true;
    }
    if (data.description) {
      form.setValue('description', data.description, { shouldDirty: true });
      changed = true;
    }
    if (data.contactInfo && data.contactInfo.length > 0) {
      const manualContacts = data.contactInfo.filter(c => c.type !== 'coordinates');
      if (manualContacts.length > 0) {
        form.setValue('contactInfo', manualContacts, { shouldDirty: true });
        changed = true;
      }
    }
    if (data.hoursOfOperation) {
        const newDays: HoursOfOperation['days'] = { ...(form.getValues('hoursOfOperation.days') || defaultHours.days) };
        let daysChanged = false;
        if (data.hoursOfOperation.days) {
            for (const day of Object.keys(data.hoursOfOperation.days)) {
                const dayData = data.hoursOfOperation.days[day as keyof typeof data.hoursOfOperation.days];
                if (dayData) {
                    daysChanged = true;
                    const isClosed = dayData.enabled === false || (!dayData.open || !dayData.close);
                    newDays[day as keyof HoursOfOperation['days']] = {
                        enabled: !isClosed,
                        start: isClosed ? '' : convertTo24Hour(dayData.open || '09:00'),
                        end: isClosed ? '' : convertTo24Hour(dayData.close || '17:00'),
                    };
                }
            }
        }
        if (daysChanged) {
            form.setValue('hoursOfOperation.days', newDays, { shouldDirty: true });
            changed = true;
        }
        if (data.hoursOfOperation.mode) {
             form.setValue('hoursOfOperation.mode', data.hoursOfOperation.mode, { shouldDirty: true });
             changed = true;
        }
    }
    
    if (changed) {
      toast({ title: "Form Populated", description: "Information from your voice input has been added to the form." });
    } else {
      toast({ title: "No New Information", description: "The AI did not find any new information to add to the form.", variant: "default" });
    }
    setIsVoiceModalOpen(false);
  };
  
  const handleGenerateAudio = async () => {
    const description = form.getValues("description");
    if (!description || description.trim().length < 10) {
      toast({ title: "Description too short", description: "Please provide a longer description to generate audio.", variant: "destructive" });
      return;
    }
    setIsGeneratingAudio(true);
    setGeneratedAudioBase64(null);
    try {
      const audioBase64 = await generateSpeech(description, selectedVoice);
      const audioBytes = decode(audioBase64);
      if (audioBytes.length > 5 * 1024 * 1024) { // 5MB limit
        toast({ title: "Audio File Too Large", description: `Generated audio is ${formatBytes(audioBytes.length)}, which exceeds the 5MB limit. Please shorten the description.`, variant: "destructive", duration: 7000 });
        return;
      }
      setGeneratedAudioBase64(audioBase64);
      setAudioUrl(undefined); // Clear existing URL if new one is generated
      toast({ title: "Audio Generated", description: "The new audio is ready to be saved." });
    } catch (error) {
      console.error("Error generating audio:", error);
      toast({ title: "Audio Generation Failed", description: String(error), variant: "destructive" });
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handlePlayAudio = async () => {
    if (audioPlayerState === 'playing') {
      stopAudio();
      setAudioPlayerState('stopped');
      return;
    }
    const audioToPlay = generatedAudioBase64;
    const audioToPlayUrl = audioUrl;

    if (audioToPlay) {
      try {
        setAudioPlayerState('playing');
        await playAudio(audioToPlay, () => setAudioPlayerState('stopped'));
      } catch (error) {
        console.error("Error playing generated audio:", error);
        toast({ title: "Playback Error", description: "Could not play the generated audio.", variant: "destructive" });
        setAudioPlayerState('stopped');
      }
    } else if (audioToPlayUrl) {
      try {
        setAudioPlayerState('playing');
        const audioElement = new Audio(audioToPlayUrl);
        audioElement.play();
        audioElement.onended = () => setAudioPlayerState('stopped');
      } catch (error) {
         console.error("Error playing existing audio:", error);
        toast({ title: "Playback Error", description: "Could not play the existing audio.", variant: "destructive" });
      }
    }
  };

  useEffect(() => {
    // Cleanup audio on component unmount
    return () => {
      stopAudio();
    };
  }, []);

  const handleImageSelectionChange = (id: string | null, items: StagedImageItem[]) => {
     setPrimaryImageId(id);
     setStagedImageItems(items);
     // Manually mark the form as dirty when image selection changes
     form.setValue('name', form.getValues().name, { shouldDirty: true });
  };

  async function onSubmit(values: EditBusinessFormValues) {
    const currentUser = auth.currentUser;
    if (!currentUser) {
        toast({ title: "Not Authenticated", description: "You must be logged in to perform this action.", variant: "destructive" });
        return;
    }

    if (userProfile.role !== 'superuser' && business.ownerId !== currentUser.uid) {
        toast({ title: "Authorization Error", description: "You are not authorized to update this business.", variant: "destructive" });
        return;
    }

    setIsSaving(true);
    let finalAudioUrl: string | undefined = audioUrl;

    try {
        const uploadedFileUrls = new Map<string, string>();
        for (const item of stagedImageItems.filter(i => i.isNew && i.file)) {
            const timestamp = Date.now();
            const path = `business_images/${business.id}/${timestamp}_${item.file!.name}`;
            const downloadURL = await uploadFile(item.file!, path);
            uploadedFileUrls.set(item.id, downloadURL);
        }
        
        const finalImageUrls: string[] = [];
        const finalItemsInOrder = [...stagedImageItems];
        if (primaryImageId) {
            const primaryIdx = finalItemsInOrder.findIndex(item => item.id === primaryImageId);
            if (primaryIdx > 0) {
                const [primaryItem] = finalItemsInOrder.splice(primaryIdx, 1);
                finalItemsInOrder.unshift(primaryItem);
            }
        }

        finalItemsInOrder.forEach(item => {
            const url = item.isNew ? uploadedFileUrls.get(item.id) : item.originalUrl;
            if (url) finalImageUrls.push(url);
        });

        const existingImageUrls = new Set(business.imageUrls || []);
        const finalUrlSet = new Set(finalImageUrls);
        const imagesToDelete = Array.from(existingImageUrls).filter(url => !finalUrlSet.has(url));

        for (const urlToDelete of imagesToDelete) {
             try {
                if (urlToDelete.includes('placehold.co')) continue;
                await deleteObject(storageRef(storage, urlToDelete));
            } catch (deleteError: any) {
                if (deleteError.code !== 'storage/object-not-found') {
                   console.warn(`Failed to delete image ${urlToDelete}:`, deleteError);
                }
            }
        }

        if (generatedAudioBase64) {
            if (business.audioUrl) {
                try { await deleteObject(storageRef(storage, business.audioUrl)); }
                catch (e) { console.warn("Old audio delete failed", e); }
            }
            const audioPath = `business_audio/${business.id}/promo.wav`;
            const audioRef = storageRef(storage, audioPath);
            const decodedBytes = decode(generatedAudioBase64);
            const audioBlob = new Blob([decodedBytes.slice()], { type: 'audio/wav' });
            
            const uploadResult = await uploadBytes(audioRef, audioBlob);
            finalAudioUrl = await getDownloadURL(uploadResult.ref);
        }

        // Conditionally construct hoursOfOperation
        let hoursOfOpToSave: HoursOfOperation | undefined;
        if (values.hoursOfOperation) {
            if (values.hoursOfOperation.mode === 'checkIn') {
                hoursOfOpToSave = {
                    mode: 'checkIn',
                    checkInTime: values.hoursOfOperation.checkInTime,
                    days: {} as any, // satisfy type, but will be stripped by Firestore if empty
                };
            } else {
                hoursOfOpToSave = values.hoursOfOperation;
            }
        }

        const updatedBusinessData: Partial<Business> = {
            name: values.name,
            description: values.description,
            placeId: values.placeId,
            placeName: values.placeName,
            type: values.types,
            contactInfo: values.contactInfo || [],
            imageUrls: finalImageUrls,
            hoursOfOperation: hoursOfOpToSave,
            verified: values.verified,
            verifiedAt: values.verified ? serverTimestamp() : deleteField(),
            lastUpdated: serverTimestamp(),
        };

        if (finalAudioUrl !== undefined) {
            updatedBusinessData.audioUrl = finalAudioUrl;
        }

        await updateDoc(doc(db, "businesses", business.id), updatedBusinessData);

        toast({ title: "Business Updated!", description: `${values.name} has been successfully updated.` });
        onBusinessUpdated();
        form.reset(values); 
        setGeneratedAudioBase64(null);
        setAudioUrl(finalAudioUrl);

    } catch (error) {
      console.error("[EditBusinessForm] Error updating business:", error);
      toast({ title: "Update Error", description: `Failed to update business: ${error instanceof Error ? error.message : "Unknown error"}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  const hoursMode = form.watch("hoursOfOperation.mode");
  const daysOfWeek: (keyof HoursOfOperation['days'])[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  
  const businessCoords = form.watch('contactInfo')?.find(c => c.type === 'coordinates')?.value;
  let initialMapCoordinates = businessCoords;
  if (!initialMapCoordinates) {
      const currentPlace = places.find(p => p.id === form.watch('placeId'));
      if (currentPlace?.coordinates) {
         initialMapCoordinates = currentPlace.coordinates;
      }
  }

  const canSave = form.formState.isDirty || !!generatedAudioBase64;

  return (
    <>
    <Form {...form}>
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 py-4">
        <>
            <FormField
                control={form.control}
                name="name"
                render={({ field }) => ( 
                    <FormItem>
                        <div className="flex items-center justify-between">
                            <FormLabel>Business Name</FormLabel>
                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    variant="custom"
                                    size="sm"
                                    onClick={() => setIsVoiceModalOpen(true)}
                                    disabled={isSaving || isGeneratingDescription}
                                >
                                  <Mic className="mr-2 h-4 w-4"/>
                                  Edit with Voice
                                </Button>
                                <Button 
                                    type="submit" 
                                    size="sm"
                                    disabled={isSaving || isGeneratingDescription || !auth.currentUser || !canSave}
                                >
                                    {isSaving && <Loader2 className="animate-spin mr-2 h-4 w-4" />}
                                    Save Changes
                                </Button>
                            </div>
                        </div>
                        <FormControl><Input {...field} disabled={isSaving} /></FormControl>
                        <FormMessage />
                    </FormItem> 
                )}
            />
            <FormField
                control={form.control}
                name="verified"
                render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 bg-green-50/10">
                        <FormControl>
                            <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                disabled={isSaving}
                            />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                            <FormLabel className="text-sm font-semibold text-green-600">
                                Verify Business Information
                            </FormLabel>
                            <FormDescription>
                                Check this to confirm that the business details (name, location, hours, contact) are accurate and have been verified.
                                {business.verifiedAt && (
                                    <span className="block mt-1 font-medium text-green-700/80">
                                        Last verified on {format((business.verifiedAt as any).toDate(), 'PPP')}
                                    </span>
                                )}
                            </FormDescription>
                        </div>
                    </FormItem>
                )}
            />
             <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel>Business Description</FormLabel>
                      <div className="flex items-center gap-2">
                          <Button 
                            type="button" 
                            variant="custom" 
                            size="sm"
                            onClick={handleEnhanceDescription}
                            disabled={isGeneratingDescription || isSaving}
                          >
                              {isGeneratingDescription ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Sparkles className="mr-2 h-4 w-4"/>}
                              Enhance
                          </Button>
                      </div>
                    </div>
                    <FormControl>
                        <Textarea placeholder="Tell us about your business..." {...field} disabled={isSaving || isGeneratingDescription} rows={4}/>
                    </FormControl>
                     <FormDescription>
                        Select an AI voice and use Generate Audio to create an audio file of your description. This will be played when customers view your business.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-2">
                <div className="flex-shrink-0">
                    <Select onValueChange={setSelectedVoice} defaultValue={selectedVoice}>
                        <SelectTrigger className="w-[180px]">
                            <Voicemail className="mr-2 h-4 w-4" />
                            <SelectValue placeholder="Select a voice" />
                        </SelectTrigger>
                        <SelectContent>
                            {availableVoices.map(voice => (
                                <SelectItem key={voice} value={voice}>{voice}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <Button type="button" variant="secondary" onClick={handleGenerateAudio} disabled={isGeneratingAudio}>
                    {isGeneratingAudio ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <WandSparkles className="mr-2 h-4 w-4" />}
                    Generate Audio
                </Button>
                <Button type="button" variant="secondary" onClick={handlePlayAudio} disabled={!generatedAudioBase64 && !audioUrl}>
                    {audioPlayerState === 'playing' ? <Square className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
                    {audioPlayerState === 'playing' ? 'Stop' : 'Play Audio'}
                </Button>
            </div>
            <FormField
                control={form.control}
                name="placeId"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Place / Location</FormLabel>
                    <Select 
                        onValueChange={(value) => { 
                            field.onChange(value);
                            const selectedPlace = places.find(p => p.id === value);
                            if (selectedPlace) {
                                form.setValue('placeName', selectedPlace.place);
                            }
                        }} 
                        value={field.value} 
                        disabled={isSaving}
                    >
                        <FormControl><SelectTrigger><SelectValue placeholder="Select a place" /></SelectTrigger></FormControl>
                        <SelectContent>{places.map((place) => ( <SelectItem key={place.id} value={place.id}>{place.place}</SelectItem> ))}</SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="types"
                render={({ field }) => (
                    <FormItem className="flex flex-col">
                        <FormLabel>Business Types</FormLabel>
                        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                            <PopoverTrigger asChild>
                            <Button variant="outline" role="combobox" className="w-full justify-between h-auto">
                                <div className="flex gap-1 flex-wrap">
                                    {field.value?.length > 0 ? (
                                        availableBusinessTypes.filter(type => field.value.includes(type.id)).map((type) => ( <Badge key={type.id} variant="secondary" className="mr-1 mb-1 capitalize">{type.id}</Badge> ))
                                    ) : ( <span className="font-normal text-muted-foreground">Select types...</span> )}
                                </div>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search types..." />
                                    <CommandList>
                                        <CommandEmpty>No business type found.</CommandEmpty>
                                        <CommandGroup>
                                            {availableBusinessTypes.map((type) => (
                                                <CommandItem
                                                    key={type.id}
                                                    value={type.id}
                                                    onSelect={() => {
                                                        const currentTypes = field.value || [];
                                                        const newTypes = currentTypes.includes(type.id) ? currentTypes.filter((t) => t !== type.id) : [...currentTypes, type.id];
                                                        field.onChange(newTypes);
                                                    }}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", (field.value || []).includes(type.id) ? "opacity-100" : "opacity-0")} />
                                                    <span className="capitalize">{type.id}</span>
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                        <FormMessage />
                    </FormItem>
                )}
            />

            <ImageUploadArea
                key={business.id}
                onSelectionChange={handleImageSelectionChange}
                initialImageUrls={business.imageUrls}
                maxImages={10}
            />

            <Card>
                <CardHeader><CardTitle>Hours of Operation</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                    <FormField
                        control={form.control}
                        name="hoursOfOperation.mode"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Mode</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isSaving}>
                                    <FormControl><SelectTrigger><SelectValue placeholder="Select hours mode" /></SelectTrigger></FormControl>
                                    <SelectContent>
                                        <SelectItem value="daily">Daily Hours</SelectItem>
                                        <SelectItem value="appointment">By Appointment Only</SelectItem>
                                        <SelectItem value="open_door">If the door is open, we're open</SelectItem>
                                        <SelectItem value="variable">Variable Hours</SelectItem>
                                        <SelectItem value="closed">Closed / No Hours Set</SelectItem>
                                        <SelectItem value="checkIn">Check-in Time</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )}
                    />
                    {hoursMode === 'daily' && (
                        <div className="space-y-3 rounded-md border p-4">
                            {daysOfWeek.map((day) => (
                                <div key={day} className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
                                    <FormField
                                        control={form.control}
                                        name={`hoursOfOperation.days.${day}.enabled`}
                                        render={({ field }) => (
                                            <FormItem className="flex items-center gap-2 space-y-0 col-span-1">
                                                <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} disabled={isSaving} /></FormControl>
                                                <FormLabel className="capitalize font-normal">{day}</FormLabel>
                                            </FormItem>
                                        )}
                                    />
                                    <div className="col-span-3 grid grid-cols-2 gap-2">
                                        <FormField
                                            control={form.control}
                                            name={`hoursOfOperation.days.${day}.start`}
                                            render={({ field }) => ( <FormItem><FormControl><Input type="time" {...field} disabled={isSaving || !form.watch(`hoursOfOperation.days.${day}.enabled`)} /></FormControl></FormItem> )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={`hoursOfOperation.days.${day}.end`}
                                            render={({ field }) => ( <FormItem><FormControl><Input type="time" {...field} disabled={isSaving || !form.watch(`hoursOfOperation.days.${day}.enabled`)} /></FormControl></FormItem> )}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {hoursMode === 'checkIn' && (
                        <div className="space-y-2 rounded-md border p-4">
                            <FormField
                                control={form.control}
                                name="hoursOfOperation.checkInTime"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Check-in Time</FormLabel>
                                        <FormControl>
                                            <Input type="time" {...field} value={field.value || ""} disabled={isSaving} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Contact Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {contactFields.map((item, index) => (
                        <div key={item.id} className="flex items-end gap-2 p-3 border rounded-md">
                                <FormField
                                    control={form.control}
                                    name={`contactInfo.${index}.type`}
                                    render={({ field }) => (
                                        <FormItem className="flex-1">
                                            <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSaving}>
                                                <FormControl><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger></FormControl>
                                                <SelectContent>{contactTypeOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}</SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name={`contactInfo.${index}.value`}
                                    render={({ field }) => ( <FormItem className="flex-1"><FormControl><Input {...field} placeholder="Enter value" disabled={isSaving} /></FormControl><FormMessage /></FormItem> )}
                                />
                                <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                            </div>
                    ))}
                    <Button type="button" variant="custom" size="sm" className="mt-2" onClick={() => append({ type: 'phone', value: '' })}>Add Contact Info</Button>
                </CardContent>
            </Card>
             <div className="flex justify-end pt-4">
                <Button type="submit" disabled={isSaving || isGeneratingDescription || !auth.currentUser || !canSave}>
                    {isSaving && <Loader2 className="animate-spin mr-2" />}
                    {isSaving ? "Saving..." : "Save Changes"}
                </Button>
            </div>
        </>
        
    </form>
    </Form>
    {descriptionToEnhance && (
        <EnhanceDescriptionDialog
            isOpen={isEnhanceModalOpen}
            onOpenChange={setIsEnhanceModalOpen}
            originalDescription={descriptionToEnhance.original}
            enhancedDescription={descriptionToEnhance.enhanced}
            onAccept={(newDescription) => {
                form.setValue('description', newDescription, { shouldValidate: true, shouldDirty: true });
                toast({ title: "Description Updated", description: "The new description has been applied." });
                setIsEnhanceModalOpen(false);
            }}
        />
    )}
    <VoiceInputDialog 
        isOpen={isVoiceModalOpen}
        onOpenChange={setIsVoiceModalOpen}
        onDataParsed={handleVoiceDataParsed}
    />
    </>
  );
}
