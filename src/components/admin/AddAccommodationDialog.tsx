
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { auth, db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";
import { generateAccommodationDescription } from "@/ai/flows/generate-accommodation-description-flow";
import { ImageUploadArea, type StagedImageItem } from "./ImageUploadArea";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Sparkles } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";


const formSchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }),
  type: z.enum(ACCOMMODATION_TYPES, { required_error: "Please select an accommodation type." }),
  location: z.string().min(3, { message: "Location must be at least 3 characters." }),
  pricePerNight: z.coerce.number().min(1, { message: "Price must be at least 1." }),
  bedrooms: z.coerce.number().int().min(0, { message: "Bedrooms must be 0 or more." }),
  maxGuests: z.coerce.number().int().min(1, { message: "Max guests must be at least 1." }),
  title: z.string().min(5, { message: "Title must be at least 5 characters." }).max(100, { message: "Title cannot exceed 100 characters." }),
  amenities: z.string().min(1, {message: "Please list at least one amenity."}),
  descriptionPrompt: z.string().optional(),
  description: z.string().min(20, { message: "Description must be at least 20 characters." }),
});

type AddAccommodationFormValues = z.infer<typeof formSchema>;

interface AddAccommodationDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onAccommodationAdded: () => void;
}

export function AddAccommodationDialog({ isOpen, onOpenChange, onAccommodationAdded }: AddAccommodationDialogProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  
  const [thumbnailToUpload, setThumbnailToUpload] = useState<File | null>(null);
  const [additionalImagesToUpload, setAdditionalImagesToUpload] = useState<File[]>([]);
  const [imageUploadAreaKey, setImageUploadAreaKey] = useState(Date.now()); 

  const form = useForm<AddAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      type: ACCOMMODATION_TYPES[0], 
      location: "",
      pricePerNight: 100,
      bedrooms: 1,
      maxGuests: 2,
      title: "",
      amenities: "WiFi, Kitchenette",
      descriptionPrompt: "",
      description: "",
    },
  });

  const handleImageSelectionChange = useCallback((primaryId: string | null, items: StagedImageItem[]) => {
    const primaryItem = items.find(item => item.id === primaryId && item.file);
    setThumbnailToUpload(primaryItem?.file || null);

    const additionalRawFiles = items
      .filter(item => item.id !== primaryId && item.file)
      .map(item => item.file as File); 
    setAdditionalImagesToUpload(additionalRawFiles);
  }, []);

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };

  const handleGenerateDescription = async () => {
    const { name, type, location, maxGuests, amenities: amenitiesString, descriptionPrompt, bedrooms } = form.getValues();
    if (!name || !type || !location || !maxGuests || bedrooms === undefined ) {
        toast({
            title: "Missing Information",
            description: "Please fill in Name, Type, Location, Bedrooms, and Max Guests before generating a description.",
            variant: "destructive"
        });
        return;
    }
    setIsGeneratingDescription(true);
    try {
        const amenitiesArray = amenitiesString.split(',').map(a => a.trim()).filter(a => a);
        const result = await generateAccommodationDescription({
            name,
            type: type as AccommodationType,
            location,
            bedrooms: Number(bedrooms),
            maxGuests: Number(maxGuests),
            amenities: amenitiesArray,
            userPrompt: descriptionPrompt || undefined,
        });
        if (result.description) {
            form.setValue('description', result.description, { shouldValidate: true });
            toast({ title: "Description Generated!" });
        } else {
            throw new Error("AI did not return a description.");
        }
    } catch (error) {
        console.error("Error generating AI description:", error);
        toast({ title: "AI Description Error", description: String(error), variant: "destructive" });
    } finally {
        setIsGeneratingDescription(false);
    }
  };

  async function onSubmit(values: AddAccommodationFormValues) {
    if (!auth.currentUser) {
        toast({ title: "Authentication Error", description: "You must be logged in to add an accommodation.", variant: "destructive"});
        setIsSaving(false);
        return;
    }
    setIsSaving(true);
    let uploadedThumbnailUrl: string | undefined = undefined;
    const uploadedImageUrls: string[] = [];

    if (!thumbnailToUpload && additionalImagesToUpload.length === 0) {
        toast({
            title: "No Images Selected",
            description: "Please upload at least one image for the accommodation.",
            variant: "destructive",
        });
        setIsSaving(false);
        return;
    }

    try {
      const ownerId = auth.currentUser.uid; 

      if (thumbnailToUpload) {
        const timestamp = Date.now();
        const thumbnailPath = `accommodations_images/${ownerId}/${timestamp}_${thumbnailToUpload.name}`;
        uploadedThumbnailUrl = await uploadFile(thumbnailToUpload, thumbnailPath);
      }

      for (const file of additionalImagesToUpload) {
        const timestamp = Date.now();
        const imagePath = `accommodations_images/${ownerId}/${timestamp}_${file.name}`;
        const downloadURL = await uploadFile(file, imagePath);
        uploadedImageUrls.push(downloadURL);
      }  
      
      let finalThumbnailUrl: string;
      if (uploadedThumbnailUrl) {
        finalThumbnailUrl = uploadedThumbnailUrl;
      } else if (uploadedImageUrls.length > 0) {
        finalThumbnailUrl = uploadedImageUrls[0]; 
      } else {
        finalThumbnailUrl = "https://placehold.co/300x200.png?data-ai-hint=placeholder";
      }
      
      let allUploadedUrls = [];
      if (uploadedThumbnailUrl) allUploadedUrls.push(uploadedThumbnailUrl);
      allUploadedUrls.push(...uploadedImageUrls);
      const uniqueImageUrls = Array.from(new Set(allUploadedUrls));

      const finalImageUrlsForFirestore = uniqueImageUrls.length > 0 
        ? uniqueImageUrls 
        : [ finalThumbnailUrl ]; 
      
      if (finalThumbnailUrl && !finalImageUrlsForFirestore.includes(finalThumbnailUrl)) {
          finalImageUrlsForFirestore.unshift(finalThumbnailUrl);
      }
      if (finalImageUrlsForFirestore.length === 0 && finalThumbnailUrl) {
          finalImageUrlsForFirestore.push(finalThumbnailUrl);
      }
       if (finalImageUrlsForFirestore.length === 0 && !finalThumbnailUrl) {
         finalImageUrlsForFirestore.push("https://placehold.co/600x400.png?data-ai-hint=placeholder view");
         finalThumbnailUrl = "https://placehold.co/300x200.png?data-ai-hint=placeholder";
      }


      const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
      
      const newAccommodationData: Omit<Accommodation, 'id'> = {
        ownerId: ownerId, 
        name: values.name,
        type: values.type,
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        bedrooms: Number(values.bedrooms),
        maxGuests: Number(values.maxGuests),
        title: values.title,
        description: values.description,
        thumbnailImage: finalThumbnailUrl, 
        images: finalImageUrlsForFirestore, 
        amenities: amenitiesArray,
        rating: 0, 
        reviewsCount: 0, 
      };
      
      console.log("[AddAccommodationDialog] Submitting data to Firestore:", JSON.stringify(newAccommodationData, null, 2));

      await addDoc(collection(db, "accommodations"), newAccommodationData);
      
      toast({ title: "Accommodation Added", description: `${values.name} has been successfully added.` });
      form.reset();
      setThumbnailToUpload(null);
      setAdditionalImagesToUpload([]);
      setImageUploadAreaKey(Date.now()); 

      onAccommodationAdded();
    } catch (error) {
      console.error("Error adding accommodation:", error);
      toast({ title: "Error Adding Accommodation", description: String(error), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  const handleDialogClose = (open: boolean) => {
    if (!open) {
        form.reset();
        setThumbnailToUpload(null);
        setAdditionalImagesToUpload([]);
        setImageUploadAreaKey(Date.now()); 
    }
    onOpenChange(open);
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogClose}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Add New Accommodation</DialogTitle>
          <DialogDescription>
            Fill in the details for the new accommodation listing. Click save when you&apos;re done.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-grow overflow-y-auto pr-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4 px-1">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Accommodation Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Seaside Cottage" {...field} disabled={isSaving || isGeneratingDescription} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSaving || isGeneratingDescription}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select an accommodation type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {ACCOMMODATION_TYPES.map((typeOption) => (
                            <SelectItem key={typeOption} value={typeOption}>
                              {typeOption}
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
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., West Beach" {...field} disabled={isSaving || isGeneratingDescription} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="pricePerNight"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Price Per Night ($)</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="150" {...field} disabled={isSaving || isGeneratingDescription} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="bedrooms"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bedrooms</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="2" {...field} disabled={isSaving || isGeneratingDescription} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="maxGuests"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Guests</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="2" {...field} disabled={isSaving || isGeneratingDescription} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <ImageUploadArea
                key={imageUploadAreaKey}
                onSelectionChange={handleImageSelectionChange}
                maxImages={15}
              />
              
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Short Title / Tagline</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Perfect Getaway Spot" {...field} disabled={isSaving || isGeneratingDescription} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="amenities"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amenities (comma-separated)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., WiFi, Kitchen, Pool" {...field} disabled={isSaving || isGeneratingDescription} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            
              <FormField
                control={form.control}
                name="descriptionPrompt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description Prompt/Keywords (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., romantic getaway, family-friendly" {...field} value={field.value || ""} disabled={isSaving || isGeneratingDescription} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button 
                type="button" 
                variant="outline"
                onClick={handleGenerateDescription} 
                disabled={isGeneratingDescription || isSaving}
                className="w-full md:w-auto"
              >
                {isGeneratingDescription ? <Loader2 className="animate-spin mr-2" /> : <Sparkles className="mr-2 h-4 w-4" />}
                Generate Description with AI
              </Button>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Description</FormLabel>
                    <FormControl>
                      <Textarea rows={5} placeholder="Detailed description..." {...field} disabled={isSaving || isGeneratingDescription} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <DialogFooter className="pt-4">
                <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={isSaving || isGeneratingDescription}>Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={isSaving || isGeneratingDescription || !auth.currentUser}>
                  {isSaving && <Loader2 className="animate-spin mr-2" />}
                  {isSaving ? "Saving..." : "Save Accommodation"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
