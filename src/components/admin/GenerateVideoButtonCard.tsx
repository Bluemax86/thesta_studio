
"use client";

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Video, Trash2, Zap } from "lucide-react";
import { generateBusinessVideo } from "@/ai/flows/generate-business-video-flow";
import type { Business, UserProfile } from "@/lib/types";
import { getFunctions, httpsCallable } from 'firebase/functions';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from '../ui/badge';


interface GenerateVideoButtonCardProps {
    business: Business;
    userProfile: UserProfile;
}

export function GenerateVideoButtonCard({ business, userProfile }: GenerateVideoButtonCardProps) {
    const { toast } = useToast();
    const [isGenerating, setIsGenerating] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [prompt, setPrompt] = useState(`A cinematic video of ${business.name}, showcasing its vibrant atmosphere.`);

    const isPremiumUser = userProfile.tier === 'premium';

    const handleGenerateVideo = async () => {
        if (!isPremiumUser) {
            toast({
                title: "Premium Feature",
                description: "Upgrade your account to generate AI videos.",
                variant: "destructive",
            });
            return;
        }

        if (!business.imageUrls || business.imageUrls.length <= 1) {
            toast({
                title: "Not Enough Images",
                description: "At least two images must be uploaded before a video can be generated.",
                variant: "destructive",
            });
            return;
        }
        setIsGenerating(true);
        toast({
            title: "Video Generation Started",
            description: "This may take a few minutes. We'll notify you when it's ready.",
        });

        try {
            const result = await generateBusinessVideo({ businessId: business.id, prompt: prompt });
            if (result.videoUrl) {
                toast({
                    title: "Video Generated Successfully!",
                    description: "The new promotional video has been added to your business listing.",
                });
                // The page will update automatically due to Firestore listeners
            } else {
                throw new Error(result.error || "The AI flow did not return a video URL.");
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
            toast({
                title: "Video Generation Failed",
                description: `There was an error generating the video: ${errorMessage}`,
                variant: "destructive",
            });
            console.error("Video generation error:", error);
        } finally {
            setIsGenerating(false);
        }
    };
    
    const handleDeleteVideo = async () => {
        setIsDeleting(true);
        try {
            const functions = getFunctions();
            const deleteBusinessVideoFn = httpsCallable(functions, 'deleteBusinessVideo');
            await deleteBusinessVideoFn({ businessId: business.id });
            toast({ title: "Video Deleted", description: "The promotional video has been removed." });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
            toast({
                title: "Deletion Failed",
                description: errorMessage,
                variant: "destructive",
            });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex justify-between items-start">
                    <div>
                        <CardTitle>AI Video Generation</CardTitle>
                        <CardDescription>
                            Create a 5-second promotional video.
                        </CardDescription>
                    </div>
                    <Badge variant={isPremiumUser ? "default" : "secondary"}>
                       {isPremiumUser ? "Premium" : "Standard"}
                    </Badge>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {business.videoUrl ? (
                    <div className="space-y-4">
                        <div>
                            <Label>Promotional Video</Label>
                            <div className="mt-2 aspect-video w-full rounded-lg overflow-hidden border bg-black">
                                <video
                                    key={business.videoUrl}
                                    src={business.videoUrl}
                                    controls
                                    autoPlay
                                    loop
                                    muted
                                    playsInline
                                    className="w-full h-full object-contain"
                                />
                            </div>
                        </div>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive" className="w-full" disabled={isDeleting}>
                                    {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Trash2 className="mr-2 h-4 w-4"/>}
                                    Delete Video
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        This action will permanently delete the video. It cannot be undone.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleDeleteVideo}>Continue</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                ) : (
                    <>
                        <div className="space-y-2">
                            <Label htmlFor="video-prompt">Video Prompt</Label>
                            <Textarea
                                id="video-prompt"
                                placeholder="e.g., A dynamic video showing happy customers..."
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                rows={3}
                                disabled={isGenerating || !isPremiumUser}
                            />
                        </div>
                        <Button onClick={handleGenerateVideo} disabled={isGenerating || !isPremiumUser || !business.imageUrls || business.imageUrls.length <= 1} className="w-full">
                            {isGenerating ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Generating Video...
                                </>
                            ) : (
                                <>
                                    <Video className="mr-2 h-4 w-4" />
                                    Generate Video
                                </>
                            )}
                        </Button>
                        {!isPremiumUser && (
                            <p className="text-center text-sm text-muted-foreground pt-2">
                                <Zap className="inline-block h-4 w-4 mr-1" />
                                Upgrade to a Premium account to unlock this feature.
                            </p>
                        )}
                        {isPremiumUser && (
                            <>
                                <p className="text-xs text-center text-destructive font-semibold">
                                    DO NOT exit this page while generating your video
                                </p>
                                {business.imageUrls && business.imageUrls.length <= 1 && (
                                    <p className="text-xs text-center text-destructive">
                                        You need at least 2 images to generate a video.
                                    </p>
                                )}
                            </>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}
