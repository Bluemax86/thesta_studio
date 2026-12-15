
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFieldArray } from "react-hook-form";
import * as z from "zod";
import { useState, useEffect, useCallback } from "react";
import { addDoc, collection, getDocs, query, orderBy, doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage, auth } from "@/lib/firebase";
import type { Business, Place, UserProfile, HoursOfOperation, StagedImageItem } from "@/lib/types";
import { ImageUploadArea } from "./ImageUploadArea";

import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Check, ChevronsUpDown, Trash2, Binary, Sparkles, Mic, Voicemail, WandSparkles, Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { useRouter } from "next/navigation";
import { InteractiveMap } from "./InteractiveMap";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Checkbox } from "../ui/checkbox";
import { generateBusinessDescription } from "@/ai/flows/generate-business-description-flow";
import { EnhanceDescriptionDialog } from "./EnhanceDescriptionDialog";
import { VoiceInputDialog } from "./VoiceInputDialog";
import { type ParseBusinessInfoOutput } from "@/lib/types";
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
  placeId: z.string({ required_error: "Please select a location." }),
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

type AddBusinessFormValues = z.infer<typeof formSchema>;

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

interface AddBusinessFormProps {
  isClaimed: boolean;
}

export function AddBusinessForm({ isClaimed }: AddBusinessFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  
  const [businessTypes, setBusinessTypes] = useState<{ id: string }[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [mapCenterCoordinates, setMapCenterCoordinates] = useState<string | undefined>(undefined);
  const [jsonInput, setJsonInput] = useState("");

  const [stagedImageItems, setStagedImageItems] = useState<StagedImageItem[]>([]);
  const [primaryImageId, setPrimaryImageId] = useState<string | null>(null);
  const [imageUploadAreaKey, setImageUploadAreaKey] = useState(Date.now().toString());
  const [popoverOpen, setPopoverOpen] = useState(false);

  const [isEnhanceModalOpen, setIsEnhanceModalOpen] = useState(false);
  const [descriptionToEnhance, setDescriptionToEnhance] = useState<{ original: string; enhanced: string } | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [generatedAudioBase64, setGeneratedAudioBase64] = useState<string | null>(null);
  const [audioPlayerState, setAudioPlayerState] = useState<'playing' | 'paused' | 'stopped'>('stopped');
  const [selectedVoice, setSelectedVoice] = useState('Kore'); // Default voice
  const availableVoices = ['Kore', 'Charon', 'Fenrir', 'Puck', 'Zephyr']; // Example voices


  const form = useForm<AddBusinessFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      placeId: "",
      placeName: "",
      types: [],
      hoursOfOperation: defaultHours,
      contactInfo: [],
      verified: false,
    },
  });
  
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "contactInfo"
  });

  const handleCoordinatesChange = useCallback((coords: { lat: number, lng: number }) => {
    const coordsString = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
    const currentContactInfo = form.getValues('contactInfo') || [];
    const existingCoordsIndex = currentContactInfo.findIndex(field => field.type === 'coordinates');

    if (existingCoordsIndex > -1) {
      form.setValue(`contactInfo.${existingCoordsIndex}.value`, coordsString, { shouldDirty: true });
    } else {
      append({ type: 'coordinates', value: coordsString });
    }
  }, [append, form]);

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
                setBusinessTypes(fetchedTypes);
            } else {
                 console.log("No 'businessType' document found in 'systemVariables' collection.");
                 toast({ title: "Configuration Missing", description: "Business types could not be loaded.", variant: "destructive"});
            }

            const placesQuery = query(collection(db, "places"), orderBy("place"));
            const placesSnapshot = await getDocs(placesQuery);
            const fetchedPlaces = placesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Place));
            setPlaces(fetchedPlaces);

        } catch (error) {
            console.error("Error fetching initial form data:", error);
            toast({ title: "Error", description: "Could not load business types or places.", variant: "destructive" });
        }
    }
    fetchData();
  }, [toast]);

  const handleImageSelectionChange = (primaryId: string | null, items: StagedImageItem[]) => {
     setStagedImageItems(items);
     setPrimaryImageId(primaryId);
  };

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };
  
  const resetForm = () => {
    form.reset();
    setStagedImageItems([]);
    setPrimaryImageId(null);
    setImageUploadAreaKey(Date.now().toString());
    setGeneratedAudioBase64(null);
  }

  const handlePopulateFromJson = () => {
    if (!jsonInput.trim()) {
      toast({ title: "JSON is empty", description: "Please paste a JSON object into the text area.", variant: "destructive" });
      return;
    }
    try {
      const data = JSON.parse(jsonInput);
      const parsedData: any = data;
      
      const valuesToSet: Partial<AddBusinessFormValues> = {};
      
      if (parsedData.name) valuesToSet.name = parsedData.name;
      if (parsedData.description) valuesToSet.description = parsedData.description;
      if (parsedData.placeId) valuesToSet.placeId = parsedData.placeId;
      if (parsedData.placeName) valuesToSet.placeName = parsedData.placeName;
      if (parsedData.place && !parsedData.placeId) {
          const place = places.find(p => p.place === parsedData.place);
          if (place) {
              valuesToSet.placeId = place.id;
              valuesToSet.placeName = place.place;
          }
      }
      if (Array.isArray(parsedData.types)) valuesToSet.types = parsedData.types;
      else if (Array.isArray(parsedData.type)) valuesToSet.types = parsedData.type;
      if (parsedData.hoursOfOperation) valuesToSet.hoursOfOperation = parsedData.hoursOfOperation;
      if (Array.isArray(parsedData.contactInfo)) valuesToSet.contactInfo = parsedData.contactInfo;
      
      form.reset({ ...form.getValues(), ...valuesToSet });

      const coords = parsedData.contactInfo?.find((c: any) => c.type === 'coordinates')?.value;
      if (coords) setMapCenterCoordinates(coords);
      else if (valuesToSet.placeId) {
          const placeData = places.find(p => p.id === valuesToSet.placeId);
          setMapCenterCoordinates(placeData?.coordinates);
      }

      toast({ title: "Form Populated", description: "The form has been filled with the provided JSON data." });
      setJsonInput("");

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
      toast({ title: "JSON Parse Error", description: `Could not parse JSON: ${errorMessage}`, variant: "destructive" });
      console.error("JSON Parse Error:", error);
    }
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
        // Start with a complete default structure and merge in the new data
        const newDays: HoursOfOperation['days'] = {
            ...(form.getValues('hoursOfOperation.days') || defaultHours.days),
        };

        let daysChanged = false;
        if (data.hoursOfOperation.days) {
            for (const day of Object.keys(data.hoursOfOperation.days)) {
                const dayData = data.hoursOfOperation.days[day as keyof typeof data.hoursOfOperation.days];
                if (dayData) {
                    daysChanged = true;
                    const isClosed = (dayData.enabled === false) || (!dayData.open || !dayData.close);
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
      toast({ title: "Audio Generated", description: "The audio has been generated and is ready to be saved." });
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
    if (audioToPlay) {
      try {
        setAudioPlayerState('playing');
        await playAudio(audioToPlay, () => setAudioPlayerState('stopped'));
      } catch (error) {
        console.error("Error playing audio:", error);
        toast({ title: "Playback Error", description: "Could not play the generated audio.", variant: "destructive" });
        setAudioPlayerState('stopped');
      }
    }
  };

  useEffect(() => {
    // Cleanup audio on component unmount
    return () => {
      stopAudio();
    };
  }, []);


  async function onSubmit(values: AddBusinessFormValues) {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
     if (stagedImageItems.length === 0) {
        toast({ title: "No Images", description: "Please upload at least one image for the business.", variant: "destructive" });
        return;
    }
    setIsSaving(true);
    
    try {
        const ownerId = currentUser.uid;

        // Conditionally construct hoursOfOperation
        let hoursOfOpToSave: HoursOfOperation | undefined;
        if (values.hoursOfOperation) {
            if (values.hoursOfOperation.mode === 'checkIn') {
                hoursOfOpToSave = {
                    mode: 'checkIn',
                    checkInTime: values.hoursOfOperation.checkInTime,
                    days: {} as any, // satisfy type, but won't be saved if empty
                };
            } else {
                hoursOfOpToSave = values.hoursOfOperation;
            }
        }

        // Step 1: Create the document first to get an ID
        const newBusinessData: Omit<Business, 'id'> = {
            ownerId,
            name: values.name,
            description: values.description,
            placeId: values.placeId,
            placeName: values.placeName || values.placeId,
            type: values.types,
            imageUrls: [], // Initially empty
            audioUrl: "", // Initially empty
            videoUrl: "", 
            contactInfo: values.contactInfo || [],
            hoursOfOperation: hoursOfOpToSave,
            claimed: isClaimed,
            verified: values.verified,
            ...(values.verified && { verifiedAt: serverTimestamp() }),
            active: true,
            lastUpdated: serverTimestamp(),
        };

        const newDocRef = await addDoc(collection(db, "businesses"), newBusinessData);
        const businessId = newDocRef.id;

        // Step 2: Upload files using the new business ID
        const filesToUpload = [...stagedImageItems];
        // Move primary image to the front so its URL is first
        if (primaryImageId) {
            const primaryIndex = filesToUpload.findIndex(item => item.id === primaryImageId);
            if (primaryIndex > 0) {
                const [primaryItem] = filesToUpload.splice(primaryIndex, 1);
                filesToUpload.unshift(primaryItem);
            }
        }
        
        const uploadedImageUrls: string[] = [];
        for (const item of filesToUpload) {
            if (item.file) {
                const timestamp = Date.now();
                const imagePath = `business_images/${businessId}/${timestamp}_${item.file.name}`;
                const downloadURL = await uploadFile(item.file, imagePath);
                uploadedImageUrls.push(downloadURL);
            }
        }

        let uploadedAudioUrl = "";
        if (generatedAudioBase64) {
            const audioPath = `business_audio/${businessId}/promo.wav`;
            const audioRef = storageRef(storage, audioPath);
            const decodedBytes = decode(generatedAudioBase64);
            const newUint8Array = new Uint8Array(decodedBytes.length);
            newUint8Array.set(decodedBytes);
            const audioBlob = new Blob([newUint8Array], { type: 'audio/wav' });
            
            await uploadBytes(audioRef, audioBlob);
            uploadedAudioUrl = await getDownloadURL(audioRef);
        }

        // Step 3: Update the document with the file URLs
        await updateDoc(newDocRef, {
            imageUrls: uploadedImageUrls,
            audioUrl: uploadedAudioUrl
        });

        toast({ title: "Business Created!", description: `${values.name} has been successfully created.` });
        resetForm();

        const profileDoc = await getDoc(doc(db, 'profiles', currentUser.uid));
        if (profileDoc.exists()) {
            const profile = profileDoc.data() as UserProfile;
            if (profile.role === 'superuser') {
                router.push(isClaimed ? '/superuser/my-businesses' : '/superuser/manage-businesses');
            } else {
                router.push('/admin/dashboard');
            }
        } else {
            router.push('/admin/dashboard');
        }

    } catch (error) {
      console.error("[AddBusinessForm] Error creating business:", error);
      toast({ title: "Creation Error", description: `Failed to create business: ${error instanceof Error ? error.message : "Unknown error"}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }
  
  const hoursMode = form.watch("hoursOfOperation.mode");
  const daysOfWeek: (keyof HoursOfOperation['days'])[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const canSave = form.formState.isDirty || !!generatedAudioBase64;

  return (
    <>
     <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2">
        <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4">
            
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                  <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>Business Name</FormLabel>
                    <Button
                        type="button"
                        variant="custom"
                        size="sm"
                        onClick={() => setIsVoiceModalOpen(true)}
                        disabled={isSaving || isGeneratingDescription}
                    >
                      <Mic className="mr-2 h-4 w-4"/>
                      Fill with Voice
                    </Button>
                  </div>
                  <FormControl>
                      <Input placeholder="e.g., The Salty Siren Bar & Grill" {...field} disabled={isSaving} />
                  </FormControl>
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
                                Check this if you have already confirmed these details are 100% accurate.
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

            <div className="flex flex-wrap gap-2 pt-2">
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
                <Button type="button" variant="secondary" onClick={handlePlayAudio} disabled={!generatedAudioBase64}>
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
                            const place = places.find(p => p.id === value);
                            if (place) {
                                form.setValue('placeName', place.place);
                                setMapCenterCoordinates(place.coordinates);
                                if (place.coordinates && !(form.getValues('contactInfo') || []).some(c => c.type === 'coordinates')) {
                                    const [lat, lng] = place.coordinates.split(',').map(s => parseFloat(s.trim()));
                                    if (!isNaN(lat) && !isNaN(lng)) {
                                        handleCoordinatesChange({ lat, lng });
                                    }
                                }
                            }
                        }}
                        value={field.value}
                        disabled={isSaving}
                    >
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a place" />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        {places.map((place) => (
                            <SelectItem key={place.id} value={place.id}>
                            {place.place}
                            </SelectItem>
                        ))}
                        </SelectContent>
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
                            <Button
                                variant="outline"
                                role="combobox"
                                className="w-full justify-between h-auto"
                            >
                                <div className="flex gap-1 flex-wrap">
                                    {field.value.length > 0 ? (
                                        field.value.map((typeId) => (
                                            <Badge key={typeId} variant="secondary" className="mr-1 mb-1 capitalize">{typeId}</Badge>
                                        ))
                                    ) : (
                                        <span className="font-normal text-muted-foreground">Select types...</span>
                                    )}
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
                                            {businessTypes.map((type) => (
                                                <CommandItem
                                                    key={type.id}
                                                    value={type.id}
                                                    onSelect={() => {
                                                        const currentTypes = field.value || [];
                                                        const newTypes = currentTypes.includes(type.id)
                                                            ? currentTypes.filter((t) => t !== type.id)
                                                            : [...currentTypes, type.id];
                                                        field.onChange(newTypes);
                                                    }}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", field.value.includes(type.id) ? "opacity-100" : "opacity-0")} />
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
                key={imageUploadAreaKey}
                onSelectionChange={handleImageSelectionChange}
                maxImages={10}
            />

            <Card>
                <CardHeader>
                    <CardTitle>Hours of Operation</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <FormField
                        control={form.control}
                        name="hoursOfOperation.mode"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Mode</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isSaving}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select hours mode" /></SelectTrigger>
                                    </FormControl>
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
                                                <FormControl>
                                                    <Checkbox checked={field.value} onCheckedChange={field.onChange} disabled={isSaving} />
                                                </FormControl>
                                                <FormLabel className="capitalize font-normal">{day}</FormLabel>
                                            </FormItem>
                                        )}
                                    />
                                    <div className="col-span-3 grid grid-cols-2 gap-2">
                                        <FormField
                                            control={form.control}
                                            name={`hoursOfOperation.days.${day}.start`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormControl>
                                                        <Input type="time" {...field} disabled={isSaving || !form.watch(`hoursOfOperation.days.${day}.enabled`)} />
                                                    </FormControl>
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={`hoursOfOperation.days.${day}.end`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormControl>
                                                        <Input type="time" {...field} disabled={isSaving || !form.watch(`hoursOfOperation.days.${day}.enabled`)} />
                                                    </FormControl>
                                                </FormItem>
                                            )}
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
                    {fields.map((item, index) => (
                         item.type !== 'coordinates' && (
                            <div key={item.id} className="flex items-end gap-2 p-3 border rounded-md">
                                <FormField
                                    control={form.control}
                                    name={`contactInfo.${index}.type`}
                                    render={({ field }) => (
                                        <FormItem className="flex-1">
                                        <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSaving}>
                                            <FormControl>
                                                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {manualContactTypeOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name={`contactInfo.${index}.value`}
                                    render={({ field }) => (
                                        <FormItem className="flex-1">
                                            <FormControl><Input {...field} placeholder="Enter value" disabled={isSaving} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        )
                    ))}
                    <Button type="button" variant="custom" size="sm" className="mt-2" onClick={() => append({ type: 'phone', value: '' })}>
                        Add Contact Info
                    </Button>
                </CardContent>
            </Card>

            <div className="flex justify-end pt-4">
            <Button type="submit" disabled={isSaving || isGeneratingDescription || !auth.currentUser || !canSave}>
                {isSaving && <Loader2 className="animate-spin mr-2" />}
                {isSaving ? "Creating..." : "Create Business"}
                </Button>
            </div>
        </form>
        </Form>
      </div>
      <div className="space-y-8 lg:pt-10">
        <InteractiveMap key={mapCenterCoordinates || 'default-map'} onCoordinatesChange={handleCoordinatesChange} initialCoordinates={mapCenterCoordinates} />
    {/**
        <Card>
            <CardHeader>
                <CardTitle>Import from JSON</CardTitle>
                <CardDescription>
                    Paste a JSON object here to quickly populate the form fields.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <Textarea
                    placeholder='{ "name": "My Business", "description": "A great place...", ... }'
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value)}
                    rows={8}
                />
                <Button type="button" onClick={handlePopulateFromJson} className="w-full">
                    <Binary className="mr-2 h-4 w-4" />
                    Populate Form from JSON
                </Button>
            </CardContent>
        </Card>
    */}
      </div>
     </div>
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

    