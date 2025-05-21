
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useCallback, useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import type { Accommodation, AccommodationType } from "@/lib/types";
import { ACCOMMODATION_TYPES } from "@/lib/types";
import { generateAccommodationDescription } from "@/ai/flows/generate-accommodation-description-flow";
import { ImageUploadArea } from "./ImageUploadArea"; // Import the new component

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

const formSchema = z.object({
  name: z.string().min(3, { message: "Name must be at least 3 characters." }),
  type: z.enum(ACCOMMODATION_TYPES, { required_error: "Please select an accommodation type." }),
  location: z.string().min(3, { message: "Location must be at least 3 characters." }),
  pricePerNight: z.coerce.number().min(1, { message: "Price must be at least 1." }),
  maxGuests: z.coerce.number().int().min(1, { message: "Max guests must be at least 1." }),
  amenities: z.string().min(1, {message: "Please list at least one amenity."}),
  descriptionPrompt: z.string().optional(),
  description: z.string().min(20, { message: "Description must be at least 20 characters." }),
  // No direct form fields for images/thumbnail now, handled by ImageUploadArea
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

  const form = useForm<AddAccommodationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      type: "Villa",
      location: "",
      pricePerNight: 100,
      maxGuests: 2,
      amenities: "WiFi, Kitchenette",
      descriptionPrompt: "",
      description: "",
    },
  });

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
      if (thumbnailToUpload) {
        const timestamp = Date.now();
        const thumbnailPath = `accommodations_images/${timestamp}_${thumbnailToUpload.name}`;
        uploadedThumbnailUrl = await uploadFile(thumbnailToUpload, thumbnailPath);
      }

      for (const file of additionalImagesToUpload) {
        const timestamp = Date.now();
        const imagePath = `accommodations_images/${timestamp}_${file.name}`;
        const downloadURL = await uploadFile(file, imagePath);
        uploadedImageUrls.push(downloadURL);
      }  
      
      let finalThumbnailUrl: string;
      if (uploadedThumbnailUrl) {
        finalThumbnailUrl = uploadedThumbnailUrl;
      } else if (uploadedImageUrls.length > 0) {
        finalThumbnailUrl = uploadedImageUrls[0]; 
         // If only additional images were provided, and no specific thumbnail,
         // the first of these additional images is also part of the 'images' array.
      } else {
        // This case should be prevented by the check above, but as a fallback:
        finalThumbnailUrl = "https://placehold.co/300x200.png?text=No+Image&data-ai-hint=placeholder";
      }
      
      // Construct the final images array. If a thumbnail was uploaded and it's different from additional images,
      // it should typically be included in the 'images' array as well, often as the first one.
      let allUploadedUrls = [];
      if (uploadedThumbnailUrl) allUploadedUrls.push(uploadedThumbnailUrl);
      allUploadedUrls.push(...uploadedImageUrls);
      // Remove duplicates if the thumbnail was also in additionalImages implicitly (e.g., first of additional set as thumb)
      const uniqueImageUrls = Array.from(new Set(allUploadedUrls));

      const finalImageUrls = uniqueImageUrls.length > 0 
        ? uniqueImageUrls 
        : [ "https://placehold.co/600x400.png?text=No+Image&data-ai-hint=placeholder view" ];


      const amenitiesArray = values.amenities.split(',').map(amenity => ({ name: amenity.trim() })).filter(a => a.name);
      const accommodationType: AccommodationType = values.type;

      const newAccommodationData: Omit<Accommodation, 'id'> = {
        name: values.name,
        type: accommodationType,
        location: values.location,
        pricePerNight: Number(values.pricePerNight),
        maxGuests: Number(values.maxGuests),
        description: values.description,
        thumbnailImage: finalThumbnailUrl, 
        images: finalImageUrls, 
        amenities: amenitiesArray,
        rating: 0,
        reviewsCount: 0,
      };

      await addDoc(collection(db, "accommodations"), newAccommodationData);
      
      toast({ title: "Accommodation Added", description: `${values.name} has been successfully added.` });
      form.reset();
      setThumbnailToUpload(null);
      setAdditionalImagesToUpload([]);
      // Resetting ImageUploadArea would ideally be done via a key change or internal reset method if available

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
                        <Input placeholder="e.g., West Beach" {...field} disabled={isSaving || isGeneratingDescription} />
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
                        <Input type="number" placeholder="150" {...field} disabled={isSaving || isGeneratingDescription} />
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

              {/* Image Upload Area */}
              <ImageUploadArea onFilesChange={handleImageFilesChange} maxImages={10} />
              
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
                      <Input placeholder="e.g., romantic getaway, family-friendly" {...field} disabled={isSaving || isGeneratingDescription} />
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
                <Button type="submit" disabled={isSaving || isGeneratingDescription}>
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
