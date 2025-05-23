
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState, useEffect } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";
import { generateAccommodationDescription } from "@/ai/flows/generate-accommodation-description-flow";
import { ImageUploadArea } from "./ImageUploadArea"; // Assuming ImageUploadArea can be adapted or used

import { Button } from "@/components/ui/button";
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

// Schema is similar to AddAccommodation, but fields are not always required if not being changed.
// However, for simplicity and ensuring data integrity, we'll keep most validations.
// Optional fields can be handled by `defaultValues` and how updates are merged.
const formSchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }),
  type: z.enum(ACCOMMODATION_TYPES, { required_error: "Please select an accommodation type." }),
  location: z.string().min(3, { message: "Location must be at least 3 characters." }),
  pricePerNight: z.coerce.number().min(1, { message: "Price must be at least 1." }),
  maxGuests: z.coerce.number().int().min(1, { message: "Max guests must be at least 1." }),
  amenities: z.string().min(1, {message: "Please list at least one amenity."}), // Stored as comma-separated string for form
  descriptionPrompt: z.string().optional(),
  description: z.string().min(20, { message: "Description must be at least 20 characters." }),
});

type EditAccommodationFormValues = z.infer<typeof formSchema>;

interface EditAccommodationFormProps {
  accommodation: Accommodation;
  onAccommodationUpdated: () => void;
}

