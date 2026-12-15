
"use client";

import React, { useState, useCallback, useRef } from 'react';
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Mic, Square, Loader2 } from "lucide-react";
import { parseBusinessInfo } from "@/ai/flows/parse-business-voice-flow";
import { type ParseBusinessInfoOutput } from "@/lib/types";

interface VoiceInputDialogProps {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onDataParsed: (data: ParseBusinessInfoOutput) => void;
}

export function VoiceInputDialog({ isOpen, onOpenChange, onDataParsed }: VoiceInputDialogProps) {
  const { toast } = useToast();
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const startRecording = async () => {
    if (isRecording) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'audio/webm' });

      mediaRecorderRef.current.addEventListener("dataavailable", (event) => {
        audioChunksRef.current.push(event.data);
      });

      mediaRecorderRef.current.addEventListener("stop", async () => {
        setIsProcessing(true);
        setError(null);
        try {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          if (audioBlob.size === 0) {
            toast({ title: "Empty Recording", description: "No audio was captured.", variant: "default" });
            setIsProcessing(false);
            onOpenChange(false);
            return;
          }

          // Convert Blob to Data URI to send to the server action
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = async () => {
            const base64Audio = reader.result as string;
            
            try {
              const parsedData = await parseBusinessInfo({ audioDataUri: base64Audio });
              onDataParsed(parsedData);
            } catch (flowError) {
              console.error("AI Flow Error:", flowError);
              const errorMessage = flowError instanceof Error ? flowError.message : "An unknown error occurred in the AI flow.";
              setError(errorMessage);
              toast({
                title: "AI Processing Error",
                description: errorMessage,
                variant: "destructive",
              });
            } finally {
              setIsProcessing(false);
            }
          };

        } catch (err: any) {
            console.error("Error processing audio blob:", err);
            setError("Failed to process the recorded audio.");
            toast({ title: "Audio Error", description: "Could not process the audio.", variant: "destructive" });
            setIsProcessing(false);
        }
      });

      audioChunksRef.current = [];
      mediaRecorderRef.current.start();
      setIsRecording(true);
      setError(null);

    } catch (err) {
      console.error("Failed to start recording:", err);
      setError("Could not access the microphone. Please check permissions.");
      toast({ title: "Microphone Error", description: "Could not access the microphone.", variant: "destructive" });
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      streamRef.current?.getTracks().forEach(track => track.stop());
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };
  
  const handleOpenChange = (open: boolean) => {
    if (isRecording) {
      stopRecording();
    }
    if (!open) {
      setError(null);
      setIsProcessing(false);
      setIsRecording(false);
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Fill Form with AI</DialogTitle>
                <DialogDescription>
                    Click the microphone and speak the business details. You can provide the <strong>'business name'</strong>, <strong>'business description'</strong>, <strong>'hours of operation'</strong> and <strong>'contact info - phone, whatsapp, email'</strong>. Click again when you're done.
                </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col items-center justify-center py-10 gap-6">
                <Button
                    onClick={handleToggleRecording}
                    disabled={isProcessing}
                    size="icon"
                    className={`h-24 w-24 rounded-full transition-all duration-300 ${isRecording ? 'bg-red-500 hover:bg-red-600' : 'bg-primary hover:bg-primary/90'}`}
                >
                    {isRecording ? <Square className="h-10 w-10" /> : <Mic className="h-10 w-10" />}
                </Button>

                {isRecording && <p className="text-primary animate-pulse font-medium">Recording...</p>}
                {isProcessing && (
                    <div className="flex items-center text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        <p>AI is processing...</p>
                    </div>
                )}
                {error && <p className="text-red-500 text-sm mt-4">{error}</p>}
            </div>

            <DialogFooter>
                <Button variant="secondary" onClick={() => handleOpenChange(false)}>Close</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
  );
}