export function EditAccommodationForm({ accommodation, onAccommodationUpdated }: EditAccommodationFormProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  
  // Manage files for upload
  const [thumbnailToUpload, setThumbnailToUpload] = useState<File | null>(null);
  const [additionalImagesToUpload, setAdditionalImagesToUpload] = useState<File[]>([]);

  // Manage existing image URLs (for display and potential removal if we add that feature)
  const [currentThumbnailUrl, setCurrentThumbnailUrl] = useState(accommodation.thumbnailImage);
  const [currentImageUrls, setCurrentImageUrls] = useState<string[]>(accommodation.images);


  const form = useForm<EditAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: accommodation.name,
      type: accommodation.type,
      location: accommodation.location,
      pricePerNight: accommodation.pricePerNight,
      maxGuests: accommodation.maxGuests,
      amenities: accommodation.amenities.map(a => a.name).join(', '), // Convert Amenity[] to comma-separated string
      descriptionPrompt: "",
      description: accommodation.description,
    },
  });
  
  // Reset form if accommodation prop changes
  useEffect(() => {
    form.reset({
      name: accommodation.name,
      type: accommodation.type,
      location: accommodation.location,
      pricePerNight: accommodation.pricePerNight,
      maxGuests: accommodation.maxGuests,
      amenities: accommodation.amenities.map(a => a.name).join(', '),
      descriptionPrompt: "",
      description: accommodation.description,
    });
    setCurrentThumbnailUrl(accommodation.thumbnailImage);
    setCurrentImageUrls(accommodation.images);
  }, [accommodation, form]);


  const handleImageFilesChange = useCallback((thumbnailFile: File | null, additionalFiles: File[]) => {
    setThumbnailToUpload(thumbnailFile);
    setAdditionalImagesToUpload(additionalFiles);
  }, []);

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };

  const handleGenerateDescription = async () => {
    const { name, type, location, maxGuests, amenities: amenitiesString, descriptionPrompt } = form.getValues();
    if (!name || !type || !location || !maxGuests ) {
        toast({
            title: "Missing Information",
            description: "Please fill in Name, Type, Location, and Max Guests before generating a description.",
            variant: "destructive"
        });
        return;
    }
    setIsGeneratingDescription(true);
    try {
        const amenitiesArray = amenitiesString.split(',').map(a => a.trim()).filter(a => a);
        const result = await generateAccommodationDescription({
            name,
            type,
            location,
            maxGuests: Number(maxGuests),
            amenities: amenitiesArray,
            userPrompt: descriptionPrompt || undefined,
        });
        form.setValue('description', result.description, { shouldValidate: true });
        toast({ title: "Description Generated!" });
    } catch (error) {
        console.error("Error generating AI description:", error);
        toast({ title: "AI Description Error", description: String(error), variant: "destructive" });
    } finally {
        setIsGeneratingDescription(false);
    }
  };

  async function onSubmit(values: EditAccommodationFormValues) {
    if (!auth.currentUser || auth.currentUser.uid !== accommodation.ownerId) {
        toast({ title: "Authorization Error", description: "You are not authorized to update this accommodation.", variant: "destructive"});
        return;
    }
    setIsSaving(true);

    let finalThumbnailUrl = currentThumbnailUrl;
    let finalImageUrls = [...currentImageUrls]; // Start with existing images

    // If new files are uploaded, they replace the old ones.
    // More sophisticated merging (add to existing, remove specific old ones) is an advanced feature.
    const newImagesWereUploaded = thumbnailToUpload || additionalImagesToUpload.length > 0;

    if (newImagesWereUploaded) {
        // Note: Deleting old images from Firebase Storage is complex client-side and
        // often best handled by a Cloud Function. For now, we just replace the URLs.
        // Consider logging old URLs if you want to manually clean up Storage later.
        console.log("Replacing images. Old thumbnail:", currentThumbnailUrl, "Old images:", currentImageUrls);

        finalImageUrls = []; // Reset if new images are coming

        if (thumbnailToUpload) {
            const timestamp = Date.now();
            const thumbnailPath = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/thumb_${timestamp}_${thumbnailToUpload.name}`;
            finalThumbnailUrl = await uploadFile(thumbnailToUpload, thumbnailPath);
        } else if (additionalImagesToUpload.length > 0) {
            // If no specific thumbnail uploaded, but additional images are, use the first as thumbnail
            const firstAdditionalFile = additionalImagesToUpload[0];
            const timestamp = Date.now();
            const thumbnailPath = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/thumb_${timestamp}_${firstAdditionalFile.name}`;
            finalThumbnailUrl = await uploadFile(firstAdditionalFile, thumbnailPath);
        }
        // If only thumbnailToUpload was provided, finalThumbnailUrl is set, finalImageUrls is empty.
        // If additionalImagesToUpload were provided, the first might become thumbnail if no specific thumb.
        
        const uploadedAdditionalUrls: string[] = [];
        for (const file of additionalImagesToUpload) {
            const timestamp = Date.now();
            // Avoid re-uploading if it was already used as thumbnail
            if (thumbnailToUpload === file && finalThumbnailUrl) continue; 
            if (!thumbnailToUpload && additionalImagesToUpload[0] === file && finalThumbnailUrl) continue;


            const imagePath = `accommodations_images/${auth.currentUser.uid}/${accommodation.id}/img_${timestamp}_${file.name}`;
            const downloadURL = await uploadFile(file, imagePath);
            uploadedAdditionalUrls.push(downloadURL);
        }
        finalImageUrls.push(...uploadedAdditionalUrls);

        // Ensure thumbnail is in the images array if it was derived from additional images
        // or if it's a new upload and there were no other "additional" images.
        if (finalThumbnailUrl && !finalImageUrls.includes(finalThumbnailUrl)) {
           if (finalImageUrls.length === 0 && thumbnailToUpload) { // Only thumbnail uploaded
             finalImageUrls.push(finalThumbnailUrl);
           } else if (thumbnailToUpload && additionalImagesToUpload.length === 0) { // only thumbnail uploaded
             finalImageUrls = [finalThumbnailUrl];
           } else if (finalThumbnailUrl && !finalImageUrls.find(url => url === finalThumbnailUrl) && (thumbnailToUpload || (additionalImagesToUpload.length > 0 && finalThumbnailUrl.includes(additionalImagesToUpload[0].name)) ) ) {
            // If thumbnail is distinct or derived from first additional, add it if not already present
             finalImageUrls.unshift(finalThumbnailUrl); // Add to beginning
           }
        }
         finalImageUrls = Array.from(new Set(finalImageUrls)); // Deduplicate

         if (finalImageUrls.length === 0 && finalThumbnailUrl.startsWith('https://placehold.co')) {
            // If still using placeholder, make sure images array isn't empty
            finalImageUrls.push('https://placehold.co/600x400.png?text=No+Image&data-ai-hint=placeholder+view');
         } else if (finalImageUrls.length === 0 && finalThumbnailUrl) {
            finalImageUrls.push(finalThumbnailUrl); // Ensure images array has at least the thumbnail
         }

    }


    const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
    const accommodationType: AccommodationType = values.type;

    const updatedAccommodationData = {
        name: values.name,
        type: accommodationType,
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        maxGuests: Number(values.maxGuests),
        description: values.description,
        amenities: amenitiesArray,
        thumbnailImage: finalThumbnailUrl,
        images: finalImageUrls,
        // ownerId, rating, reviewsCount are not changed here by the admin form directly
    };

    try {
      const accommodationDocRef = doc(db, "accommodations", accommodation.id);
      await updateDoc(accommodationDocRef, updatedAccommodationData);
      
      toast({ title: "Accommodation Updated", description: `${values.name} has been successfully updated.` });
      // Reset file upload states
      setThumbnailToUpload(null);
      setAdditionalImagesToUpload([]);
      // Update local state for current images to reflect changes
      setCurrentThumbnailUrl(finalThumbnailUrl);
      setCurrentImageUrls(finalImageUrls);
      onAccommodationUpdated();

    } catch (error) {
      console.error("Error updating accommodation:", error);
      toast({ title: "Error Updating Accommodation", description: String(error), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }
  

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4 px-1">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Accommodation Name</FormLabel>
              <FormControl>
                <Input {...field} disabled={isSaving || isGeneratingDescription} />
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
                    {ACCOMMODATION_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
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
                  <Input {...field} disabled={isSaving || isGeneratingDescription} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="pricePerNight"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Price Per Night ($)</FormLabel>
                <FormControl>
                  <Input type="number" {...field} disabled={isSaving || isGeneratingDescription} />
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
                  <Input type="number" {...field} disabled={isSaving || isGeneratingDescription} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Display current images - simple display for now */}
        <div className="space-y-2">
            <FormLabel>Current Images</FormLabel>
            <p className="text-xs text-muted-foreground">To replace images, use the upload area below. Uploading new images will replace the entire current set.</p>
            {currentThumbnailUrl && (
                <div className="mb-2">
                    <p className="text-sm font-medium">Current Thumbnail:</p>
                    <img src={currentThumbnailUrl.split('?')[0]} alt="Current thumbnail" className="w-32 h-20 object-cover rounded-md border" data-ai-hint="current thumbnail" />
                </div>
            )}
            {currentImageUrls && currentImageUrls.length > 0 && (
                <div>
                    <p className="text-sm font-medium">Current Additional Images:</p>
                    <div className="flex flex-wrap gap-2">
                    {currentImageUrls.map((url, index) => (
                        <img key={index} src={url.split('?')[0]} alt={`Current image ${index + 1}`} className="w-24 h-16 object-cover rounded-md border" data-ai-hint="current image" />
                    ))}
                    </div>
                </div>
            )}
        </div>

        {/* Image Upload Area for NEW images (replaces old set if used) */}
        <ImageUploadArea onFilesChange={handleImageFilesChange} maxImages={15} />
        
        <FormField
          control={form.control}
          name="amenities"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Amenities (comma-separated)</FormLabel>
              <FormControl>
                <Input {...field} disabled={isSaving || isGeneratingDescription} />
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
                <Input {...field} disabled={isSaving || isGeneratingDescription} />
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
                <Textarea rows={5} {...field} disabled={isSaving || isGeneratingDescription} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={() => form.reset()} disabled={isSaving || isGeneratingDescription}>
            Reset Changes
          </Button>
          <Button type="submit" disabled={isSaving || isGeneratingDescription || !auth.currentUser}>
            {isSaving && <Loader2 className="animate-spin mr-2" />}
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
